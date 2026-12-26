/** The desktop Host owns timing, persisted last runs and read-only external operations. */
import { join } from 'node:path'
import { HelmFileError, helmObject, helmReadJson, helmWriteAtomic } from './helm-fs.ts'
import { helmLarkStatus, helmMeetings, helmMinute } from './helm-meetings.ts'
import { helmNews, helmSources, type NewsItem } from './helm-news.ts'
import { localDay, helmReport, type ReportSources } from './helm-reports.ts'

const defaults = { morning: '09:00', radar: '09:30', minutes: '18:00', weekly: '17:00', changes: '16:00' }
type Job = keyof typeof defaults
const names = Object.keys(defaults) as Job[]
const levels = ['manual', 'remind', 'draft', 'auto'] as const
type Level = typeof levels[number]
function isLevel(value: unknown): value is Level { return levels.some(item => item === value) }
interface Schedule { level?: Level; outcome?: Level; enabled: boolean; time: string; last: number; error: string; result: string }
interface State {
  jobs: Record<Job, Schedule>
  sources: string[]
  keywords: string
  news: NewsItem[]
  failed: string[]
}
const file = 'integrations.json'
const isTime = (value: unknown): value is string => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value)
function jobName(value: unknown): Job {
  if (typeof value !== 'string' || !Object.hasOwn(defaults, value)) throw new HelmFileError('invalidData')
  return value as Job
}
function parseState(raw: unknown): State {
  const data = helmObject(raw ?? {})
  const stored = helmObject(data.jobs ?? {})
  const jobs = {} as Record<Job, Schedule>
  for (const key of names) {
    const entry = helmObject(stored[key] ?? {})
    const level = isLevel(entry.level) ? entry.level : entry.enabled === true ? 'auto' : 'draft'
    jobs[key] = { level, ...isLevel(entry.outcome) ? { outcome: entry.outcome } : {},
      enabled: level !== 'manual' && entry.enabled === true, time: isTime(entry.time) ? entry.time : defaults[key],
      last: typeof entry.last === 'number' ? entry.last : 0, error: typeof entry.error === 'string' ? entry.error : '',
      result: typeof entry.result === 'string' ? entry.result : '' }
  }
  const news = Array.isArray(data.news) ? data.news.filter((row: unknown): row is NewsItem => {
    if (!row || typeof row !== 'object') return false
    const item = row as NewsItem
    return typeof item.url === 'string' && /^https:\/\//iu.test(item.url) && typeof item.title === 'string' &&
      typeof item.at === 'number' && typeof item.source === 'string'
  }) : []
  return { jobs, news, sources: helmSources(data.sources ?? ['qbit', 'huggingface', 'openai']),
    keywords: typeof data.keywords === 'string' ? data.keywords : '',
    failed: Array.isArray(data.failed) ? data.failed.filter((value: unknown): value is string => typeof value === 'string') : [] }
}

/**
 * At most one scheduled attempt per local calendar day, Friday only for weekly reports.
 * @param job - Scheduled workbench action.
 * @param item - Saved schedule and last attempt.
 * @param now - Local time to check.
 * @returns Whether this action is due.
 */
export function helmDue(job: Job, item: Schedule, now: Date): boolean {
  return item.enabled && (job !== 'weekly' || now.getDay() === 5) && now.toTimeString().slice(0, 5) >= item.time &&
    (!item.last || localDay(new Date(item.last)) !== localDay(now))
}

async function changeDigest(work: ReportSources): Promise<string> {
  const lines: string[] = []
  for (const project of await work.files.projects()) {
    const docs = await work.docs.summary(project.name)
    for (const [name, meta] of Object.entries(docs)) {
      if (!meta.dirty || !meta.ver) continue
      const saved = await work.docs.version(project.name, name, meta.ver)
      const live = await work.files.read(project.name, name)
      const original = new Set(saved.split('\n'))
      const current = new Set(live.markdown.split('\n'))
      const additions = [...current].filter(line => line.trim() && !original.has(line))
      const removals = [...original].filter(line => line.trim() && !current.has(line))
      lines.push('## ' + project.name + ' · ' + name + ' · ' + meta.ver,
        ...additions.slice(0, 6).map(line => '+ ' + line.slice(0, 240)),
        ...removals.slice(0, 6).map(line => '- ' + line.slice(0, 240)))
      if (lines.length >= 140) return lines.join('\n').slice(0, 39_900) + '\n…更多修改请在项目中核对。'
    }
  }
  return lines.length ? '定稿后有改动，以下为增删行摘录，请核对原文。\n' + lines.join('\n') : '已有定稿的文档暂无未定稿修改。'
}

async function minutesDigest(now: Date): Promise<string> {
  const { rows } = await helmMeetings('minutes', now)
  const tokens = rows.flatMap(row => row.token ? [row.token] : []).slice(0, 5)
  if (!tokens.length) {
    if (rows.length) throw new HelmFileError('larkFailed')
    return '近七天暂无可读取的妙记。'
  }
  const notes = await helmMinute(tokens)
  if (notes.every(note => note.error)) throw new HelmFileError(notes[0]?.error ?? 'larkScope')
  return notes.map(note => ['## ' + note.title, note.error ? '读取失败，请检查这条妙记的访问权限。' : note.summary || '暂无飞书摘要',
    ...note.todos.map(todo => '- [ ] ' + todo)].join('\n')).join('\n\n').slice(0, 40_000)
}

/** Job results never mutate project documents or initiate an LLM call. */
export class HelmIntegrations {
  private readonly busy = new Set<Job>()
  private timer?: ReturnType<typeof setInterval>
  private closed = false

  constructor(private readonly work: ReportSources) {}

  /** Start the Host's scheduler after it has acquired its single application lifetime. */
  start(): void {
    const check = () => { void this.tick().catch(() => { /* A damaged settings file is surfaced when the page requests state. */ }) }
    if (this.timer || this.closed) return
    this.timer = setInterval(check, 60_000)
    this.timer.unref()
    check()
  }
  /** Stop scheduling on disposal. */
  close(): void { this.closed = true; clearInterval(this.timer) }

  private async read(): Promise<State> {
    return parseState(await helmReadJson(join(await this.work.files.metadataRoot(), file)))
  }
  private update(change: (value: State) => void): Promise<State> {
    return this.work.files.serialized(async () => {
      const state = await this.read()
      change(state)
      if (!this.closed) await helmWriteAtomic(await this.work.files.metadataRoot(), file, JSON.stringify(state))
      return state
    })
  }
  /**
   * Recheck after sleep or relaunch without replaying missed days.
   * @param now - Local time for this scheduler pass.
   */
  async tick(now = new Date()): Promise<void> {
    const state = await this.read()
    for (const key of names) {
      if (!this.closed && !this.busy.has(key) && helmDue(key, state.jobs[key], now)) await this.run(key, now, true)
    }
  }
  private async run(key: Job, now: Date, scheduled = false): Promise<State> {
    if (this.busy.has(key)) throw new HelmFileError('jobBusy', 409)
    this.busy.add(key)
    try {
      const config = await this.read()
      if (scheduled && !helmDue(key, config.jobs[key], now)) return config
      let result = ''
      let error = ''
      let output: Awaited<ReturnType<typeof helmNews>> | undefined
      try {
        if (scheduled && config.jobs[key].level === 'remind') {
          result = '已到设定时间。仅提醒，未执行任务。'
        } else if (key === 'changes') result = await changeDigest(this.work)
        else if (key === 'radar') {
          output = await helmNews(config.sources)
          const words = config.keywords.toLowerCase().split(/[\s,，、;；]+/u).filter(Boolean)
          const matches = output.news.filter(item => !words.length || words.some(word => (item.title + ' ' + item.source).toLowerCase().includes(word)))
          result = '共 ' + String(output.news.length) + ' 条' + (words.length ? '，命中关注词 ' + String(matches.length) + ' 条' : '') +
            (output.failed.length ? '\n无法读取 ' + output.failed.join('、') : '') +
            '\n' + matches.slice(0, 20).map(row => '- ' + row.source + ' · ' + row.title).join('\n')
        } else if (key === 'minutes') result = await minutesDigest(now)
        else result = (await helmReport(this.work, now, '', key === 'morning')).report
      } catch (cause: unknown) {
        error = cause instanceof HelmFileError ? cause.code : 'io'
      }
      return await this.update((state) => {
        const outcome = scheduled ? config.jobs[key].level ?? 'auto' : 'manual'
        if (output && outcome !== 'draft') { state.news = output.news; state.failed = output.failed }
        Object.assign(state.jobs[key], { last: now.getTime(), error, result, outcome })
      })
    } finally { this.busy.delete(key) }
  }

  /**
   * Only today's scheduled notices reach Home. A malformed schedule cannot block the project list.
   * @param now - Local time used to select the current day.
   * @returns Recent outcomes of scheduled jobs for Home.
   */
  async notices(now = new Date()): Promise<{ job: Job; outcome: Level; last: number; failed: boolean }[]> {
    try {
      const state = await this.read()
      return names.flatMap((job) => {
        const { outcome, last, error } = state.jobs[job]
        return outcome && outcome !== 'manual' && last && localDay(new Date(last)) === localDay(now)
          ? [{ job, outcome, last, failed: !!error }] : []
      })
    } catch (error: unknown) {
      // The automation page reports configuration failures independently.
      void error
      return []
    }
  }

  /**
   * Dispatch a workbench command. No user-provided URL, command name or filesystem path is executed.
   * @param data - Workbench operation and its arguments.
   * @returns The requested local report, status or operation result.
   */
  async command(data: Record<string, unknown>): Promise<object> {
    switch (data.op) {
      case 'state': return this.read()
      case 'auth': return helmLarkStatus()
      case 'minutes': case 'calendar': {
        const days = data.days ?? 7
        if (days !== 7 && days !== 30) throw new HelmFileError('invalidData')
        return helmMeetings(data.op, new Date(), undefined, days)
      }
      case 'detail': {
        if (typeof data.token !== 'string') throw new HelmFileError('invalidData')
        const [note] = await helmMinute([data.token])
        if (!note || note.error) throw new HelmFileError(note?.error || 'larkFailed')
        return note
      }
      case 'report': return helmReport(this.work, new Date(), typeof data.project === 'string' ? data.project : '', false, data.previous === true)
      case 'schedule': {
        const key = jobName(data.job)
        const { time, enabled } = data
        if (typeof enabled !== 'boolean' || !isTime(time)) throw new HelmFileError('invalidData')
        if (data.level !== undefined && !isLevel(data.level)) throw new HelmFileError('invalidData')
        return this.update((state) => {
          const previous = state.jobs[key].level
          const level = isLevel(data.level) ? data.level : enabled && previous === 'manual' ? 'draft' : previous
          Object.assign(state.jobs[key], { enabled: enabled && level !== 'manual', time, level })
        })
      }
      case 'watch': {
        const sources = helmSources(data.sources)
        const words = data.keywords
        if (this.busy.has('radar')) throw new HelmFileError('jobBusy', 409)
        if (typeof words !== 'string' || words.length > 300) throw new HelmFileError('invalidData')
        return this.update((state) => {
          if (JSON.stringify(sources) !== JSON.stringify(state.sources)) {
            state.news = []
            state.failed = []
            Object.assign(state.jobs.radar, { last: 0, error: '', result: '' })
          }
          state.sources = sources
          state.keywords = words.trim()
        })
      }
      case 'run': return this.run(jobName(data.job), new Date())
      default: throw new HelmFileError('invalidData')
    }
  }
}

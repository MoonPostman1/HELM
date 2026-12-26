/** Read-only user-identity Lark CLI bridge. Only fixed arguments and validated minute IDs reach execFile. */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { HelmFileError } from './helm-fs.ts'

const execute = promisify(execFile)
const TOKEN = /^[a-zA-Z0-9_-]{8,128}$/u
const SCOPES = 'calendar:calendar:read calendar:calendar.event:read minutes:minutes.search:read minutes:minutes.basic:read minutes:minutes.artifacts:read'
type Row = Record<string, unknown>
type ReadCli = (args: string[]) => Promise<unknown>
function obj(data: unknown): Row { return data && typeof data === 'object' && !Array.isArray(data) ? data as Row : {} }
function list(data: unknown): unknown[] { return Array.isArray(data) ? data : [] }
function text(data: unknown): string { return typeof data === 'string' ? data.trim() : '' }
function failure(output: string): HelmFileError {
  if (/21001|access_denied|policy/iu.test(output)) return new HelmFileError('larkPolicy')
  if (/authorization|token_expired|not_logged_in|user_identity/iu.test(output)) return new HelmFileError('larkLogin')
  if (/permission|scope|forbidden|999916/iu.test(output)) return new HelmFileError('larkScope')
  return new HelmFileError('larkFailed')
}
/** A configured desktop instance must never silently fall back to a different account. */
function privateDirectory(): string | undefined {
  const dir = process.env.HELM_FEISHU_CONFIG_DIR
  if (dir === undefined) return undefined
  if (!isAbsolute(dir) || /[\r\n]/u.test(dir)) throw new HelmFileError('larkLogin')
  return dir
}

async function readCli(args: string[]): Promise<unknown> {
  const dir = privateDirectory()
  const binary = [join(homedir(), '.local/bin/lark-cli'), '/opt/homebrew/bin/lark-cli', '/usr/local/bin/lark-cli'].find(path => existsSync(path))
  if (!binary) throw new HelmFileError('noLark')
  try {
    const { stdout } = await execute(binary, [...args, '--json'], { timeout: 20_000, maxBuffer: 3_000_000, encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: homedir(), LANG: process.env.LANG ?? 'en_US.UTF-8', TMPDIR: process.env.TMPDIR,
        ...(dir ? { LARKSUITE_CLI_CONFIG_DIR: dir } : {}) } })
    const response: unknown = JSON.parse(stdout)
    return response
  } catch (error: unknown) {
    throw failure(text(obj(error).stdout) + text(obj(error).stderr))
  }
}
function payload(data: unknown): Row {
  const raw = obj(data)
  if (raw.ok === false) throw failure(JSON.stringify(raw))
  const body: unknown = raw.data ?? raw
  return Array.isArray(body) ? { items: body } : obj(body)
}
function timestamp(value: unknown): number {
  const wrapped = obj(value)
  const field: unknown = wrapped.timestamp ?? wrapped.date ?? wrapped.date_time ?? value
  const n = Number(field)
  if (Number.isFinite(n)) return n < 1e11 ? n * 1000 : n
  const iso = text(field)
  return Date.parse(iso + (/^\d{4}-\d{2}-\d{2}$/u.test(iso) ? 'T00:00' : '')) || 0
}
// Search hits returned by the CLI can have a title line, highlighted excerpts and a description instead of structured fields.
function minuteTitle(value: unknown): string {
  return (text(value).split(/[\r\n]/u)[0] ?? '').replace(/(?:<|&lt;)\/?(?:b|em)(?:>|&gt;)/giu, '')
    .replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').trim()
}
function minuteDate(meta: unknown): number {
  const when = /(?:开始时间|start time)\s*[:：]\s*(\d{4})[./-](\d{2})[./-](\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/iu.exec(text(obj(meta).description))
  return when ? timestamp(when.slice(1, 4).join('-') + 'T' + (when[4] ?? '')) : 0
}
function windowFor(now: Date, days: 7 | 30) {
  const start = new Date(now)
  start.setDate(start.getDate() - (days - 1))
  start.setHours(0, 0, 0, 0)
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  return ['--start', start.toISOString(), '--end', end.toISOString()]
}

/**
 * Return the active display name and a sign-in command using the same CLI directory. No credential leaves the CLI.
 * @param read - Account-scoped CLI reader.
 * @returns Sign-in status, display name and command to authorize access.
 */
export async function helmLarkStatus(read: ReadCli = readCli): Promise<{ loggedIn: boolean; userName: string; loginCommand: string }> {
  const status = obj(await read(['auth', 'status']))
  const user = obj(obj(status.identities).user)
  const loggedIn = user.available === true || (user.available === undefined && status.identity === 'user')
  const dir = privateDirectory()
  const prefix = dir ? "LARKSUITE_CLI_CONFIG_DIR='" + dir.replaceAll("'", "'\\''") + "' " : ''
  return { loggedIn, userName: loggedIn ? text(user.userName).slice(0, 100) : '',
    loginCommand: prefix + "lark-cli auth login --scope '" + SCOPES + "'" }
}

/**
 * Read the last 7 or 30 local days including today. Scheduled summaries keep the 7-day default.
 * @param kind - Calendar events or meeting minutes.
 * @param now - End date of the requested window.
 * @param read - Account-scoped CLI reader.
 * @param days - Size of the local date window.
 * @returns Meeting references and whether further results are available.
 */
export async function helmMeetings(kind: 'calendar' | 'minutes', now = new Date(), read: ReadCli = readCli, days: 7 | 30 = 7): Promise<{ rows: { title: string; at: number; token: string }[]; more: boolean }> {
  const data = payload(await read([kind, ...(kind === 'calendar' ? ['+agenda'] : ['+search', '--page-size', '30']),
    '--as', 'user', ...windowFor(now, days)]))
  const items = data.items ?? data.events ?? data.minutes ?? data.event_list
  if (!Array.isArray(items) && items !== null) throw new HelmFileError('larkFailed')
  const rows = list(items).slice(0, 100).flatMap((item) => {
    const entry = obj(item)
    const row = { ...entry, ...obj(entry.minute), ...obj(entry.event) }
    const token = text(row.minute_token ?? row.token)
    const title = (text(row.summary) || text(row.title) || text(row.name) || (kind === 'minutes' ? minuteTitle(row.display_info) : '')).slice(0, 250)
    if (!title || row.status === 'cancelled') return []
    return [{ title, at: timestamp(row.start_time ?? row.start ?? row.create_time ?? row.timestamp ?? row.start_time_ms) ||
      (kind === 'minutes' ? minuteDate(row.meta_data) : 0),
    token: kind === 'minutes' && TOKEN.test(token) ? token : '' }]
  })
  return { rows, more: data.has_more === true || list(items).length > 100 }
}

/**
 * Fetch summary and action items only, never transcripts or recordings.
 * @param tokens - Selected meeting identifiers.
 * @param read - Account-scoped CLI reader.
 * @returns Summary, actions and any read error per meeting.
 */
export async function helmMinute(
  tokens: string[],
  read: ReadCli = readCli,
): Promise<{ title: string; summary: string; todos: string[]; error: string }[]> {
  if (!tokens.length || tokens.length > 5 || tokens.some(value => !TOKEN.test(value))) throw new HelmFileError('invalidData')
  const data = payload(await read(['minutes', '+detail', '--as', 'user', '--minute-tokens', tokens.join(','), '--summary', '--todo']))
  const entries = list(data.minutes)
  if (!entries.length) throw new HelmFileError('larkFailed')
  return entries.map((entry) => {
    const row = obj(entry)
    const artifacts = obj(row.artifacts)
    const summary = text(artifacts.summary).slice(0, 10_000)
    const todos = list(artifacts.todos).map((value) => {
      const item = obj(value)
      return (text(value) || text(item.content ?? item.text ?? item.todo ?? item.title ?? item.description)).slice(0, 800)
    }).filter(Boolean).slice(0, 25)
    return { title: text(row.title).slice(0, 250), summary, todos, error: row.error ? failure(text(row.error)).code : '' }
  })
}

/**
 * LZX long-term memory: personal memory in `<memoryRoot>/me.md`, project memory in
 * `projects/<p>/.simin/memory.md`, plus pending suggestions, forgotten items and per-session opt-outs
 * in `<root>/.simin/memory-*.json`.
 */
import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import {
  SiminFileError, siminMissing, siminObject, siminReadJson, siminRegularText, siminWriteAtomic,
} from './simin-fs.ts'
import { SIMIN_METADATA, siminSegment, type SiminFiles } from './simin-files.ts'

/** Whose memory an item belongs to. */
export type SiminMemoryScope = 'me' | 'project'
/** Memory types per scope, in display order; each type is one `## <类型>` section. */
export const SIMIN_MEMORY_TYPES = {
  me: ['写作偏好', '工作规则', '关注范围', '同事'],
  project: ['目标与范围', '已确认结论', '约束', '术语', '关键人', '还没定的事'],
} as const satisfies Record<SiminMemoryScope, readonly string[]>
/** Source recorded for a hand-written line that carries no LZX comment. */
export const SIMIN_MEMORY_MANUAL_SOURCE = '手动'
/** One remembered item as reported by `/aipm/memory`. */
export interface SiminMemoryItem {
  id: string
  scope: SiminMemoryScope
  /** Project directory name; present exactly when `scope` is `project`. */
  project?: string
  type: string
  text: string
  /** Where the item came from, e.g. `对话 · 记住` or `手动`. */
  source: string
  /** Creation time in epoch milliseconds; a hand-written line reports its file's modification time. */
  at: number
}
/** A memory item the agent proposed; it is written only after the user accepts it. */
export interface SiminMemorySuggestion extends SiminMemoryItem {
  /** Why the agent proposed it. */
  reason?: string
}
/** Complete `/aipm/memory` read. */
export interface SiminMemoryState {
  me: SiminMemoryItem[]
  /** Items per existing project; projects without memory map to an empty list. */
  projects: Record<string, SiminMemoryItem[]>
  pending: SiminMemorySuggestion[]
  /** Forgotten items, newest first, retained for `restore`. */
  forgotten: SiminMemoryItem[]
  /** Session ids that do not carry memory. */
  skippedSessions: string[]
}
/** Memory context for one session request. */
export interface SiminMemoryContext {
  /** Model-facing text; empty when there is nothing to carry. */
  text: string
  counts: { me: number; project: number }
  /** Project whose memory is carried. */
  project?: string
}
/** Where a session runs relative to the LZX projects root. */
export type SiminWorkspace = { kind: 'project'; project: string } | { kind: 'home' }

const TEXT_LIMIT = 2000
const SOURCE_LIMIT = 200
const FORGOTTEN_LIMIT = 100
const PENDING_LIMIT = 200
const SKIPPED_LIMIT = 500
const ID = /^[A-Za-z0-9_-]{1,64}$/u
const TITLE = '# 记忆'
const ITEM = /^\s{0,3}[-*+]\s+(.*)$/u
const COMMENT = /^(.*?)\s*<!--\s*(?:LZX|simin):(\{.*\})\s*-->\s*$/u
const HEADING = /^##\s+(.+?)\s*#*\s*$/u

/**
 * Resolve the personal memory directory.
 * @param projectRoot - absolute projects root.
 * @param configured - configured memory directory, if any.
 * @returns the configured directory, else `<projectRoot>/.simin/memory`.
 */
export function siminMemoryRoot(projectRoot: string, configured: string | undefined): string {
  return configured ?? join(projectRoot, SIMIN_METADATA, 'memory')
}
/**
 * Classify a session working directory.
 * @param root - absolute projects root.
 * @param cwd - session working directory.
 * @returns the project or standalone-chat workspace, or undefined for any other directory.
 */
export function siminWorkspace(root: string, cwd: string | undefined): SiminWorkspace | undefined {
  if (cwd === undefined) return undefined
  const path = resolve(cwd)
  if (path === join(root, SIMIN_METADATA, 'home')) return { kind: 'home' }
  if (dirname(path) !== root || basename(path).startsWith('.')) return undefined
  return { kind: 'project', project: basename(path) }
}
/**
 * Validate a memory scope.
 * @param value - candidate.
 * @returns the scope.
 */
export function siminMemoryScope(value: unknown): SiminMemoryScope {
  if (value !== 'me' && value !== 'project') throw new SiminFileError('invalidData')
  return value
}
/**
 * Validate a memory type for a scope.
 * @param scope - memory scope.
 * @param value - candidate type.
 * @returns the type.
 */
export function siminMemoryType(scope: SiminMemoryScope, value: unknown): string {
  const allowed: readonly string[] = SIMIN_MEMORY_TYPES[scope]
  if (typeof value !== 'string' || !allowed.includes(value.trim())) throw new SiminFileError('invalidData')
  return value.trim()
}
function cleanText(value: unknown, limit = TEXT_LIMIT): string {
  if (typeof value !== 'string') throw new SiminFileError('invalidData')
  const text = value.replace(/\s+/gu, ' ').trim()
  if (!text || text.length > limit) throw new SiminFileError('invalidData')
  return text
}
function cleanId(value: unknown): string {
  if (typeof value !== 'string' || !ID.test(value)) throw new SiminFileError('invalidData')
  return value
}

/** One line of a memory section: a parsed item or a line kept verbatim. */
type SiminMemoryEntry =
  | { kind: 'raw'; line: string }
  | { kind: 'item'; id: string; text: string; source: string; at: number }
/** One `## ` section; `type` is null for sections this scope does not know, which are kept verbatim. */
interface SiminMemorySection { heading: string; type: string | null; entries: SiminMemoryEntry[] }
/** Parsed memory file: lines before the first section, then the sections in file order. */
export interface SiminMemoryDocument { preamble: string[]; sections: SiminMemorySection[] }

function manualId(type: string, text: string): string {
  return `h${createHash('sha256').update(`${type}\n${text}`).digest('hex').slice(0, 12)}`
}
function parseComment(raw: string): { id: string; source: string; at: number } | undefined {
  try {
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined
    const { id, source, at } = data as Record<string, unknown>
    if (typeof id !== 'string' || !ID.test(id)) return undefined
    return { id, source: typeof source === 'string' && source.trim() ? source.trim() : SIMIN_MEMORY_MANUAL_SOURCE,
      at: typeof at === 'number' && Number.isFinite(at) ? at : 0 }
  } catch (error: unknown) { void error /* a damaged comment makes the line hand-written */; return undefined }
}

/**
 * Parse a memory file tolerantly. Lines this parser does not model are kept verbatim.
 * @param markdown - file content.
 * @param scope - scope whose types become item sections.
 * @param fallbackAt - time reported for hand-written lines.
 * @returns the document; duplicate ids get a numeric suffix.
 */
export function parseSiminMemory(markdown: string, scope: SiminMemoryScope, fallbackAt: number): SiminMemoryDocument {
  const types: readonly string[] = SIMIN_MEMORY_TYPES[scope]
  const lines = markdown.replace(/\r\n?/gu, '\n').split('\n')
  if (lines.at(-1) === '') lines.pop()
  const doc: SiminMemoryDocument = { preamble: [], sections: [] }
  const seen = new Set<string>()
  let fence = false
  for (const line of lines) {
    const current = doc.sections.at(-1)
    if (/^\s{0,3}(```|~~~)/u.test(line)) fence = !fence
    const heading = fence ? null : HEADING.exec(line)
    if (heading?.[1] !== undefined) {
      const title = heading[1].trim()
      doc.sections.push({ heading: line, type: types.includes(title) ? title : null, entries: [] })
      continue
    }
    if (current === undefined) { doc.preamble.push(line); continue }
    const item = fence || current.type === null ? null : ITEM.exec(line)
    if (item?.[1] === undefined || current.type === null) { current.entries.push({ kind: 'raw', line }); continue }
    const comment = COMMENT.exec(item[1])
    const meta = comment?.[2] === undefined ? undefined : parseComment(comment[2])
    const text = (meta === undefined ? item[1] : comment?.[1] ?? '').replace(/\s+/gu, ' ').trim()
    if (!text) { current.entries.push({ kind: 'raw', line }); continue }
    let id = meta?.id ?? manualId(current.type, text)
    for (let n = 2; seen.has(id); n += 1) id = `${(meta?.id ?? manualId(current.type, text)).slice(0, 60)}-${String(n)}`
    seen.add(id)
    current.entries.push({ kind: 'item', id, text, source: meta?.source ?? SIMIN_MEMORY_MANUAL_SOURCE, at: meta?.at ?? fallbackAt })
  }
  return doc
}
function renderItem(entry: SiminMemoryItemEntry): string {
  // `<` and `>` only occur inside JSON strings, so their escapes keep the comment closed and the JSON valid.
  const json = JSON.stringify({ id: entry.id, source: entry.source, at: entry.at }).replace(/</gu, '\\u003c').replace(/>/gu, '\\u003e')
  return `- ${entry.text} <!-- LZX:${json} -->`
}
/**
 * Render a memory document; every item line carries its LZX comment.
 * @param doc - parsed or edited document.
 * @returns Markdown ending in one newline.
 */
export function renderSiminMemory(doc: SiminMemoryDocument): string {
  const lines = [...doc.preamble]
  for (const section of doc.sections) {
    lines.push(section.heading)
    for (const entry of section.entries) lines.push(entry.kind === 'raw' ? entry.line : renderItem(entry))
  }
  while (lines.at(-1) === '') lines.pop()
  return `${lines.join('\n')}\n`
}
/**
 * List the items of a memory document.
 * @param doc - parsed document.
 * @param scope - its scope.
 * @param project - project name for project memory.
 * @returns items in file order.
 */
export function siminMemoryItems(doc: SiminMemoryDocument, scope: SiminMemoryScope, project?: string): SiminMemoryItem[] {
  const items: SiminMemoryItem[] = []
  for (const section of doc.sections) {
    if (section.type === null) continue
    for (const entry of section.entries) {
      if (entry.kind !== 'item') continue
      items.push({
        id: entry.id, scope, ...(project === undefined ? {} : { project }), type: section.type,
        text: entry.text, source: entry.source, at: entry.at,
      })
    }
  }
  return items
}
function emptyDocument(): SiminMemoryDocument { return { preamble: [TITLE, ''], sections: [] } }
type SiminMemoryItemEntry = Extract<SiminMemoryEntry, { kind: 'item' }>
function blankLast(lines: string[]): boolean { return lines.length === 0 || lines.at(-1) === '' }
/** Insert an item at the end of its type's section, creating the section in display order when absent. */
function insertItem(doc: SiminMemoryDocument, scope: SiminMemoryScope, type: string, entry: SiminMemoryItemEntry): void {
  const section = doc.sections.find(item => item.type === type)
  if (section === undefined) {
    const order: readonly string[] = SIMIN_MEMORY_TYPES[scope]
    const rank = order.indexOf(type)
    const before = doc.sections.findIndex(item => item.type !== null && order.indexOf(item.type) > rank)
    const index = before === -1 ? doc.sections.length : before
    const previous = doc.sections[index - 1]
    if (previous === undefined) { if (!blankLast(doc.preamble)) doc.preamble.push('') }
    else if (!blankLast(previous.entries.map(item => item.kind === 'raw' ? item.line : '-'))) previous.entries.push({ kind: 'raw', line: '' })
    const entries: SiminMemoryEntry[] = [{ kind: 'raw', line: '' }, entry]
    if (before !== -1) entries.push({ kind: 'raw', line: '' })
    doc.sections.splice(index, 0, { heading: `## ${type}`, type, entries })
    return
  }
  let last = -1
  section.entries.forEach((item, index) => { if (item.kind === 'item') last = index })
  if (last !== -1) { section.entries.splice(last + 1, 0, entry); return }
  let index = 0
  for (let entry = section.entries[0]; entry?.kind === 'raw' && entry.line === ''; entry = section.entries[index]) index += 1
  if (index === 0) section.entries.unshift({ kind: 'raw', line: '' }, entry)
  else section.entries.splice(index, 0, entry)
}
/** A located item and its typed section. */
interface SiminMemoryFound { section: SiminMemorySection & { type: string }; index: number; entry: SiminMemoryItemEntry }
function findItem(doc: SiminMemoryDocument, id: string): SiminMemoryFound | undefined {
  for (const section of doc.sections) {
    const type = section.type
    if (type === null) continue
    const index = section.entries.findIndex(entry => entry.kind === 'item' && entry.id === id)
    const entry = section.entries[index]
    if (entry?.kind === 'item') return { section: { ...section, type, entries: section.entries }, index, entry }
  }
  return undefined
}

function parseStoredItem(value: unknown): SiminMemorySuggestion {
  const data = siminObject(value)
  const scope = siminMemoryScope(data.scope)
  const project = scope === 'project' ? siminSegment(data.project) : undefined
  if (typeof data.at !== 'number') throw new SiminFileError('invalidData')
  return {
    id: cleanId(data.id), scope, ...(project === undefined ? {} : { project }), type: siminMemoryType(scope, data.type),
    text: cleanText(data.text), source: cleanText(data.source, SOURCE_LIMIT), at: data.at,
    ...(typeof data.reason === 'string' && data.reason.trim() ? { reason: cleanText(data.reason) } : {}),
  }
}
function parseList(value: unknown): SiminMemorySuggestion[] {
  if (value === undefined) return []
  const data = siminObject(value)
  if (!Array.isArray(data.items)) throw new SiminFileError('invalidData')
  return data.items.map(parseStoredItem)
}
function sameItem(a: SiminMemoryItem, b: { scope: SiminMemoryScope; project?: string; type: string; text: string }): boolean {
  return a.scope === b.scope && a.project === b.project && a.type === b.type && a.text === b.text
}
function scopeLabel(item: { scope: SiminMemoryScope; project?: string }): string {
  return item.scope === 'me' ? '关于你' : `项目「${item.project ?? ''}」`
}
/**
 * Render the memory carried into a session request.
 * @param me - personal items.
 * @param project - the session project's name and items, if the session runs in a project.
 * @returns header line plus items grouped by scope and type; empty when no item exists.
 */
export function renderSiminMemoryContext(me: SiminMemoryItem[], project?: { name: string; items: SiminMemoryItem[] }): SiminMemoryContext {
  const counts = { me: me.length, project: project?.items.length ?? 0 }
  const base = project === undefined ? {} : { project: project.name }
  if (counts.me + counts.project === 0) return { text: '', counts, ...base }
  const parts = [...project === undefined || counts.project === 0 ? [] : [`${project.name} ${String(counts.project)} 条`],
    ...counts.me === 0 ? [] : [`关于你 ${String(counts.me)} 条`]]
  const lines = [`长期记忆（${parts.join('、')}）。以下是LZX确认过的记忆，回答时优先遵守；用到某条时在回复里写明「应用记忆 · <摘要>」。`]
  const group = (title: string, scope: SiminMemoryScope, items: SiminMemoryItem[]): void => {
    if (items.length === 0) return
    lines.push('', `## ${title}`)
    for (const type of SIMIN_MEMORY_TYPES[scope]) {
      const rows = items.filter(item => item.type === type)
      if (rows.length === 0) continue
      lines.push(`### ${type}`, ...rows.map(item => `- ${item.text}`))
    }
  }
  if (project !== undefined) group(`项目记忆 · ${project.name}`, 'project', project.items)
  group('关于你', 'me', me)
  return { text: lines.join('\n'), counts, ...base }
}
/** Model-facing text that withdraws previously carried memory. */
export const SIMIN_MEMORY_OFF_TEXT = '长期记忆（这个对话不带记忆）。之前带上的长期记忆条目不再适用：只用LZX在对话里说的内容。'
/** Model-facing text after every carried memory item was forgotten. */
export const SIMIN_MEMORY_EMPTY_TEXT = '长期记忆（0 条）。之前带上的长期记忆条目都已被LZX忘掉，不再遵守。'

/** Owns memory files and memory metadata; writes share the project files' mutation queue. */
export class SiminMemory {
  /**
   * Initialize the memory owner.
   * @param files - project filesystem owner.
   * @param memoryRoot - absolute directory of personal memory.
   */
  constructor(private readonly files: SiminFiles, readonly memoryRoot: string) {
    if (!memoryRoot || resolve(memoryRoot) !== memoryRoot) throw new SiminFileError('invalidRoot')
  }
  private async location(scope: SiminMemoryScope, project: string | undefined, create: boolean): Promise<string | null> {
    if (scope === 'me') {
      if (create) await mkdir(this.memoryRoot, { recursive: true, mode: 0o700 })
      return this.memoryRoot
    }
    if (project === undefined) throw new SiminFileError('invalidData')
    return this.files.projectMetadata(project, create)
  }
  private async load(scope: SiminMemoryScope, project?: string): Promise<SiminMemoryDocument> {
    const dir = await this.location(scope, project, false)
    if (dir === null) return emptyDocument()
    const path = join(dir, scope === 'me' ? 'me.md' : 'memory.md')
    try {
      const [text, info] = await Promise.all([siminRegularText(path), lstat(path)])
      return parseSiminMemory(text, scope, Math.round(info.mtimeMs))
    } catch (error: unknown) { if (siminMissing(error)) return emptyDocument(); throw error }
  }
  private async store(scope: SiminMemoryScope, project: string | undefined, doc: SiminMemoryDocument): Promise<void> {
    const dir = await this.location(scope, project, true)
    if (dir === null) throw new SiminFileError('invalidData')
    await siminWriteAtomic(dir, scope === 'me' ? 'me.md' : 'memory.md', renderSiminMemory(doc))
  }
  private async list(name: 'pending' | 'forgotten'): Promise<SiminMemorySuggestion[]> {
    return parseList(await siminReadJson(join(await this.files.metadataRoot(), `memory-${name}.json`)))
  }
  private async saveList(name: 'pending' | 'forgotten', items: SiminMemorySuggestion[]): Promise<void> {
    await siminWriteAtomic(await this.files.metadataRoot(), `memory-${name}.json`, JSON.stringify({ items }, null, 2))
  }
  /**
   * Session ids that do not carry memory.
   * @returns stored ids, newest last.
   */
  async skippedSessions(): Promise<string[]> {
    const value = await siminReadJson(join(await this.files.metadataRoot(), 'memory-session.json'))
    if (value === undefined) return []
    const data = siminObject(value)
    const skipped: unknown = data.skipped
    if (!Array.isArray(skipped)) throw new SiminFileError('invalidData')
    return skipped.map((item: unknown) => { if (typeof item !== 'string') throw new SiminFileError('invalidData'); return item })
  }
  /**
   * Read one scope's items.
   * @param scope - memory scope.
   * @param project - project name for project memory.
   * @returns items in file order.
   */
  async items(scope: SiminMemoryScope, project?: string): Promise<SiminMemoryItem[]> {
    return siminMemoryItems(await this.load(scope, project), scope, project)
  }
  /**
   * Read every memory list.
   * @returns personal and per-project items, pending suggestions, forgotten items and skipped sessions.
   */
  async state(): Promise<SiminMemoryState> {
    const projects: Record<string, SiminMemoryItem[]> = {}
    for (const project of await this.files.projects()) projects[project.name] = await this.items('project', project.name)
    return {
      me: await this.items('me'), projects, pending: await this.list('pending'),
      forgotten: (await this.list('forgotten')).map(({ reason: _reason, ...item }) => item),
      skippedSessions: await this.skippedSessions(),
    }
  }
  /**
   * Compute the memory carried by one session request.
   * @param workspace - the session's workspace; a project adds its project memory.
   * @returns the rendered context.
   */
  async context(workspace: SiminWorkspace): Promise<SiminMemoryContext> {
    const me = await this.items('me')
    if (workspace.kind === 'home') return renderSiminMemoryContext(me)
    let items: SiminMemoryItem[] = []
    try { items = await this.items('project', workspace.project) } catch (error: unknown) {
      // A removed or renamed project carries personal memory only.
      if (!(error instanceof SiminFileError) && !siminMissing(error)) throw error
    }
    return renderSiminMemoryContext(me, { name: workspace.project, items })
  }
  /**
   * Write one item directly, or return the existing identical item.
   * @param input - scope, project, type, text and source.
   * @param input.scope - memory scope.
   * @param input.project - project name for project memory.
   * @param input.type - memory type of the scope.
   * @param input.text - item text.
   * @param input.source - where the item came from.
   * @returns the stored item.
   */
  remember(input: { scope: unknown; project?: unknown; type: unknown; text: unknown; source?: unknown }): Promise<SiminMemoryItem> {
    return this.files.serialized(async () => {
      const item = this.candidate(input, '对话')
      const stored = await this.write(item)
      this.files.changed('memory')
      return stored
    })
  }
  private candidate(input: Record<string, unknown>, fallbackSource: string): SiminMemoryItem {
    const scope = siminMemoryScope(input.scope)
    const project = scope === 'project' ? siminSegment(input.project) : undefined
    return {
      id: randomUUID(), scope, ...(project === undefined ? {} : { project }), type: siminMemoryType(scope, input.type),
      text: cleanText(input.text), at: Date.now(),
      source: input.source === undefined ? fallbackSource : cleanText(input.source, SOURCE_LIMIT),
    }
  }
  /** Append an item unless an identical one exists; must run inside `serialized`. */
  private async write(item: SiminMemoryItem): Promise<SiminMemoryItem> {
    const doc = await this.load(item.scope, item.project)
    const existing = siminMemoryItems(doc, item.scope, item.project).find(row => sameItem(row, item) || row.id === item.id)
    if (existing !== undefined) return existing
    insertItem(doc, item.scope, item.type, { kind: 'item', id: item.id, text: item.text, source: item.source, at: item.at })
    await this.store(item.scope, item.project, doc)
    return item
  }
  /**
   * Apply one `/aipm/memory` mutation.
   * @param data - request body with `op` and its fields.
   * @returns the affected item, or null when the operation has none.
   */
  apply(data: Record<string, unknown>): Promise<SiminMemoryItem | SiminMemorySuggestion | null> {
    return this.files.serialized(async () => {
      const result = await this.mutate(data)
      this.files.changed('memory')
      return result
    })
  }
  /**
   * Store a suggestion for user confirmation, or return an identical stored or pending item.
   * @param input - suggestion fields; `reason` is optional.
   * @returns the pending suggestion, or the already stored item.
   */
  suggest(input: Record<string, unknown>): Promise<SiminMemorySuggestion> {
    return this.apply({ ...input, op: 'suggest' }) as Promise<SiminMemorySuggestion>
  }
  private async mutate(data: Record<string, unknown>): Promise<SiminMemoryItem | SiminMemorySuggestion | null> {
    switch (data.op) {
      case 'add': return this.write(this.candidate(data, '手动添加'))
      case 'update': {
        const scope = siminMemoryScope(data.scope)
        const project = scope === 'project' ? siminSegment(data.project) : undefined
        const doc = await this.load(scope, project)
        const found = findItem(doc, cleanId(data.id))
        if (found === undefined) throw new SiminFileError('missing', 404)
        const entry = { ...found.entry, ...(data.text === undefined ? {} : { text: cleanText(data.text) }) }
        const type = data.type === undefined ? found.section.type : siminMemoryType(scope, data.type)
        if (type === found.section.type) found.section.entries[found.index] = entry
        else {
          found.section.entries.splice(found.index, 1)
          insertItem(doc, scope, type, entry)
        }
        await this.store(scope, project, doc)
        return {
          id: entry.id, scope, ...(project === undefined ? {} : { project }), type, text: entry.text, source: entry.source, at: entry.at,
        }
      }
      case 'forget': {
        const scope = siminMemoryScope(data.scope)
        const project = scope === 'project' ? siminSegment(data.project) : undefined
        const doc = await this.load(scope, project)
        const found = findItem(doc, cleanId(data.id))
        if (found === undefined) throw new SiminFileError('missing', 404)
        found.section.entries.splice(found.index, 1)
        await this.store(scope, project, doc)
        const item: SiminMemoryItem = { id: found.entry.id, scope, ...(project === undefined ? {} : { project }), type: found.section.type,
          text: found.entry.text, source: found.entry.source, at: found.entry.at }
        const forgotten = (await this.list('forgotten')).filter(row => row.id !== item.id)
        await this.saveList('forgotten', [item, ...forgotten].slice(0, FORGOTTEN_LIMIT))
        return item
      }
      case 'restore': {
        const id = cleanId(data.id)
        const forgotten = await this.list('forgotten')
        const item = forgotten.find(row => row.id === id)
        if (item === undefined) throw new SiminFileError('missing', 404)
        const stored = await this.write(item)
        await this.saveList('forgotten', forgotten.filter(row => row.id !== id))
        return stored
      }
      case 'suggest': {
        const item = this.candidate(data, '对话')
        if (item.scope === 'project' && item.project !== undefined) await this.files.projectMetadata(item.project, false)
        const existing = (await this.items(item.scope, item.project)).find(row => sameItem(row, item))
        if (existing !== undefined) return existing
        const pending = await this.list('pending')
        const duplicate = pending.find(row => sameItem(row, item))
        if (duplicate !== undefined) return duplicate
        const suggestion: SiminMemorySuggestion = { ...item, ...(typeof data.reason === 'string' && data.reason.trim() ? { reason: cleanText(data.reason) } : {}) }
        await this.saveList('pending', [...pending, suggestion].slice(-PENDING_LIMIT))
        return suggestion
      }
      case 'accept': {
        const id = cleanId(data.id)
        const pending = await this.list('pending')
        const suggestion = pending.find(row => row.id === id)
        if (suggestion === undefined) throw new SiminFileError('missing', 404)
        const { reason: _reason, ...item } = suggestion
        const stored = await this.write({ ...item, at: Date.now(), ...(data.text === undefined ? {} : { text: cleanText(data.text) }),
          ...(data.type === undefined ? {} : { type: siminMemoryType(item.scope, data.type) }) })
        await this.saveList('pending', pending.filter(row => row.id !== id))
        return stored
      }
      case 'dismiss': {
        const id = cleanId(data.id)
        const pending = await this.list('pending')
        if (!pending.some(row => row.id === id)) throw new SiminFileError('missing', 404)
        await this.saveList('pending', pending.filter(row => row.id !== id))
        return null
      }
      case 'skipSession': {
        const id = cleanText(data.sessionId, 200)
        if (typeof data.skip !== 'boolean') throw new SiminFileError('invalidData')
        const skipped = (await this.skippedSessions()).filter(row => row !== id)
        if (data.skip) skipped.push(id)
        await siminWriteAtomic(await this.files.metadataRoot(), 'memory-session.json', JSON.stringify({ skipped: skipped.slice(-SKIPPED_LIMIT) }, null, 2))
        return null
      }
      default: throw new SiminFileError('invalidData')
    }
  }
  /**
   * Describe a stored or suggested item for tool results.
   * @param item - memory item.
   * @returns `关于你 · 写作偏好` or `项目「名称」 · 约束`.
   */
  static label(item: { scope: SiminMemoryScope; project?: string; type: string }): string {
    return `${scopeLabel(item)} · ${item.type}`
  }
}

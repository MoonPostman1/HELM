/**
 * Validated HTTP data for the local workbench; documents remain on disk.
 * Fields added after the first Host release (`home`, `kind`, `docs`, `records`,
 * `settings`) decode to empty defaults when the Host omits them, so the shell
 * keeps working against an older Host.
 */
/** Previewable file families listed per project; `document` is Markdown or plain text. */
export type HelmFileKind = 'document' | 'html' | 'image' | 'pdf'
/** One project file's metadata and preview. */
export interface HelmFile { name: string; modifiedAt: number; bytes: number; preview: string; kind: HelmFileKind }
/** Finalization metadata of one document; absent documents were never finalized. */
export interface HelmDocMeta { ver: string | null; final: boolean; dirty: boolean; finalizedAt: number | null }
/** Record collections kept in `projects/<p>/.helm/records.json`. */
export type HelmRecordKind = 'decisions' | 'evidence' | 'reqs' | 'todos'
/** One decision, evidence item, requirement or todo. */
export interface HelmRecord {
  id: string
  text: string
  /** decisions `pending | decided`, todos `open | done`, reqs `idea | planned | done`, evidence `kept`. */
  status: string
  createdAt: number
  source?: string
  due?: string
  options?: string[]
  choice?: string
}
/** All record collections of one project. */
export type HelmRecords = Record<HelmRecordKind, HelmRecord[]>
/** A project directory and its real documents. */
export interface HelmProject {
  name: string
  path: string
  /** Markdown and text file names. */
  documents: string[]
  files: HelmFile[]
  docs: Record<string, HelmDocMeta>
  records: HelmRecords
  stageFiles?: Record<string, string>
}
/** A recoverable file in the workbench trash. */
export interface HelmTrash { id: string; project: string; file: string; deletedAt: number; version: string; markdown: string }
/** A retained save proposal from the existing Agent. */
export interface HelmProposal {
  id: string
  project: string
  file: string
  sessionId: string
  createdAt: number
  waitEndedAt?: number
  before: string | null
  after: string
  version: string | null
  status: string
}
/** Host-persisted workbench settings. */
export interface HelmSettings { readOnly: boolean; memoryOff: boolean; memorySuggest: boolean }
/** Host-authoritative workbench snapshot. */
export interface HelmSnapshot {
  root: string
  /** Workspace path of standalone conversations, or null before the Host provides one. */
  home: string | null
  projects: HelmProject[]
  trash: HelmTrash[]
  proposals: HelmProposal[]
  settings: HelmSettings
  notices?: { job: 'morning' | 'minutes' | 'weekly' | 'radar' | 'changes'; outcome: 'draft' | 'remind' | 'auto'; last: number; failed: boolean }[]
}
/** A document's current content and mutation token. */
export interface HelmDocument { markdown: string; version: string }
/** One search result from the existing session search API. */
export interface HelmConversationHit { sessionId: string; title: string; snippet: string; project: string; path: string }
/** One full-text document match. */
export interface HelmDocumentHit { project: string; file: string }

/** Record kinds in display order. */
export const HELM_RECORD_KINDS: readonly HelmRecordKind[] = ['decisions', 'evidence', 'reqs', 'todos']
/** Settings before the Host reports any. */
export const HELM_DEFAULT_SETTINGS: HelmSettings = { readOnly: false, memoryOff: false, memorySuggest: true }

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('invalidData')
  return value as Record<string, unknown>
}
function text(value: unknown): string { if (typeof value !== 'string') throw new Error('invalidData'); return value }
function number(value: unknown): number { if (typeof value !== 'number') throw new Error('invalidData'); return value }
function array(value: unknown): unknown[] { if (!Array.isArray(value)) throw new Error('invalidData'); return value }
function optionalArray(value: unknown): unknown[] { return value === undefined || value === null ? [] : array(value) }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }

/**
 * Infer a file family from its extension when the Host does not report one.
 * @param name - file name.
 * @returns the previewable file family.
 */
export function helmFileKind(name: string): HelmFileKind {
  if (/\.html?$/iu.test(name)) return 'html'
  if (/\.(png|jpe?g|gif|webp|svg)$/iu.test(name)) return 'image'
  if (/\.pdf$/iu.test(name)) return 'pdf'
  return 'document'
}
function fileKind(value: unknown, name: string): HelmFileKind {
  return value === 'document' || value === 'html' || value === 'image' || value === 'pdf' ? value : helmFileKind(name)
}
/**
 * Decode finalization metadata; malformed entries are dropped.
 * @param value - Host `docs` value.
 * @returns metadata by file name.
 */
export function decodeDocs(value: unknown): Record<string, HelmDocMeta> {
  if (!isRecord(value)) return {}
  const result: Record<string, HelmDocMeta> = {}
  for (const [file, raw] of Object.entries(value)) {
    if (!isRecord(raw)) continue
    result[file] = {
      ver: typeof raw.ver === 'string' ? raw.ver : null,
      final: raw.final === true,
      dirty: raw.dirty === true,
      finalizedAt: typeof raw.finalizedAt === 'number' ? raw.finalizedAt : null,
    }
  }
  return result
}
/**
 * Decode record collections; items without an id or text are dropped.
 * @param value - Host `records` value.
 * @returns every collection, empty when absent.
 */
export function decodeRecords(value: unknown): HelmRecords {
  const source = isRecord(value) ? value : {}
  const decode = (kind: HelmRecordKind): HelmRecord[] => {
    const list = source[kind]
    if (!Array.isArray(list)) return []
    return list.flatMap((raw: unknown) => {
      if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.text !== 'string') return []
      const item: HelmRecord = { id: raw.id, text: raw.text, status: typeof raw.status === 'string' ? raw.status : '', createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0 }
      if (typeof raw.source === 'string') item.source = raw.source
      if (typeof raw.due === 'string') item.due = raw.due
      if (Array.isArray(raw.options)) item.options = raw.options.filter((option: unknown): option is string => typeof option === 'string')
      if (typeof raw.choice === 'string') item.choice = raw.choice
      return [item]
    })
  }
  return { decisions: decode('decisions'), evidence: decode('evidence'), reqs: decode('reqs'), todos: decode('todos') }
}
/**
 * Decode workbench settings with defaults for missing fields.
 * @param value - Host `settings` value.
 * @returns complete settings.
 */
export function decodeSettings(value: unknown): HelmSettings {
  const source = isRecord(value) ? value : {}
  return {
    readOnly: source.readOnly === true,
    memoryOff: source.memoryOff === true,
    memorySuggest: source.memorySuggest !== false,
  }
}
/**
 * Validate one `/aipm/state` response.
 * @param value - decoded JSON.
 * @returns the snapshot; required v1 fields throw `invalidData` when malformed.
 */
export function decodeSnapshot(value: unknown): HelmSnapshot {
  const data = record(value)
  const projects = array(data.projects).map((raw) => {
    const item = record(raw)
    const files = array(item.files).map((rawFile) => {
      const file = record(rawFile)
      const name = text(file.name)
      return {
        name, modifiedAt: number(file.modifiedAt), bytes: number(file.bytes), preview: text(file.preview), kind: fileKind(file.kind, name),
      }
    })
    return {
      name: text(item.name), path: text(item.path), documents: array(item.documents).map(text), files,
      docs: decodeDocs(item.docs), records: decodeRecords(item.records),
      ...(isRecord(item.stageFiles) ? { stageFiles: Object.fromEntries(Object.entries(item.stageFiles).flatMap(([key, name]) =>
        typeof name === 'string' && /^[0-7]$/u.test(key) ? [[key, name]] : [])) } : {}),
    }
  })
  const trash = optionalArray(data.trash).map((raw) => {
    const item = record(raw)
    return { id: text(item.id), project: text(item.project), file: text(item.file),
      deletedAt: number(item.deletedAt), version: text(item.version), markdown: text(item.markdown) }
  })
  const proposals = optionalArray(data.proposals).map((raw) => {
    const item = record(raw)
    return { id: text(item.id), project: text(item.project), file: text(item.file),
      sessionId: text(item.sessionId), createdAt: number(item.createdAt), before: item.before === null ? null : text(item.before),
      ...typeof item.waitEndedAt === 'number' ? { waitEndedAt: item.waitEndedAt } : {},
      after: text(item.after), version: item.version === null ? null : text(item.version), status: text(item.status) }
  })
  const notices: NonNullable<HelmSnapshot['notices']> = []
  for (const raw of optionalArray(data.notices)) {
    if (!isRecord(raw)) continue
    const { job, outcome, last, failed } = raw
    if ((job === 'morning' || job === 'minutes' || job === 'weekly' || job === 'radar' || job === 'changes')
      && (outcome === 'draft' || outcome === 'remind' || outcome === 'auto') && typeof last === 'number') {
      notices.push({ job, outcome, last, failed: failed === true })
    }
  }
  return { ...notices.length ? { notices } : {}, root: text(data.root), home: typeof data.home === 'string' && data.home ? data.home : null, projects, trash, proposals, settings: decodeSettings(data.settings) }
}

/**
 * Request decoded workbench data from the local Host.
 * @param path - local endpoint.
 * @param payload - optional POST JSON.
 * @param signal - request cancellation.
 * @returns decoded JSON; failures retain the Host's error code.
 */
export async function helmRequest(path: string, payload?: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(path, { ...(signal === undefined ? {} : { signal }), ...(payload === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }) })
  const data: unknown = await response.json()
  if (!response.ok) throw new Error(text(record(data).error))
  return data
}
/**
 * Read and validate the current workbench data.
 * @param signal - refresh lifetime.
 * @returns parsed real project, trash and proposal data.
 */
export async function helmSnapshot(signal?: AbortSignal): Promise<HelmSnapshot> {
  return decodeSnapshot(await helmRequest('/aipm/state', undefined, signal))
}
/**
 * Read and validate a document and its content token.
 * @param project - real directory name.
 * @param file - filename.
 * @param signal - request lifetime.
 * @returns current document and content token.
 */
export async function helmDocument(project: string, file: string, signal?: AbortSignal): Promise<HelmDocument> {
  const data = record(await helmRequest(`/aipm/file?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`, undefined, signal))
  return { markdown: text(data.markdown), version: text(data.version) }
}
/**
 * Persist changed workbench settings.
 * @param patch - changed fields.
 * @returns the Host's complete settings after the write.
 */
export async function helmSaveSettings(patch: Partial<HelmSettings>): Promise<HelmSettings> {
  const data = await helmRequest('/aipm/settings', patch)
  return decodeSettings(isRecord(data) && isRecord(data.settings) ? data.settings : data)
}
/**
 * Add, update or remove one project record.
 * @param op - record operation.
 * @param project - project directory name.
 * @param kind - record collection.
 * @param item - item fields; updates and removals carry `id`.
 */
export async function helmRecord(op: 'add' | 'update' | 'remove', project: string, kind: HelmRecordKind, item: Partial<HelmRecord>): Promise<void> {
  await helmRequest('/aipm/records', { op, project, kind, item })
}
/**
 * Search document bodies across projects.
 * @param query - search phrase.
 * @param signal - request lifetime.
 * @returns matching project and file pairs.
 */
export async function helmSearchDocuments(query: string, signal?: AbortSignal): Promise<HelmDocumentHit[]> {
  const data = await helmRequest(`/aipm/search?query=${encodeURIComponent(query)}`, undefined, signal)
  if (!isRecord(data) || !Array.isArray(data.items)) return []
  return data.items.flatMap((item: unknown) => isRecord(item) && typeof item.project === 'string' && typeof item.file === 'string' ? [{ project: item.project, file: item.file }] : [])
}
/**
 * Address of a project file's raw bytes for sandboxed preview.
 * @param project - project directory name.
 * @param file - file name.
 * @returns same-origin URL.
 */
export function helmRawUrl(project: string, file: string): string {
  return `/aipm/raw?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`
}
const changeListeners = new Set<(scope: string | undefined) => void>()
let changeSource: EventSource | null = null
function changeScope(event: Event): string | undefined {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string') return undefined
  let data: unknown
  // A malformed payload reads as "anything may have changed".
  try { data = JSON.parse(event.data) } catch (error: unknown) { void error; return undefined }
  return isRecord(data) && typeof data.scope === 'string' ? data.scope : undefined
}
function dispatchChange(event: Event): void {
  const scope = changeScope(event)
  for (const listener of [...changeListeners]) listener(scope)
}
/**
 * Subscribe to Host change notifications; all subscribers share one `/aipm/events` connection.
 * @param onChange - called for every `change` event with its `scope`, or undefined when the event names none.
 * @returns the unsubscribe function, or null when the browser has no EventSource.
 */
export function helmSubscribe(onChange: (scope: string | undefined) => void): (() => void) | null {
  if (typeof EventSource !== 'function') return null
  changeListeners.add(onChange)
  if (changeSource === null) {
    changeSource = new EventSource('/aipm/events')
    changeSource.addEventListener('change', dispatchChange)
  }
  return () => {
    changeListeners.delete(onChange)
    if (changeListeners.size > 0 || changeSource === null) return
    changeSource.removeEventListener('change', dispatchChange)
    changeSource.close()
    changeSource = null
  }
}
/** One retained finalized version of a document. */
export interface HelmDocVersion { ver: string; finalizedAt: number }
/**
 * Resolve a retained proposal.
 * @param payload - proposal id, decision and, for partial acceptance, the merged document.
 */
export async function helmDecide(payload: { id: string; allow: boolean; merged?: string }): Promise<void> {
  await helmRequest('/aipm/decide', { ...payload })
}
/**
 * Finalize a document's current content.
 * @param project - project directory name.
 * @param file - document name.
 * @param version - content token the user saw.
 * @param selection - explicitly selected decisions to preserve for this version.
 * @returns the finalized version label.
 */
export async function helmFinalize(project: string, file: string, version: string, selection?: readonly HelmRecord[]): Promise<string> {
  return text(record(await helmRequest('/aipm/finalize', { project, file, version, selection })).ver)
}
/**
 * List a document's retained finalized versions.
 * @param project - project directory name.
 * @param file - document name.
 * @param signal - request lifetime.
 * @returns versions newest first; malformed rows are dropped.
 */
export async function helmVersions(project: string, file: string, signal?: AbortSignal): Promise<HelmDocVersion[]> {
  const data = record(await helmRequest(`/aipm/versions?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`, undefined, signal))
  return optionalArray(data.versions).flatMap((raw: unknown) => isRecord(raw) && typeof raw.ver === 'string' && typeof raw.finalizedAt === 'number' ? [{ ver: raw.ver, finalizedAt: raw.finalizedAt }] : [])
}
/**
 * Read one retained finalized version.
 * @param project - project directory name.
 * @param file - document name.
 * @param ver - version label.
 * @returns the retained text.
 */
export async function helmVersion(project: string, file: string, ver: string): Promise<string> {
  return text(record(await helmRequest(`/aipm/version?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}&ver=${encodeURIComponent(ver)}`)).markdown)
}
/**
 * Save the user's own edit of a document.
 * @param project - project directory name.
 * @param file - document name.
 * @param markdown - edited text.
 * @param version - Content token the edit started from, or null for a create-only save.
 */
export async function helmSaveDocument(project: string, file: string, markdown: string, version: string | null): Promise<void> {
  await helmRequest('/aipm/mutate', { op: 'save', project, file, markdown, version })
}

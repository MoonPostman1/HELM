/** Local project documents, versioned mutations, and recoverable trash for LZX. */
import { mkdir, readdir, lstat, writeFile, rename, unlink, link } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import {
  HelmFileError, helmExists, helmMissing, helmObject, helmPrivateDirectory, helmReadJson,
  helmRegularBytes, helmRegularText, helmWriteAtomic,
} from './helm-fs.ts'

export { HelmFileError } from './helm-fs.ts'

/** Listed project file types; `document` is the editable Markdown or text kind. */
export type HelmFileKind = 'document' | 'html' | 'image' | 'pdf'
/** Change classes published to `/aipm/events` subscribers. */
export type HelmChangeScope = 'projects' | 'proposals' | 'memory' | 'records' | 'settings'
/** A project file's disk metadata and, for documents, a short content preview. */
export interface HelmFile { name: string; kind: HelmFileKind; modifiedAt: number; bytes: number; preview: string }
/** One real project directory; `documents` lists only the editable files. */
export interface HelmProject { name: string; path: string; documents: string[]; files: HelmFile[] }
/** Deleted file metadata retained beside its content. */
export interface HelmTrash { id: string; project: string; file: string; deletedAt: number; version: string; markdown: string }
/** Current UTF-8 content with its optimistic mutation token. */
export interface HelmDocument { markdown: string; version: string }
/** Bytes of a viewable non-document project file. */
export interface HelmRawFile { kind: Exclude<HelmFileKind, 'document'>; extension: string; bytes: Buffer }

/** Largest html, image, or pdf file served by `/aipm/raw`. */
export const HELM_RAW_LIMIT = 25 * 1024 * 1024
/** Per-project metadata directory name inside each project. */
export const HELM_METADATA = '.helm'

/**
 * Validate one visible project or document name.
 * @param value - one path component.
 * @returns the trimmed, validated name.
 */
export function helmSegment(value: unknown): string {
  if (typeof value !== 'string') throw new HelmFileError('invalidName')
  const name = value.trim()
  if (!name || name.length > 120 || name.startsWith('.') || /[\\/\x00-\x1f:]/u.test(name)) throw new HelmFileError('invalidName')
  return name
}
/**
 * Identify the supported document extensions.
 * @param name - filename.
 * @returns whether the workbench displays this text file.
 */
export function helmIsDocument(name: string): boolean { return /\.(md|txt)$/iu.test(name) }
/**
 * Identify agent instruction files that stay in the folder but out of project listings.
 * @param name - filename.
 * @returns whether the file is `AGENTS.md` or `CLAUDE.md`, in any letter case.
 */
export function helmIsAgentInstructions(name: string): boolean { return /^(agents|claude)\.md$/iu.test(name) }
/**
 * Classify a listed project file by extension.
 * @param name - filename.
 * @returns its kind, or null for files the workbench does not list.
 */
export function helmFileKind(name: string): HelmFileKind | null {
  if (helmIsDocument(name)) return 'document'
  if (/\.html?$/iu.test(name)) return 'html'
  if (/\.(png|jpe?g|gif|webp|svg)$/iu.test(name)) return 'image'
  if (/\.pdf$/iu.test(name)) return 'pdf'
  return null
}
/**
 * Hash the current UTF-8 document content.
 * @param text - current text.
 * @returns a content token.
 */
export function helmVersion(text: string): string { return createHash('sha256').update(text).digest('hex') }
/**
 * Paper-card preview of a document: the body after YAML front matter and a leading level-1 heading, which repeats the file
 * title, with link targets, table rules, horizontal rules and Markdown markers removed and whitespace collapsed.
 * @param text - document text.
 * @returns at most 320 characters of plain body text.
 */
export function helmPreview(text: string): string {
  const body = text.slice(0, 4_000).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').replace(/^\s*#\s[^\n]*\n?/u, '')
  return body.replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1').replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/gmu, ' ')
    .replace(/[*`]/gu, '').replace(/[#>|]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 320)
}
/**
 * Validate a document file name.
 * @param value - candidate name.
 * @returns a Markdown or text file name.
 */
export function helmDocumentName(value: unknown): string {
  const name = helmSegment(value)
  if (!helmIsDocument(name)) throw new HelmFileError('invalidFile')
  return name
}
function trashRecord(value: unknown): Omit<HelmTrash, 'markdown'> {
  const data = helmObject(value)
  if (typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/u.test(data.id)
    || typeof data.deletedAt !== 'number' || typeof data.version !== 'string') throw new HelmFileError('invalidData')
  return { id: data.id, project: helmSegment(data.project), file: helmDocumentName(data.file),
    deletedAt: data.deletedAt, version: data.version }
}
async function realDirectory(path: string): Promise<boolean> {
  try {
    const info = await lstat(path)
    if (info.isSymbolicLink() || !info.isDirectory()) throw new HelmFileError('invalidData')
    return true
  } catch (error: unknown) { if (helmMissing(error)) return false; throw error }
}
/** Move a renamed document's finalization entry and version history; absent metadata is left absent. */
async function moveDocumentMetadata(projectPath: string, from: string, to: string): Promise<void> {
  const metadata = join(projectPath, HELM_METADATA)
  if (!await realDirectory(metadata)) return
  const bindings = await helmReadJson(join(metadata, 'stage-files.json'))
  if (bindings !== undefined) {
    const rows = helmObject(bindings)
    if (Object.values(rows).includes(from)) {
      for (const [key, value] of Object.entries(rows)) if (value === from) rows[key] = to
      await helmWriteAtomic(metadata, 'stage-files.json', JSON.stringify(rows))
    }
  }
  const docs = await helmReadJson(join(metadata, 'docs.json'))
  if (docs !== undefined) {
    const entries = helmObject(docs)
    if (from in entries) {
      const { [from]: moved, ...rest } = entries
      await helmWriteAtomic(metadata, 'docs.json', JSON.stringify({ ...rest, [to]: moved }))
    }
  }
  const versions = join(metadata, 'versions')
  if (!await realDirectory(versions) || !await realDirectory(join(versions, from))) return
  // A trashed document may have left history under the new name; keep it under a name no document can take.
  if (await realDirectory(join(versions, to))) await rename(join(versions, to), join(versions, `${to}.replaced-${String(Date.now())}`))
  await rename(join(versions, from), join(versions, to))
}

/** Disk owner. Serializes its mutations; external edits are checked against content tokens. */
export class HelmFiles {
  private tail: Promise<void> = Promise.resolve()
  private readonly listeners = new Set<(scope: HelmChangeScope) => void>()
  /**
   * Initialize the filesystem owner.
   * @param root - absolute project root; existing project directories stay in place.
   */
  constructor(readonly root: string) { if (!root || resolve(root) !== root) throw new HelmFileError('invalidRoot') }
  private async directory(project: string): Promise<string> {
    const path = join(this.root, helmSegment(project))
    const info = await lstat(path)
    if (!info.isDirectory() || info.isSymbolicLink()) throw new HelmFileError('invalidProject')
    return path
  }
  private async internal(...folders: string[]): Promise<string> {
    await mkdir(this.root, { recursive: true })
    return helmPrivateDirectory(this.root, HELM_METADATA, ...folders)
  }
  /**
   * Run one mutation after every previously queued mutation settles.
   * @param action - mutation; it must not call `serialized` itself.
   * @returns the mutation's result.
   */
  serialized<T>(action: () => Promise<T>): Promise<T> {
    const next = this.tail.then(action)
    this.tail = next.then(() => {}, () => {})
    return next
  }
  /**
   * Subscribe to host-made changes; filesystem watching is a separate owner.
   * @param listener - receives the changed scope after the mutation commits.
   * @returns the disposer.
   */
  subscribe(listener: (scope: HelmChangeScope) => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  /**
   * Publish a committed change to subscribers; a throwing listener is logged and skipped.
   * @param scope - changed scope.
   */
  changed(scope: HelmChangeScope): void {
    for (const listener of [...this.listeners]) {
      try { listener(scope) } catch (error: unknown) { console.warn('LZX change listener:', error) }
    }
  }
  /**
   * List actual project directories and their viewable files.
   * @returns real project rows and previews; hidden metadata, links and agent instruction files are excluded.
   */
  async projects(): Promise<HelmProject[]> {
    await mkdir(this.root, { recursive: true })
    const entries = await readdir(this.root, { withFileTypes: true })
    return Promise.all(entries.filter(item => item.isDirectory() && !item.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh')).map(async (item) => {
        const path = await this.directory(item.name)
        const names = (await readdir(path, { withFileTypes: true }))
          .filter(file => file.isFile() && !file.name.startsWith('.') && !helmIsAgentInstructions(file.name) && helmFileKind(file.name) !== null)
          .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
        const files = await Promise.all(names.map(async (file): Promise<HelmFile> => {
          const target = join(path, file.name)
          const info = await lstat(target)
          const kind = helmFileKind(file.name) ?? 'document'
          let preview = ''
          if (kind === 'document' && info.size <= 2_000_000) preview = helmPreview(await helmRegularText(target))
          return { name: file.name, kind, bytes: info.size, modifiedAt: info.mtimeMs, preview }
        }))
        return { name: item.name, path, documents: files.filter(file => file.kind === 'document').map(file => file.name), files }
      }))
  }
  /**
   * Create an empty project directory without replacing an existing one.
   * @param name - desired directory name.
   * @returns a new, empty project; duplicates refuse.
   */
  async create(name: unknown): Promise<HelmProject> {
    const project = helmSegment(name)
    await mkdir(this.root, { recursive: true })
    const path = join(this.root, project)
    try { await mkdir(path) } catch (error: unknown) { if (helmExists(error)) throw new HelmFileError('duplicate', 409); throw error }
    this.changed('projects')
    return { name: project, path, documents: [], files: [] }
  }
  /**
   * Read a regular document and its content version.
   * @param project - directory name.
   * @param file - document name.
   * @returns guarded regular-file content.
   */
  async read(project: string, file: string): Promise<HelmDocument> {
    const markdown = await helmRegularText(join(await this.directory(project), helmDocumentName(file)))
    return { markdown, version: helmVersion(markdown) }
  }
  /**
   * Read a listed html, image, or pdf file without following links.
   * @param project - directory name.
   * @param file - file name.
   * @returns its bytes and kind; documents and unlisted types refuse with `invalidFile`.
   */
  async raw(project: string, file: string): Promise<HelmRawFile> {
    const name = helmSegment(file)
    const kind = helmFileKind(name)
    if (kind === null || kind === 'document') throw new HelmFileError('invalidFile')
    const bytes = await helmRegularBytes(join(await this.directory(project), name), HELM_RAW_LIMIT)
    return { kind, extension: name.slice(name.lastIndexOf('.') + 1).toLowerCase(), bytes }
  }
  /**
   * Read a document when it exists.
   * @param project - directory name.
   * @param file - document name.
   * @returns content, or null only for absence.
   */
  async optional(project: string, file: string): Promise<HelmDocument | null> {
    try { return await this.read(project, file) } catch (error: unknown) { if (helmMissing(error)) return null; throw error }
  }
  private async checked(project: string, file: string, version: unknown): Promise<HelmDocument | null> {
    const current = await this.optional(project, file)
    if ((current?.version ?? null) !== version) throw new HelmFileError('conflict', 409)
    return current
  }
  /**
   * Save content only while the observed version still matches.
   * @param project - directory name.
   * @param file - target.
   * @param markdown - proposed text.
   * @param version - observed token, null for creation.
   * @returns saved content token.
   */
  save(project: string, file: string, markdown: string, version: unknown): Promise<HelmDocument> {
    return this.serialized(async () => {
      if (Buffer.byteLength(markdown) > 2_000_000) throw new HelmFileError('unsupportedFile')
      const current = await this.checked(project, file, version)
      const path = join(await this.directory(project), helmDocumentName(file))
      const temporary = join(await this.directory(project), `.helm-${randomUUID()}.tmp`)
      await writeFile(temporary, markdown, { flag: 'wx', mode: 0o600 })
      try {
        await this.checked(project, file, version)
        if (current === null) {
          try { await link(temporary, path) } catch (error: unknown) { if (helmExists(error)) throw new HelmFileError('conflict', 409); throw error }
        } else { await rename(temporary, path) }
      } finally {
        try { await unlink(temporary) } catch (error: unknown) { if (!helmMissing(error)) throw error }
      }
      this.changed('projects')
      return { markdown, version: helmVersion(markdown) }
    })
  }
  /**
   * Rename a document without replacing an existing destination; its finalization entry and versions move with it.
   * @param project - directory.
   * @param file - current file.
   * @param next - new name.
   * @param version - observed content token.
   */
  rename(project: string, file: string, next: string, version: unknown): Promise<void> {
    return this.serialized(async () => {
      await this.checked(project, file, version)
      const path = await this.directory(project)
      const from = helmDocumentName(file)
      const to = helmDocumentName(next)
      if (from === to) return
      try { await link(join(path, from), join(path, to)) } catch (error: unknown) { if (helmExists(error)) throw new HelmFileError('duplicate', 409); throw error }
      await unlink(join(path, from))
      try { await moveDocumentMetadata(path, from, to) } finally { this.changed('projects') }
    })
  }
  /**
   * Retain a document in recoverable trash; its finalization metadata and versions stay in the project.
   * @param project - directory.
   * @param file - document.
   * @param version - observed content token.
   * @returns trash identity.
   */
  trash(project: string, file: string, version: unknown): Promise<string> {
    return this.serialized(async () => {
      const current = await this.checked(project, file, version)
      if (current === null) throw new HelmFileError('missing', 404)
      const id = randomUUID()
      const dir = await this.internal('trash')
      const meta = { id, project: helmSegment(project), file: helmDocumentName(file), deletedAt: Date.now(), version: current.version }
      await writeFile(join(dir, `${id}.json`), JSON.stringify(meta), { flag: 'wx', mode: 0o600 })
      try { await rename(join(await this.directory(project), meta.file), join(dir, `${id}.txt`)) }
      catch (error: unknown) { await unlink(join(dir, `${id}.json`)); throw error }
      this.changed('projects')
      return id
    })
  }
  /**
   * List recoverable documents with their retained contents.
   * @returns deleted documents with their actual retained content.
   */
  async trashList(): Promise<HelmTrash[]> {
    const dir = await this.internal('trash')
    const rows: HelmTrash[] = []
    for (const file of await readdir(dir)) {
      if (!/^[a-f0-9-]{36}\.json$/u.test(file)) continue
      const meta = trashRecord(JSON.parse(await helmRegularText(join(dir, file))))
      try {
        const markdown = await helmRegularText(join(dir, `${meta.id}.txt`))
        rows.push({ ...meta, markdown, version: helmVersion(markdown) })
      } catch (error: unknown) { if (!helmMissing(error)) throw error }
    }
    return rows.sort((a, b) => b.deletedAt - a.deletedAt)
  }
  /**
   * Restore a trashed document or permanently remove it after confirmation.
   * @param id - trash identity.
   * @param version - retained content token.
   * @param purge - true only after explicit permanent deletion confirmation.
   */
  restore(id: string, version: unknown, purge = false): Promise<void> {
    return this.serialized(async () => {
      if (!/^[a-f0-9-]{36}$/u.test(id)) throw new HelmFileError('invalidData')
      const dir = await this.internal('trash')
      const meta = trashRecord(JSON.parse(await helmRegularText(join(dir, `${id}.json`))))
      const source = join(dir, `${id}.txt`)
      if (helmVersion(await helmRegularText(source)) !== version) throw new HelmFileError('conflict', 409)
      if (!purge) {
        const target = join(await this.directory(meta.project), meta.file)
        try { await link(source, target) } catch (error: unknown) { if (helmExists(error)) throw new HelmFileError('duplicate', 409); throw error }
      }
      await unlink(source)
      await unlink(join(dir, `${id}.json`))
      this.changed('projects')
    })
  }
  /**
   * Locate a private root-level metadata directory, creating it on demand.
   * @param folder - internal owner directory; `home` is the standalone-chat workspace.
   * @returns its private disk path.
   */
  metadata(folder: 'proposals' | 'home'): Promise<string> { return this.internal(folder) }
  /**
   * Locate the private root metadata directory that holds settings.
   * @returns `<root>/.helm`, created on demand.
   */
  metadataRoot(): Promise<string> { return this.internal() }
  /**
   * Locate a project's private metadata directory.
   * @param project - existing project directory name.
   * @param create - create missing components; when false, absence returns null.
   * @param folders - validated nested components.
   * @returns the directory path, or null when absent and not created.
   */
  async projectMetadata(project: string, create: boolean, ...folders: string[]): Promise<string | null> {
    const path = await this.directory(project)
    if (create) return helmPrivateDirectory(path, HELM_METADATA, ...folders)
    let current = path
    for (const folder of [HELM_METADATA, ...folders]) {
      current = join(current, folder)
      if (!await realDirectory(current)) return null
    }
    return current
  }
}

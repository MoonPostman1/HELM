/** Per-project document finalization: `projects/<p>/.simin/docs.json` plus retained finalized versions. */
import { readdir, lstat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SiminFileError, siminExists, siminObject, siminReadJson, siminRegularText, siminWriteAtomic } from './simin-fs.ts'
import { siminDocumentName, type SiminFiles } from './simin-files.ts'

/** Persisted finalization entry for one document. */
export interface SiminDocMeta { ver: string; finalHash: string; finalizedAt: number }
/** Document finalization state reported by `/aipm/state`. */
export interface SiminDocState { ver: string | null; final: boolean; dirty: boolean; finalizedAt: number | null }
/** One retained finalized version. */
export interface SiminDocVersion { ver: string; finalizedAt: number }

const VERSION = /^v(\d{1,4})\.(\d{1,4})$/u

/**
 * Compute the next finalized version label.
 * @param ver - current label, or null before the first finalization.
 * @returns `v0.1` first, then the minor number plus one.
 */
export function siminNextVersion(ver: string | null): string {
  if (ver === null) return 'v0.1'
  const match = VERSION.exec(ver)
  if (match === null) throw new SiminFileError('invalidData')
  return `v${match[1] ?? '0'}.${String(Number(match[2]) + 1)}`
}
function parseDocs(value: unknown): Record<string, SiminDocMeta> {
  if (value === undefined) return {}
  const rows: Record<string, SiminDocMeta> = {}
  for (const [file, entry] of Object.entries(siminObject(value))) {
    const data = siminObject(entry)
    if (typeof data.ver !== 'string' || !VERSION.test(data.ver) || typeof data.finalHash !== 'string'
      || typeof data.finalizedAt !== 'number') throw new SiminFileError('invalidData')
    rows[siminDocumentName(file)] = { ver: data.ver, finalHash: data.finalHash, finalizedAt: data.finalizedAt }
  }
  return rows
}
function compareVersions(a: string, b: string): number {
  const [, aMajor = '0', aMinor = '0'] = VERSION.exec(a) ?? []
  const [, bMajor = '0', bMinor = '0'] = VERSION.exec(b) ?? []
  return Number(bMajor) - Number(aMajor) || Number(bMinor) - Number(aMinor)
}

/** Owns document finalization metadata; writes share the project files' mutation queue. */
export class SiminDocs {
  private readonly cache = new Map<string, Record<string, SiminDocMeta>>()
  /**
   * Initialize the finalization owner.
   * @param files - project filesystem owner.
   */
  constructor(private readonly files: SiminFiles) {
    files.subscribe((scope) => {
      if (scope !== 'projects') return
      for (const project of this.cache.keys()) {
        this.entries(project).catch((error: unknown) => {
          this.cache.delete(project)
          void error /* the project or its metadata is gone; the next summary reloads it */
        })
      }
    })
  }
  private async entries(project: string): Promise<Record<string, SiminDocMeta>> {
    const dir = await this.files.projectMetadata(project, false)
    const rows = dir === null ? {} : parseDocs(await siminReadJson(join(dir, 'docs.json')))
    this.cache.set(project, rows)
    return rows
  }
  /**
   * Report finalization state for documents that have metadata and still exist.
   * @param project - project directory name.
   * @returns per-file state; `dirty` means the current content differs from the finalized content.
   */
  async summary(project: string): Promise<Record<string, SiminDocState>> {
    const rows: Record<string, SiminDocState> = {}
    for (const [file, meta] of Object.entries(await this.entries(project))) {
      const current = await this.files.optional(project, file)
      if (current === null) continue
      rows[file] = { ver: meta.ver, final: true, dirty: current.version !== meta.finalHash, finalizedAt: meta.finalizedAt }
    }
    return rows
  }
  /**
   * Last loaded finalized documents for synchronous prompt assembly.
   * @param project - project directory name.
   * @returns file and version pairs; empty until `summary` or `finalize` has loaded the project.
   */
  finalized(project: string): { file: string; ver: string }[] {
    return Object.entries(this.cache.get(project) ?? {}).map(([file, meta]) => ({ file, ver: meta.ver }))
      .sort((a, b) => a.file.localeCompare(b.file, 'zh'))
  }
  /**
   * Retain the current content as the next finalized version.
   * @param project - project directory name.
   * @param file - document name.
   * @param version - content token the user finalized.
   * @returns the new version label, or the current one when the content is already finalized.
   */
  finalize(project: string, file: string, version: unknown): Promise<{ ver: string }> {
    return this.files.serialized(async () => {
      const name = siminDocumentName(file)
      const current = await this.files.read(project, name)
      if (current.version !== version) throw new SiminFileError('conflict', 409)
      const docs = await this.entries(project)
      const previous = docs[name]
      if (previous !== undefined && previous.finalHash === current.version) return { ver: previous.ver }
      const ver = siminNextVersion(previous?.ver ?? null)
      const versions = await this.files.projectMetadata(project, true, 'versions', name)
      const metadata = await this.files.projectMetadata(project, false)
      if (versions === null || metadata === null) throw new SiminFileError('invalidData')
      try { await writeFile(join(versions, `${ver}.md`), current.markdown, { flag: 'wx', mode: 0o600 }) }
      catch (error: unknown) { if (siminExists(error)) throw new SiminFileError('conflict', 409); throw error }
      const next = { ...docs, [name]: { ver, finalHash: current.version, finalizedAt: Date.now() } }
      await siminWriteAtomic(metadata, 'docs.json', JSON.stringify(next, null, 2))
      this.cache.set(project, next)
      this.files.changed('projects')
      return { ver }
    })
  }
  /**
   * List retained finalized versions, newest first.
   * @param project - project directory name.
   * @param file - document name.
   * @returns versions with their finalization time.
   */
  async versions(project: string, file: string): Promise<SiminDocVersion[]> {
    const dir = await this.files.projectMetadata(project, false, 'versions', siminDocumentName(file))
    if (dir === null) return []
    const rows: SiminDocVersion[] = []
    for (const entry of await readdir(dir)) {
      const match = /^(v\d{1,4}\.\d{1,4})\.md$/u.exec(entry)
      if (match?.[1] === undefined) continue
      const info = await lstat(join(dir, entry))
      if (info.isFile()) rows.push({ ver: match[1], finalizedAt: Math.round(info.mtimeMs) })
    }
    return rows.sort((a, b) => compareVersions(a.ver, b.ver))
  }
  /**
   * Read one retained finalized version.
   * @param project - project directory name.
   * @param file - document name.
   * @param ver - version label.
   * @returns the retained text.
   */
  async version(project: string, file: string, ver: string): Promise<string> {
    if (!VERSION.test(ver)) throw new SiminFileError('invalidData')
    const dir = await this.files.projectMetadata(project, false, 'versions', siminDocumentName(file))
    if (dir === null) throw new SiminFileError('missing', 404)
    return siminRegularText(join(dir, `${ver}.md`))
  }
}

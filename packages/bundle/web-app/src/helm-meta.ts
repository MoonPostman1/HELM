/** Per-project document finalization: `projects/<p>/.helm/docs.json` plus retained finalized versions. */
import { readdir, lstat, writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { HelmFileError, helmExists, helmObject, helmReadJson, helmRegularText, helmWriteAtomic } from './helm-fs.ts'
import { confirmedScope } from './helm-delivery.ts'
import { HelmProjectRecords } from './helm-records.ts'
import { helmDocumentName, type HelmFiles } from './helm-files.ts'

/** Persisted finalization entry for one document. */
export interface HelmDocMeta { ver: string; finalHash: string; finalizedAt: number }
/** Document finalization state reported by `/aipm/state`. */
export interface HelmDocState { ver: string | null; final: boolean; dirty: boolean; finalizedAt: number | null }
/** One retained finalized version. */
export interface HelmDocVersion { ver: string; finalizedAt: number }

const VERSION = /^v(\d{1,4})\.(\d{1,4})$/u

/**
 * Compute the next finalized version label.
 * @param ver - current label, or null before the first finalization.
 * @returns `v0.1` first, then the minor number plus one.
 */
export function helmNextVersion(ver: string | null): string {
  if (ver === null) return 'v0.1'
  const match = VERSION.exec(ver)
  if (match === null) throw new HelmFileError('invalidData')
  return `v${match[1] ?? '0'}.${String(Number(match[2]) + 1)}`
}
function parseDocs(value: unknown): Record<string, HelmDocMeta> {
  if (value === undefined) return {}
  const rows: Record<string, HelmDocMeta> = {}
  for (const [file, entry] of Object.entries(helmObject(value))) {
    const data = helmObject(entry)
    if (typeof data.ver !== 'string' || !VERSION.test(data.ver) || typeof data.finalHash !== 'string'
      || typeof data.finalizedAt !== 'number') throw new HelmFileError('invalidData')
    rows[helmDocumentName(file)] = { ver: data.ver, finalHash: data.finalHash, finalizedAt: data.finalizedAt }
  }
  return rows
}
function compareVersions(a: string, b: string): number {
  const [, aMajor = '0', aMinor = '0'] = VERSION.exec(a) ?? []
  const [, bMajor = '0', bMinor = '0'] = VERSION.exec(b) ?? []
  return Number(bMajor) - Number(aMajor) || Number(bMinor) - Number(aMinor)
}

/** Owns document finalization metadata; writes share the project files' mutation queue. */
export class HelmDocs {
  private readonly cache = new Map<string, Record<string, HelmDocMeta>>()
  /**
   * Initialize the finalization owner.
   * @param files - project filesystem owner.
   */
  constructor(private readonly files: HelmFiles) {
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
  private async entries(project: string): Promise<Record<string, HelmDocMeta>> {
    const dir = await this.files.projectMetadata(project, false)
    const rows = dir === null ? {} : parseDocs(await helmReadJson(join(dir, 'docs.json')))
    this.cache.set(project, rows)
    return rows
  }
  /**
   * Report finalization state for documents that have metadata and still exist.
   * @param project - project directory name.
   * @returns per-file state; `dirty` means the current content differs from the finalized content.
   */
  async summary(project: string): Promise<Record<string, HelmDocState>> {
    const rows: Record<string, HelmDocState> = {}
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
   * @param selection - decisions explicitly included in this release.
   * @returns the new version label, or the current one when the content is already finalized.
   */
  finalize(project: string, file: string, version: unknown, selection?: unknown): Promise<{ ver: string }> {
    return this.files.serialized(async () => {
      const name = helmDocumentName(file)
      const current = await this.files.read(project, name)
      if (current.version !== version) throw new HelmFileError('conflict', 409)
      const docs = await this.entries(project)
      const previous = docs[name]
      if (previous !== undefined && previous.finalHash === current.version) return { ver: previous.ver }
      const ver = helmNextVersion(previous?.ver ?? null)
      const versions = await this.files.projectMetadata(project, true, 'versions', name)
      const metadata = await this.files.projectMetadata(project, false)
      if (versions === null || metadata === null) throw new HelmFileError('invalidData')
      const scope = await confirmedScope(new HelmProjectRecords(this.files), project, selection)
      try { await writeFile(join(versions, `${ver}.md`), current.markdown, { flag: 'wx', mode: 0o600 }) }
      catch (error: unknown) { if (helmExists(error)) throw new HelmFileError('conflict', 409); throw error }
      const next = { ...docs, [name]: { ver, finalHash: current.version, finalizedAt: Date.now() } }
      try {
        await helmWriteAtomic(versions, ver + '.scope.json', scope)
        await helmWriteAtomic(metadata, 'docs.json', JSON.stringify(next, null, 2))
      } catch (error: unknown) {
        await unlink(join(versions, ver + '.md'))
        throw error
      }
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
  async versions(project: string, file: string): Promise<HelmDocVersion[]> {
    const dir = await this.files.projectMetadata(project, false, 'versions', helmDocumentName(file))
    if (dir === null) return []
    const rows: HelmDocVersion[] = []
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
    if (!VERSION.test(ver)) throw new HelmFileError('invalidData')
    const dir = await this.files.projectMetadata(project, false, 'versions', helmDocumentName(file))
    if (dir === null) throw new HelmFileError('missing', 404)
    return helmRegularText(join(dir, `${ver}.md`))
  }
}

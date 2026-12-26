/** Per-document release evidence. Only the file mutation queue may publish changes. */
import { join } from 'node:path'
import { helmDocumentName, helmVersion, type HelmFiles } from './helm-files.ts'
import { HelmFileError, helmObject, helmReadJson, helmWriteAtomic } from './helm-fs.ts'
import type { HelmDocs } from './helm-meta.ts'
import type { HelmProjectRecords } from './helm-records.ts'
import type { HelmSettings } from './helm-settings.ts'
import type { HelmProposals } from './helm-proposals.ts'

const fail = (): never => { throw new HelmFileError('invalidData') }
const conflict = (): never => { throw new HelmFileError('conflict', 409) }
function string(value: unknown, limit = 20_000): string {
  return typeof value === 'string' && value.length <= limit ? value : fail()
}
function array(value: unknown): unknown[] {
  return Array.isArray(value) && value.length <= 3000 ? value : fail()
}
function encode(value: unknown): string {
  const json = JSON.stringify(value)
  if (Buffer.byteLength(json) > 1_900_000) throw new HelmFileError('unsupportedFile', 413)
  return json
}

function decision(value: unknown) {
  const d = helmObject(value)
  const options = d.options === undefined ? [] : array(d.options).map(item => string(item, 2000))
  if (options.length > 20) fail()
  return { id: string(d.id, 64), text: string(d.text), choice: string(d.choice ?? ''), source: string(d.source ?? ''),
    ...(options.length ? { options } : {}) }
}
function decisions(value: unknown) {
  const items = array(value).map(decision)
  if (new Set(items.map(row => row.id)).size !== items.length) fail()
  return items
}

/**
 * Compare the complete selection with the current records before retaining the wording shown to the user.
 * @param records - project records owner.
 * @param project - selected project.
 * @param value - checked decisions from the finalization dialog.
 * @returns frozen decision text, including source and chosen option.
 */
export async function confirmedScope(records: HelmProjectRecords, project: string, value: unknown): Promise<string> {
  const items = decisions(value ?? [])
  if (items.length) {
    const current = (await records.list(project)).decisions.filter(row => row.status === 'decided').map(decision)
    const index = new Set(current.map(row => JSON.stringify(row)))
    for (const item of items) if (!index.has(JSON.stringify(item))) conflict()
  }
  return encode(items)
}

function stageFiles(value: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, file] of Object.entries(helmObject(value ?? {}))) {
    if (/^[0-7]$/u.test(key)) result[key] = helmDocumentName(string(file))
  }
  return result
}

function progress(value: unknown) {
  const data = helmObject(value)
  const checks = array(data.checks)
  if (checks.length !== 3 || !checks.every(item => typeof item === 'boolean')) fail()
  const rows = array(data.rows).map((raw) => {
    const row = helmObject(raw)
    const status = string(row.status)
    const actual = string(row.actual, 4000)
    const proof = string(row.proof, 4000)
    const environment = string(row.environment, 200)
    if (!['unrun', 'mock', 'static', 'blocked', 'failed', 'passed'].includes(status)) fail()
    if (status === 'passed' && (!proof.trim() || !actual.trim() || !environment.trim())) fail()
    return { key: string(row.key, 128), status, actual, proof, environment }
  })
  if (new Set(rows.map(row => row.key)).size !== rows.length) fail()
  const reviewer = string(data.reviewer, 160)
  if (data.attested === true && (!reviewer.trim() || !rows.length || !checks.every(Boolean) || rows.some(row => row.status !== 'passed'))) fail()
  return { attested: data.attested === true, reviewed: data.reviewed === true, format: string(data.format, 100),
    notes: string(data.notes), checks, rows,
    associations: decisions(data.associations), reviewer, mode: string(data.mode, 20) }
}

interface Release {
  markdown: string
  frozen: ReturnType<typeof decisions> | null
  saved: ReturnType<typeof progress> | null
}

interface DeliveryState extends Release {
  revision: string
  previous: (Release & { ver: string }) | null
  historyError?: boolean
}

/** Manual stage assignments and explicitly saved checkpoints in per-version directories. */
export class HelmDelivery {
  constructor(private readonly files: HelmFiles, private readonly docs: HelmDocs,
    private readonly settings: HelmSettings, private readonly proposals: HelmProposals) {}

  /**
   * Read manual document assignments without creating a metadata directory.
   * @param project - selected project.
   * @returns explicit bindings only. Consumers ignore absent documents.
   */
  async bindings(project: string): Promise<Record<string, string>> {
    const dir = await this.files.projectMetadata(project, false)
    return dir ? stageFiles(await helmReadJson(join(dir, 'stage-files.json'))) : {}
  }

  /**
   * Assign a document to a stage or clear that assignment while writes are enabled.
   * @param project - selected project.
   * @param stage - zero-based stage number.
   * @param name - existing document name, or an empty string to restore inference.
   */
  async bind(project: string, stage: unknown, name: string): Promise<void> {
    await this.files.serialized(async () => {
      if ((await this.settings.read()).readOnly) throw new HelmFileError('readOnly', 403)
      if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 0 || stage > 7) fail()
      const rows = await this.bindings(project)
      if (name) {
        await this.files.read(project, name)
        rows[String(stage)] = helmDocumentName(name)
      } else Reflect.deleteProperty(rows, String(stage))
      const dir = await this.files.projectMetadata(project, true)
      await helmWriteAtomic(dir ?? fail(), 'stage-files.json', encode(rows))
      this.files.changed('projects')
    })
  }

  private async readRelease(project: string, name: string, ver: string) {
    const markdown = await this.docs.version(project, name, ver)
    const hash = helmVersion(markdown)
    const dir = await this.files.projectMetadata(project, false, 'versions', name) ?? conflict()
    const scope = await helmReadJson(join(dir, ver + '.scope.json'))
    const frozen = scope === undefined ? null : decisions(scope)
    const saved = await helmReadJson(join(dir, ver + '.delivery.json'))
    const context = helmVersion(encode([ver, hash, frozen]))
    const state = saved === undefined ? null : helmObject(saved)
    if (state && (state.context !== context || state.digest !== helmVersion(encode(state.progress)))) conflict()
    const revision = helmVersion(encode([context, state]))
    return { dir, markdown, frozen, context, revision, saved: state ? progress(state.progress) : null }
  }

  private async current(project: string, file: string, ver: string) {
    const name = helmDocumentName(file)
    const meta = (await this.docs.summary(project))[name]
    if (!meta?.final || meta.dirty || meta.ver !== ver) conflict()
    const open = await this.proposals.list()
    if (open.some(item => item.project === project && item.file === name && ['pending', 'approved', 'interrupted', 'failed'].includes(item.status))) conflict()
    const release = await this.readRelease(project, name, ver)
    if ((await this.files.read(project, name)).version !== helmVersion(release.markdown)) conflict()
    return release
  }

  /**
   * Read the current clean version and flag an unreadable predecessor without hiding the current text.
   * @param project - selected project.
   * @param file - primary source.
   * @param ver - finalized version label.
   * @returns the matching release, frozen scope and checkpoint.
   */
  async load(project: string, file: string, ver: string): Promise<DeliveryState> {
    return this.files.serialized(async () => {
      const { markdown, frozen, revision, saved } = await this.current(project, file, ver)
      const history = await this.docs.versions(project, file)
      const index = history.findIndex(row => row.ver === ver)
      const prior = index >= 0 ? history[index + 1]?.ver : undefined
      if (!prior) return { markdown, frozen, revision, saved, previous: null }
      try {
        const old = await this.readRelease(project, file, prior)
        const previous = { ver: prior, markdown: old.markdown, frozen: old.frozen, saved: old.saved }
        return { markdown, frozen, revision, saved, previous }
      } catch {
        // A damaged archive must not prevent working with today's verified source.
        return { markdown, frozen, revision, saved, previous: null, historyError: true }
      }
    })
  }

  /**
   * Save observations atomically only while the finalized document and the checkpoint revision still match.
   * @param project - selected project.
   * @param file - primary source.
   * @param ver - release label.
   * @param data - progress and expected checkpoint revision.
   * @returns the new revision. A stale tab never replaces another tab's work.
   */
  async save(project: string, file: string, ver: string, data: Record<string, unknown>): Promise<{ revision: string }> {
    return this.files.serialized(async () => {
      if ((await this.settings.read()).readOnly) throw new HelmFileError('readOnly', 403)
      const current = await this.current(project, file, ver)
      if (current.revision !== data.revision) conflict()
      const checkpoint = progress(data.progress)
      const state = { context: current.context, progress: checkpoint, digest: helmVersion(encode(checkpoint)) }
      const revision = helmVersion(encode([current.context, state]))
      await helmWriteAtomic(current.dir, ver + '.delivery.json', encode(state))
      return { revision }
    })
  }
}

/** Per-project decisions, evidence, requirements and todos in `projects/<p>/.helm/records.json`. */
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { HelmFileError, helmObject, helmReadJson, helmWriteAtomic } from './helm-fs.ts'
import type { HelmFiles } from './helm-files.ts'

/** Record collections and their allowed statuses; the first status is the default for new items. */
export const HELM_RECORD_STATUSES = {
  decisions: ['pending', 'decided'],
  evidence: ['kept'],
  reqs: ['idea', 'planned', 'done'],
  todos: ['open', 'done'],
} as const
/** One record collection name. */
export type HelmRecordKind = keyof typeof HELM_RECORD_STATUSES
/** One project record; optional fields are omitted when unset. */
export interface HelmRecord {
  id: string
  text: string
  status: string
  createdAt: number
  updatedAt?: number
  source?: string
  due?: string
  options?: string[]
  choice?: string
}
/** All record collections of one project. */
export type HelmRecords = Record<HelmRecordKind, HelmRecord[]>
/** Mutation accepted by `/aipm/records`. */
export type HelmRecordOp = 'add' | 'update' | 'remove'

const KINDS = Object.keys(HELM_RECORD_STATUSES) as HelmRecordKind[]
const ID = /^[A-Za-z0-9_-]{1,64}$/u

function empty(): HelmRecords { return { decisions: [], evidence: [], reqs: [], todos: [] } }
/**
 * Validate a record collection name.
 * @param value - candidate.
 * @returns the collection name.
 */
export function helmRecordKind(value: unknown): HelmRecordKind {
  if (typeof value !== 'string' || !KINDS.includes(value as HelmRecordKind)) throw new HelmFileError('invalidData')
  return value as HelmRecordKind
}
function text(value: unknown, limit: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new HelmFileError('invalidData')
  return value.trim()
}
function status(kind: HelmRecordKind, value: unknown): string {
  const allowed: readonly string[] = HELM_RECORD_STATUSES[kind]
  if (typeof value !== 'string' || !allowed.includes(value)) throw new HelmFileError('invalidData')
  return value
}
/** Apply validated optional fields; `null` clears a field. */
function withOptional(record: HelmRecord, data: Record<string, unknown>): HelmRecord {
  const fields: { source?: string | undefined; due?: string | undefined; choice?: string | undefined } = {
    source: record.source, due: record.due, choice: record.choice,
  }
  for (const key of ['source', 'due', 'choice'] as const) {
    if (key in data) fields[key] = data[key] === null ? undefined : text(data[key], 2000)
  }
  let options = record.options
  if ('options' in data) {
    if (data.options === null) options = undefined
    else if (!Array.isArray(data.options) || data.options.length > 20) throw new HelmFileError('invalidData')
    else options = data.options.map(option => text(option, 2000))
  }
  return {
    id: record.id, text: record.text, status: record.status, createdAt: record.createdAt,
    ...(fields.source === undefined ? {} : { source: fields.source }),
    ...(fields.due === undefined ? {} : { due: fields.due }),
    ...(options === undefined ? {} : { options }),
    ...(fields.choice === undefined ? {} : { choice: fields.choice }),
  }
}
function parseRecord(kind: HelmRecordKind, value: unknown): HelmRecord {
  const data = helmObject(value)
  if (typeof data.id !== 'string' || !ID.test(data.id) || typeof data.createdAt !== 'number') throw new HelmFileError('invalidData')
  return withOptional({ id: data.id, text: text(data.text, 20_000), status: status(kind, data.status), createdAt: data.createdAt, ...(typeof data.updatedAt === 'number' ? { updatedAt: data.updatedAt } : {}) }, data)
}
function parseRecords(value: unknown): HelmRecords {
  const rows = empty()
  if (value === undefined) return rows
  const data = helmObject(value)
  for (const kind of KINDS) {
    const list = data[kind]
    if (list === undefined) continue
    if (!Array.isArray(list)) throw new HelmFileError('invalidData')
    rows[kind] = list.map(item => parseRecord(kind, item))
  }
  return rows
}

/** Owns project record collections; writes share the project files' mutation queue. */
export class HelmProjectRecords {
  /**
   * Initialize the record owner.
   * @param files - project filesystem owner.
   */
  constructor(private readonly files: HelmFiles) {}
  /**
   * Read a project's records.
   * @param project - project directory name.
   * @returns every collection; absent storage yields empty collections.
   */
  async list(project: string): Promise<HelmRecords> {
    const dir = await this.files.projectMetadata(project, false)
    return dir === null ? empty() : parseRecords(await helmReadJson(join(dir, 'records.json')))
  }
  /**
   * Add, update, or remove one record.
   * @param op - mutation.
   * @param project - project directory name.
   * @param kind - collection.
   * @param value - `add`: `{ text, status?, source?, due?, options?, choice? }`; `update`: `{ id, ...fields }`; `remove`: `{ id }`.
   * @returns the stored record, or null after removal.
   */
  apply(op: HelmRecordOp, project: string, kind: HelmRecordKind, value: unknown): Promise<HelmRecord | null> {
    return this.files.serialized(async () => {
      const data = helmObject(value)
      const records = await this.list(project)
      const list = records[kind]
      let result: HelmRecord | null = null
      if (op === 'add') {
        result = withOptional({
          id: randomUUID(), text: text(data.text, 20_000), createdAt: Date.now(),
          status: data.status === undefined ? HELM_RECORD_STATUSES[kind][0] : status(kind, data.status),
        }, data)
        list.push(result)
      } else {
        const index = list.findIndex(item => item.id === data.id)
        if (index === -1) throw new HelmFileError('missing', 404)
        if (op === 'remove') list.splice(index, 1)
        else {
          const current = list[index]
          if (current === undefined) throw new HelmFileError('missing', 404)
          result = withOptional({
            ...current, updatedAt: Date.now(),
            ...(data.text === undefined ? {} : { text: text(data.text, 20_000) }),
            ...(data.status === undefined ? {} : { status: status(kind, data.status) }),
          }, data)
          list[index] = result
        }
      }
      const dir = await this.files.projectMetadata(project, true)
      if (dir === null) throw new HelmFileError('invalidData')
      await helmWriteAtomic(dir, 'records.json', JSON.stringify(records, null, 2))
      this.files.changed('records')
      return result
    })
  }
}

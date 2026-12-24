/** Workbench-wide LZX settings in `<root>/.helm/settings.json`. */
import { join } from 'node:path'
import { HelmFileError, helmObject, helmReadJson, helmWriteAtomic } from './helm-fs.ts'
import type { HelmFiles } from './helm-files.ts'

/** Persisted workbench settings. */
export interface HelmSettingsValue {
  /** The agent only suggests; project document writes are denied. */
  readOnly: boolean
  /** Conversations do not carry memory. */
  memoryOff: boolean
  /** The agent proposes memory items after finalization and conversations. */
  memorySuggest: boolean
}
const DEFAULTS: HelmSettingsValue = { readOnly: false, memoryOff: false, memorySuggest: true }
const KEYS = Object.keys(DEFAULTS) as (keyof HelmSettingsValue)[]

function parse(value: unknown): HelmSettingsValue {
  const settings = { ...DEFAULTS }
  if (value === undefined) return settings
  const data = helmObject(value)
  for (const key of KEYS) if (typeof data[key] === 'boolean') settings[key] = data[key]
  return settings
}

/** Owns workbench settings; writes share the project files' mutation queue. */
export class HelmSettings {
  private last: HelmSettingsValue = { ...DEFAULTS }
  /**
   * Initialize the settings owner.
   * @param files - project filesystem owner.
   */
  constructor(private readonly files: HelmFiles) {}
  /**
   * Last value read or written, for synchronous prompt assembly.
   * @returns defaults until the first `read` or `update`.
   */
  get current(): HelmSettingsValue { return { ...this.last } }
  /**
   * Read the persisted settings.
   * @returns stored values over defaults; unknown keys and non-boolean values are ignored.
   */
  async read(): Promise<HelmSettingsValue> {
    this.last = parse(await helmReadJson(join(await this.files.metadataRoot(), 'settings.json')))
    return this.current
  }
  /**
   * Persist a partial update.
   * @param value - object whose present keys must be booleans.
   * @returns the complete stored settings.
   */
  update(value: unknown): Promise<HelmSettingsValue> {
    return this.files.serialized(async () => {
      const data = helmObject(value)
      const next = await this.read()
      for (const key of KEYS) {
        if (!(key in data)) continue
        const item = data[key]
        if (typeof item !== 'boolean') throw new HelmFileError('invalidData')
        next[key] = item
      }
      await helmWriteAtomic(await this.files.metadataRoot(), 'settings.json', JSON.stringify(next, null, 2))
      this.last = next
      this.files.changed('settings')
      return this.current
    })
  }
}

/** Workbench-wide LZX settings in `<root>/.simin/settings.json`. */
import { join } from 'node:path'
import { SiminFileError, siminObject, siminReadJson, siminWriteAtomic } from './simin-fs.ts'
import type { SiminFiles } from './simin-files.ts'

/** Persisted workbench settings. */
export interface SiminSettingsValue {
  /** The agent only suggests; project document writes are denied. */
  readOnly: boolean
  /** Conversations do not carry memory. */
  memoryOff: boolean
  /** The agent proposes memory items after finalization and conversations. */
  memorySuggest: boolean
}
const DEFAULTS: SiminSettingsValue = { readOnly: false, memoryOff: false, memorySuggest: true }
const KEYS = Object.keys(DEFAULTS) as (keyof SiminSettingsValue)[]

function parse(value: unknown): SiminSettingsValue {
  const settings = { ...DEFAULTS }
  if (value === undefined) return settings
  const data = siminObject(value)
  for (const key of KEYS) if (typeof data[key] === 'boolean') settings[key] = data[key]
  return settings
}

/** Owns workbench settings; writes share the project files' mutation queue. */
export class SiminSettings {
  private last: SiminSettingsValue = { ...DEFAULTS }
  /**
   * Initialize the settings owner.
   * @param files - project filesystem owner.
   */
  constructor(private readonly files: SiminFiles) {}
  /**
   * Last value read or written, for synchronous prompt assembly.
   * @returns defaults until the first `read` or `update`.
   */
  get current(): SiminSettingsValue { return { ...this.last } }
  /**
   * Read the persisted settings.
   * @returns stored values over defaults; unknown keys and non-boolean values are ignored.
   */
  async read(): Promise<SiminSettingsValue> {
    this.last = parse(await siminReadJson(join(await this.files.metadataRoot(), 'settings.json')))
    return this.current
  }
  /**
   * Persist a partial update.
   * @param value - object whose present keys must be booleans.
   * @returns the complete stored settings.
   */
  update(value: unknown): Promise<SiminSettingsValue> {
    return this.files.serialized(async () => {
      const data = siminObject(value)
      const next = await this.read()
      for (const key of KEYS) {
        if (!(key in data)) continue
        const item = data[key]
        if (typeof item !== 'boolean') throw new SiminFileError('invalidData')
        next[key] = item
      }
      await siminWriteAtomic(await this.files.metadataRoot(), 'settings.json', JSON.stringify(next, null, 2))
      this.last = next
      this.files.changed('settings')
      return this.current
    })
  }
}

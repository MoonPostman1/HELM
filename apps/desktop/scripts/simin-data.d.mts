/** Live directories under Simin Lab's personal data directory. */
export interface SiminDataPaths {
  readonly home: string
  readonly userData: string
  readonly memory: string
}

/** Result of preparing the personal data directory. */
export interface SiminDataPreparation extends SiminDataPaths {
  readonly status: 'migrated' | 'present' | 'fresh'
  readonly backup?: string
}

/**
 * Resolve the personal data directory, honoring `SIMIN_DATA_DIR` for isolated runs.
 * @param env - Environment that may name `SIMIN_DATA_DIR`.
 * @returns Absolute data directory, normally `~/Library/Application Support/Simin Lab`.
 */
export function siminDataDirectory(env?: NodeJS.ProcessEnv): string

/**
 * Return the live directories under one data directory.
 * @param dataDir - Personal data directory.
 * @returns Harness home, Electron userData, and memory root.
 */
export function siminDataPaths(dataDir: string): SiminDataPaths

/**
 * Prepare the personal data directory and copy legacy development data into it when it has no Harness home yet.
 * @param options - Personal data directory, the legacy directory holding `home` and `electron-user-data`, and the backup timestamp.
 * @returns `migrated` when legacy data was copied, `present` when a Harness home already existed, `fresh` when no legacy data existed.
 */
export function prepareSiminData(options: {
  readonly dataDir: string
  readonly legacyDir: string
  readonly now?: Date
}): SiminDataPreparation

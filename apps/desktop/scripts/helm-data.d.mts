/** Live directories under HELM's personal data directory. */
export interface HelmDataPaths {
  readonly home: string
  readonly userData: string
  readonly memory: string
}

/** Result of preparing the personal data directory. */
export interface HelmDataPreparation extends HelmDataPaths {
  readonly status: 'migrated' | 'present' | 'fresh'
  readonly backup?: string
}

/**
 * Resolve the personal data directory, honoring `HELM_DATA_DIR` for isolated runs.
 * @param env - Environment that may name `HELM_DATA_DIR`.
 * @returns Absolute data directory, normally `~/Library/Application Support/HELM`.
 */
export function helmDataDirectory(env?: NodeJS.ProcessEnv): string

/**
 * Return the live directories under one data directory.
 * @param dataDir - Personal data directory.
 * @returns Harness home, Electron userData, and memory root.
 */
export function helmDataPaths(dataDir: string): HelmDataPaths

/**
 * Prepare the personal data directory and copy legacy development data into it when it has no Harness home yet.
 * @param options - Personal data directory, the legacy directory holding `home` and `electron-user-data`, and the backup timestamp.
 * @returns `migrated` when legacy data was copied, `present` when a Harness home already existed, `fresh` when no legacy data existed.
 */
export function prepareHelmData(options: {
  readonly dataDir: string
  readonly legacyDir: string
  readonly now?: Date
}): HelmDataPreparation

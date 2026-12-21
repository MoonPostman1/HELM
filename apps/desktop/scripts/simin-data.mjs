/** Resolve Simin Lab's personal data directory and copy the legacy development data into it once. */

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'

/** Electron process-lock entries that name a live process and must not reach a new profile. */
const PROCESS_ENTRIES = new Set(['SingletonCookie', 'SingletonLock', 'SingletonSocket', 'DevToolsActivePort'])

/**
 * Resolve the personal data directory, honoring `SIMIN_DATA_DIR` for isolated runs.
 * @param {NodeJS.ProcessEnv} [env] - Environment that may name `SIMIN_DATA_DIR`.
 * @returns {string} Absolute data directory, normally `~/Library/Application Support/Simin Lab`.
 */
export function siminDataDirectory(env = process.env) {
  const override = env.SIMIN_DATA_DIR
  return resolve(override !== undefined && override !== '' ? override : join(homedir(), 'Library', 'Application Support', 'Simin Lab'))
}

/**
 * Return the live directories under one data directory.
 * @param {string} dataDir - Personal data directory.
 * @returns {{ readonly home: string, readonly userData: string, readonly memory: string }} Harness home, Electron userData, and memory root.
 */
export function siminDataPaths(dataDir) {
  return { home: join(dataDir, 'home'), userData: join(dataDir, 'electron-user-data'), memory: join(dataDir, 'memory') }
}

/**
 * Count non-directory entries without following links.
 * @param {string} directory - Tree root.
 * @param {(relativePath: string) => boolean} include - Selects counted entries by path relative to the root.
 * @returns {number} Number of files, links, and other non-directory entries.
 */
function countEntries(directory, include) {
  let count = 0
  const walk = (path, local) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = local === '' ? entry.name : `${local}/${entry.name}`
      if (!include(child)) continue
      if (entry.isDirectory()) walk(join(path, entry.name), child)
      else count += 1
    }
  }
  walk(directory, '')
  return count
}

/**
 * Copy one tree with literal links, then require equal entry counts.
 * @param {string} source - Existing directory.
 * @param {string} target - Absent destination directory.
 * @param {(relativePath: string) => boolean} include - Selects copied entries by path relative to the source.
 */
function copyVerified(source, target, include) {
  cpSync(source, target, {
    recursive: true, verbatimSymlinks: true, preserveTimestamps: true, errorOnExist: true, force: false,
    filter: path => path === source || include(path.slice(source.length + 1).split('\\').join('/')),
  })
  const expected = countEntries(source, include)
  const actual = countEntries(target, () => true)
  if (actual !== expected) throw new Error(`LZX data: copied ${String(actual)} of ${String(expected)} entries from ${source}`)
}

/**
 * Copy a tree into an absent destination through a sibling staging directory.
 * @param {string} source - Existing directory.
 * @param {string} target - Absent destination directory.
 * @param {(relativePath: string) => boolean} include - Selects copied entries by path relative to the source.
 */
function installCopy(source, target, include) {
  const staging = `${target}.migrating-${String(process.pid)}`
  rmSync(staging, { recursive: true, force: true })
  try {
    copyVerified(source, staging, include)
    renameSync(staging, target)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

/**
 * Report whether a path exists as a directory without following a final link.
 * @param {string} path - Candidate directory.
 * @returns {boolean} Whether the path is a real directory.
 */
function isDirectory(path) {
  return lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true
}

/**
 * Prepare the personal data directory and copy legacy development data into it when it has no Harness home yet.
 *
 * The legacy directories are never modified. A backup of both legacy trees is written to
 * `<dataDir>/backups/<timestamp>-legacy/` before the live copies are made. Existing live directories are never replaced;
 * Electron process-lock entries are excluded from the live userData copy. The memory root is always created.
 * @param {{ readonly dataDir: string, readonly legacyDir: string, readonly now?: Date }} options - Personal data directory, the
 *   legacy directory holding `home` and `electron-user-data`, and the timestamp used for the backup name.
 * @returns {{ readonly status: 'migrated' | 'present' | 'fresh', readonly home: string, readonly userData: string, readonly memory: string, readonly backup?: string }}
 *   `migrated` when legacy data was copied, `present` when a Harness home already existed, `fresh` when no legacy data existed.
 */
export function prepareSiminData(options) {
  const dataDir = resolve(options.dataDir)
  const legacyDir = resolve(options.legacyDir)
  const paths = siminDataPaths(dataDir)
  mkdirSync(paths.memory, { recursive: true })
  if (existsSync(paths.home)) return { status: 'present', ...paths }
  const legacyHome = join(legacyDir, 'home')
  const legacyUserData = join(legacyDir, 'electron-user-data')
  const sources = [legacyHome, legacyUserData].filter(isDirectory)
  if (sources.length === 0) return { status: 'fresh', ...paths }
  const at = (options.now ?? new Date()).toISOString()
  const backup = join(dataDir, 'backups', `${at.replaceAll(':', '-')}-legacy`)
  mkdirSync(backup, { recursive: true })
  for (const source of sources) {
    const target = join(backup, basename(source))
    if (!existsSync(target)) copyVerified(source, target, () => true)
  }
  if (isDirectory(legacyUserData) && !existsSync(paths.userData)) {
    installCopy(legacyUserData, paths.userData, local => !PROCESS_ENTRIES.has(local))
  }
  if (isDirectory(legacyHome)) installCopy(legacyHome, paths.home, () => true)
  else mkdirSync(paths.home, { recursive: true })
  writeFileSync(join(dataDir, 'migration.json'), `${JSON.stringify({ from: legacyDir, at, backup }, null, 2)}\n`)
  return { status: 'migrated', ...paths, backup }
}

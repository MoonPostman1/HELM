/** Simin Lab personal data preparation copies legacy development data once and never replaces live data. */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { prepareSiminData, siminDataDirectory } from '../scripts/simin-data.mjs'

function temporaryRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'simin-data-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  return root
}

function seedLegacy(root: string): string {
  const legacy = join(root, 'legacy')
  mkdirSync(join(legacy, 'home', 'sessions', 'one'), { recursive: true })
  writeFileSync(join(legacy, 'home', '.credentials.yaml'), 'token: secret\n', { mode: 0o600 })
  writeFileSync(join(legacy, 'home', 'sessions', 'one', 'log.jsonl'), '{"type":"start"}\n')
  symlinkSync('one', join(legacy, 'home', 'sessions', 'latest'))
  mkdirSync(join(legacy, 'electron-user-data', 'Local Storage'), { recursive: true })
  writeFileSync(join(legacy, 'electron-user-data', 'Local Storage', 'leveldb'), 'state')
  writeFileSync(join(legacy, 'electron-user-data', 'keybindings.json'), '{}')
  symlinkSync('host-1234', join(legacy, 'electron-user-data', 'SingletonLock'))
  return legacy
}

it('resolves the macOS Application Support directory unless SIMIN_DATA_DIR overrides it', () => {
  expect(siminDataDirectory({})).toMatch(/Library\/Application Support\/Simin Lab$/u)
  expect(siminDataDirectory({ SIMIN_DATA_DIR: '/tmp/simin-test' })).toBe('/tmp/simin-test')
})

it('backs up and copies legacy data, leaving the legacy directories intact', () => {
  const root = temporaryRoot()
  const legacy = seedLegacy(root)
  const data = join(root, 'Simin Lab')
  const result = prepareSiminData({ dataDir: data, legacyDir: legacy, now: new Date('2026-10-16T01:02:03.000Z') })
  const backup = join(data, 'backups', '2026-10-16T01-02-03.000Z-legacy')
  expect(result).toEqual({ status: 'migrated', home: join(data, 'home'), userData: join(data, 'electron-user-data'),
    memory: join(data, 'memory'), backup })
  expect(readFileSync(join(data, 'home', 'sessions', 'one', 'log.jsonl'), 'utf8')).toBe('{"type":"start"}\n')
  expect(lstatSync(join(data, 'home', '.credentials.yaml')).mode & 0o777).toBe(0o600)
  expect(readlinkSync(join(data, 'home', 'sessions', 'latest'))).toBe('one')
  expect(readFileSync(join(data, 'electron-user-data', 'Local Storage', 'leveldb'), 'utf8')).toBe('state')
  expect(existsSync(join(data, 'electron-user-data', 'SingletonLock'))).toBe(false)
  expect(readlinkSync(join(backup, 'electron-user-data', 'SingletonLock'))).toBe('host-1234')
  expect(readFileSync(join(backup, 'home', '.credentials.yaml'), 'utf8')).toBe('token: secret\n')
  expect(existsSync(join(data, 'memory'))).toBe(true)
  expect(JSON.parse(readFileSync(join(data, 'migration.json'), 'utf8'))).toEqual({ from: legacy, at: '2026-10-16T01:02:03.000Z', backup })
  expect(readFileSync(join(legacy, 'home', 'sessions', 'one', 'log.jsonl'), 'utf8')).toBe('{"type":"start"}\n')
  expect(readdirSync(data).filter(name => name.includes('.migrating-'))).toEqual([])
})

it('leaves existing live data unchanged on later runs', () => {
  const root = temporaryRoot()
  const legacy = seedLegacy(root)
  const data = join(root, 'Simin Lab')
  prepareSiminData({ dataDir: data, legacyDir: legacy, now: new Date('2026-10-16T01:02:03.000Z') })
  writeFileSync(join(data, 'home', 'sessions', 'one', 'log.jsonl'), 'newer\n')
  writeFileSync(join(legacy, 'home', 'sessions', 'one', 'log.jsonl'), 'legacy edit\n')
  const result = prepareSiminData({ dataDir: data, legacyDir: legacy, now: new Date('2026-10-17T00:00:00.000Z') })
  expect(result.status).toBe('present')
  expect(result.backup).toBeUndefined()
  expect(readFileSync(join(data, 'home', 'sessions', 'one', 'log.jsonl'), 'utf8')).toBe('newer\n')
  expect(readdirSync(join(data, 'backups'))).toEqual(['2026-10-16T01-02-03.000Z-legacy'])
  expect(JSON.parse(readFileSync(join(data, 'migration.json'), 'utf8'))).toMatchObject({ at: '2026-10-16T01:02:03.000Z' })
})

it('creates only the memory root when no legacy data exists', () => {
  const root = temporaryRoot()
  const data = join(root, 'Simin Lab')
  const result = prepareSiminData({ dataDir: data, legacyDir: join(root, 'missing') })
  expect(result.status).toBe('fresh')
  expect(readdirSync(data)).toEqual(['memory'])
})

it('keeps an existing userData directory when only the Harness home is missing', () => {
  const root = temporaryRoot()
  const legacy = seedLegacy(root)
  const data = join(root, 'Simin Lab')
  mkdirSync(join(data, 'electron-user-data'), { recursive: true })
  writeFileSync(join(data, 'electron-user-data', 'keybindings.json'), '{"kept":true}')
  expect(prepareSiminData({ dataDir: data, legacyDir: legacy }).status).toBe('migrated')
  expect(readFileSync(join(data, 'electron-user-data', 'keybindings.json'), 'utf8')).toBe('{"kept":true}')
  expect(existsSync(join(data, 'electron-user-data', 'Local Storage'))).toBe(false)
  expect(readFileSync(join(data, 'home', '.credentials.yaml'), 'utf8')).toBe('token: secret\n')
})

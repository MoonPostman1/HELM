/** Install the signed personal Prism bundle at a stable path, replace its desktop shortcut, and retire the pre-rename Simin Lab install. */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, renameSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'darwin') throw new Error('Prism personal installation requires macOS')
const root = fileURLToPath(new URL('../../..', import.meta.url))
const source = join(root, 'dist/Prism.app')
const applications = join(homedir(), 'Applications')
const installed = join(applications, 'Prism.app')
const shortcut = join(homedir(), 'Desktop/Prism.app')
// The same bundle identifier was installed as Simin Lab before the rename; a successful install moves it to the Trash.
const legacyInstalled = join(applications, 'Simin Lab.app')
const legacyShortcut = join(homedir(), 'Desktop/Simin Lab.app')
const legacySource = join(root, 'dist/Simin Lab.app')
const aliasHelper = fileURLToPath(new URL('./simin-desktop-alias.swift', import.meta.url))
const lsregister = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'
const processes = execFileSync('/bin/ps', ['-axo', 'command='], { encoding: 'utf8' })
const executables = [`${installed}/Contents/MacOS/Prism`, `${legacyInstalled}/Contents/MacOS/Simin`]
if (processes.split('\n').some(command => executables.some(executable => command.trimStart().startsWith(executable)))) {
  throw new Error('Quit Prism and Simin Lab before replacing the installed application')
}
const identifier = bundle => execFileSync('/usr/libexec/PlistBuddy',
  ['-c', 'Print :CFBundleIdentifier', join(bundle, 'Contents/Info.plist')], { encoding: 'utf8' }).trim()
if (identifier(source) !== 'local.simin.workbench') throw new Error('Unexpected source application')
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', source], { stdio: 'inherit' })
if (existsSync(installed) && (lstatSync(installed).isSymbolicLink() || identifier(installed) !== 'local.simin.workbench')) {
  throw new Error('The installation path belongs to another application')
}
const info = lstatSync(shortcut, { throwIfNoEntry: false })
if (info !== undefined) {
  if (info.isSymbolicLink()) {
    if (resolve(dirname(shortcut), readlinkSync(shortcut)) !== source) throw new Error('Unexpected desktop link')
  } else {
    execFileSync('/usr/bin/swift', [aliasHelper, installed, shortcut, '--verify'], { stdio: 'inherit' })
  }
}
// Retire only what this installer created: the legacy app with our identifier and a shortcut that points at it.
const legacyApp = existsSync(legacyInstalled) && !lstatSync(legacyInstalled).isSymbolicLink() && identifier(legacyInstalled) === 'local.simin.workbench'
const legacyInfo = lstatSync(legacyShortcut, { throwIfNoEntry: false })
let legacyAlias = false
if (legacyInfo?.isSymbolicLink() === true) legacyAlias = resolve(dirname(legacyShortcut), readlinkSync(legacyShortcut)) === legacySource
else if (legacyInfo !== undefined && legacyApp) {
  try { execFileSync('/usr/bin/swift', [aliasHelper, legacyInstalled, legacyShortcut, '--verify'], { stdio: 'pipe' }); legacyAlias = true }
  catch (error) { void error /* not an alias to the legacy app: leave the desktop item alone */ }
}
mkdirSync(applications, { recursive: true })
const staging = mkdtempSync(join(applications, '.simin-install-'))
const next = join(staging, 'Prism.app')
const previous = join(staging, 'previous.app')
const nextShortcut = join(staging, 'desktop-alias.app')
let completed = false
try {
  execFileSync('/usr/bin/ditto', [source, next], { stdio: 'inherit' })
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', next], { stdio: 'inherit' })
  if (existsSync(installed)) renameSync(installed, previous)
  let replaced = false
  try {
    renameSync(next, installed)
    replaced = true
    execFileSync('/usr/bin/swift', [aliasHelper, installed, nextShortcut], { stdio: 'inherit' })
    renameSync(nextShortcut, shortcut)
  } catch (error) {
    if (replaced) rmSync(installed, { recursive: true, force: true })
    if (existsSync(previous)) renameSync(previous, installed)
    throw error
  }
  completed = true
  execFileSync(lsregister, ['-f', installed], { stdio: 'inherit' })
} finally {
  if (completed || !existsSync(previous)) rmSync(staging, { recursive: true, force: true })
  else console.error(`Previous application retained for recovery: ${previous}`)
}
if (legacyApp) {
  const trashed = join(homedir(), '.Trash', `Simin Lab ${new Date().toISOString().replace(/[:.]/gu, '-')}.app`)
  renameSync(legacyInstalled, trashed)
  execFileSync(lsregister, ['-u', trashed], { stdio: 'inherit' })
  console.log(`Moved the pre-rename Simin Lab application to the Trash: ${trashed}`)
}
if (legacyAlias) rmSync(legacyShortcut)
console.log(`Installed Prism: ${installed}`)

/** Install the signed personal HELM bundle at a stable path and replace its desktop shortcut. */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, renameSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'darwin') throw new Error('HELM personal installation requires macOS')
const root = fileURLToPath(new URL('../../..', import.meta.url))
const source = join(root, 'dist/HELM.app')
const applications = join(homedir(), 'Applications')
const installed = join(applications, 'HELM.app')
const shortcut = join(homedir(), 'Desktop/HELM.app')
const aliasHelper = fileURLToPath(new URL('./helm-desktop-alias.swift', import.meta.url))
const lsregister = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'
const processes = execFileSync('/bin/ps', ['-axo', 'command='], { encoding: 'utf8' })
const executables = [`${installed}/Contents/MacOS/HELM`]
if (processes.split('\n').some(command => executables.some(executable => command.trimStart().startsWith(executable)))) {
  throw new Error('Quit HELM before replacing the installed application')
}
const identifier = bundle => execFileSync('/usr/libexec/PlistBuddy',
  ['-c', 'Print :CFBundleIdentifier', join(bundle, 'Contents/Info.plist')], { encoding: 'utf8' }).trim()
if (identifier(source) !== 'local.helm.workbench') throw new Error('Unexpected source application')
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', source], { stdio: 'inherit' })
if (existsSync(installed) && (lstatSync(installed).isSymbolicLink() || identifier(installed) !== 'local.helm.workbench')) {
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
mkdirSync(applications, { recursive: true })
const staging = mkdtempSync(join(applications, '.helm-install-'))
const next = join(staging, 'HELM.app')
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
console.log(`Installed HELM: ${installed}`)

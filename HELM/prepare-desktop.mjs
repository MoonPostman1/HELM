/** Reuse Prism's workspace runtime and macOS bundle directly in this checkout. */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { prepareDevelopmentProject } from '../apps/desktop/scripts/development-project.ts'
import { prepareDevelopmentApp } from '../apps/desktop/scripts/development-app.ts'
import { DESKTOP_HOST_PROTOCOL_VERSION } from '../apps/desktop/src/host-protocol.ts'
import { resolveDesktopBuildTarget, developmentRuntimeDirectory } from '../apps/desktop/scripts/desktop-build-paths.mjs'

const root = resolve(import.meta.dirname, '..')
const appRoot = join(root, 'apps/desktop')
const bundle = join(root, 'HELM.app')
const development = join(appRoot, '.desktop-build/development')
const require = createRequire(join(appRoot, 'package.json'))
const target = resolveDesktopBuildTarget()
const data = join(root, '.simin-local/data')
if (target !== 'mac-arm64' || process.env.SIMIN_DATA_DIR !== data ||
    developmentRuntimeDirectory() !== process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR) {
  throw new Error('请在本机项目目录加载 HELM/env.zsh 后再运行。')
}
if (existsSync(bundle)) {
  const stamp = JSON.parse(readFileSync(join(bundle, 'Contents/Resources/dsh-development.json'), 'utf8'))
  if (stamp.appRoot !== appRoot || stamp.directory !== root) throw new Error('HELM.app 不属于此工作目录，已停止。')
}
for (const file of [join(appRoot, 'lib/main.js'), join(root, 'apps/web/dist/index.html'),
  join(developmentRuntimeDirectory(), 'runtime.json')]) {
  if (!existsSync(file)) throw new Error('需要先构建 ' + file)
}
const electron = require('electron')
const release = {
  schemaVersion: 1,
  version: require('./package.json').version,
  hostProtocolVersion: DESKTOP_HOST_PROTOCOL_VERSION,
  nodeVersion: execFileSync(electron, ['-p', 'process.versions.node'],
    { encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).trim(),
  pnpmVersion: require('./node_modules/pnpm/package.json').version,
}
const keepRuntime = process.argv.includes('--reuse-runtime')
if (keepRuntime && !existsSync(join(development, 'project/desktop-runtime.json'))) throw new Error('缺少已有运行环境。')
if (!keepRuntime) prepareDevelopmentProject({
  projectDir: join(development, 'project'), cliDir: join(root, 'apps/cli'),
  hostDir: join(root, 'apps/desktop-host'), dependencyDir: join(root, 'node_modules/.pnpm/node_modules'),
  target, release,
})
const launcher = prepareDevelopmentApp({
  electron, appRoot, directory: root, helmIcon: join(root, 'HELM/HELM.icns'), home: join(data, 'home'), userData: join(data, 'electron-user-data'),
  memoryDir: join(data, 'memory'), mainPort: 9229, rendererPort: 9222, hostPort: 9230, openDevtools: '0',
})
// Keep Finder launches on the local project and runtime, with the development inspectors closed.
const local = readFileSync(join(import.meta.dirname, 'launch.zsh'), 'utf8')
if (readFileSync(launcher, 'utf8') !== local) {
  writeFileSync(launcher, local)
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' })
}
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'inherit' })
console.log('HELM', release, bundle)

/** Loopback-only LZX project, document, trash and proposal HTTP endpoints. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HelmFileError, HelmFiles, type HelmRawFile } from './helm-files.ts'
import type { LlmRuntime } from '@deepseek-ai/dsh-llm'
import { HelmIntegrations } from './helm-integrations.ts'
import { helmModelTest } from './helm-model-test.ts'
import { HelmEvents } from './helm-events.ts'
import { HelmMemory, helmMemoryRoot } from './helm-memory.ts'
import { HelmDelivery } from './helm-delivery.ts'
import { HelmDocs } from './helm-meta.ts'
import { HelmProposals } from './helm-proposals.ts'
import { HelmProjectRecords, helmRecordKind } from './helm-records.ts'
import { HelmSettings } from './helm-settings.ts'

/** Default projects directory beside the source checkout or installed runtime. */
export const AIPM_PRODUCT_ROOT = fileURLToPath(new URL('../../../../projects', import.meta.url))
/** Exact endpoint list registered on the Host. */
export const HELM_ROUTES = [
  '/aipm/product', '/aipm/projects', '/aipm/file', '/aipm/stage', '/aipm/state', '/aipm/mutate', '/aipm/decide', '/aipm/search',
  '/aipm/events', '/aipm/raw', '/aipm/finalize', '/aipm/versions', '/aipm/version', '/aipm/records', '/aipm/settings',
  '/aipm/delivery', '/aipm/memory', '/aipm/model-test', '/aipm/integrations',
]

/** Owners behind the LZX endpoints for one projects root. */
export interface HelmWorkbench {
  files: HelmFiles
  proposals: HelmProposals
  delivery: HelmDelivery
  docs: HelmDocs
  records: HelmProjectRecords
  settings: HelmSettings
  memory: HelmMemory
  events: HelmEvents
  integrations: HelmIntegrations
  llm: () => LlmRuntime | undefined
}
/** Optional workbench locations. */
export interface HelmWorkbenchOptions {
  /** Absolute personal memory directory; defaults to `<root>/.helm/memory`. */
  memoryRoot?: string | undefined
  llm?: () => LlmRuntime | undefined
}
/**
 * Create every LZX owner over one projects root.
 * @param root - absolute projects root.
 * @param options - optional locations outside the projects root.
 * @returns owners sharing one mutation queue; the caller closes `events` and disposes `proposals`.
 */
export function createHelmWorkbench(root: string, options: HelmWorkbenchOptions = {}): HelmWorkbench {
  const files = new HelmFiles(root)
  const settings = new HelmSettings(files)
  const docs = new HelmDocs(files)
  const records = new HelmProjectRecords(files)
  const proposals = new HelmProposals(files, settings)
  const memory = new HelmMemory(files, helmMemoryRoot(root, options.memoryRoot))
  return {
    files, settings, memory, proposals, docs, records, delivery: new HelmDelivery(files, docs, settings, proposals),
    integrations: new HelmIntegrations({ files, docs, records }), llm: options.llm ?? (() => undefined),
    events: new HelmEvents(files, undefined, [{ path: memory.memoryRoot, scope: 'memory' }]),
  }
}
const RAW_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf',
}
function sendRaw(res: ServerResponse, file: HelmRawFile): void {
  const headers: Record<string, string> = {
    'content-type': RAW_TYPES[file.extension] ?? 'application/octet-stream',
    'content-length': String(file.bytes.length), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  }
  // Scripted formats render with an opaque origin and no access to the workbench.
  if (file.kind === 'html' || file.extension === 'svg') headers['content-security-policy'] = 'sandbox'
  res.writeHead(200, headers)
  res.end(file.bytes)
}

/**
 * Validate a project or document path component.
 * @param value - legacy path name.
 * @returns a safe single component, or empty.
 */
export function sanitizeSegment(value: string): string {
  const cleaned = value.replace(/[\\/:\0]/gu, ' ').replace(/\s+/gu, ' ').trim()
  return cleaned === '' || cleaned === '.' || cleaned === '..' ? '' : cleaned.slice(0, 80)
}
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}
async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    bytes += buffer.length
    if (bytes > 2_100_000) throw new HelmFileError('unsupportedFile', 413)
    chunks.push(buffer)
  }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new HelmFileError('invalidData')
  return value as Record<string, unknown>
}
function string(value: unknown): string {
  if (typeof value !== 'string') throw new HelmFileError('invalidData')
  return value
}
function localRequest(req: IncomingMessage): boolean {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false
  const origin = req.headers.origin
  if (origin === undefined) return req.headers['sec-fetch-site'] !== 'cross-site'
  if (origin === 'dsh-app://app') return true
  try { const url = new URL(origin); return url.host === req.headers.host && ['http:', 'https:'].includes(url.protocol) }
  catch (error: unknown) { void error; return false }
}
/**
 * Handle local workbench routes and return structured errors.
 * @param req - local HTTP request.
 * @param res - response.
 * @param workbench - filesystem and proposal owners for this runtime.
 * @returns whether a LZX endpoint answered.
 */
export async function handleAipmRequest(
  req: IncomingMessage, res: ServerResponse, workbench: HelmWorkbench,
): Promise<boolean> {
  const { files: helmFiles, proposals: helmProposals, docs, records, settings } = workbench
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (!HELM_ROUTES.includes(url.pathname)) return false
  if (!localRequest(req)) { sendJson(res, 403, { error: 'localOnly' }); return true }
  try {
    if (req.method === 'GET' && url.pathname === '/aipm/events') { workbench.events.connect(res); return true }
    const query = (key: string): string => url.searchParams.get(key) ?? ''
    if (req.method === 'GET') {
      if (url.pathname === '/aipm/projects') sendJson(res, 200, { projects: await helmFiles.projects() })
      else if (url.pathname === '/aipm/state') {
        const projects = await Promise.all((await helmFiles.projects()).map(async project => ({
          ...project, stageFiles: await workbench.delivery.bindings(project.name),
          docs: await docs.summary(project.name), records: await records.list(project.name),
        })))
        sendJson(res, 200, {
          root: helmFiles.root, home: await helmFiles.metadata('home'), projects,
          notices: await workbench.integrations.notices(),
          trash: await helmFiles.trashList(), proposals: await helmProposals.list(), settings: await settings.read(),
        })
      }
      else if (url.pathname === '/aipm/delivery') sendJson(res, 200, await workbench.delivery.load(query('project'), query('file'), query('ver')))
      else if (url.pathname === '/aipm/raw') sendRaw(res, await helmFiles.raw(query('project'), query('file')))
      else if (url.pathname === '/aipm/versions') sendJson(res, 200, { versions: await docs.versions(query('project'), query('file')) })
      else if (url.pathname === '/aipm/version') sendJson(res, 200, { markdown: await docs.version(query('project'), query('file'), query('ver')) })
      else if (url.pathname === '/aipm/records') sendJson(res, 200, { records: await records.list(query('project')) })
      else if (url.pathname === '/aipm/settings') sendJson(res, 200, { settings: await settings.read() })
      else if (url.pathname === '/aipm/memory') {
        sendJson(res, 200, { ...await workbench.memory.state(), paths: { me: join(workbench.memory.memoryRoot, 'me.md'), projectsRoot: helmFiles.root } })
      }
      else if (url.pathname === '/aipm/search') {
        const phrase = (url.searchParams.get('query') ?? '').trim().toLocaleLowerCase()
        const items: { project: string; file: string }[] = []
        if (phrase) for (const project of await helmFiles.projects()) {
          for (const file of project.documents) {
            const content = await helmFiles.read(project.name, file)
            if (`${file} ${content.markdown}`.toLocaleLowerCase().includes(phrase)) items.push({ project: project.name, file })
          }
        }
        sendJson(res, 200, { items })
      }
      else if (url.pathname === '/aipm/file') sendJson(res, 200, await helmFiles.read(url.searchParams.get('project') ?? '', url.searchParams.get('file') ?? ''))
      else if (url.pathname === '/aipm/product') {
        const name = url.searchParams.get('name') ?? ''
        const project = (await helmFiles.projects()).find(item => item.name === name)
        if (project === undefined) throw new HelmFileError('missing', 404)
        sendJson(res, 200, { outputs: project.documents })
      } else sendJson(res, 405, { error: 'method' })
      return true
    }
    if (req.method !== 'POST') { sendJson(res, 405, { error: 'method' }); return true }
    if (url.pathname === '/aipm/model-test' || url.pathname === '/aipm/integrations') {
      if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') throw new HelmFileError('invalidData', 415)
      const payload = await body(req)
      const result = url.pathname === '/aipm/model-test'
        ? await helmModelTest(workbench.llm(), payload)
        : await workbench.integrations.command(payload)
      sendJson(res, 200, result)
      return true
    }
    const data = await body(req)
    if (url.pathname === '/aipm/projects') sendJson(res, 201, await helmFiles.create(data.name))
    else if (url.pathname === '/aipm/decide') {
      if (typeof data.allow !== 'boolean') throw new HelmFileError('invalidData')
      await helmProposals.decide(string(data.id), data.allow, data.merged === undefined ? undefined : string(data.merged))
      sendJson(res, 200, { ok: true })
    } else if (url.pathname === '/aipm/delivery') {
      if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') throw new HelmFileError('invalidData', 415)
      const project = string(data.project)
      if (data.op === 'bind') {
        await workbench.delivery.bind(project, data.stage, string(data.file))
        sendJson(res, 200, { ok: true })
      } else if (data.op === 'save') {
        sendJson(res, 200, await workbench.delivery.save(project, string(data.file), string(data.ver), data))
      } else throw new HelmFileError('invalidData')
    } else if (url.pathname === '/aipm/finalize') {
      sendJson(res, 200, await docs.finalize(string(data.project), string(data.file), data.version, data.selection))
    } else if (url.pathname === '/aipm/records') {
      const op = string(data.op)
      if (op !== 'add' && op !== 'update' && op !== 'remove') throw new HelmFileError('invalidData')
      const item = await records.apply(op, string(data.project), helmRecordKind(data.kind), data.item)
      sendJson(res, 200, item === null ? { ok: true } : { ok: true, item })
    } else if (url.pathname === '/aipm/settings') {
      sendJson(res, 200, { settings: await settings.update(data) })
    } else if (url.pathname === '/aipm/memory') {
      const item = await workbench.memory.apply(data)
      sendJson(res, 200, item === null ? { ok: true } : { ok: true, item })
    } else if (url.pathname === '/aipm/mutate') {
      const op = string(data.op)
      if (op === 'restore' || op === 'purge') await helmFiles.restore(string(data.id), data.version, op === 'purge')
      else if (op === 'rename') await helmFiles.rename(string(data.project), string(data.file), string(data.name), data.version)
      else if (op === 'trash') await helmFiles.trash(string(data.project), string(data.file), data.version)
      else if (op === 'save') await helmFiles.save(string(data.project), string(data.file), string(data.markdown), data.version)
      else throw new HelmFileError('invalidData')
      sendJson(res, 200, { ok: true })
    } else if (url.pathname === '/aipm/stage') {
      const fileName = `${sanitizeSegment(string(data.stageTitle))}.md`
      await helmFiles.save(string(data.productName), fileName, string(data.markdown), data.version ?? null)
      sendJson(res, 200, { fileName })
    } else sendJson(res, 405, { error: 'method' })
  } catch (error: unknown) {
    const code = error instanceof HelmFileError ? error.code : error instanceof Error && 'code' in error && error.code === 'ENOENT' ? 'missing' : 'io'
    sendJson(res, error instanceof HelmFileError ? error.status : code === 'missing' ? 404 : 400, { error: code })
  }
  return true
}

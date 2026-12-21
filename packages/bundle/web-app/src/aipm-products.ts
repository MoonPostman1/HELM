/** Loopback-only LZX project, document, trash and proposal HTTP endpoints. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SiminFileError, SiminFiles, type SiminRawFile } from './simin-files.ts'
import type { LlmRuntime } from '@deepseek-ai/dsh-llm'
import { SiminIntegrations } from './simin-integrations.ts'
import { siminModelTest } from './simin-model-test.ts'
import { SiminEvents } from './simin-events.ts'
import { SiminMemory, siminMemoryRoot } from './simin-memory.ts'
import { SiminDocs } from './simin-meta.ts'
import { SiminProposals } from './simin-proposals.ts'
import { SiminProjectRecords, siminRecordKind } from './simin-records.ts'
import { SiminSettings } from './simin-settings.ts'

/** Default projects directory beside the source checkout or installed runtime. */
export const AIPM_PRODUCT_ROOT = fileURLToPath(new URL('../../../../projects', import.meta.url))
/** Exact endpoint list registered on the Host. */
export const SIMIN_ROUTES = [
  '/aipm/product', '/aipm/projects', '/aipm/file', '/aipm/stage', '/aipm/state', '/aipm/mutate', '/aipm/decide', '/aipm/search',
  '/aipm/events', '/aipm/raw', '/aipm/finalize', '/aipm/versions', '/aipm/version', '/aipm/records', '/aipm/settings',
  '/aipm/memory', '/aipm/model-test', '/aipm/integrations',
]

/** Owners behind the LZX endpoints for one projects root. */
export interface SiminWorkbench {
  files: SiminFiles
  proposals: SiminProposals
  docs: SiminDocs
  records: SiminProjectRecords
  settings: SiminSettings
  memory: SiminMemory
  events: SiminEvents
  integrations: SiminIntegrations
  llm: () => LlmRuntime | undefined
}
/** Optional workbench locations. */
export interface SiminWorkbenchOptions {
  /** Absolute personal memory directory; defaults to `<root>/.simin/memory`. */
  memoryRoot?: string | undefined
  llm?: () => LlmRuntime | undefined
}
/**
 * Create every LZX owner over one projects root.
 * @param root - absolute projects root.
 * @param options - optional locations outside the projects root.
 * @returns owners sharing one mutation queue; the caller closes `events` and disposes `proposals`.
 */
export function createSiminWorkbench(root: string, options: SiminWorkbenchOptions = {}): SiminWorkbench {
  const files = new SiminFiles(root)
  const settings = new SiminSettings(files)
  const docs = new SiminDocs(files)
  const records = new SiminProjectRecords(files)
  const memory = new SiminMemory(files, siminMemoryRoot(root, options.memoryRoot))
  return {
    files, settings, memory, proposals: new SiminProposals(files, settings), docs, records,
    integrations: new SiminIntegrations({ files, docs, records }), llm: options.llm ?? (() => undefined),
    events: new SiminEvents(files, undefined, [{ path: memory.memoryRoot, scope: 'memory' }]),
  }
}
const RAW_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf',
}
function sendRaw(res: ServerResponse, file: SiminRawFile): void {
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
    if (bytes > 2_100_000) throw new SiminFileError('unsupportedFile', 413)
    chunks.push(buffer)
  }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SiminFileError('invalidData')
  return value as Record<string, unknown>
}
function string(value: unknown): string {
  if (typeof value !== 'string') throw new SiminFileError('invalidData')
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
  req: IncomingMessage, res: ServerResponse, workbench: SiminWorkbench,
): Promise<boolean> {
  const { files: siminFiles, proposals: siminProposals, docs, records, settings } = workbench
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (!SIMIN_ROUTES.includes(url.pathname)) return false
  if (!localRequest(req)) { sendJson(res, 403, { error: 'localOnly' }); return true }
  try {
    if (req.method === 'GET' && url.pathname === '/aipm/events') { workbench.events.connect(res); return true }
    const query = (key: string): string => url.searchParams.get(key) ?? ''
    if (req.method === 'GET') {
      if (url.pathname === '/aipm/projects') sendJson(res, 200, { projects: await siminFiles.projects() })
      else if (url.pathname === '/aipm/state') {
        const projects = await Promise.all((await siminFiles.projects()).map(async project => ({
          ...project, docs: await docs.summary(project.name), records: await records.list(project.name),
        })))
        sendJson(res, 200, {
          root: siminFiles.root, home: await siminFiles.metadata('home'), projects,
          notices: await workbench.integrations.notices(),
          trash: await siminFiles.trashList(), proposals: await siminProposals.list(), settings: await settings.read(),
        })
      }
      else if (url.pathname === '/aipm/raw') sendRaw(res, await siminFiles.raw(query('project'), query('file')))
      else if (url.pathname === '/aipm/versions') sendJson(res, 200, { versions: await docs.versions(query('project'), query('file')) })
      else if (url.pathname === '/aipm/version') sendJson(res, 200, { markdown: await docs.version(query('project'), query('file'), query('ver')) })
      else if (url.pathname === '/aipm/records') sendJson(res, 200, { records: await records.list(query('project')) })
      else if (url.pathname === '/aipm/settings') sendJson(res, 200, { settings: await settings.read() })
      else if (url.pathname === '/aipm/memory') {
        sendJson(res, 200, { ...await workbench.memory.state(), paths: { me: join(workbench.memory.memoryRoot, 'me.md'), projectsRoot: siminFiles.root } })
      }
      else if (url.pathname === '/aipm/search') {
        const phrase = (url.searchParams.get('query') ?? '').trim().toLocaleLowerCase()
        const items: { project: string; file: string }[] = []
        if (phrase) for (const project of await siminFiles.projects()) {
          for (const file of project.documents) {
            const content = await siminFiles.read(project.name, file)
            if (`${file} ${content.markdown}`.toLocaleLowerCase().includes(phrase)) items.push({ project: project.name, file })
          }
        }
        sendJson(res, 200, { items })
      }
      else if (url.pathname === '/aipm/file') sendJson(res, 200, await siminFiles.read(url.searchParams.get('project') ?? '', url.searchParams.get('file') ?? ''))
      else if (url.pathname === '/aipm/product') {
        const name = url.searchParams.get('name') ?? ''
        const project = (await siminFiles.projects()).find(item => item.name === name)
        if (project === undefined) throw new SiminFileError('missing', 404)
        sendJson(res, 200, { outputs: project.documents })
      } else sendJson(res, 405, { error: 'method' })
      return true
    }
    if (req.method !== 'POST') { sendJson(res, 405, { error: 'method' }); return true }
    if (url.pathname === '/aipm/model-test' || url.pathname === '/aipm/integrations') {
      if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') throw new SiminFileError('invalidData', 415)
      const payload = await body(req)
      const result = url.pathname === '/aipm/model-test'
        ? await siminModelTest(workbench.llm(), payload)
        : await workbench.integrations.command(payload)
      sendJson(res, 200, result)
      return true
    }
    const data = await body(req)
    if (url.pathname === '/aipm/projects') sendJson(res, 201, await siminFiles.create(data.name))
    else if (url.pathname === '/aipm/decide') {
      if (typeof data.allow !== 'boolean') throw new SiminFileError('invalidData')
      await siminProposals.decide(string(data.id), data.allow, data.merged === undefined ? undefined : string(data.merged))
      sendJson(res, 200, { ok: true })
    } else if (url.pathname === '/aipm/finalize') {
      sendJson(res, 200, await docs.finalize(string(data.project), string(data.file), data.version))
    } else if (url.pathname === '/aipm/records') {
      const op = string(data.op)
      if (op !== 'add' && op !== 'update' && op !== 'remove') throw new SiminFileError('invalidData')
      const item = await records.apply(op, string(data.project), siminRecordKind(data.kind), data.item)
      sendJson(res, 200, item === null ? { ok: true } : { ok: true, item })
    } else if (url.pathname === '/aipm/settings') {
      sendJson(res, 200, { settings: await settings.update(data) })
    } else if (url.pathname === '/aipm/memory') {
      const item = await workbench.memory.apply(data)
      sendJson(res, 200, item === null ? { ok: true } : { ok: true, item })
    } else if (url.pathname === '/aipm/mutate') {
      const op = string(data.op)
      if (op === 'restore' || op === 'purge') await siminFiles.restore(string(data.id), data.version, op === 'purge')
      else if (op === 'rename') await siminFiles.rename(string(data.project), string(data.file), string(data.name), data.version)
      else if (op === 'trash') await siminFiles.trash(string(data.project), string(data.file), data.version)
      else if (op === 'save') await siminFiles.save(string(data.project), string(data.file), string(data.markdown), data.version)
      else throw new SiminFileError('invalidData')
      sendJson(res, 200, { ok: true })
    } else if (url.pathname === '/aipm/stage') {
      const fileName = `${sanitizeSegment(string(data.stageTitle))}.md`
      await siminFiles.save(string(data.productName), fileName, string(data.markdown), data.version ?? null)
      sendJson(res, 200, { fileName })
    } else sendJson(res, 405, { error: 'method' })
  } catch (error: unknown) {
    const code = error instanceof SiminFileError ? error.code : error instanceof Error && 'code' in error && error.code === 'ENOENT' ? 'missing' : 'io'
    sendJson(res, error instanceof SiminFileError ? error.status : code === 'missing' ? 404 : 400, { error: code })
  }
  return true
}

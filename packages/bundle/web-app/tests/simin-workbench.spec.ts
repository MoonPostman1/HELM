/** Simin host API: state, finalization, records, settings, raw files, decisions, and change events over real HTTP. */
import { createServer, request as httpRequest, type Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ToolExecution, PreToolDecision } from '@deepseek-ai/dsh-tools'
import { createSiminWorkbench, handleAipmRequest, type SiminWorkbench } from '../src/aipm-products.ts'
import { siminChangeScope } from '../src/simin-events.ts'
import { siminNextVersion } from '../src/simin-meta.ts'
import { SIMIN_PARTIAL_REASON, SIMIN_READ_ONLY_REASON } from '../src/simin-proposals.ts'

let root: string
let workbench: SiminWorkbench
let server: Server
let base: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'simin-workbench-'))
  workbench = createSiminWorkbench(root)
  server = createServer((req, res) => {
    void handleAipmRequest(req, res, workbench).then((handled) => { if (!handled) { res.writeHead(404); res.end() } })
  })
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
})
afterEach(async () => {
  workbench.events.close()
  workbench.proposals.dispose()
  server.closeAllConnections()
  await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  await rm(root, { recursive: true, force: true })
})

async function call(path: string, body?: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const response = await fetch(`${base}${path}`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) })
  return { status: response.status, json: await response.json() as Record<string, unknown> }
}
function query(path: string, params: Record<string, string>): string { return `${path}?${new URLSearchParams(params).toString()}` }
function execution(name: string, args: unknown, cwd: string, signal = new AbortController().signal): ToolExecution {
  return {
    callId: 'call' as never, rootCallId: 'call' as never, token: {} as never, name, arguments: args, signal,
    agent: { session: { id: 'session', header: { cwd } } } as never,
  }
}

describe('Simin state', () => {
  it('reports home, file kinds, finalization, records and settings', async () => {
    const project = await workbench.files.create('产品')
    await writeFile(join(project.path, '需求.md'), '# 需求')
    await writeFile(join(project.path, '原型.html'), '<h1>x</h1>')
    await writeFile(join(project.path, '截图.png'), 'png')
    await writeFile(join(project.path, '报告.pdf'), 'pdf')
    await writeFile(join(project.path, '表格.xlsx'), 'skip')
    const { status, json } = await call('/aipm/state')
    expect(status).toBe(200)
    expect(json.home).toBe(join(root, '.simin', 'home'))
    expect(json.settings).toEqual({ readOnly: false, memoryOff: false, memorySuggest: true })
    type Row = { name: string; documents: string[]; files: { name: string; kind: string }[]; docs: unknown; records: unknown }
    const projects = json.projects as Row[]
    expect(projects.map(item => item.name)).toEqual(['产品'])
    expect(projects[0]?.documents).toEqual(['需求.md'])
    expect(Object.fromEntries((projects[0]?.files ?? []).map(file => [file.name, file.kind])))
      .toEqual({ '需求.md': 'document', '原型.html': 'html', '截图.png': 'image', '报告.pdf': 'pdf' })
    expect(projects[0]?.docs).toEqual({})
    expect(projects[0]?.records).toEqual({ decisions: [], evidence: [], reqs: [], todos: [] })
  })
})

describe('document finalization', () => {
  it('bumps versions, detects later edits, lists versions and serves retained text', async () => {
    expect([siminNextVersion(null), siminNextVersion('v0.3'), siminNextVersion('v1.9')]).toEqual(['v0.1', 'v0.4', 'v1.10'])
    await workbench.files.create('产品')
    const first = await workbench.files.save('产品', 'a.md', 'one', null)
    expect((await call('/aipm/finalize', { project: '产品', file: 'a.md', version: 'stale' })).status).toBe(409)
    expect((await call('/aipm/finalize', { project: '产品', file: 'a.md', version: first.version })).json).toEqual({ ver: 'v0.1' })
    expect((await call('/aipm/finalize', { project: '产品', file: 'a.md', version: first.version })).json).toEqual({ ver: 'v0.1' })
    let docs = (await workbench.docs.summary('产品'))['a.md']
    expect(docs).toMatchObject({ ver: 'v0.1', final: true, dirty: false })
    expect(workbench.docs.finalized('产品')).toEqual([{ file: 'a.md', ver: 'v0.1' }])
    const second = await workbench.files.save('产品', 'a.md', 'two', first.version)
    docs = (await workbench.docs.summary('产品'))['a.md']
    expect(docs).toMatchObject({ ver: 'v0.1', dirty: true })
    expect((await call('/aipm/finalize', { project: '产品', file: 'a.md', version: second.version })).json).toEqual({ ver: 'v0.2' })
    const versions = (await call(query('/aipm/versions', { project: '产品', file: 'a.md' }))).json.versions as { ver: string; finalizedAt: number }[]
    expect(versions.map(item => item.ver)).toEqual(['v0.2', 'v0.1'])
    expect((await call(query('/aipm/version', { project: '产品', file: 'a.md', ver: 'v0.1' }))).json).toEqual({ markdown: 'one' })
    expect((await call(query('/aipm/version', { project: '产品', file: 'a.md', ver: '../x' }))).status).toBe(400)
    const stored = JSON.parse(await readFile(join(root, '产品', '.simin', 'docs.json'), 'utf8')) as Record<string, { ver: string; finalHash: string }>
    expect(stored['a.md']).toMatchObject({ ver: 'v0.2', finalHash: second.version })
  })
  it('moves finalization metadata with a rename and keeps it when trashed', async () => {
    await workbench.files.create('产品')
    const saved = await workbench.files.save('产品', 'a.md', 'one', null)
    await workbench.docs.finalize('产品', 'a.md', saved.version)
    await workbench.files.rename('产品', 'a.md', 'b.md', saved.version)
    expect(Object.keys(await workbench.docs.summary('产品'))).toEqual(['b.md'])
    expect((await workbench.docs.versions('产品', 'b.md')).map(item => item.ver)).toEqual(['v0.1'])
    expect(await workbench.docs.versions('产品', 'a.md')).toEqual([])
    await workbench.files.trash('产品', 'b.md', saved.version)
    expect(await workbench.docs.summary('产品')).toEqual({})
    expect(await workbench.docs.version('产品', 'b.md', 'v0.1')).toBe('one')
  })
})

describe('proposal decisions', () => {
  async function waitingWrite(signal?: AbortSignal): Promise<{ result: Promise<PreToolDecision>; id: string }> {
    const project = await workbench.files.create('产品')
    await workbench.files.save('产品', 'a.md', 'line one\nline two\n', null)
    const result = workbench.proposals.gate(
      execution('write', { file_path: 'a.md', content: 'LINE ONE\nLINE TWO\n' }, project.path, signal),
      async () => ({ kind: 'allow' }),
    )
    for (let attempt = 0; attempt < 100; attempt++) {
      const pending = (await workbench.proposals.list()).find(item => item.status === 'pending')
      if (pending !== undefined) return { result, id: pending.id }
      await new Promise(resolve => setTimeout(resolve, 5))
    }
    throw new Error('the write never became a pending proposal')
  }
  it('ends the live wait on cancellation and lets a later review recover the text without extending the wait', async () => {
    const controller = new AbortController()
    const { result, id } = await waitingWrite(controller.signal)
    const pending = (await workbench.proposals.list())[0]!
    expect(pending.waitEndedAt).toBeUndefined()
    controller.abort()
    expect(await result).toEqual({ kind: 'cancel' })
    const interrupted = (await workbench.proposals.list())[0]!
    expect(interrupted.status).toBe('interrupted')
    expect(interrupted.waitEndedAt).toBeGreaterThanOrEqual(pending.createdAt)
    expect((await workbench.files.read('产品', 'a.md')).markdown).toBe(pending.before)
    await workbench.proposals.decide(id, true)
    expect((await workbench.files.read('产品', 'a.md')).markdown).toBe(pending.after)
    expect((await workbench.proposals.list())[0]?.waitEndedAt).toBe(interrupted.waitEndedAt)
  })
  it('keeps a live decision reachable when sixty newer records fill the history', async () => {
    const { result, id } = await waitingWrite()
    const current = (await workbench.proposals.list())[0]!
    const dir = await workbench.files.metadata('proposals')
    for (let index = 1; index <= 60; index++) {
      const saved = { ...current, id: randomUUID(), createdAt: current.createdAt + index, status: 'saved' }
      await writeFile(join(dir, saved.id + '.json'), JSON.stringify(saved))
    }
    expect(await workbench.proposals.list()).toContainEqual(current)
    await workbench.proposals.decide(id, false)
    expect((await result).kind).toBe('deny')
    expect((await workbench.files.read('产品', 'a.md')).markdown).toBe(current.before)
  })
  it('saves a merged document as partial and denies the waiting tool call', async () => {
    const { result, id } = await waitingWrite()
    const merged = 'LINE ONE\nline two\n'
    expect((await call('/aipm/decide', { id, allow: true, merged })).status).toBe(200)
    expect(await result).toEqual({ kind: 'deny', reason: SIMIN_PARTIAL_REASON })
    expect((await workbench.files.read('产品', 'a.md')).markdown).toBe(merged)
    expect((await workbench.proposals.list())[0]?.status).toBe('partial')
    expect((await workbench.proposals.list())[0]?.waitEndedAt).toEqual(expect.any(Number))
  })
  it('treats a merged document equal to the proposal as a plain approval', async () => {
    const { result, id } = await waitingWrite()
    await workbench.proposals.decide(id, true, 'LINE ONE\nLINE TWO\n')
    expect(await result).toEqual({ kind: 'allow' })
  })
  it('denies project writes in read-only mode without creating a proposal', async () => {
    const project = await workbench.files.create('产品')
    expect((await call('/aipm/settings', { readOnly: true })).json).toEqual({ settings: { readOnly: true, memoryOff: false, memorySuggest: true } })
    expect((await call('/aipm/settings')).json).toEqual({ settings: { readOnly: true, memoryOff: false, memorySuggest: true } })
    const decision = await workbench.proposals.gate(execution('write', { file_path: 'a.md', content: 'x' }, project.path), async () => ({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'deny', reason: SIMIN_READ_ONLY_REASON })
    expect(await workbench.proposals.list()).toEqual([])
    const read = await workbench.proposals.gate(execution('read', { file_path: 'a.md' }, project.path), async () => ({ kind: 'allow' }))
    expect(read).toEqual({ kind: 'allow' })
    expect((await call('/aipm/settings', { readOnly: 'yes' })).status).toBe(400)
  })
})

describe('project records', () => {
  it('adds, updates and removes records with validated statuses', async () => {
    await workbench.files.create('产品')
    const added = await call('/aipm/records', { op: 'add', project: '产品', kind: 'decisions', item: { text: '选 A 还是 B', options: ['A', 'B'] } })
    const item = added.json.item as { id: string; status: string; createdAt: number }
    expect(item).toMatchObject({ text: '选 A 还是 B', status: 'pending', options: ['A', 'B'] })
    const updated = await call('/aipm/records', { op: 'update', project: '产品', kind: 'decisions', item: { id: item.id, status: 'decided', choice: 'A' } })
    expect(updated.json.item).toMatchObject({ id: item.id, status: 'decided', choice: 'A', createdAt: item.createdAt })
    expect((await call('/aipm/records', { op: 'update', project: '产品', kind: 'decisions', item: { id: item.id, status: 'done' } })).status).toBe(400)
    await call('/aipm/records', { op: 'add', project: '产品', kind: 'todos', item: { text: '约访', due: '10/20' } })
    const state = (await call('/aipm/state')).json.projects as { records: Record<string, { text: string; status: string }[]> }[]
    expect(state[0]?.records.todos).toMatchObject([{ text: '约访', status: 'open', due: '10/20' }])
    expect((await call('/aipm/records', { op: 'remove', project: '产品', kind: 'decisions', item: { id: item.id } })).json).toEqual({ ok: true })
    expect((await workbench.records.list('产品')).decisions).toEqual([])
    expect((await call('/aipm/records', { op: 'add', project: '产品', kind: 'secrets', item: { text: 'x' } })).status).toBe(400)
  })
})

describe('raw project files', () => {
  it('serves viewable files with their content type and sandboxes html', async () => {
    const project = await workbench.files.create('产品')
    await writeFile(join(project.path, '原型.html'), '<script>alert(1)</script>')
    await writeFile(join(project.path, '图.png'), Buffer.from([0x89, 0x50]))
    await writeFile(join(project.path, 'a.md'), '# doc')
    const html = await fetch(`${base}${query('/aipm/raw', { project: '产品', file: '原型.html' })}`)
    expect(html.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(html.headers.get('content-security-policy')).toBe('sandbox')
    expect(await html.text()).toBe('<script>alert(1)</script>')
    const image = await fetch(`${base}${query('/aipm/raw', { project: '产品', file: '图.png' })}`)
    expect(image.headers.get('content-type')).toBe('image/png')
    expect(image.headers.get('content-security-policy')).toBeNull()
    expect(Buffer.from(await image.arrayBuffer())).toEqual(Buffer.from([0x89, 0x50]))
    expect((await fetch(`${base}${query('/aipm/raw', { project: '产品', file: 'a.md' })}`)).status).toBe(400)
    expect((await fetch(`${base}${query('/aipm/raw', { project: '产品', file: '../x.html' })}`)).status).toBe(400)
    expect((await fetch(`${base}${query('/aipm/raw', { project: '..', file: 'x.html' })}`)).status).toBe(400)
    await symlink(join(project.path, '原型.html'), join(project.path, '链接.html'))
    expect((await fetch(`${base}${query('/aipm/raw', { project: '产品', file: '链接.html' })}`)).status).toBe(400)
  })
})

describe('change events', () => {
  it('classifies metadata paths', () => {
    expect(siminChangeScope('.simin/proposals/x.json')).toBe('proposals')
    expect(siminChangeScope('.simin/settings.json')).toBe('settings')
    expect(siminChangeScope('产品/.simin/records.json')).toBe('records')
    expect(siminChangeScope('产品/.simin/memory.md')).toBe('memory')
    expect(siminChangeScope('产品/a.md')).toBe('projects')
    expect(siminChangeScope('.simin/home/notes.md')).toBeNull()
    expect(siminChangeScope(null)).toBe('projects')
  })
  it('streams a debounced change after a save and releases the watcher on disconnect', async () => {
    await workbench.files.create('产品')
    const received: string[] = []
    const request = httpRequest(`${base}/aipm/events`)
    const connected = new Promise<void>((resolve, reject) => {
      request.on('response', (response) => {
        expect(response.headers['content-type']).toBe('text/event-stream; charset=utf-8')
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => { received.push(chunk) })
        resolve()
      })
      request.on('error', reject)
    })
    request.end()
    await connected
    expect(workbench.events.size).toBe(1)
    await call('/aipm/mutate', { op: 'save', project: '产品', file: 'a.md', markdown: 'x', version: null })
    for (let attempt = 0; attempt < 100 && !received.join('').includes('"scope":"projects"'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    expect(received.join('')).toContain('event: change\ndata: {"scope":"projects"}\n\n')
    request.destroy()
    for (let attempt = 0; attempt < 100 && workbench.events.size > 0; attempt++) await new Promise(resolve => setTimeout(resolve, 5))
    expect(workbench.events.size).toBe(0)
  })
})

describe('Simin local integration routes', () => {
  it('rejects cross-site calls, restricts content type and exposes a clean local state', async () => {
    const payload = JSON.stringify({ op: 'state' })
    const request = (headers: Record<string, string>) => fetch(base + '/aipm/integrations', { method: 'POST', headers, body: payload })
    expect((await request({ 'content-type': 'application/json', origin: 'https://other.invalid' })).status).toBe(403)
    expect((await request({})).status).toBe(415)
    const response = await request({ 'content-type': 'application/json' })
    expect(await response.json()).toMatchObject({ jobs: { morning: { enabled: false } }, news: [] })
    const missing = await fetch(base + '/aipm/model-test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    expect(await missing.json()).toEqual({ status: 'missing', models: [] })
  })
})

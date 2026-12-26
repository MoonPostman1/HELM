// @vitest-environment jsdom
/** Co-editing: revision diff and merge, the document tab over a mocked Host, finalization, own editing and the stage strip. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { useSyncExternalStore } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MarkdownTextAction } from '@deepseek-ai/dsh-client-ui-primitives'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import {
  helmDecidePayload, helmInlineDiff, helmMergeRevision, helmRevisionHunks, helmRevisionParts,
} from '../src/client/doc-revisions.ts'
import { HelmShell } from '../src/client/HelmShell.tsx'
import { helmZh } from '../src/client/helm-locales.ts'
import type { HelmSessionList } from '../src/client/helm-model.ts'

describe('revision diff and merge', () => {
  const before = '# 标题\n首版只做查询\n退款走人工\n结尾'
  const after = '# 标题\n首版做查询和建议\n退款走人工\n结尾\n补充：超时兜底'

  it('splits a proposal into unchanged runs and hunks', () => {
    const parts = helmRevisionParts(before, after)
    expect(parts).toEqual([
      { kind: 'same', lines: ['# 标题'] },
      { kind: 'change', id: 0, removed: ['首版只做查询'], added: ['首版做查询和建议'] },
      { kind: 'same', lines: ['退款走人工', '结尾'] },
      { kind: 'change', id: 1, removed: [], added: ['补充：超时兜底'] },
    ])
  })

  it('merges accepted and rejected hunks', () => {
    const parts = helmRevisionParts(before, after)
    expect(helmMergeRevision(parts, { 0: 'accept', 1: 'accept' })).toBe(after)
    expect(helmMergeRevision(parts, { 0: 'reject', 1: 'reject' })).toBe(before)
    expect(helmMergeRevision(parts, { 0: 'reject', 1: 'accept' })).toBe('# 标题\n首版只做查询\n退款走人工\n结尾\n补充：超时兜底')
  })

  it('builds decide payloads for accept-all, reject-all and mixed decisions', () => {
    const parts = helmRevisionParts(before, after)
    expect(helmDecidePayload('p', parts, { 0: 'accept', 1: 'accept' })).toEqual({ id: 'p', allow: true })
    expect(helmDecidePayload('p', parts, { 0: 'reject', 1: 'reject' })).toEqual({ id: 'p', allow: false })
    expect(helmDecidePayload('p', parts, { 0: 'accept', 1: 'reject' })).toEqual({ id: 'p', allow: true, merged: '# 标题\n首版做查询和建议\n退款走人工\n结尾' })
  })

  it('treats a new file as one addition hunk', () => {
    const parts = helmRevisionParts(null, '# 问题定义卡\n谁：一线销售')
    expect(helmRevisionHunks(parts)).toEqual([{ kind: 'change', id: 0, removed: [], added: ['# 问题定义卡', '谁：一线销售'] }])
    expect(helmDecidePayload('n', parts, { 0: 'accept' })).toEqual({ id: 'n', allow: true })
    expect(helmDecidePayload('n', parts, { 0: 'reject' })).toEqual({ id: 'n', allow: false })
  })

  it('diffs an edited line by word and character', () => {
    expect(helmInlineDiff('首版只做查询', '首版做查询和建议')).toEqual([
      { kind: 'same', text: '首版' }, { kind: 'del', text: '只' }, { kind: 'same', text: '做查询' }, { kind: 'ins', text: '和建议' },
    ])
    expect(helmInlineDiff('完全不同的一句', 'another line')).toBeNull()
  })
})

const dictionary: Record<string, string> = helmZh
const t = (key: string, params?: Record<string, unknown>): string =>
  (dictionary[key] ?? key).replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] as string | number | undefined ?? ''))
const PROJECT = '/root/projects/客服Agent'
type Row = HelmSessionList['byId'][SessionId]
let list: HelmSessionList
const listeners = new Set<() => void>()
const useSessions: UseSessions = selector => selector(useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  () => list,
))
function setRows(rows: readonly ({ id: string } & Partial<Omit<Row, 'id'>>)[]): void {
  const byId: Record<string, Row> = {}
  for (const row of rows) {
    const id = row.id as SessionId
    byId[id] = { displayTitle: id, running: false, retainedBy: {}, blank: false, updatedAt: 1, ...row, id }
  }
  list = { ids: Object.keys(byId) as SessionId[], byId, phase: 'ready', projectionsBySession: {} }
  act(() => { for (const listener of listeners) listener() })
}

interface Fixture {
  docs: Record<string, { ver: string | null; final: boolean; dirty: boolean; finalizedAt: number | null }>
  proposals: Record<string, unknown>[]
  readOnly: boolean
  markdown: string
  files: string[]
  decideConflict: boolean
}
let fixture: Fixture
let fetchMock: ReturnType<typeof vi.fn>
let opened: Record<string, unknown>[]
const onOpen = (event: Event): void => { opened.push((event as CustomEvent<Record<string, unknown>>).detail) }
function state(): Record<string, unknown> {
  return {
    root: '/root/projects', home: '/root/.helm/home', trash: [],
    projects: [{
      name: '客服Agent', path: PROJECT, documents: fixture.files,
      files: fixture.files.map(name => ({ name, modifiedAt: 1, bytes: 3, preview: '', kind: 'document' })),
      docs: fixture.docs, records: {},
    }],
    proposals: fixture.proposals,
    settings: { readOnly: fixture.readOnly, memoryOff: false, memorySuggest: true },
  }
}
function posted(path: string): Record<string, unknown>[] {
  return fetchMock.mock.calls.filter(([url, init]) => url === path && (init as RequestInit | undefined)?.method === 'POST')
    .map(([, init]) => JSON.parse((init as RequestInit).body as string) as Record<string, unknown>)
}
function mount(tab: string) {
  localStorage.setItem('aipm.helm.tabs.v1', JSON.stringify({ tabs: [tab], active: tab, hist: [], fwd: [] }))
  const chat = <div data-testid="conversation"><MarkdownTextAction text="新增的回复" /></div>
  return render(<HelmShell chat={chat} nativeSettings={null} useSessions={useSessions} t={t} />)
}
function ready(detail: Record<string, unknown>): void {
  act(() => { window.dispatchEvent(new CustomEvent('aipm-workspace-ready', { detail })) })
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('aipm.helm.preferences.v1', JSON.stringify({ reduced: true, remember: true }))
  opened = []
  window.addEventListener('aipm-open-project', onOpen)
  setRows([])
  fixture = { docs: {}, proposals: [], readOnly: false, markdown: '# PRD\n首版只做查询\n结尾', files: ['PRD.md'], decideConflict: false }
  fetchMock = vi.fn(async (url: string) => {
    if (url === '/aipm/decide' && fixture.decideConflict) return { ok: false, json: async () => ({ error: 'conflict' }) }
    const data = url === '/aipm/state' ? state()
      : url.startsWith('/aipm/file') ? { markdown: fixture.markdown, version: 'h1' }
        : url.startsWith('/aipm/versions') ? { versions: [] }
          : url === '/aipm/finalize' ? { ver: 'v0.1' }
            : { ok: true }
    return { ok: true, json: async () => data }
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  window.removeEventListener('aipm-open-project', onOpen)
  vi.unstubAllGlobals()
})

describe('document workspace', () => {
  async function openDocument(create = false) {
    const view = mount(create ? 'project:客服Agent' : 'doc:客服Agent/PRD.md')
    if (create) fireEvent.click(await screen.findByText('+ 一起写问题定义卡'))
    await waitFor(() => { expect(opened.length).toBeGreaterThan(0) })
    setRows([{ id: 'd1', cwd: PROJECT, blank: false, retainedBy: { mainView: 1 } }])
    ready({ path: PROJECT, sessionId: 'd1', requestId: opened[0]?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-status="ready"]')).not.toBeNull() })
    return view
  }

  it('only appends to an existing document after explicit confirmation against its previous version', async () => {
    const view = await openDocument()
    const action = await screen.findByRole('button', { name: '预览草稿' })
    expect(view.container.querySelector('[data-doc-mode]')?.getAttribute('data-doc-mode')).toBe('split')
    fireEvent.click(action)
    expect(posted('/aipm/mutate')).toEqual([])
    fireEvent.click(await screen.findByRole('button', { name: '追加到文末' }))
    await waitFor(() => { expect(posted('/aipm/mutate')).toEqual([{
      op: 'save', project: '客服Agent', file: 'PRD.md', markdown: fixture.markdown + '\n\n新增的回复', version: 'h1',
    }]) })
  })

  it('previews an uncreated file without writing and uses create-only on adoption', async () => {
    const view = await openDocument(true)
    expect(view.container.querySelector('[data-doc-mode]')?.getAttribute('data-doc-mode')).toBe('talk')
    fireEvent.click(await screen.findByRole('button', { name: '预览草稿' }))
    expect(posted('/aipm/mutate')).toEqual([])
    fireEvent.click(await screen.findByRole('button', { name: '采纳草稿' }))
    await waitFor(() => { expect(posted('/aipm/mutate')).toEqual([{
      op: 'save', project: '客服Agent', file: '问题定义卡.md', markdown: '# 问题定义卡\n\n新增的回复', version: null,
    }]) })
  })

  it.each(['pending', 'interrupted'])('puts a %s revision above an edited preview without losing text or deciding for the user', async (status) => {
    const events = new EventTarget()
    vi.stubGlobal('EventSource', class {
      addEventListener = events.addEventListener.bind(events)
      removeEventListener = events.removeEventListener.bind(events)
      close() { /* no transport */ }
    })
    fixture.markdown = '# PRD\n\n> 待补充\n'
    await openDocument()
    fireEvent.click(await screen.findByRole('button', { name: '预览草稿' }))
    fireEvent.click(screen.getByRole('button', { name: '自己编辑' }))
    fireEvent.change(screen.getByRole('textbox', { name: '文档 Markdown' }), { target: { value: '我还没保存的补充' } })
    const proposal = { id: 'p2', project: '客服Agent', file: 'PRD.md', sessionId: 'd1', createdAt: Date.now(),
      before: fixture.markdown, after: '# PRD\n两个都进试点', version: 'h1', status }
    const change = () => { act(() => { events.dispatchEvent(new MessageEvent('change', { data: '{"scope":"proposals"}' })) }) }
    // A recovered request can be newer than a tool that is still waiting.
    fixture.proposals = status === 'pending'
      ? [{ ...proposal, id: 'old', status: 'interrupted', createdAt: proposal.createdAt + 1, after: '上次的中断稿' }, proposal]
      : [proposal]
    change()
    const accept = await screen.findByRole('button', { name: '全部接受' })
    expect(accept.hasAttribute('disabled')).toBe(false)
    expect(screen.getByText('两个都进试点')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '采纳草稿' })).toBeNull()
    expect(screen.getByText('我还没保存的补充')).toBeTruthy()
    expect(posted('/aipm/decide')).toEqual([])
    expect(posted('/aipm/mutate')).toEqual([])
    fireEvent.click(screen.getByRole('tab', { name: '讨论' }))
    fireEvent.click(screen.getByRole('button', { name: '查看待确认修订' }))
    if (status === 'interrupted') {
      expect(screen.getByText('上次保存尚未完成，预览已保留')).toBeTruthy()
      fireEvent.click(accept)
      await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'p2', allow: true }]) })
      fixture.proposals = [{ ...proposal, status: 'saved' }]
      fixture.markdown = proposal.after
      change()
      await waitFor(() => { expect(screen.queryByRole('button', { name: '全部接受' })).toBeNull() })
      expect(screen.getByText('我还没保存的补充')).toBeTruthy()
      expect(screen.queryByRole('button', { name: '采纳草稿' })).toBeNull()
    } else {
      expect(screen.getByRole('button', { name: '拒绝其他修订' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: '全部拒绝' }))
      await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'p2', allow: false }]) })
      fixture.proposals = [{ ...proposal, status: 'rejected' }]
      change()
      expect((await screen.findByRole<HTMLTextAreaElement>('textbox', { name: '文档 Markdown' })).value).toBe('我还没保存的补充')
    }
    expect(posted('/aipm/mutate')).toEqual([])
  })

  it('reopens the changes if an approved tool fails to write', async () => {
    const events = new EventTarget()
    vi.stubGlobal('EventSource', class {
      addEventListener = events.addEventListener.bind(events)
      removeEventListener = events.removeEventListener.bind(events)
      close() { /* no transport */ }
    })
    const item = { id: 'retry', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1,
      before: fixture.markdown, after: '# PRD\n试点范围', version: 'h1', status: 'pending' }
    fixture.proposals = [item]
    mount('doc:客服Agent/PRD.md')
    fireEvent.click(await screen.findByRole('button', { name: '全部接受' }))
    expect(await screen.findByText('已接受本次修改，正在保存')).toBeTruthy()
    fixture.proposals = [{ ...item, status: 'failed' }]
    act(() => { events.dispatchEvent(new MessageEvent('change', { data: '{"scope":"proposals"}' })) })
    expect(await screen.findByText('保存未完成，可以重新审阅')).toBeTruthy()
    expect(await screen.findByRole('button', { name: '接受' })).toBeTruthy()
    expect(posted('/aipm/decide')).toEqual([{ id: 'retry', allow: true }])
  })

  it('keeps preview available in read-only mode without allowing writes', async () => {
    fixture.readOnly = true
    fixture.markdown = '# 自定义标题\n\n> 待补充'
    await openDocument()
    fireEvent.click(await screen.findByRole('button', { name: '预览草稿' }))
    expect(await screen.findByText('自定义标题')).not.toBeNull()
    const adopt = await screen.findByRole('button', { name: '采纳草稿' })
    expect(adopt.hasAttribute('disabled')).toBe(true)
    fireEvent.click(adopt)
    fireEvent.click(screen.getByRole('button', { name: '放弃预览' }))
    expect(posted('/aipm/mutate')).toEqual([])
  })

  it('switches back from a formatted revision without applying any decision', async () => {
    fixture.proposals = [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown, after: '# PRD\n改了\n结尾', version: 'h1', status: 'pending' }]
    await openDocument()
    fireEvent.click(await screen.findByRole('button', { name: '预览草稿' }))
    expect(screen.queryByRole('button', { name: '接受' })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: '逐条审阅' }))
    expect(await screen.findByRole('button', { name: '接受' })).not.toBeNull()
    expect(posted('/aipm/decide')).toEqual([])
    expect(posted('/aipm/mutate')).toEqual([])
  })
})

describe('document tab', () => {
  it('opens a topic conversation with an opening draft once and reuses it later', async () => {
    const view = mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.some(item => item.path === PROJECT && item.newSession === true)).toBe(true) })
    const request = opened.find(item => item.path === PROJECT)
    expect(request).toMatchObject({ draft: '我们来改《PRD》。' })
    setRows([{ id: 'd1', cwd: PROJECT, blank: true, retainedBy: { mainView: 1 } }])
    ready({ path: PROJECT, sessionId: 'd1', requestId: request?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-status="ready"]')).not.toBeNull() })
    expect(view.container.querySelector('[data-helm-chat-slot] [data-testid="conversation"]')).not.toBeNull()
    expect(JSON.parse(localStorage.getItem('aipm.helm.docSessions.v1') ?? '{}')).toEqual({ [`${PROJECT}\nPRD.md`]: 'd1' })
    view.unmount()
    opened = []
    setRows([{ id: 'd1', cwd: PROJECT, blank: false }])
    mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, sessionId: 'd1' }) })
    expect(opened.at(-1)?.newSession).toBeUndefined()
  })

  it('starts a new conversation when the remembered one no longer exists', async () => {
    localStorage.setItem('aipm.helm.docSessions.v1', JSON.stringify({ [`${PROJECT}\nPRD.md`]: 'gone' }))
    mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, newSession: true, draft: '我们来改《PRD》。' }) })
  })

  it('replaces another document’s unsent draft when a new conversation reuses the blank Session', async () => {
    mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, newSession: true, draft: '我们来改《PRD》。', replaceDraft: true }) })
  })

  it('shows the status tags of draft, finalized and changed documents', async () => {
    const view = mount('doc:客服Agent/PRD.md')
    expect(await screen.findByText('草稿')).not.toBeNull()
    view.unmount()
    fixture.docs = { 'PRD.md': { ver: 'v0.3', final: true, dirty: false, finalizedAt: 1 } }
    const second = mount('doc:客服Agent/PRD.md')
    expect(await screen.findByText('已定稿 v0.3')).not.toBeNull()
    expect(screen.getAllByText('默认引用').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /确认定稿/u })).toBeNull()
    second.unmount()
    fixture.docs = { 'PRD.md': { ver: 'v0.3', final: true, dirty: true, finalizedAt: 1 } }
    mount('doc:客服Agent/PRD.md')
    expect(await screen.findByText('v0.3 · 修改未定稿')).not.toBeNull()
  })

  it('aligns margin notes and sends the merged text after mixed decisions', async () => {
    fixture.proposals = [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown, after: '# PRD\n首版做查询和建议\n结尾\n补充：超时兜底', version: 'h1', status: 'pending' }]
    mount('doc:客服Agent/PRD.md')
    const banner = await screen.findByRole('status')
    expect(banner.textContent).toContain('2 处待确认')
    expect((await screen.findByRole('button', { name: /确认定稿/u })).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getAllByRole('button', { name: '接受' })[0]!)
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('1 处待确认') })
    expect(posted('/aipm/decide')).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: '拒绝' }))
    await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'p1', allow: true, merged: '# PRD\n首版做查询和建议\n结尾' }]) })
    expect(await screen.findByText('已写入你接受的 1 处修改，其余保持原文')).not.toBeNull()
  })

  it('keeps decisions across margin notes, inline changes and formatted preview until the last choice', async () => {
    fixture.markdown = '# PRD\n## 查询\n旧句\n## 删除\n将要去掉\n结尾'
    fixture.proposals = [{ id: 'multi', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown,
      after: '# PRD\n## 查询\n新句\n## 删除\n结尾\n新段', version: 'h1', status: 'pending' }]
    mount('doc:客服Agent/PRD.md')
    expect(await screen.findByText('HELM 旁批')).toBeTruthy()
    expect(screen.getByText('在此新增')).toBeTruthy()
    expect(screen.getByText('删除标出的原文')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: '接受' })[0]!)
    fireEvent.click(screen.getByRole('tab', { name: '文档' }))
    expect(screen.queryByText('HELM 旁批')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    fireEvent.click(screen.getByRole('tab', { name: '对照' }))
    expect(screen.getByText('3 处待确认', { exact: false })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: '拒绝' })[1]!)
    fireEvent.click(screen.getByRole('button', { name: '预览草稿' }))
    expect(screen.getByText(/将要去掉/u)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '逐条审阅' }))
    expect(posted('/aipm/decide')).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: '全部接受' }))
    await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'multi', allow: true,
      merged: '# PRD\n## 查询\n新句\n## 删除\n将要去掉\n结尾\n新段' }]) })
  })

  it('accepts or rejects every revision from the banner', async () => {
    fixture.proposals = [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown, after: '# PRD\n首版做查询\n结尾', version: 'h1', status: 'pending' }]
    const view = mount('doc:客服Agent/PRD.md')
    fireEvent.click(await screen.findByRole('button', { name: '全部接受' }))
    await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'p1', allow: true }]) })
    view.unmount()
    fetchMock.mockClear()
    mount('doc:客服Agent/PRD.md')
    fireEvent.click(await screen.findByRole('button', { name: '全部拒绝' }))
    await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'p1', allow: false }]) })
  })

  it('reports a conflicting decision and reloads', async () => {
    fixture.proposals = [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown, after: '# PRD\n改了\n结尾', version: 'h1', status: 'pending' }]
    fixture.decideConflict = true
    mount('doc:客服Agent/PRD.md')
    fireEvent.click(await screen.findByRole('button', { name: '全部接受' }))
    expect((await screen.findByRole('alert')).textContent).toContain('这份修订没法直接套用')
  })

  it('shows a new-file proposal as one addition for a document that does not exist yet', async () => {
    fixture.proposals = [{ id: 'n1', project: '客服Agent', file: '问题定义卡.md', sessionId: 's', createdAt: 1, before: null, after: '# 问题定义卡\n谁：一线客服', version: null, status: 'pending' }]
    mount('doc:客服Agent/问题定义卡.md')
    expect((await screen.findByRole('status')).textContent).toContain('1 处待确认')
    expect(screen.getByText('新文档 · 接受后创建文件')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '接受' }))
    await waitFor(() => { expect(posted('/aipm/decide')).toEqual([{ id: 'n1', allow: true }]) })
  })

  it('finalizes a PRD after confirmation and asks for memory suggestions', async () => {
    const view = mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.length).toBeGreaterThan(0) })
    setRows([{ id: 'd1', cwd: PROJECT, blank: false, retainedBy: { mainView: 1 } }])
    ready({ path: PROJECT, sessionId: 'd1', requestId: opened[0]?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-status="ready"]')).not.toBeNull() })
    fireEvent.click(await screen.findByRole('button', { name: /确认定稿/u }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('确认定稿后会成为默认引用')
    fireEvent.click(within(dialog).getByRole('button', { name: /确认定稿/u }))
    await waitFor(() => { expect(posted('/aipm/finalize')).toEqual([{ project: '客服Agent', file: 'PRD.md', version: 'h1' }]) })
    expect(await screen.findByText('已定稿 v0.1 · 以后对话默认引用这一版')).not.toBeNull()
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, sessionId: 'd1' }) })
    expect(String(opened.at(-1)?.draft)).toContain('LZX_remember')
  })

  it('saves the user’s own edit with the version it started from', async () => {
    mount('doc:客服Agent/PRD.md')
    await screen.findByText(/首版只做查询/u)
    fireEvent.click(screen.getByRole('button', { name: '自己编辑' }))
    const editor = await screen.findByRole('textbox', { name: '文档 Markdown' })
    fireEvent.change(editor, { target: { value: '# PRD\n我自己改的' } })
    fireEvent.click(screen.getByRole('button', { name: '完成编辑' }))
    await waitFor(() => { expect(posted('/aipm/mutate')).toEqual([{ op: 'save', project: '客服Agent', file: 'PRD.md', markdown: '# PRD\n我自己改的', version: 'h1' }]) })
    expect(await screen.findByText('已保存你的修改')).not.toBeNull()
  })

  it('blocks own editing while revisions are pending', async () => {
    fixture.proposals = [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: fixture.markdown, after: '# PRD\n改了\n结尾', version: 'h1', status: 'pending' }]
    mount('doc:客服Agent/PRD.md')
    await screen.findByRole('status')
    fireEvent.click(screen.getByRole('button', { name: '自己编辑' }))
    expect(await screen.findByText('先处理 HELM 的修订，再自己编辑')).not.toBeNull()
    expect(screen.queryByRole('textbox', { name: '文档 Markdown' })).toBeNull()
  })

  it('prefills a PRD review request from the 评审 tab', async () => {
    const view = mount('doc:客服Agent/PRD.md')
    await waitFor(() => { expect(opened.length).toBeGreaterThan(0) })
    setRows([{ id: 'd1', cwd: PROJECT, blank: false, retainedBy: { mainView: 1 } }])
    ready({ path: PROJECT, sessionId: 'd1', requestId: opened[0]?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-status="ready"]')).not.toBeNull() })
    fireEvent.click(screen.getByRole('tab', { name: '评审' }))
    fireEvent.click(await screen.findByRole('button', { name: '让 HELM 评审' }))
    expect(opened.at(-1)).toMatchObject({ path: PROJECT, sessionId: 'd1', draft: '按 PRD 评审清单评审这份文档，列出阻塞/重要/建议问题', replaceDraft: true })
    expect(screen.getByRole('tab', { name: '和 HELM 改' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('stage strip', () => {
  it('shows finalized, draft and missing stages', async () => {
    fixture.files = ['问题定义卡.md', 'PRD-客服.md']
    fixture.docs = { '问题定义卡.md': { ver: 'v0.1', final: true, dirty: false, finalizedAt: 1 } }
    const view = mount('project:客服Agent')
    await screen.findByText('梳理进度')
    const states = [...view.container.querySelectorAll('[data-stage-state]')].map(item => item.getAttribute('data-stage-state'))
    expect(states).toEqual(['done', 'none', 'none', 'none', 'doing', 'none', 'none', 'none'])
    expect(screen.getByText('+ 一起写竞品分析')).not.toBeNull()
  })

  it('opens a missing stage document beside a conversation drafting it', async () => {
    const view = mount('project:客服Agent')
    fireEvent.click(await screen.findByText('+ 一起写问题定义卡'))
    await waitFor(() => { expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('doc') })
    expect(screen.getByText('还没有内容')).not.toBeNull()
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, newSession: true, replaceDraft: true }) })
    expect(String(opened.at(-1)?.draft)).toContain('问题澄清与定义')
    expect(String(opened.at(-1)?.draft)).toContain('谁在什么场景遇到什么问题？')
  })

  it('shows a notice instead of creating a document in read-only mode', async () => {
    fixture.readOnly = true
    const view = mount('project:客服Agent')
    fireEvent.click(await screen.findByText('+ 一起写问题定义卡'))
    expect(await screen.findByText('只读模式：不会新建「问题定义卡」；切回「写入前确认」后再一起写')).not.toBeNull()
    expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('project')
  })
})

describe('conversation hero styles', () => {
  // Rules hiding hero parts must leave the input bar and dock of the same composer stack visible.
  const sources = ['../src/client/pages/HomePage.module.css', '../src/client/pages/DocView.module.css']
    .map(path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
  const selectors = sources.flatMap(source => [...source.matchAll(/:global\((div:has\((?:[^{}]*?)\))\)\s*\{\s*display:\s*none;/gu)].map(match => match[1] ?? ''))

  it('hides the greeting and workspace row but not the input', () => {
    expect(selectors.length).toBeGreaterThanOrEqual(4)
    document.body.innerHTML = `<div data-slot="conversation.composer"><div><div class="stack">
      <div id="hero"><div><div><span><div data-slot="conversation.hero.brand.mark"></div></span></div></div></div>
      <div id="workspace"><button></button><div data-slot="conversation.hero.workspace"></div></div>
      <div id="dock" data-slot="conversation.input.dock"></div>
      <div id="bar" data-slot="conversation.composer.bar"><textarea></textarea></div>
    </div></div></div>`
    const hidden = (id: string): boolean => {
      for (let element: Element | null = document.getElementById(id); element !== null; element = element.parentElement) {
        const current = element
        if (selectors.some(selector => current.matches(selector))) return true
      }
      return false
    }
    expect(hidden('hero')).toBe(true)
    expect(hidden('workspace')).toBe(true)
    expect(hidden('dock')).toBe(false)
    expect(hidden('bar')).toBe(false)
  })
})

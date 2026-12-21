// @vitest-environment jsdom
/** Long-term memory UI: decoding, the memory page, inbox suggestions, the folder card and the composer memory menu over a mocked Host. */
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { decodeMemoryState, siminMemoryStore } from '../src/client/memory-api.ts'
import { ComposerMemory, HomeMemoryNote, InboxMemory, ProjectMemoryCard } from '../src/client/memory-seats.tsx'
import { MemoryPage } from '../src/client/pages/MemoryPage.tsx'
import { SIMIN_DEFAULT_SETTINGS } from '../src/client/simin-api.ts'
import type { SiminProject, SiminSettings, SiminSnapshot } from '../src/client/simin-api.ts'
import { deriveInbox } from '../src/client/simin-model.ts'
import { siminExtensions } from '../src/client/simin-extensions.tsx'
import { siminZh } from '../src/client/simin-locales.ts'
import { SiminShellContext } from '../src/client/shell-api.ts'
import type { SiminChatStatus, SiminShellApi } from '../src/client/shell-api.ts'
import { SIMIN_MEMORY_FOCUS_EVENT } from '../src/client/simin-state.ts'
import { initialTabState } from '../src/client/tabs-state.ts'
import type { SiminTabKey } from '../src/client/tabs-state.ts'

const dictionary: Record<string, string> = siminZh
const t = (key: string, params?: Record<string, unknown>): string =>
  (dictionary[key] ?? key).replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] as string | number | undefined ?? ''))

const project: SiminProject = {
  name: '客服', path: '/root/projects/客服', documents: [], files: [], docs: {},
  records: { decisions: [], evidence: [], reqs: [], todos: [] },
}
const memory = {
  me: [
    { id: 'm1', scope: 'me', type: '写作偏好', text: '周报先写结论', source: '对话', at: Date.UTC(2026, 9, 12) },
    { id: 'm2', scope: 'me', type: '工作规则', text: '证据不编造数字', source: '手动添加', at: Date.UTC(2026, 9, 13) },
  ],
  projects: {
    客服: [{ id: 'p1', scope: 'project', project: '客服', type: '约束', text: '金额动作要人工确认', source: '决策', at: 1 }],
  },
  pending: [{ id: 's1', scope: 'project', project: '客服', type: '已确认结论', text: '首版只接 IM', source: 'PRD 定稿', at: 1, reason: '定稿' }],
  forgotten: [{ id: 'f1', scope: 'me', type: '同事', text: '陈曦负责评测', source: '对话', at: 1 }],
  skippedSessions: ['skipped-session'],
  paths: { me: '/support/memory/me.md', projectsRoot: '/root/projects' },
}

let posts: Record<string, unknown>[]
let api: { notify: Mock<SiminShellApi['notify']>; saveSettings: Mock<SiminShellApi['saveSettings']>; openMemory: Mock<SiminShellApi['openMemory']> }
beforeEach(() => {
  posts = []
  api = { notify: vi.fn<SiminShellApi['notify']>(), saveSettings: vi.fn<SiminShellApi['saveSettings']>(), openMemory: vi.fn<SiminShellApi['openMemory']>() }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.body !== undefined) posts.push(JSON.parse(init.body as string) as Record<string, unknown>)
    const data = url === '/aipm/memory' && init?.body === undefined ? memory : { ok: true }
    return { ok: true, json: async () => data }
  }))
})
afterEach(() => {
  cleanup()
  siminMemoryStore.reset()
  vi.unstubAllGlobals()
})

function shellApi(overrides: Partial<SiminShellApi>): SiminShellApi {
  const snapshot: SiminSnapshot = { root: '/root/projects', home: null, projects: [], trash: [], proposals: [], settings: SIMIN_DEFAULT_SETTINGS }
  return {
    t, snapshot, loading: false,
    sessions: { ids: [], byId: {}, phase: 'ready', projectionsBySession: {} },
    inbox: deriveInbox(overrides.snapshot ?? snapshot),
    prefs: { remember: false, autoOpen: false, reduced: false, sendMode: 'enter' }, setPrefs: vi.fn(),
    tabs: initialTabState(), pins: [],
    linkedProject: undefined, linkProject: vi.fn(), panel: vi.fn(), search: vi.fn(),
    open: vi.fn(), navigate: vi.fn(), replace: vi.fn(), close: vi.fn(), pin: vi.fn(), unpin: vi.fn(), resetPins: vi.fn(),
    notify: vi.fn(), notifyKey: vi.fn(), errorText: () => '', refresh: vi.fn(async () => {}), begin: vi.fn(),
    openMainThread: vi.fn(), newTopic: vi.fn(), shown: undefined, showSession: vi.fn(),
    drafts: new Set(), openDraft: vi.fn(), openMemory: vi.fn(), homeDraft: vi.fn(),
    chatStatus: 'ready', retryChat: vi.fn(), saveSettings: vi.fn(), sidebarCollapsed: false, toggleSidebar: vi.fn(), copy: vi.fn(),
    ...overrides,
  }
}

function Shell({ children, settings = SIMIN_DEFAULT_SETTINGS, shown, chatStatus = 'ready', active }: { children: ReactNode; settings?: SiminSettings; shown?: string; chatStatus?: SiminChatStatus; active?: SiminTabKey }) {
  const value = shellApi({
    snapshot: { root: '/root/projects', home: null, projects: [project], trash: [], proposals: [], settings },
    notify: api.notify, errorText: () => 'io', saveSettings: api.saveSettings, openMemory: api.openMemory,
    shown, chatStatus,
    ...active === undefined ? {} : { tabs: { ...initialTabState(), tabs: ['home', active], active } },
  })
  return <SiminShellContext.Provider value={value}>{children}</SiminShellContext.Provider>
}

describe('memory decoding', () => {
  it('keeps well-formed items and drops malformed ones', () => {
    const state = decodeMemoryState({
      me: [{ id: 'a', text: '一屏', type: '写作偏好', source: '对话', at: 3 }, { id: 4 }, 'x'],
      projects: { 客服: [{ id: 'b', scope: 'project', project: '客服', text: '约束' }], 坏: 'x' },
      pending: [{ id: 'c', scope: 'project', project: '客服', text: '建议', reason: '定稿' }],
      skippedSessions: ['s', 1],
      paths: { me: '/m/me.md' },
    })
    expect(state.me).toEqual([{ id: 'a', scope: 'me', type: '写作偏好', text: '一屏', source: '对话', at: 3 }])
    expect(state.projects).toEqual({ 客服: [{ id: 'b', scope: 'project', project: '客服', type: '', text: '约束', source: '', at: 0 }], 坏: [] })
    expect(state.pending[0]?.reason).toBe('定稿')
    expect(state.forgotten).toEqual([])
    expect(state.skippedSessions).toEqual(['s'])
    expect(state.paths).toBeNull()
  })

  it('reads an older Host without memory as empty', () => {
    expect(decodeMemoryState({ ok: true })).toEqual({ me: [], projects: {}, pending: [], forgotten: [], skippedSessions: [], paths: null })
  })
})

describe('memory page', () => {
  it('groups personal memory by type with sources and the storage path', async () => {
    render(<Shell><MemoryPage /></Shell>)
    expect(await screen.findByText('周报先写结论')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '写作偏好' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: '工作规则' })).toBeTruthy()
    expect(screen.getByText('/support/memory/me.md')).toBeTruthy()
    expect(screen.getByText('等你确认 · 1')).toBeTruthy()
  })

  it('accepts an edited suggestion and dismisses one', async () => {
    render(<Shell><MemoryPage /></Shell>)
    const row = (await screen.findByText('首版只接 IM')).closest('div') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: '修改' }))
    fireEvent.change(screen.getByRole('textbox', { name: '记忆内容' }), { target: { value: '首版只接 Web 与 IM' } })
    fireEvent.click(screen.getByRole('button', { name: '记住' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'accept', id: 's1', text: '首版只接 Web 与 IM' }) })
    expect(api.notify).toHaveBeenCalledWith('已记住：首版只接 Web 与 IM')
    fireEvent.click(screen.getByRole('button', { name: '忽略' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'dismiss', id: 's1' }) })
  })

  it('forgets an item and restores it from the toast', async () => {
    render(<Shell><MemoryPage /></Shell>)
    const row = (await screen.findByText('周报先写结论')).closest('div') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: '忘掉' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'forget', id: 'm1', scope: 'me' }) })
    fireEvent.click(await screen.findByText('撤销'))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'restore', id: 'm1' }) })
  })

  it('restores a recently forgotten item', async () => {
    render(<Shell><MemoryPage /></Shell>)
    fireEvent.click(await screen.findByRole('button', { name: /最近忘掉 · 1/u }))
    const row = screen.getByText('陈曦负责评测').closest('div') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: /恢复/u }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'restore', id: 'f1' }) })
  })

  it('adds and edits project memory in the focused project section', async () => {
    render(<Shell><MemoryPage /></Shell>)
    await screen.findByText('周报先写结论')
    act(() => { window.dispatchEvent(new CustomEvent(SIMIN_MEMORY_FOCUS_EVENT, { detail: '客服' })) })
    expect(screen.getByRole('tab', { name: /客服/u }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('projects/客服/.simin/memory.md', { exact: false })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: '记忆类型' }), { target: { value: '术语' } })
    fireEvent.change(screen.getByRole('textbox', { name: '写一条要记住的内容…' }), { target: { value: '高意向 = 主动问价' } })
    fireEvent.click(screen.getByRole('button', { name: /添加/u }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'add', scope: 'project', project: '客服', type: '术语', text: '高意向 = 主动问价' }) })
    const row = screen.getByText('金额动作要人工确认').closest('div') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: '修改' }))
    fireEvent.change(screen.getByRole('textbox', { name: '记忆内容' }), { target: { value: '退款动作要人工确认' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'update', id: 'p1', scope: 'project', project: '客服', text: '退款动作要人工确认' }) })
  })

  it('switches suggestion and default-memory settings', async () => {
    render(<Shell><MemoryPage /></Shell>)
    await screen.findByText('周报先写结论')
    fireEvent.click(screen.getByRole('switch', { name: '自动提出记忆建议' }))
    expect(api.saveSettings).toHaveBeenCalledWith({ memorySuggest: false })
    fireEvent.click(screen.getByRole('switch', { name: '默认不带记忆' }))
    expect(api.saveSettings).toHaveBeenCalledWith({ memoryOff: true })
  })
})

describe('memory seats', () => {
  it('counts suggestions for the inbox and confirms them in place', async () => {
    function Count() { return <span data-testid="count">{siminExtensions.useMemoryPendingCount()}</span> }
    render(<Shell><Count /><InboxMemory /></Shell>)
    await waitFor(() => { expect(screen.getByTestId('count').textContent).toBe('1') })
    expect(screen.getByText('记忆建议')).toBeTruthy()
    expect(screen.getByText('客服 · PRD 定稿 · 理由：定稿')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /记住/u }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'accept', id: 's1' }) })
  })

  it('previews project memory and waiting suggestions on the folder card', async () => {
    render(<Shell><ProjectMemoryCard project={project} /></Shell>)
    expect(await screen.findByText('金额动作要人工确认')).toBeTruthy()
    expect(screen.getByText('1 条')).toBeTruthy()
    expect(screen.getByText('1 条待确认')).toBeTruthy()
  })

  it('shows what the conversation carries and skips memory for the shown session', async () => {
    render(<Shell shown="live-session"><ComposerMemory project="客服" /></Shell>)
    fireEvent.click(await screen.findByRole('button', { name: '记忆' }))
    expect(await screen.findByText('客服 · 项目记忆 1 条')).toBeTruthy()
    expect(screen.getByText('关于你 · 2 条')).toBeTruthy()
    expect(screen.getByText('记忆 · 3 条')).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '这次不带记忆' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'skipSession', sessionId: 'live-session', skip: true }) })
    expect(api.notify).toHaveBeenCalledWith('这个对话不带记忆：只用你在这里说的内容')
  })

  it('turns a skipped session back on and respects the global default', async () => {
    const { unmount } = render(<Shell shown="skipped-session"><ComposerMemory project="客服" /></Shell>)
    expect(await screen.findByText('不带记忆')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '记忆' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '这次不带记忆' }))
    await waitFor(() => { expect(posts).toContainEqual({ op: 'skipSession', sessionId: 'skipped-session', skip: false }) })
    unmount()
    posts = []
    render(<Shell shown="live-session" settings={{ ...SIMIN_DEFAULT_SETTINGS, memoryOff: true }}><ComposerMemory /></Shell>)
    expect(screen.getByText('不带记忆')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '记忆' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '这次不带记忆' }))
    expect(api.notify).toHaveBeenCalledWith('已设置默认不带记忆，先在记忆页或设置里打开')
    expect(posts.filter(body => body.op === 'skipSession')).toEqual([])
  })

  it('tells home what new conversations remember, or that memory is left out by default', async () => {
    const { unmount } = render(<Shell><HomeMemoryNote finals={3} /></Shell>)
    expect(await screen.findByText('记得关于你的 2 条记忆、1 个项目的记忆和 3 篇已定稿文档')).toBeTruthy()
    unmount()
    render(<Shell settings={{ ...SIMIN_DEFAULT_SETTINGS, memoryOff: true }}><HomeMemoryNote finals={3} /></Shell>)
    expect(screen.getByText('对话默认不带记忆')).toBeTruthy()
  })

  it('leaves the previously shown session alone on a project folder tab', async () => {
    render(<Shell shown="live-session" active="project:客服"><ComposerMemory project="客服" /></Shell>)
    fireEvent.click(await screen.findByRole('button', { name: '记忆' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '这次不带记忆' }))
    expect(api.notify).toHaveBeenCalledWith('对话接上后才能设置')
    expect(posts.filter(body => body.op === 'skipSession')).toEqual([])
  })
})

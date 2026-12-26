// @vitest-environment jsdom
/** Shell behavior over a mocked local Host and Session list. */
import { useSyncExternalStore } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { ShortcutRegistry } from '../../shortcuts/src/client/registry.ts'
import { HelmShell } from '../src/client/HelmShell.tsx'
import { registerHelmShortcuts } from '../src/client/helm-commands.ts'
import { helmZh } from '../src/client/helm-locales.ts'
import type { HelmSessionList } from '../src/client/helm-model.ts'

const dictionary: Record<string, string> = helmZh
const t = (key: string, params?: Record<string, unknown>): string =>
  (dictionary[key] ?? key).replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] as string | number | undefined ?? ''))
const PROJECT = '/root/projects/客服Agent'
const HOME = '/root/.helm/home'
const state = {
  root: '/root/projects',
  home: HOME,
  projects: [{
    name: '客服Agent', path: '/root/projects/客服Agent', documents: ['PRD.md'],
    files: [{ name: 'PRD.md', modifiedAt: 1, bytes: 3, preview: '首版只做查询', kind: 'document' }],
    docs: { 'PRD.md': { ver: 'v0.3', final: true, dirty: false, finalizedAt: 1 } },
    records: {
      decisions: [{ id: 'd1', text: '首版做不做自动退款', status: 'pending', createdAt: 1, options: ['不做', '做'] }],
      todos: [{ id: 't1', text: '补评测口径', status: 'open', createdAt: 1 }],
    },
  }],
  trash: [],
  proposals: [{ id: 'p1', project: '客服Agent', file: 'PRD.md', sessionId: 's', createdAt: 1, before: 'a', after: 'b', version: 'x', status: 'pending' }],
  settings: { readOnly: false, memoryOff: false, memorySuggest: true },
}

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
type FetchFixture = (url: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>
let fetchMock: ReturnType<typeof vi.fn<FetchFixture>>
let opened: Record<string, unknown>[]
const onOpen = (event: Event): void => { opened.push((event as CustomEvent<Record<string, unknown>>).detail) }
function ready(detail: Record<string, unknown>): void {
  act(() => { window.dispatchEvent(new CustomEvent('aipm-workspace-ready', { detail })) })
}
let registry: ShortcutRegistry
let releaseShortcuts: () => void
/** Deliver a Desktop macOS key combination through the shortcut service, as the native keyboard bridge does. */
function press(code: string): string {
  let status = ''
  const gesture = { code, meta: true, control: false, alt: false, shift: false, repeat: false, composing: false, defaultPrevented: false }
  act(() => { status = registry.dispatch(gesture, { region: 'page', modal: null, target: null }, () => {}).status })
  return status
}
function mount() {
  return render(<HelmShell chat={<div data-testid="conversation" />} nativeSettings={null} useSessions={useSessions} t={t} />)
}

beforeEach(() => {
  registry = new ShortcutRegistry('desktop', 'macos')
  releaseShortcuts = registerHelmShortcuts({ register: command => registry.register(command) }, key => key)
  localStorage.clear()
  localStorage.setItem('aipm.helm.preferences.v1', JSON.stringify({ reduced: true }))
  opened = []
  window.addEventListener('aipm-open-project', onOpen)
  setRows([])
  fetchMock = vi.fn<FetchFixture>(async (url: string, init?: RequestInit) => {
    const body = init?.body === undefined ? undefined : JSON.parse(init.body as string) as Record<string, unknown>
    const data = url === '/aipm/state' ? state
      : url === '/aipm/settings' ? { ...state.settings, ...body }
        : url.startsWith('/aipm/search') ? { items: [] }
          : { ok: true }
    return { ok: true, json: async () => data }
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  releaseShortcuts()
  window.removeEventListener('aipm-open-project', onOpen)
  vi.unstubAllGlobals()
})

describe('HELM shell', () => {
  it('uses HELM branding, existing workspace data and the four meanings', async () => {
    mount()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toContain('LZX')
    expect(await screen.findByRole('button', { name: /客服Agent.*PRD.*核对修订/u })).not.toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: '关于 HELM' })[0]!)
    const brand = await screen.findByRole('dialog')
    for (const label of ['Hub','Execution','Leadership','Momentum']) expect(within(brand).getByText(new RegExp(label,'u'))).not.toBeNull()
    expect(screen.queryByText('重置演示')).toBeNull()
  })

  it('links an empty home session without submitting it or reusing it as the document editor', async () => {
    mount()
    await waitFor(() => { expect(opened.length).toBe(1) })
    setRows([{ id: 'h1', cwd: HOME, blank: true, retainedBy: { mainView: 1 } }])
    ready({ path: HOME, sessionId: 'h1', requestId: opened[0]?.requestId })
    fireEvent.click(await screen.findByRole('button', { name: '关联项目' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button',{ name: /^客服Agent/u }))
    expect(opened.at(-1)).toMatchObject({ path: PROJECT, fromHome: 'h1', newSession: true })
    setRows([{ id: 'h2', cwd: PROJECT, blank: true, retainedBy: { mainView: 1 } }])
    ready({ path: PROJECT, sessionId: 'h2', requestId: opened.at(-1)?.requestId })
    fireEvent.click(await screen.findByRole('button', { name: '写需求' }))
    await waitFor(() => { expect(opened.at(-1)).toMatchObject({ path: PROJECT, reservedHome: 'h2' }) })
    expect(opened.some(row => row.submit)).toBe(false)
  })

  it('opens a fresh standalone conversation on the home tab and becomes a conversation tab after the first message', async () => {
    const view = mount()
    await waitFor(() => { expect(opened.some(item => item.path === HOME && item.newSession === true)).toBe(true) })
    const request = opened.find(item => item.path === HOME)
    // A reused blank Session must not bring back an old unsent draft.
    expect(request).toMatchObject({ draft: '', replaceDraft: true })
    expect(view.container.querySelector('[data-status="loading"]')).not.toBeNull()
    setRows([{ id: 'h1', cwd: HOME, blank: true, retainedBy: { mainView: 1 } }])
    ready({ path: HOME, sessionId: 'h1', requestId: request?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-status="ready"]')).not.toBeNull() })
    expect(view.container.querySelector('[data-helm-chat-slot] [data-testid="conversation"]')).not.toBeNull()
    setRows([{ id: 'h1', cwd: HOME, blank: false, displayTitle: '今天要处理什么', retainedBy: { mainView: 1 } }])
    await waitFor(() => { expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('chat') })
    expect(JSON.parse(localStorage.getItem('aipm.helm.tabs.v1') ?? '{}')).toMatchObject({ tabs: ['chat:h1'], active: 'chat:h1' })
    expect(screen.getAllByText('今天要处理什么').length).toBeGreaterThan(0)
  })

  it('prefills the home conversation from a suggestion', async () => {
    mount()
    await waitFor(() => { expect(opened.length).toBe(1) })
    fireEvent.click(await screen.findByRole('button', { name: '全部工具' }))
    fireEvent.click(await screen.findByRole('button', { name: /今天有什么要我处理的/u }))
    expect(opened.at(-1)).toMatchObject({ path: HOME, newSession: true, draft: '今天有什么要我处理的' })
  })

  it('counts the inbox into the brief and badge and records a finished todo', async () => {
    const view = mount()
    fireEvent.click(await screen.findByRole('button', { name: '收件箱有 2 件事等你确认或拍板，还有 1 条待办。' }))
    await waitFor(() => { expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('inbox') })
    expect(screen.getByText('修订：PRD')).not.toBeNull()
    expect(screen.getByText('首版做不做自动退款')).not.toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: '完成' }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/aipm/records', expect.objectContaining({ method: 'POST', body: JSON.stringify({ op: 'update', project: '客服Agent', kind: 'todos', item: { id: 't1', status: 'done' } }) }))
    })
  })

  it('records a decision chosen in the inbox', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: '收件箱有 2 件事等你确认或拍板，还有 1 条待办。' }))
    fireEvent.click(await screen.findByText('首版做不做自动退款'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: '做' }))
    fireEvent.click(within(dialog).getByRole('button', { name: '确认拍板' }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/aipm/records', expect.objectContaining({ body: JSON.stringify({ op: 'update', project: '客服Agent', kind: 'decisions', item: { id: 'd1', status: 'decided', choice: '做' } }) }))
    })
  })

  it('sends the project folder composer into the main thread and opens it as a tab', async () => {
    const view = mount()
    fireEvent.click(await screen.findByText('常用与更多'))
    fireEvent.click(await screen.findByRole('button', { name: /客服Agent/u, expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: '打开文件夹' }))
    const composer = await screen.findByRole('textbox', { name: '主线对话' })
    fireEvent.change(composer, { target: { value: '起草问题定义卡' } })
    fireEvent.keyDown(composer, { key: 'Enter' })
    const request = opened.find(item => item.path === '/root/projects/客服Agent')
    expect(request).toMatchObject({ draft: '起草问题定义卡', replaceDraft: true, submit: true })
    expect(request?.newSession).toBeUndefined()
    setRows([{ id: 'm1', cwd: '/root/projects/客服Agent', retainedBy: { mainView: 1 } }])
    ready({ path: '/root/projects/客服Agent', sessionId: 'm1', requestId: request?.requestId })
    await waitFor(() => { expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('chat') })
    expect(screen.getAllByText('客服Agent · 主线').length).toBeGreaterThan(0)
    // The folder tab was a navigation page, so the main thread took its place.
    expect(JSON.parse(localStorage.getItem('aipm.helm.tabs.v1') ?? '{}')).toMatchObject({ tabs: ['home', 'chat:m1'], active: 'chat:m1' })
  })

  it('replaces navigation pages for in-page links and opens a separate tab with ⌘-click', async () => {
    const view = mount()
    await screen.findAllByText('客服Agent')
    fireEvent.click(screen.getByRole('button', { name: '我的项目' }))
    const page = () => view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')
    await waitFor(() => { expect(page()).toBe('projects') })
    const card = () => view.container.querySelector('[class*="folderCard"]')!
    const tabs = (): unknown => JSON.parse(localStorage.getItem('aipm.helm.tabs.v1') ?? '{}')
    fireEvent.click(card())
    await waitFor(() => { expect(tabs()).toMatchObject({ tabs: ['home', 'project:客服Agent'], active: 'project:客服Agent' }) })
    press('BracketLeft')
    await waitFor(() => { expect(tabs()).toMatchObject({ tabs: ['home', 'projects'], active: 'projects' }) })
    fireEvent.click(card(), { metaKey: true })
    await waitFor(() => { expect(tabs()).toMatchObject({ tabs: ['home', 'projects', 'project:客服Agent'], active: 'project:客服Agent' }) })
  })

  it('finds a project main thread in the palette by the label the sidebar shows', async () => {
    setRows([{ id: 'm1', cwd: '/root/projects/客服Agent', displayTitle: '梳理退款流程' }])
    mount()
    await screen.findAllByText('客服Agent')
    press('KeyK')
    const input = await screen.findByRole('textbox', { name: '命令面板' })
    fireEvent.change(input, { target: { value: '主线' } })
    expect(await screen.findByRole('option', { name: /客服Agent · 主线/u })).not.toBeNull()
  })

  it('opens a new home tab with ⌘T and returns to it with ⌘N', async () => {
    const view = mount()
    await screen.findAllByText('客服Agent')
    fireEvent.click(screen.getByRole('button', { name: '我的项目' }))
    const page = () => view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')
    await waitFor(() => { expect(page()).toBe('projects') })
    expect(press('KeyT')).toBe('handled')
    await waitFor(() => { expect(JSON.parse(localStorage.getItem('aipm.helm.tabs.v1') ?? '{}')).toMatchObject({ tabs: ['projects', 'home'], active: 'home' }) })
    press('BracketLeft')
    await waitFor(() => { expect(page()).toBe('projects') })
    press('KeyN')
    await waitFor(() => { expect(page()).toBe('home') })
    expect(JSON.parse(localStorage.getItem('aipm.helm.tabs.v1') ?? '{}')).toMatchObject({ tabs: ['projects', 'home'] })
  })

  it('opens the palette with ⌘K and opens the highlighted project', async () => {
    const view = mount()
    await screen.findAllByText('客服Agent')
    press('KeyK')
    const input = await screen.findByRole('textbox', { name: '命令面板' })
    fireEvent.change(input, { target: { value: '客服' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => { expect(view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')).toBe('project') })
  })

  it('navigates history with ⌘[ and ⌘] and closes the active tab with ⌘W through the shortcut service', async () => {
    const view = mount()
    await screen.findAllByText('客服Agent')
    fireEvent.click(screen.getByRole('button', { name: '我的项目' }))
    const page = () => view.container.querySelector('[data-helm-page]')?.getAttribute('data-helm-page')
    await waitFor(() => { expect(page()).toBe('projects') })
    press('BracketLeft')
    await waitFor(() => { expect(page()).toBe('home') })
    press('BracketRight')
    await waitFor(() => { expect(page()).toBe('projects') })
    press('KeyW')
    await waitFor(() => { expect(page()).toBe('home') })
  })

  it('pins the current tab and unpins a tile', async () => {
    mount()
    await screen.findAllByText('客服Agent')
    fireEvent.click(screen.getByRole('button', { name: '我的项目' }))
    fireEvent.click(screen.getByText('常用与更多'))
    fireEvent.click(screen.getByRole('button', { name: '固定当前分页' }))
    await waitFor(() => { expect(JSON.parse(localStorage.getItem('aipm.helm.pins.v1') ?? '[]')).toContain('projects') })
    fireEvent.click(screen.getAllByRole('button', { name: '取消固定' })[0]!)
    await waitFor(() => { expect(JSON.parse(localStorage.getItem('aipm.helm.pins.v1') ?? '[]')).not.toContain('inbox') })
  })

  it('switches the write mode through the Host settings', async () => {
    mount()
    await screen.findAllByText('客服Agent')
    fireEvent.click(screen.getAllByRole('button', { name: '写入方式' })[0]!)
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: '只读，不写入' }))
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith('/aipm/settings', expect.objectContaining({ body: JSON.stringify({ readOnly: true }) })) })
    expect((await screen.findAllByText('只读，不写入')).length).toBeGreaterThan(0)
  })
})

describe('HELM API and workflow pages', () => {
  it('opens the existing models section from the header', async () => {
    const callback = vi.fn<(event: CustomEvent<string>) => void>()
    window.addEventListener('aipm-open-settings', (e) => { callback(e as CustomEvent<string>) }, { once: true })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: '工作偏好' }))
    fireEvent.click(await screen.findByRole('button', { name: /^API 设置/u }))
    expect(callback.mock.calls[0]?.[0]?.detail).toBe('models')
  })
  it.each([[0, 'problem-definition'], [10, 'eval-design'], [11, 'delivery-check'], [12, 'iteration-review']] as const)(
    'routes method %i to the selected project without submitting', async (index, method) => {
      mount()
      fireEvent.click(await screen.findByRole('button', { name: '全部工具' }))
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^方法地图/u }))
      const methods = await screen.findAllByRole('button', { name: /使用方法/u })
      expect(methods).toHaveLength(13)
      fireEvent.change(screen.getByRole('combobox'), { target: { value: '客服Agent' } })
      fireEvent.click(methods[index]!)
      await waitFor(() => {
        expect(opened.at(-1)?.path).toBe(state.projects[0]?.path)
        expect(opened.at(-1)?.draft).toContain('/aipm-' + method)
      })
      expect(opened.at(-1)?.submit).not.toBe(true)
    })
  it('allows manual meeting notes when Feishu is signed out', async () => {
    mount()
    await screen.findByRole('button', { name: '收件箱有 2 件事等你确认或拍板，还有 1 条待办。' })
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ loggedIn: false }) })
    fireEvent.click(await screen.findByRole('button', { name: '整理会议' }))
    expect(await screen.findByText('待授权')).not.toBeNull()
    fireEvent.change(screen.getByLabelText('会议记录'), { target: { value: '本周确认第一版只读' } })
    fireEvent.click(screen.getByRole('button', { name: '让 AI 整理' }))
    expect(opened.at(-1)?.path).toBe(HOME)
    expect(opened.at(-1)?.draft).toContain('本周确认第一版只读')
    expect(opened.at(-1)?.submit).not.toBe(true)
  })
  it('shows the signed-in identity, switches to a month and imports one summary without sending it', async () => {
    mount()
    await screen.findByRole('button', { name: '收件箱有 2 件事等你确认或拍板，还有 1 条待办。' })
    const queue = (data: object) => fetchMock.mockResolvedValueOnce({ ok: true, json: async () => data })
    queue({ loggedIn: true, userName: '测试人员', loginCommand: 'lark-cli auth login' })
    fireEvent.click(await screen.findByRole('button', { name: '整理会议' }))
    expect(await screen.findByText(/用户已登录 · 测试人员/u)).not.toBeNull()
    const range = screen.getByRole('combobox', { name: '会议查询范围' })
    expect((range as HTMLSelectElement).value).toBe('7')
    queue({ rows: [], more: false })
    fireEvent.click(screen.getByRole('button', { name: '读取日历' }))
    expect(await screen.findByText(/这段时间没有可见记录/u)).not.toBeNull()
    fireEvent.change(range, { target: { value: '30' } })
    expect(screen.queryByText(/这段时间没有可见记录/u)).toBeNull()
    queue({ rows: [{ title: '项目会', at: 12345, token: 'test1234' }], more: false })
    fireEvent.click(screen.getByRole('button', { name: '读取妙记' }))
    await screen.findByText('项目会')
    expect(JSON.parse(fetchMock.mock.calls.at(-1)?.[1]?.body as string)).toEqual({ op: 'minutes', days: 30 })
    queue({ title: '项目会', summary: '先调研', todos: ['整理问题'] })
    fireEvent.click(screen.getByRole('button', { name: '导入摘要' }))
    await waitFor(() => { expect(screen.getByLabelText<HTMLTextAreaElement>('会议记录').value).toBe('## 项目会\n先调研\n- [ ] 整理问题') })
    expect(fetchMock.mock.calls.some(call => call[0] === '/aipm/mutate')).toBe(false)
    expect(opened.some(item => item.submit === true)).toBe(false)
  })
  it('shows a report only after generation and never silently overwrites a file', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: '全部工具' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^周报/u }))
    fireEvent.change(screen.getByLabelText('关联项目'), { target: { value: '客服Agent' } })
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ report: '只读试点', count: 1 }) })
    fireEvent.click(screen.getByRole('button', { name: '汇总周报' }))
    expect(await screen.findByDisplayValue('只读试点')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '保存为新文档' }))
    expect(fetchMock.mock.calls.find(call => call[0] === '/aipm/mutate')?.[1]?.body).toContain('"version":null')
  })
})

describe('HELM local feeds and timers', () => {
  const jobs = Object.fromEntries(['morning', 'weekly', 'minutes', 'radar', 'changes'].map(key => [key, { time: '09:00', enabled: false, last: 0, result: '', error: '' }]))
  const fixture = { jobs, keywords: 'agent', sources: ['openai'], news: [{ source: 'Test', title: 'Agent notes', url: 'https://example.org/notes', at: 0 }], failed: [] }
  async function show(name: string) {
    mount()
    await screen.findByRole('button', { name: '收件箱有 2 件事等你确认或拍板，还有 1 条待办。' })
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => fixture })
    fireEvent.click(screen.getByRole('button', { name: '全部工具' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: new RegExp('^' + name, 'u') }))
  }
  it('renders the real headline, filters a local watch term and files evidence only after selection', async () => {
    await show('情报')
    expect((await screen.findByRole('link', { name: 'Agent notes' })).getAttribute('href')).toBe('https://example.org/notes')
    expect(screen.queryByText('存为证据')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '命中关注词 · 1' }))
    fireEvent.change(screen.getByLabelText('关联项目'), { target: { value: '客服Agent' } })
    fireEvent.click(screen.getByRole('button', { name: '存为证据' }))
    expect(JSON.parse(fetchMock.mock.calls.find(call => call[0] === '/aipm/records')?.[1]?.body as string)).toMatchObject({
      project: '客服Agent', kind: 'evidence', item: { source: 'https://example.org/notes' },
    })
  })
  it('keeps timers off unless a saved update confirms the switch', async () => {
    await show('自动任务')
    expect(await screen.findAllByRole('switch')).toHaveLength(5)
    const enable = screen.getByRole('switch', { name: '晨间简报' }) as HTMLInputElement
    expect(enable.checked).toBe(false)
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({
      ...fixture, jobs: { ...jobs, morning: { ...jobs.morning, enabled: true } },
    }) })
    fireEvent.click(enable)
    await waitFor(() => { expect(enable.checked).toBe(true) })
    expect(JSON.parse(fetchMock.mock.calls.at(-1)?.[1]?.body as string)).toMatchObject({ op: 'schedule', enabled: true, time: '09:00', job: 'morning' })
  })
})

/** LZX long-term memory: Markdown storage, `/aipm/memory`, the remember tool and the logged turn snapshot. */
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry, { agentEvents, type Agent } from '@deepseek-ai/dsh-agent'
import { createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import { createScope } from '@deepseek-ai/dsh-scope'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { createSiminWorkbench, handleAipmRequest, type SiminWorkbench } from '../src/aipm-products.ts'
import { SiminEvents, siminChangeScope } from '../src/simin-events.ts'
import {
  parseSiminMemory, renderSiminMemory, renderSiminMemoryContext, siminMemoryItems, siminWorkspace,
  SIMIN_MEMORY_EMPTY_TEXT, SIMIN_MEMORY_OFF_TEXT,
} from '../src/simin-memory.ts'
import {
  installSiminMemory, planSiminMemory, siminMemoryHash, siminMemoryPrompt, siminRememberTool,
  SIMIN_MEMORY_SOURCE, SIMIN_SUGGEST_OFF_REASON,
} from '../src/simin-memory-agent.ts'

let parent: string
let root: string
let memoryRoot: string
let workbench: SiminWorkbench
let server: Server
let base: string

beforeEach(async () => {
  parent = await mkdtemp(join(tmpdir(), 'simin-memory-'))
  root = join(parent, 'projects')
  memoryRoot = join(parent, 'support', 'memory')
  await mkdir(root)
  workbench = createSiminWorkbench(root, { memoryRoot })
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
  await rm(parent, { recursive: true, force: true })
})

interface Row { id: string; scope: string; project?: string; type: string; text: string; source: string; at: number; reason?: string }
interface MemoryState {
  me: Row[]
  projects: Record<string, Row[]>
  pending: Row[]
  forgotten: Row[]
  skippedSessions: string[]
  paths: { me: string; projectsRoot: string }
}
async function call(body?: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const response = await fetch(`${base}/aipm/memory`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) })
  return { status: response.status, json: await response.json() as Record<string, unknown> }
}
async function state(): Promise<MemoryState> { return await (await fetch(`${base}/aipm/memory`)).json() as MemoryState }

describe('memory Markdown', () => {
  const handWritten = [
    '# 记忆',
    '',
    '我自己写的说明，不属于任何类型。',
    '',
    '## 写作偏好',
    '',
    '- 周报控制在一屏',
    '- 先写结论 <!-- simin:{"id":"u2","source":"对话","at":5} -->',
    '  续行也要保留',
    '',
    '## 我的私人清单',
    '',
    '- 不要被解析的条目',
    '',
    '## 同事',
    '* 王磊：研发负责人',
    '',
  ].join('\n')

  it('parses hand-written lines with stable ids and keeps unknown sections verbatim', () => {
    const doc = parseSiminMemory(handWritten, 'me', 42)
    const items = siminMemoryItems(doc, 'me')
    expect(items.map(item => [item.type, item.text, item.source, item.at])).toEqual([
      ['写作偏好', '周报控制在一屏', '手动', 42],
      ['写作偏好', '先写结论', '对话', 5],
      ['同事', '王磊：研发负责人', '手动', 42],
    ])
    expect(items[1]?.id).toBe('u2')
    expect(items[0]?.id).toMatch(/^h[0-9a-f]{12}$/u)
    expect(siminMemoryItems(parseSiminMemory(handWritten, 'me', 7), 'me')[0]?.id).toBe(items[0]?.id)
    const rendered = renderSiminMemory(doc)
    expect(rendered).toContain('先写结论 <!-- LZX:{"id":"u2","source":"对话","at":5} -->')
    expect(rendered).toContain('我自己写的说明，不属于任何类型。')
    expect(rendered).toContain('## 我的私人清单\n\n- 不要被解析的条目\n')
    expect(rendered).toContain('  续行也要保留')
    expect(rendered).toContain(`- 周报控制在一屏 <!-- LZX:{"id":"${items[0]?.id ?? ''}","source":"手动","at":42} -->`)
    expect(rendered.endsWith('\n') && !rendered.endsWith('\n\n')).toBe(true)
    // A rendered document parses back to the same items.
    expect(siminMemoryItems(parseSiminMemory(rendered, 'me', 0), 'me')).toEqual(items)
  })

  it('keeps comment-breaking characters inside the JSON and gives duplicate lines distinct ids', () => {
    const doc = parseSiminMemory('## 约束\n- 同一条\n- 同一条\n', 'project', 1)
    const ids = siminMemoryItems(doc, 'project').map(item => item.id)
    expect(new Set(ids).size).toBe(2)
    const section = doc.sections[0]
    if (section?.entries[1]?.kind !== 'item') throw new Error('missing item')
    section.entries[1] = { ...section.entries[1], source: '会议 --> <b>' }
    const reparsed = siminMemoryItems(parseSiminMemory(renderSiminMemory(doc), 'project', 0), 'project', 'p')
    expect(reparsed.map(item => item.source)).toEqual(['手动', '会议 --> <b>'])
  })
})

describe('/aipm/memory', () => {
  it('adds, updates, forgets and restores personal and project memory in Markdown files', async () => {
    await workbench.files.create('客服')
    const me = await call({ op: 'add', scope: 'me', type: '写作偏好', text: '周报先写结论', source: '记忆页' })
    expect(me.status).toBe(200)
    const meItem = me.json.item as Row
    expect(meItem).toMatchObject({ scope: 'me', type: '写作偏好', text: '周报先写结论', source: '记忆页' })
    const project = (await call({ op: 'add', scope: 'project', project: '客服', type: '约束', text: '金额动作要人工确认' })).json.item as Row
    expect(project).toMatchObject({ scope: 'project', project: '客服', source: '手动添加' })
    expect(await readFile(join(memoryRoot, 'me.md'), 'utf8')).toBe(
      `# 记忆\n\n## 写作偏好\n\n- 周报先写结论 <!-- LZX:{"id":"${meItem.id}","source":"记忆页","at":${String(meItem.at)}} -->\n`)
    expect(await readFile(join(root, '客服', '.simin', 'memory.md'), 'utf8')).toContain('## 约束\n\n- 金额动作要人工确认 <!-- LZX:')
    // Same text in the same type is not duplicated.
    expect(((await call({ op: 'add', scope: 'me', type: '写作偏好', text: '周报先写结论' })).json.item as Row).id).toBe(meItem.id)

    expect((await call({ op: 'update', id: meItem.id, scope: 'me', text: '周报一屏，先写结论' })).json.item).toMatchObject({ id: meItem.id, text: '周报一屏，先写结论' })
    expect((await call({ op: 'update', id: meItem.id, scope: 'me', type: '工作规则' })).json.item).toMatchObject({ type: '工作规则' })
    expect((await call({ op: 'update', id: 'absent', scope: 'me', text: 'x' })).status).toBe(404)
    expect((await call({ op: 'add', scope: 'me', type: '约束', text: 'x' })).status).toBe(400)

    expect((await call({ op: 'forget', id: project.id, scope: 'project', project: '客服' })).json.item).toMatchObject({ id: project.id })
    let current = await state()
    expect(current.paths).toEqual({ me: join(memoryRoot, 'me.md'), projectsRoot: root })
    expect(current.projects).toEqual({ 客服: [] })
    expect(current.me.map(item => [item.type, item.text])).toEqual([['工作规则', '周报一屏，先写结论']])
    expect(current.forgotten.map(item => item.id)).toEqual([project.id])
    expect((await call({ op: 'restore', id: project.id })).json.item).toMatchObject({ id: project.id, text: '金额动作要人工确认' })
    current = await state()
    expect(current.projects['客服']?.map(item => item.id)).toEqual([project.id])
    expect(current.forgotten).toEqual([])
    expect((await call({ op: 'restore', id: project.id })).status).toBe(404)
  })

  it('suggests, accepts and dismisses pending memory, and records per-session opt-outs', async () => {
    await workbench.files.create('客服')
    const first = (await call({ op: 'suggest', scope: 'project', project: '客服', type: '已确认结论', text: '首版只接 IM', source: '定稿', reason: 'PRD 定稿' })).json.item as Row
    const second = (await call({ op: 'suggest', scope: 'project', project: '客服', type: '术语', text: '采纳率', source: '对话' })).json.item as Row
    expect((await call({ op: 'suggest', scope: 'project', project: '客服', type: '术语', text: '采纳率', source: '对话' })).json.item).toMatchObject({ id: second.id })
    expect((await call({ op: 'suggest', scope: 'project', project: '没有', type: '术语', text: 'x', source: '对话' })).status).toBe(404)
    let current = await state()
    expect(current.pending.map(item => [item.text, item.reason])).toEqual([['首版只接 IM', 'PRD 定稿'], ['采纳率', undefined]])
    expect(current.projects['客服']).toEqual([])
    const accepted = (await call({ op: 'accept', id: first.id, text: '首版只接 Web 与 App 内 IM' })).json.item as Row
    expect(accepted).toMatchObject({ id: first.id, scope: 'project', project: '客服', type: '已确认结论', text: '首版只接 Web 与 App 内 IM', source: '定稿' })
    expect(accepted).not.toHaveProperty('reason')
    expect((await call({ op: 'dismiss', id: second.id })).json).toEqual({ ok: true })
    expect((await call({ op: 'dismiss', id: second.id })).status).toBe(404)
    current = await state()
    expect(current.pending).toEqual([])
    expect(current.projects['客服']?.map(item => item.text)).toEqual(['首版只接 Web 与 App 内 IM'])

    expect((await call({ op: 'skipSession', sessionId: 's1', skip: true })).json).toEqual({ ok: true })
    await call({ op: 'skipSession', sessionId: 's2', skip: true })
    await call({ op: 'skipSession', sessionId: 's1', skip: false })
    expect((await state()).skippedSessions).toEqual(['s2'])
    expect((await call({ op: 'skipSession', sessionId: 's1' })).status).toBe(400)
    expect((await call({ op: 'unknown' })).status).toBe(400)
  })

  it('classifies memory metadata and watches a memory root outside the projects root', async () => {
    expect(siminChangeScope(join('.simin', 'memory-pending.json'))).toBe('memory')
    expect(siminChangeScope(join('.simin', 'memory', 'me.md'))).toBe('memory')
    expect(siminChangeScope(join('客服', '.simin', 'memory.md'))).toBe('memory')
    const events = new SiminEvents(workbench.files, { debounceMs: 20, heartbeatMs: 60_000 }, [{ path: memoryRoot, scope: 'memory' }])
    const chunks: string[] = []
    const res = {
      destroyed: false, writableEnded: false,
      writeHead: () => res, write: (chunk: string) => { chunks.push(chunk); return true }, end: () => {}, once: () => res,
    }
    events.connect(res as never)
    try {
      await new Promise(resolve => setTimeout(resolve, 50))
      await writeFile(join(memoryRoot, 'me.md'), '# 记忆\n')
      for (let i = 0; i < 100 && !chunks.some(chunk => chunk.includes('"memory"')); i += 1) await new Promise(resolve => setTimeout(resolve, 20))
      expect(chunks.some(chunk => chunk.includes('event: change') && chunk.includes('"scope":"memory"'))).toBe(true)
    } finally { events.close() }
  })
})

function sessionAgent(cwd: string, id: string): Agent {
  const session = Session.create(SessionId(id), undefined, { ...Session.create(SessionId(id)).header, cwd })
  return {
    id: SessionId(id), options: {}, session, inbox: {} as never, status: 'running', ctx: new Context(),
    send: () => {}, followup: () => {}, steer: () => {}, inject: () => { throw new Error('unused') }, cancel() {},
    runMaintenance: task => task(new AbortController().signal), whenIdle: () => Promise.resolve(),
  }
}
function execution(cwd: string | undefined): ToolRunContext {
  const exec: ToolRunContext = {
    callId: 'call' as never, rootCallId: 'call' as never, token: {} as never, name: 'LZX_remember', arguments: {},
    signal: new AbortController().signal, agent: { session: { id: 'session', header: { cwd } } } as never,
    deferContext: () => {}, concludeTurn: () => {},
  }
  return exec
}

describe('LZX_remember', () => {
  it('saves personal memory directly, suggests project memory, and refuses outside LZX workspaces', async () => {
    await workbench.files.create('客服')
    const tool = siminRememberTool(root, workbench.memory, workbench.settings)
    const render = (value: unknown): string => tool.output.render({}, value as never).map(block => block.type === 'text' ? block.text : '').join('')
    const saved = await tool.execute({ scope: 'me', type: '写作偏好', text: '以后周报的项目进展用表格' }, execution(join(root, '客服')))
    expect(saved).toMatchObject({ status: 'saved', label: '关于你 · 写作偏好' })
    expect(render(saved)).toBe('已记住（关于你 · 写作偏好）。LZX可以在记忆页撤销。')
    const suggested = await tool.execute({ scope: 'project', type: '约束', text: '涉及金额的动作必须人工确认', reason: '访谈' }, execution(join(root, '客服')))
    expect(suggested).toMatchObject({ status: 'suggested', label: '项目「客服」 · 约束' })
    expect(render(suggested)).toBe('已提交为项目记忆建议，等待LZX确认（项目「客服」 · 约束）。确认前不要当作已记住。')
    const current = await state()
    expect(current.me.map(item => [item.text, item.source])).toEqual([['以后周报的项目进展用表格', '对话']])
    expect(current.pending.map(item => [item.project, item.text, item.reason])).toEqual([['客服', '涉及金额的动作必须人工确认', '访谈']])
    expect(current.projects['客服']).toEqual([])

    await expect(tool.execute({ scope: 'me', type: '约束', text: 'x' }, execution(join(root, '客服')))).rejects.toThrow('scope me 的 type 只能是')
    await expect(tool.execute({ scope: 'me', type: '写作偏好', text: 'x' }, execution(parent))).rejects.toThrow('只能在 LZX 项目或独立对话里使用')
    const home = join(root, '.simin', 'home')
    expect(siminWorkspace(root, home)).toEqual({ kind: 'home' })
    await expect(tool.execute({ scope: 'project', type: '约束', text: 'x' }, execution(home))).rejects.toThrow('独立对话不属于任何项目')
    expect(await tool.execute({ scope: 'me', type: '同事', text: '王磊：研发负责人' }, execution(home))).toMatchObject({ status: 'saved' })

    await workbench.settings.update({ memorySuggest: false })
    const refused = await tool.execute({ scope: 'project', type: '术语', text: '采纳率' }, execution(join(root, '客服')))
    expect(refused).toEqual({ status: 'refused', label: '项目「客服」 · 术语', reason: SIMIN_SUGGEST_OFF_REASON })
    expect(render(refused)).toBe(`没有记住：${SIMIN_SUGGEST_OFF_REASON}`)
    expect((await state()).pending).toHaveLength(1)
  })

  it('is visible only to LZX sessions and leaves with the plugin', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt, {})
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(AgentRegistry)
    try {
      const agents: Agent[] = []
      for (const [id, cwd] of [['project', join(root, '客服')], ['home', join(root, '.simin', 'home')], ['other', parent]] as const) {
        const agent = sessionAgent(cwd, id)
        await ctx.plugin(Object.assign((inner: Context) => { Object.defineProperty(agent, 'ctx', { value: createScope(inner, agent).ctx }) },
          { inject: ['tools', 'systemPrompt'] }))
        agents.push(agent)
      }
      const fiber = await ctx.plugin((inner: Context) => { installSiminMemory(inner, root, workbench.memory, workbench.settings) })
      for (const agent of agents) await agentEvents(ctx, agent).serial('agent/created', { source: 'startup' })
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(agents.map(agent => ctx.tools.get('LZX_remember', agent) !== undefined)).toEqual([true, true, false])
      expect(ctx.tools.get('LZX_remember')).toBeUndefined()
      for (const agent of agents) expect(ctx.tools.get('simin_remember', agent)).toBeUndefined()
      const run = async (agent: Agent | undefined): Promise<{ text: string; isError: boolean }> => {
        const result = await ctx.tools.execute({
          signal: new AbortController().signal, callId: ToolCallId('c1'), name: 'LZX_remember',
          arguments: { scope: 'me', type: '工作规则', text: '证据不编造数字' }, ...(agent === undefined ? {} : { agent }),
        })
        return { text: result.content.map(block => block.type === 'text' ? block.text : '').join(''), isError: result.isError ?? false }
      }
      expect(await run(agents[0])).toEqual({ text: '已记住（关于你 · 工作规则）。LZX可以在记忆页撤销。', isError: false })
      expect((await run(agents[2])).isError).toBe(true)
      expect((await state()).me.map(item => item.text)).toEqual(['证据不编造数字'])
      await fiber.dispose()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(agents.map(agent => ctx.tools.get('LZX_remember', agent) !== undefined)).toEqual([false, false, false])
    } finally { await ctx.fiber.dispose() }
  })

  it('describes memory use in the project and home prompt sections', () => {
    const settings = { readOnly: false, memoryOff: false, memorySuggest: true }
    expect(siminMemoryPrompt({ kind: 'project', project: '客服' }, settings)).toContain('提出 1–3 条值得记住的项目记忆')
    expect(siminMemoryPrompt({ kind: 'project', project: '客服' }, { ...settings, memorySuggest: false })).toContain('scope project 会被拒绝')
    expect(siminMemoryPrompt({ kind: 'home' }, settings)).toContain('不使用 scope project')
    for (const workspace of [{ kind: 'project', project: '客服' }, { kind: 'home' }] as const) {
      const prompt = siminMemoryPrompt(workspace, settings)
      expect(prompt).toContain('LZX_remember')
      expect(prompt).not.toMatch(/simin/iu)
    }
  })
})

describe('memory context', () => {
  const item = (scope: 'me' | 'project', type: string, text: string) => ({ id: text, scope, type, text, source: '手动', at: 0 })
  it('renders the header with counts and grouped items', () => {
    const context = renderSiminMemoryContext([item('me', '写作偏好', '先写结论')], { name: '智能客服 Agent', items: [item('project', '约束', '金额要确认'), item('project', '目标与范围', '只做查询')] })
    expect(context.counts).toEqual({ me: 1, project: 2 })
    expect(context.text).toBe([
      '长期记忆（智能客服 Agent 2 条、关于你 1 条）。以下是LZX确认过的记忆，回答时优先遵守；用到某条时在回复里写明「应用记忆 · <摘要>」。',
      '', '## 项目记忆 · 智能客服 Agent', '### 目标与范围', '- 只做查询', '### 约束', '- 金额要确认',
      '', '## 关于你', '### 写作偏好', '- 先写结论',
    ].join('\n'))
    expect(renderSiminMemoryContext([]).text).toBe('')
  })

  it('plans snapshots only when the carried state changes', () => {
    const context = renderSiminMemoryContext([item('me', '写作偏好', '先写结论')])
    expect(planSiminMemory({ lastHash: null, off: false, context })).toEqual(context)
    expect(planSiminMemory({ lastHash: siminMemoryHash(context.text), off: false, context })).toBeUndefined()
    expect(planSiminMemory({ lastHash: null, off: true, context })).toBeUndefined()
    expect(planSiminMemory({ lastHash: siminMemoryHash(context.text), off: true, context })?.text).toBe(SIMIN_MEMORY_OFF_TEXT)
    expect(planSiminMemory({ lastHash: siminMemoryHash(SIMIN_MEMORY_OFF_TEXT), off: true, context })).toBeUndefined()
    const empty = renderSiminMemoryContext([])
    expect(planSiminMemory({ lastHash: null, off: false, context: empty })).toBeUndefined()
    expect(planSiminMemory({ lastHash: siminMemoryHash(context.text), off: false, context: empty })?.text).toBe(SIMIN_MEMORY_EMPTY_TEXT)
  })

  async function mount(): Promise<Context> {
    const ctx = new Context()
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(AgentRegistry)
    installSiminMemory(ctx, root, workbench.memory, workbench.settings)
    await new Promise(resolve => setTimeout(resolve, 0))
    return ctx
  }
  async function turn(ctx: Context, agent: Agent, number: number, step = 1): Promise<string[]> {
    const prompt = createUserMessage({ content: [{ type: 'text', text: `turn ${String(number)}` }], source: { kind: 'user' } })
    agent.session.append('turn/start', { turn: number })
    const decision = await agentEvents(ctx, agent).waterfall('agent/pre-step', { messages: [prompt], turn: number, step, signal: new AbortController().signal },
      () => Promise.resolve({ kind: 'enter' as const, messages: [prompt] }))
    if (decision.kind !== 'enter') throw new Error('rejected')
    for (const message of decision.messages) agent.session.append('user/message', message, { surfaceOp: 'append' })
    return decision.messages.map(message => message.source.kind)
  }

  it('logs one memory snapshot, repeats it only after a change, and withdraws it when memory is off', async () => {
    await workbench.files.create('客服')
    await workbench.memory.remember({ scope: 'me', type: '写作偏好', text: '先写结论' })
    await workbench.memory.remember({ scope: 'project', project: '客服', type: '约束', text: '金额要确认' })
    const ctx = await mount()
    try {
      const agent = sessionAgent(join(root, '客服'), 'memory-session')
      expect(await turn(ctx, agent, 1)).toEqual([SIMIN_MEMORY_SOURCE, 'user'])
      const logged = agent.session.snapshotEvents().find(event => event.type === 'user/message' && event.data.source.kind === SIMIN_MEMORY_SOURCE)
      if (logged?.type !== 'user/message' || logged.data.source.kind !== SIMIN_MEMORY_SOURCE) throw new Error('missing snapshot')
      expect(logged.data.source).toMatchObject({ kind: 'simin-memory', form: 'snapshot', counts: { me: 1, project: 1 }, project: '客服' })
      const text = logged.data.content[0]?.type === 'text' ? logged.data.content[0].text : ''
      expect(text.startsWith('长期记忆（客服 1 条、关于你 1 条）。')).toBe(true)
      expect(logged.data.source.form === 'snapshot' ? logged.data.source.sections : []).toEqual([{ name: 'LZX-memory', text }])

      expect(await turn(ctx, agent, 2)).toEqual(['user'])
      expect(await turn(ctx, agent, 2, 2)).toEqual(['user'])
      await workbench.memory.remember({ scope: 'me', type: '同事', text: '王磊：研发' })
      expect(await turn(ctx, agent, 3)).toEqual([SIMIN_MEMORY_SOURCE, 'user'])

      await workbench.memory.apply({ op: 'skipSession', sessionId: 'memory-session', skip: true })
      expect(await turn(ctx, agent, 4)).toEqual([SIMIN_MEMORY_SOURCE, 'user'])
      const withdrawn = agent.session.snapshotEvents().filter(event => event.type === 'user/message' && event.data.source.kind === SIMIN_MEMORY_SOURCE).at(-1)
      expect(withdrawn?.type === 'user/message' ? withdrawn.data.content[0] : undefined).toEqual({ type: 'text', text: SIMIN_MEMORY_OFF_TEXT })
      expect(await turn(ctx, agent, 5)).toEqual(['user'])
      await workbench.memory.apply({ op: 'skipSession', sessionId: 'memory-session', skip: false })
      expect(await turn(ctx, agent, 6)).toEqual([SIMIN_MEMORY_SOURCE, 'user'])

      const fresh = sessionAgent(join(root, '客服'), 'off-session')
      await workbench.settings.update({ memoryOff: true })
      expect(await turn(ctx, fresh, 1)).toEqual(['user'])
      const outside = sessionAgent(parent, 'outside')
      await workbench.settings.update({ memoryOff: false })
      expect(await turn(ctx, outside, 1)).toEqual(['user'])
      const home = sessionAgent(join(root, '.simin', 'home'), 'home')
      expect(await turn(ctx, home, 1)).toEqual([SIMIN_MEMORY_SOURCE, 'user'])
      const homeText = home.session.snapshotEvents().find(event => event.type === 'user/message' && event.data.source.kind === SIMIN_MEMORY_SOURCE)
      const homeBlock = homeText?.type === 'user/message' ? homeText.data.content[0] : undefined
      expect(homeBlock?.type === 'text' && homeBlock.text.startsWith('长期记忆（关于你 2 条）')).toBe(true)
    } finally { await ctx.fiber.dispose() }
  })
})

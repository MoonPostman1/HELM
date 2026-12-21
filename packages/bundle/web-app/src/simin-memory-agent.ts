/**
 * Agent-facing LZX memory: the `LZX_remember` tool for LZX sessions and the logged memory snapshot
 * that enters the first step of each turn.
 */
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { z as zod } from 'zod'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type ContextFormed, type UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-session-projection'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { SiminFileError } from './simin-fs.ts'
import {
  SIMIN_MEMORY_EMPTY_TEXT, SIMIN_MEMORY_OFF_TEXT, SIMIN_MEMORY_TYPES, SiminMemory, siminWorkspace,
  type SiminMemoryContext, type SiminWorkspace,
} from './simin-memory.ts'
import type { SiminSettings, SiminSettingsValue } from './simin-settings.ts'

/** Keep the durable source kind stable so existing sessions keep their memory. */
export const SIMIN_MEMORY_SOURCE = 'simin-memory'
/** Tool name of the memory tool. */
export const LZX_REMEMBER_TOOL = 'LZX_remember'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /**
     * LZX long-term memory carried into a turn. Readers preserve the message without this producer;
     * only the `siminMemory` projection reads the kind to avoid repeating an unchanged snapshot.
     * @persistenceAttribution
     */
    'simin-memory': {
      kind: 'simin-memory'
      /** Items carried; both are zero when the snapshot withdraws earlier memory. */
      counts: { me: number; project: number }
      /** Project whose memory is carried; absent in the standalone-chat workspace. */
      project?: string
    } & ContextFormed
  }
}

const siminMemoryStateSchema = zod.object({
  /** SHA-256 of the latest logged memory text, or null when none is in effect. */
  lastHash: zod.string().nullable(),
})
/** Folded memory injection state of one session. */
type SiminMemoryProjection = zod.infer<typeof siminMemoryStateSchema>

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionStateMap {
    /** Hash of the memory snapshot the model currently sees. */
    siminMemory: SiminMemoryProjection
  }
}

/** Events after which earlier context may be summarized away, so the snapshot is carried again. */
const RESET_EVENTS: ReadonlySet<string> = new Set(['compaction/summary'])

/**
 * Hash model-facing memory text.
 * @param text - snapshot text.
 * @returns hex SHA-256.
 */
export function siminMemoryHash(text: string): string { return createHash('sha256').update(text).digest('hex') }

/**
 * Decide the memory snapshot for one turn.
 * @param input - current state.
 * @param input.lastHash - hash of the snapshot in effect, or null.
 * @param input.off - memory is turned off globally or for this session.
 * @param input.context - current memory, ignored when `off`.
 * @returns the snapshot to log, or undefined when the model already sees the current state.
 */
export function planSiminMemory(
  input: { lastHash: string | null; off: boolean; context: SiminMemoryContext },
): SiminMemoryContext | undefined {
  const { lastHash, off, context } = input
  const base = context.project === undefined ? {} : { project: context.project }
  let next: SiminMemoryContext
  if (off) next = { text: SIMIN_MEMORY_OFF_TEXT, counts: { me: 0, project: 0 }, ...base }
  else if (context.text === '') next = { ...context, text: SIMIN_MEMORY_EMPTY_TEXT }
  else next = context
  // Withdrawal text is only needed when a snapshot was carried before.
  if (lastHash === null && next.text !== context.text) return undefined
  if (lastHash === siminMemoryHash(next.text)) return undefined
  return next
}

function textOf(message: UserMessage): string {
  return message.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n')
}

/**
 * Build the logged user message that carries a memory snapshot.
 * @param context - snapshot from {@link planSiminMemory}.
 * @returns a `simin-memory` snapshot message whose single section repeats the model-facing text.
 */
export function siminMemoryMessage(context: SiminMemoryContext): UserMessage {
  return createUserMessage({
    content: [{ type: 'text', text: context.text }],
    source: {
      kind: SIMIN_MEMORY_SOURCE, form: 'snapshot', sections: [{ name: 'LZX-memory', text: context.text }],
      counts: context.counts, ...(context.project === undefined ? {} : { project: context.project }),
    },
  })
}

/** Result of one `LZX_remember` call. */
interface RememberResult { status: 'saved' | 'suggested' | 'refused'; label: string; id?: string; reason?: string }

/** Refusal text when project suggestions are turned off. */
export const SIMIN_SUGGEST_OFF_REASON = 'LZX关闭了「自动提出记忆建议」，项目记忆不提交建议；需要时请 LZX 在记忆页手动添加。'

function rememberText(value: RememberResult): string {
  if (value.status === 'saved') return `已记住（${value.label}）。LZX可以在记忆页撤销。`
  if (value.status === 'suggested') return `已提交为项目记忆建议，等待LZX确认（${value.label}）。确认前不要当作已记住。`
  return `没有记住：${value.reason ?? ''}`
}

/**
 * Define the `LZX_remember` tool over one projects root.
 * @param root - absolute projects root.
 * @param memory - memory owner.
 * @param settings - workbench settings; `memorySuggest: false` refuses project suggestions.
 * @returns the tool definition; personal memory is saved directly, project memory becomes a pending suggestion.
 */
export function siminRememberTool(root: string, memory: SiminMemory, settings: SiminSettings): ToolDefinition {
  return defineTool({
    name: LZX_REMEMBER_TOOL,
    description: '记住一条长期记忆。scope me 是关于LZX本人的偏好（写作偏好、工作规则、关注范围、同事），直接记下、可撤销；'
      + 'scope project 是当前项目的记忆（目标与范围、已确认结论、约束、术语、关键人、还没定的事），先提交为建议，等LZX确认后才写入。'
      + '只记LZX说过或确认过的内容，不编造。',
    parameters: {
      scope: { type: 'string', enum: ['me', 'project'], required: true, description: 'me：关于LZX；project：当前项目' },
      type: {
        type: 'string', enum: [...SIMIN_MEMORY_TYPES.me, ...SIMIN_MEMORY_TYPES.project], required: true,
        description: `me 可用：${SIMIN_MEMORY_TYPES.me.join('、')}；project 可用：${SIMIN_MEMORY_TYPES.project.join('、')}`,
      },
      text: { type: 'string', required: true, description: '一句话写清要记住的内容，不超过 2000 字' },
      reason: { type: 'string', description: '为什么值得记住，例如来自哪次定稿或拍板' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          status: { type: 'string', enum: ['saved', 'suggested', 'refused'], required: true },
          label: { type: 'string', required: true },
          id: { type: 'string' },
          reason: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: rememberText(value) }],
    },
    presentCall: args => ({ card: 'generic', title: `记住 · ${args.text}` }),
    async execute(args, exec): Promise<RememberResult> {
      const workspace = siminWorkspace(root, exec.agent?.session.header.cwd)
      if (workspace === undefined) throw new Error(`${LZX_REMEMBER_TOOL} 只能在 LZX 项目或独立对话里使用。`)
      if (args.scope === 'project' && workspace.kind === 'home') throw new Error('独立对话不属于任何项目，只能用 scope me 记关于LZX的偏好。')
      const allowed: readonly string[] = SIMIN_MEMORY_TYPES[args.scope]
      if (!allowed.includes(args.type)) throw new Error(`scope ${args.scope} 的 type 只能是：${allowed.join('、')}`)
      const project = workspace.kind === 'project' ? workspace.project : undefined
      const label = SiminMemory.label({ scope: args.scope, ...(project === undefined ? {} : { project }), type: args.type })
      const input = { scope: args.scope, project, type: args.type, text: args.text, source: '对话' }
      try {
        if (args.scope === 'me') return { status: 'saved', label, id: (await memory.remember(input)).id }
        if (!(await settings.read()).memorySuggest) return { status: 'refused', label, reason: SIMIN_SUGGEST_OFF_REASON }
        const item = await memory.suggest({ ...input, ...(args.reason === undefined ? {} : { reason: args.reason }) })
        // An identical item that is already remembered is returned instead of a new suggestion.
        const stored = (await memory.items('project', project)).some(row => row.id === item.id)
        return { status: stored ? 'saved' : 'suggested', label, id: item.id }
      } catch (error: unknown) {
        if (error instanceof SiminFileError) throw new Error(`记忆没有保存（${error.code}）。请检查内容不为空且不超过 2000 字。`, { cause: error })
        throw error
      }
    },
  })
}

/**
 * Memory guidance for the LZX system prompt section.
 * @param workspace - the session's workspace.
 * @param settings - last read workbench settings.
 * @returns prompt lines.
 */
export function siminMemoryPrompt(workspace: SiminWorkspace, settings: SiminSettingsValue): string {
  const carried = settings.memoryOff ? 'LZX设置了对话默认不带记忆。' : '每轮开始时会带上LZX确认过的长期记忆，回答时优先遵守；用到某条时在回复里写明「应用记忆 · <摘要>」。'
  if (workspace.kind === 'home') {
    return `这是LZX 的 HELM 独立对话，不属于任何项目。${carried}LZX说「记住：……」时，用 ${LZX_REMEMBER_TOOL}（scope me）直接记下LZX 的个人偏好；独立对话没有项目记忆，不使用 scope project。只记LZX说过或确认过的内容，不编造记忆。`
  }
  const lines = [`长期记忆：${carried}可以用 ${LZX_REMEMBER_TOOL} 记新的记忆。`,
    '- LZX说「记住：……」时，个人偏好（写作、工作方式、关注范围、同事）用 scope me 直接记；明显只属于本项目的内容用 scope project。']
  lines.push(settings.memorySuggest
    ? '- LZX定稿文档、确认结论或拍板决策后，提出 1–3 条值得记住的项目记忆（scope project，会等LZX确认）。'
    : '- LZX关闭了自动提出记忆建议：不要主动提出项目记忆，scope project 会被拒绝。')
  lines.push('- 只记LZX说过或确认过的内容，不编造、不推测，不重复已有记忆。')
  return lines.join('\n')
}

/**
 * Install the memory projection, the turn snapshot and the per-session `LZX_remember` tool.
 * @param ctx - bundle plugin context.
 * @param root - absolute projects root.
 * @param memory - memory owner.
 * @param settings - workbench settings; `memoryOff` withdraws memory from every session.
 */
export function installSiminMemory(ctx: Context, root: string, memory: SiminMemory, settings: SiminSettings): void {
  ctx.inject(['agents', 'sessionProjections'], (runtime) => {
    runtime.sessionProjections.register({
      key: 'siminMemory',
      stateVersion: 1,
      stateSchema: siminMemoryStateSchema,
      init: () => ({ lastHash: null }),
      apply: (state, event) => {
        if (RESET_EVENTS.has(event.type)) return state.lastHash === null ? state : { lastHash: null }
        if (event.type !== 'user/message' || event.data.source.kind !== SIMIN_MEMORY_SOURCE) return state
        const lastHash = siminMemoryHash(textOf(event.data))
        return state.lastHash === lastHash ? state : { lastHash }
      },
    })
    runtime.on('agent/pre-step', async ({ agent, step, signal }, next): Promise<PreStepDecision> => {
      const decision = await next()
      if (decision.kind === 'reject' || signal.aborted || step !== 1) return decision
      const workspace = siminWorkspace(root, agent.session.header.cwd)
      if (workspace === undefined) return decision
      const state = runtime.sessionProjections.stateOf(agent.session, 'siminMemory') as SiminMemoryProjection
      const off = (await settings.read()).memoryOff || (await memory.skippedSessions()).includes(agent.session.id)
      const context = off ? { text: '', counts: { me: 0, project: 0 } } : await memory.context(workspace)
      const snapshot = planSiminMemory({
        lastHash: state.lastHash, off,
        context: workspace.kind === 'project' ? { ...context, project: workspace.project } : context,
      })
      if (snapshot === undefined) return decision
      return { ...decision, messages: [siminMemoryMessage(snapshot), ...decision.messages] }
    }, { prepend: true })
  })
  ctx.inject(['agents'], (runtime) => {
    const tool = siminRememberTool(root, memory, settings)
    const fibers = new Map<Agent, ReturnType<Context['inject']>>()
    const release = (agent: Agent): void => {
      const fiber = fibers.get(agent)
      if (fiber === undefined) return
      fibers.delete(agent)
      void fiber.dispose().catch((error: unknown) => { console.warn('LZX memory tool cleanup:', error) })
    }
    const install = (agent: Agent): void => {
      if (fibers.has(agent) || siminWorkspace(root, agent.session.header.cwd) === undefined) return
      fibers.set(agent, agent.ctx.inject(['tools'], (scope) => { scope.tools.register(tool) }))
    }
    for (const agent of runtime.agents.list()) install(agent)
    runtime.on('agent/created', ({ agent }) => { install(agent) })
    runtime.on('agent/disposed', ({ agent }) => { release(agent) })
    runtime.effect(() => () => { for (const agent of [...fibers.keys()]) release(agent) }, 'LZX: remove memory tools')
  })
}

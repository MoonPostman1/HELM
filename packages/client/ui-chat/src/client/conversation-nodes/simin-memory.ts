/**
 * LZX long-term memory carried into a Turn: a logged `user/message` whose
 * source kind is `simin-memory`. The generic context Node stays hidden; this
 * Definition adds one visible Chat row naming what the Turn carried.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { isAppendSurfaceEvent } from '@deepseek-ai/dsh-session/surface'
import { chatNode } from './common.ts'

/** Durable source kind of a memory snapshot message, owned by the LZX Host bundle. */
export const SIMIN_MEMORY_SOURCE_KIND = 'simin-memory'

/** One memory snapshot as the Chat row presents it. */
export interface SiminMemoryChatData {
  readonly seq: number
  readonly time: number
  /** Model-facing snapshot text. */
  readonly text: string
  /** Items carried; both zero when the snapshot withdraws earlier memory. */
  readonly counts: { readonly me: number; readonly project: number }
  /** Project whose memory was carried; absent outside a project. */
  readonly project?: string
}

declare module '../contract/chat-nodes.ts' {
  interface ChatNodeDataMap {
    /** LZX long-term memory carried into a Turn. */
    'LZX-memory': SiminMemoryChatData
  }
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/**
 * Read a memory snapshot from a durable message source.
 * @param source - logged `user/message` source.
 * @param content - logged message content.
 * @returns counts, project and text, or null when the source is not a memory snapshot.
 */
export function siminMemorySnapshot(source: unknown, content: readonly { type: string; text?: unknown }[]): Omit<SiminMemoryChatData, 'seq' | 'time'> | null {
  if (typeof source !== 'object' || source === null || Array.isArray(source)) return null
  const record = source as Record<string, unknown>
  if (record.kind !== SIMIN_MEMORY_SOURCE_KIND) return null
  const counts = typeof record.counts === 'object' && record.counts !== null ? record.counts as Record<string, unknown> : {}
  const text = content.flatMap(block => block.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('')
  return {
    text,
    counts: { me: count(counts.me), project: count(counts.project) },
    ...(typeof record.project === 'string' && record.project !== '' ? { project: record.project } : {}),
  }
}

/** Memory snapshot Definition; it matches only `simin-memory` sources and leaves the generic context Node in place. */
export const siminMemoryDefinition: ConversationNodeDefinition<SiminMemoryChatData> = {
  kind: 'LZX-memory',
  target: 'chat',
  match: event => event.type === 'user/message' && isAppendSurfaceEvent(event)
    && siminMemorySnapshot(event.data.source, event.data.content) !== null
    ? { id: String(event.data.id), role: 'start' }
    : null,
  start: (_context, match) => {
    const event = match.event
    if (event.type !== 'user/message') throw new Error('LZX-memory start requires user/message')
    const snapshot = siminMemorySnapshot(event.data.source, event.data.content)
    if (snapshot === null) throw new Error('LZX-memory start requires a memory snapshot')
    return { seq: event.seq, time: event.time, ...snapshot }
  },
  update: context => context.state,
  buildViewNode: context => context.state === undefined
    ? null
    : chatNode(context, 'LZX-memory', context.state.seq, context.state),
}

/**
 * Register the memory snapshot Definition.
 * @param ctx - owning UI Conversation context.
 */
export function registerSiminMemoryConversationNode(ctx: Context): void {
  ctx.uiConversation.events.register(siminMemoryDefinition)
}

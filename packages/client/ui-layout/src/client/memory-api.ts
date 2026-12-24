/**
 * Long-term memory over `/aipm/memory`: lenient decoding, mutations and one
 * shared store that follows the Host change stream (`scope: memory`). Items
 * live in Markdown files the Host owns; this module never caches them beyond
 * the latest read.
 */
import { useSyncExternalStore } from 'react'
import { helmRequest, helmSubscribe } from './helm-api.ts'
import { HELM_MEMORY_FOCUS_EVENT } from './helm-state.ts'

/** Personal (`me`) or project memory. */
export type HelmMemoryScope = 'me' | 'project'
/** Memory types per scope in display order; each is one `## <类型>` section of the Markdown file. */
export const HELM_MEMORY_TYPES: Readonly<Record<HelmMemoryScope, readonly string[]>> = {
  me: ['写作偏好', '工作规则', '关注范围', '同事'],
  project: ['目标与范围', '已确认结论', '约束', '术语', '关键人', '还没定的事'],
}
/** One remembered item. */
export interface HelmMemoryItem {
  id: string
  scope: HelmMemoryScope
  /** Project directory name; present exactly for project memory. */
  project?: string
  type: string
  text: string
  /** Where the item came from, e.g. `对话` or `手动添加`. */
  source: string
  /** Creation time in epoch milliseconds. */
  at: number
}
/** A proposed item waiting for confirmation. */
export interface HelmMemorySuggestion extends HelmMemoryItem { reason?: string }
/** Absolute Markdown locations reported by the Host, when it reports them. */
export interface HelmMemoryPaths { me: string; projectsRoot: string }
/** Complete memory read. */
export interface HelmMemoryState {
  me: HelmMemoryItem[]
  projects: Record<string, HelmMemoryItem[]>
  pending: HelmMemorySuggestion[]
  /** Forgotten items, newest first; each can be restored. */
  forgotten: HelmMemoryItem[]
  /** Session ids that do not carry memory. */
  skippedSessions: string[]
  paths: HelmMemoryPaths | null
}
/** Store snapshot: the latest state and whether a read has completed. */
export interface HelmMemoryView { state: HelmMemoryState; loaded: boolean; error: boolean }
/** One `/aipm/memory` mutation. */
export type HelmMemoryOp =
  | { op: 'add'; scope: HelmMemoryScope; project?: string; type: string; text: string; source?: string }
  | { op: 'update'; id: string; scope: HelmMemoryScope; project?: string; text?: string; type?: string }
  | { op: 'forget'; id: string; scope: HelmMemoryScope; project?: string }
  | { op: 'restore'; id: string }
  | { op: 'accept'; id: string; text?: string; type?: string }
  | { op: 'dismiss'; id: string }
  | { op: 'skipSession'; sessionId: string; skip: boolean }

/** State before the first read or when the Host has no memory endpoint. */
export const HELM_EMPTY_MEMORY: HelmMemoryState = { me: [], projects: {}, pending: [], forgotten: [], skippedSessions: [], paths: null }

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function decodeItem(raw: unknown): HelmMemorySuggestion | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.text !== 'string') return null
  const scope: HelmMemoryScope = raw.scope === 'project' ? 'project' : 'me'
  const item: HelmMemorySuggestion = {
    id: raw.id, scope, type: typeof raw.type === 'string' ? raw.type : '', text: raw.text,
    source: typeof raw.source === 'string' ? raw.source : '', at: typeof raw.at === 'number' ? raw.at : 0,
  }
  if (typeof raw.project === 'string') item.project = raw.project
  if (typeof raw.reason === 'string' && raw.reason !== '') item.reason = raw.reason
  return item
}
function decodeItems(value: unknown): HelmMemorySuggestion[] {
  return Array.isArray(value) ? value.flatMap((raw: unknown) => { const item = decodeItem(raw); return item === null ? [] : [item] }) : []
}
function plainItem({ reason: _reason, ...item }: HelmMemorySuggestion): HelmMemoryItem { return item }

/**
 * Decode one `/aipm/memory` read; malformed items and fields are dropped, so
 * an older Host or a partly hand-edited file still renders.
 * @param value - decoded JSON.
 * @returns complete memory state.
 */
export function decodeMemoryState(value: unknown): HelmMemoryState {
  const data = isRecord(value) ? value : {}
  const projects: Record<string, HelmMemoryItem[]> = {}
  if (isRecord(data.projects)) for (const [name, list] of Object.entries(data.projects)) projects[name] = decodeItems(list).map(plainItem)
  const paths = isRecord(data.paths) && typeof data.paths.me === 'string' && typeof data.paths.projectsRoot === 'string'
    ? { me: data.paths.me, projectsRoot: data.paths.projectsRoot } : null
  return {
    me: decodeItems(data.me).map(plainItem), projects, pending: decodeItems(data.pending),
    forgotten: decodeItems(data.forgotten).map(plainItem),
    skippedSessions: Array.isArray(data.skippedSessions) ? data.skippedSessions.filter((id: unknown): id is string => typeof id === 'string') : [],
    paths,
  }
}
/**
 * Read the memory state.
 * @param signal - request lifetime.
 * @returns decoded state.
 */
export async function helmMemory(signal?: AbortSignal): Promise<HelmMemoryState> {
  return decodeMemoryState(await helmRequest('/aipm/memory', undefined, signal))
}
/**
 * Apply one memory mutation; the shared store refreshes afterwards.
 * @param payload - operation and its fields.
 * @returns the affected item when the Host reports one.
 */
export async function helmMemoryOp(payload: HelmMemoryOp): Promise<HelmMemorySuggestion | null> {
  const data = await helmRequest('/aipm/memory', { ...payload })
  void helmMemoryStore.refresh()
  return isRecord(data) ? decodeItem(data.item) : null
}

/** Which memory section the memory page should show: personal memory or one project's. */
export type HelmMemoryFocus = { scope: 'me' } | { scope: 'project'; project: string }
const FALLBACK_POLL = 15_000
type Listener = () => void

/** Shared memory store; it reads on first subscription and follows Host `memory` and `projects` changes. */
class HelmMemoryStore {
  private view: HelmMemoryView = { state: HELM_EMPTY_MEMORY, loaded: false, error: false }
  private focusTarget: { value: HelmMemoryFocus; seq: number } | null = null
  private readonly listeners = new Set<Listener>()
  private stop: (() => void) | null = null
  private inflight: Promise<void> | null = null
  private again = false
  private seq = 0

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    if (this.stop === null) this.start()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) { this.stop?.(); this.stop = null }
    }
  }
  readonly getSnapshot = (): HelmMemoryView => this.view
  readonly getFocus = (): { value: HelmMemoryFocus; seq: number } | null => this.focusTarget

  /**
   * Ask the memory page to show a section; kept until the page reads it.
   * @param value - section to show.
   */
  focus(value: HelmMemoryFocus): void {
    this.seq += 1
    this.focusTarget = { value, seq: this.seq }
    this.emit()
  }
  /**
   * Mark a focus request as applied so a later visit starts from the default section.
   * @param seq - sequence number of the applied request; a newer request stays.
   */
  clearFocus(seq: number): void {
    if (this.focusTarget?.seq !== seq) return
    this.focusTarget = null
    this.emit()
  }
  /**
   * Re-read the Host state; concurrent calls coalesce into one follow-up read.
   * @returns settles after the latest read.
   */
  refresh(): Promise<void> {
    if (this.inflight !== null) { this.again = true; return this.inflight }
    const run = async (): Promise<void> => {
      do {
        this.again = false
        try { this.view = { state: await helmMemory(), loaded: true, error: false } }
        catch (error: unknown) { void error; this.view = { ...this.view, loaded: true, error: true } }
        this.emit()
      } while (this.queued())
    }
    this.inflight = run().finally(() => { this.inflight = null })
    return this.inflight
  }
  /** Drop state and listeners; tests start from a fresh store. */
  reset(): void {
    this.stop?.()
    this.stop = null
    this.listeners.clear()
    this.view = { state: HELM_EMPTY_MEMORY, loaded: false, error: false }
    this.focusTarget = null
  }
  private queued(): boolean { return this.again }
  private emit(): void { for (const listener of [...this.listeners]) listener() }
  private start(): void {
    void this.refresh()
    const unsubscribe = helmSubscribe((scope) => { if (scope === undefined || scope === 'memory' || scope === 'projects') void this.refresh() })
    const timer = unsubscribe === null ? window.setInterval(() => { void this.refresh() }, FALLBACK_POLL) : undefined
    const onFocus = (event: Event): void => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
      if (typeof detail === 'string' && detail !== '') this.focus({ scope: 'project', project: detail })
    }
    window.addEventListener(HELM_MEMORY_FOCUS_EVENT, onFocus)
    this.stop = () => {
      unsubscribe?.()
      if (timer !== undefined) window.clearInterval(timer)
      window.removeEventListener(HELM_MEMORY_FOCUS_EVENT, onFocus)
    }
  }
}
/** The workbench's memory store. */
export const helmMemoryStore = new HelmMemoryStore()

/**
 * Subscribe to the shared memory state.
 * @returns latest state and load status.
 */
export function useHelmMemory(): HelmMemoryView {
  return useSyncExternalStore(helmMemoryStore.subscribe, helmMemoryStore.getSnapshot)
}
/**
 * Subscribe to the latest memory page focus request.
 * @returns the request and its sequence number, or null.
 */
export function useHelmMemoryFocus(): { value: HelmMemoryFocus; seq: number } | null {
  return useSyncExternalStore(helmMemoryStore.subscribe, helmMemoryStore.getFocus)
}
/**
 * Number of memory suggestions waiting for confirmation.
 * @returns pending suggestion count.
 */
export function useHelmMemoryPendingCount(): number {
  return useHelmMemory().state.pending.length
}
/**
 * Items a conversation carries: personal memory plus the project's memory.
 * @param state - memory state.
 * @param project - project directory name of the conversation, if any.
 * @returns counts by scope.
 */
export function carriedMemory(state: HelmMemoryState, project: string | undefined): { me: number; project: number } {
  return { me: state.me.length, project: project === undefined ? 0 : (state.projects[project] ?? []).length }
}

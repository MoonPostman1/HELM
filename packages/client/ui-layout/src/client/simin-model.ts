/** Pure derivations over Host data and the Session list: stages, inbox, conversations. */
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { SiminDocMeta, SiminProject, SiminProposal, SiminRecord, SiminSnapshot } from './simin-api.ts'
import type { SiminKey } from './simin-locales.ts'
import { rememberedMainSession } from './simin-state.ts'

/** Translate function of the `simin` namespace. */
export type SiminTranslate = (key: SiminKey, params?: Record<string, unknown>) => string
/** The Session list snapshot the frame subscribes to. */
export type SiminSessionList = Parameters<Parameters<UseSessions>[0]>[0]

/** Number of AI PM stages, each owning one main document. */
export const SIMIN_STAGE_COUNT = 8
// File-name patterns of each stage's main document, in stage order.
const STAGE_PATTERNS: readonly RegExp[] = [
  /问题定义|problem/iu, /用户研究|访谈|research/iu, /竞品|competi/iu, /立项|proposal/iu,
  /PRD/u, /评测|eval/iu, /验收|launch/iu, /复盘|retro/iu,
]
const FRESH_WINDOW = 7 * 24 * 60 * 60 * 1000

const STAGE_KEYS = ['stage.0', 'stage.1', 'stage.2', 'stage.3', 'stage.4', 'stage.5', 'stage.6', 'stage.7'] as const satisfies readonly SiminKey[]
const STAGE_DOC_KEYS = ['stageDoc.0', 'stageDoc.1', 'stageDoc.2', 'stageDoc.3', 'stageDoc.4', 'stageDoc.5', 'stageDoc.6', 'stageDoc.7'] as const satisfies readonly SiminKey[]
/**
 * Dictionary key of a stage name.
 * @param index - stage index.
 * @returns the key; out-of-range indexes clamp to the nearest stage.
 */
export function stageKey(index: number): SiminKey { return STAGE_KEYS[Math.max(0, Math.min(STAGE_KEYS.length - 1, index))] ?? 'stage.0' }
/**
 * Dictionary key of a stage's main document name.
 * @param index - stage index.
 * @returns the key; out-of-range indexes clamp to the nearest stage.
 */
export function stageDocKey(index: number): SiminKey { return STAGE_DOC_KEYS[Math.max(0, Math.min(STAGE_DOC_KEYS.length - 1, index))] ?? 'stageDoc.0' }

const STAGE_METHOD_KEYS = ['stageMethod.0', 'stageMethod.1', 'stageMethod.2', 'stageMethod.3', 'stageMethod.4'] as const satisfies readonly SiminKey[]
const STAGE_QUESTION_KEYS = ['stageQuestion.0', 'stageQuestion.1', 'stageQuestion.2', 'stageQuestion.3', 'stageQuestion.4', 'stageQuestion.5', 'stageQuestion.6', 'stageQuestion.7'] as const satisfies readonly SiminKey[]
/**
 * Dictionary key of the method that drafts a stage's main document.
 * @param index - stage index.
 * @returns the key, or null for stages whose method is not built yet.
 */
export function stageMethodKey(index: number): SiminKey | null { return STAGE_METHOD_KEYS[index] ?? null }
/**
 * Dictionary key of the questions a stage's main document answers.
 * @param index - stage index.
 * @returns the key; out-of-range indexes clamp to the nearest stage.
 */
export function stageQuestionKey(index: number): SiminKey { return STAGE_QUESTION_KEYS[Math.max(0, Math.min(STAGE_QUESTION_KEYS.length - 1, index))] ?? 'stageQuestion.0' }

/**
 * Proposals the user still has to resolve for one document.
 * @param proposals - retained proposals.
 * @param project - project directory name.
 * @param file - file name.
 * @returns live requests before recoverable drafts, newest first in each group.
 */
export function openProposalsFor(proposals: readonly SiminProposal[], project: string, file: string): SiminProposal[] {
  return proposals.filter(item => item.project === project && item.file === file && SIMIN_OPEN_PROPOSALS.includes(item.status))
    .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt)
}

/** One stage of the progress strip. */
export interface SiminStageSlot { index: number; file: string | null; state: 'done' | 'doing' | 'none' }
/**
 * Match each stage to the project's first document whose name names it.
 * @param project - project data.
 * @returns eight stage slots; finalized documents are `done`, other matches `doing`.
 */
export function stageSlots(project: SiminProject): SiminStageSlot[] {
  return STAGE_PATTERNS.map((pattern, index) => {
    const file = project.documents.find(name => pattern.test(name)) ?? null
    const meta = file === null ? undefined : project.docs[file]
    return { index, file, state: file === null ? 'none' : meta?.final === true ? 'done' : 'doing' }
  })
}
/**
 * The furthest stage that has a main document.
 * @param project - project data.
 * @returns stage index, or -1 before any stage document exists.
 */
export function projectStage(project: SiminProject): number {
  return stageSlots(project).reduce((latest, slot) => slot.file === null ? latest : slot.index, -1)
}
/**
 * Latest file modification in a project.
 * @param project - project data.
 * @returns epoch milliseconds, or 0 for an empty folder.
 */
export function projectUpdatedAt(project: SiminProject): number {
  return project.files.reduce((latest, file) => Math.max(latest, file.modifiedAt), 0)
}
/**
 * Short local date.
 * @param value - epoch milliseconds.
 * @returns month and day.
 */
export function shortDate(value: number): string {
  return new Date(value).toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}
/**
 * File name without the text extensions.
 * @param name - file name.
 * @returns display name.
 */
export function plainName(name: string): string { return name.replace(/\.(md|txt|html?)$/iu, '') }

/** A record with its project. */
export interface SiminProjectRecord { project: SiminProject; item: SiminRecord }
/** A finalized document with its project. */
export interface SiminFreshDoc { project: SiminProject; file: string; meta: SiminDocMeta }
/** Everything the inbox lists. */
export interface SiminInbox {
  proposals: SiminProposal[]
  decisions: SiminProjectRecord[]
  fresh: SiminFreshDoc[]
  todos: SiminProjectRecord[]
  /** Items waiting for confirmation or a decision, including `extraConfirm`. */
  count: number
  openTodos: number
}
/** Proposal states the user still has to resolve. */
export const SIMIN_OPEN_PROPOSALS: readonly string[] = ['pending', 'interrupted', 'failed']
/**
 * Derive the inbox from the snapshot.
 * @param snapshot - Host snapshot.
 * @param now - clock for the recently finalized window.
 * @param extraConfirm - confirmations contributed by other sections (memory suggestions).
 * @returns inbox rows and counts; todos list open items first.
 */
export function deriveInbox(snapshot: SiminSnapshot, now = Date.now(), extraConfirm = 0): SiminInbox {
  const proposals = snapshot.proposals.filter(item => SIMIN_OPEN_PROPOSALS.includes(item.status)).sort((a, b) => b.createdAt - a.createdAt)
  const decisions = snapshot.projects.flatMap(project => project.records.decisions.filter(item => item.status === 'pending').map(item => ({ project, item })))
  const recent = (meta: SiminDocMeta): boolean => meta.final && meta.finalizedAt !== null && now - meta.finalizedAt <= FRESH_WINDOW
  const fresh = snapshot.projects.flatMap(project => Object.entries(project.docs).flatMap(([file, meta]) =>
    recent(meta) && project.documents.includes(file) ? [{ project, file, meta }] : []))
    .sort((a, b) => (b.meta.finalizedAt ?? 0) - (a.meta.finalizedAt ?? 0))
  const todos = snapshot.projects.flatMap(project => project.records.todos.map(item => ({ project, item })))
    .sort((a, b) => Number(a.item.status === 'done') - Number(b.item.status === 'done') || b.item.createdAt - a.item.createdAt)
  const openTodos = todos.filter(row => row.item.status !== 'done').length
  return { proposals, decisions, fresh, todos, count: proposals.length + decisions.length + extraConfirm, openTodos }
}
/**
 * The one-line home brief.
 * @param inbox - derived inbox.
 * @param t - workbench dictionary.
 * @returns the sentence pointing to the inbox.
 */
export function briefLine(inbox: Pick<SiminInbox, 'count' | 'openTodos'>, t: SiminTranslate): string {
  const head = inbox.count > 0 ? t('brief.pending', { count: inbox.count }) : t('brief.clear')
  return `${head}${inbox.openTodos > 0 ? t('brief.todos', { count: inbox.openTodos }) : ''}${t('brief.end')}`
}

/** One conversation row. */
export interface SiminChatRow {
  id: string
  title: string
  updatedAt: number
  running: boolean
  blank: boolean
  cwd: string | undefined
  /** Project folder name for project conversations. */
  project?: string
  role: 'chat' | 'main' | 'topic'
}
/**
 * The project's main-thread Session: the remembered one, else the most recent conversation.
 * @param list - Session list.
 * @param path - project workspace path.
 * @returns the Session id, if the project has a conversation.
 */
export function projectMainSession(list: SiminSessionList, path: string): string | undefined {
  const rows = Object.values(list.byId).filter(row => row.cwd === path && row.origin !== 'subagent')
  const remembered = rememberedMainSession(path)
  if (remembered !== undefined && rows.some(row => row.id === remembered)) return remembered
  return rows.filter(row => !row.blank).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id
}
/**
 * Look up one Session list row by id.
 * @param list - Session list.
 * @param id - Session id.
 * @returns the row, if listed.
 */
export function sessionRow(list: SiminSessionList, id: string): SiminSessionList['byId'][keyof SiminSessionList['byId']] | undefined {
  return Object.values(list.byId).find(item => item.id === id)
}
/**
 * Describe one Session for tabs and lists.
 * @param list - Session list.
 * @param snapshot - Host snapshot.
 * @param id - Session id.
 * @returns the row, or undefined for an unknown Session.
 */
export function chatRow(list: SiminSessionList, snapshot: SiminSnapshot, id: string): SiminChatRow | undefined {
  const row = sessionRow(list, id)
  if (row === undefined) return undefined
  const project = row.cwd === undefined ? undefined : snapshot.projects.find(item => item.path === row.cwd)
  const base = { id: row.id, title: row.displayTitle, updatedAt: row.updatedAt, running: row.running, blank: row.blank, cwd: row.cwd }
  if (project === undefined) return { ...base, role: 'chat' }
  return { ...base, project: project.name, role: projectMainSession(list, project.path) === row.id ? 'main' : 'topic' }
}
/**
 * Conversations for the sidebar and project pages, newest first.
 * @param list - Session list.
 * @param snapshot - Host snapshot.
 * @returns non-blank, non-subagent conversations.
 */
export function chatRows(list: SiminSessionList, snapshot: SiminSnapshot): SiminChatRow[] {
  return Object.values(list.byId)
    .filter(row => row.origin !== 'subagent' && !row.blank && row.cwd !== undefined)
    .flatMap(row => chatRow(list, snapshot, row.id) ?? [])
    .sort((a, b) => b.updatedAt - a.updatedAt)
}
/**
 * The Session currently shown in the main conversation view.
 * @param list - Session list.
 * @returns the Session id, if one is shown.
 */
export function shownSession(list: SiminSessionList): string | undefined {
  return Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
}

/**
 * Match the existing PRD naming conventions across the project navigation and handoff pages.
 * @param name - File name within the selected project.
 * @returns Whether this file belongs to the requirements section.
 */
export function isRequirementsDocument(name: string): boolean {
  return /prd|需求文档|产品需求/iu.test(name)
}

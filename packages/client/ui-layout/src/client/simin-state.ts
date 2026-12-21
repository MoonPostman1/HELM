/** Workbench window events and display preferences; project content stays in real files. */
/** Project or conversation opening delegated to the workspace owner (`ui-workspace`). */
export const SIMIN_OPEN_PROJECT_EVENT = 'aipm-open-project'
/** The workspace owner opened the requested Session. */
export const SIMIN_WORKSPACE_READY_EVENT = 'aipm-workspace-ready'
/** Workspace adoption failure. */
export const SIMIN_WORKSPACE_ERROR_EVENT = 'aipm-workspace-error'
/** Conversation search request answered by the workspace owner. */
export const SIMIN_SEARCH_EVENT = 'aipm-search-conversations'
/** Conversation search answer. */
export const SIMIN_SEARCH_RESULTS_EVENT = 'aipm-search-results'
/** The memory page should focus a project's memory; detail is the project name. */
export const SIMIN_MEMORY_FOCUS_EVENT = 'aipm-memory-focus'
/** Display preferences independent of document content. */
export interface SiminPreferences { remember: boolean; autoOpen: boolean; reduced: boolean; sendMode: 'enter' | 'modEnter' }
/**
 * `aipm-open-project` detail. `newSession` opens a blank Session, `sessionId`
 * a specific one (remembered as the project main thread only with `main`),
 * neither the remembered main thread; `draft` prefills the input, replacing
 * unsent text only with `replaceDraft` (an empty draft with `replaceDraft`
 * clears it); `submit` sends the applied draft once the Session is open.
 */
export interface SiminOpenRequest {
  path: string
  sessionId?: string
  newSession?: boolean
  /** Carry only an unclaimed, plain-text draft into an empty project composer. */
  fromHome?: string
  /** Exclude the linked home editor when resolving an unrelated blank conversation. */
  reservedHome?: string
  main?: boolean
  draft?: string
  /** Keep existing plain text after an idea or decision prompt without duplicating that prompt. */
  prefixDraft?: boolean
  replaceDraft?: boolean
  submit?: boolean
  requestId?: string
}
// Shared with ui-conversation's keymap, which reads `sendMode` from the same key.
const PREF_KEY = 'aipm.simin.preferences.v1'

/**
 * Read locally stored display and input preferences.
 * @returns preferences with defaults for a fresh profile.
 */
export function loadSiminPreferences(): SiminPreferences {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}')
    const data = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
    return { remember: data.remember !== false, autoOpen: data.autoOpen !== false, reduced: data.reduced === true, sendMode: data.sendMode === 'modEnter' ? 'modEnter' : 'enter' }
  } catch (error: unknown) { void error; return { remember: true, autoOpen: true, reduced: false, sendMode: 'enter' } }
}
/**
 * Persist and broadcast the selected preferences.
 * @param next - selected preferences.
 */
export function saveSiminPreferences(next: SiminPreferences): void {
  localStorage.setItem(PREF_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent('aipm-preferences-change', { detail: next }))
}
/**
 * Ask the workspace owner to open a project, standalone or specific conversation.
 * @param request - target workspace and Session selection.
 */
export function requestSiminOpen(request: SiminOpenRequest): void {
  window.dispatchEvent(new CustomEvent(SIMIN_OPEN_PROJECT_EVENT, { detail: request }))
}
/**
 * The project's remembered main-thread Session, shared with `ui-workspace`.
 * @param path - project workspace path.
 * @returns the remembered Session id, if any.
 */
export function rememberedMainSession(path: string): string | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('aipm.simin.sessions.v1') ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
    const id: unknown = (value as Record<string, unknown>)[path]
    return typeof id === 'string' ? id : undefined
  } catch (error: unknown) { void error; return undefined }
}

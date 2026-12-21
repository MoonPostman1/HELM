/** Shell services shared by the sidebar, top bar and pages through React context. */
import { createContext, useContext } from 'react'
import type { SiminProject, SiminRecord, SiminSettings, SiminSnapshot, SiminTrash } from './simin-api.ts'
import type { SiminKey } from './simin-locales.ts'
import type { SiminInbox, SiminSessionList, SiminTranslate } from './simin-model.ts'
import type { SiminOpenRequest, SiminPreferences } from './simin-state.ts'
import type { SiminTabKey, SiminTabsState } from './tabs-state.ts'

/** A modal the shell owns. */
export type SiminDialog =
  | { kind: 'create'; idea?: string }
  | { kind: 'rename' | 'trash'; project: string; file: string; version: string }
  | { kind: 'purge'; deleted: SiminTrash }
  | { kind: 'preview'; file: string; markdown: string }
  | { kind: 'newDoc'; project: string }
  | { kind: 'decide'; project: string; decision: SiminRecord }

export type HelmPanel = 'brand' | 'tools' | 'link' | 'task' | 'verify' | 'write' | 'switch' | 'account'

/** Connection state of the shared conversation for the active tab. */
export type SiminChatStatus = 'ready' | 'loading' | 'error' | 'missing' | 'unavailable'

/** Everything a page or chrome component may read or do. */
export interface SiminShellApi {
  t: SiminTranslate
  snapshot: SiminSnapshot
  loading: boolean
  sessions: SiminSessionList
  inbox: SiminInbox
  prefs: SiminPreferences
  setPrefs: (next: SiminPreferences) => void
  tabs: SiminTabsState
  pins: readonly SiminTabKey[]
  /** Show a tab, opening it when needed (sidebar, palette, pins). */
  open: (key: SiminTabKey) => void
  /**
   * Follow an in-page link: replaces a navigation page in place, otherwise opens a tab; ⌘/Ctrl-click always opens a tab.
   * @param key - link target.
   * @param event - the click, read for ⌘/Ctrl.
   */
  navigate: (key: SiminTabKey, event?: { metaKey: boolean; ctrlKey: boolean }) => void
  /** Replace the active tab in place (thread switches, home becoming a conversation). */
  replace: (key: SiminTabKey) => void
  close: (key: SiminTabKey) => void
  pin: (key: SiminTabKey) => void
  unpin: (key: SiminTabKey) => void
  resetPins: () => void
  /** Show a toast. */
  notify: (text: string) => void
  notifyKey: (key: SiminKey) => void
  /** Localized text for a Host error code. */
  errorText: (error: unknown) => string
  refresh: () => Promise<void>
  begin: (dialog: SiminDialog) => void
  /**
   * Open the project's main thread in a conversation tab, optionally prefilling the draft.
   * @param project - project whose main thread opens.
   * @param draft - text for the composer.
   * @param options - `submit` sends the draft once the conversation is ready, replacing unsent text.
   */
  openMainThread: (project: SiminProject, draft?: string, options?: { submit?: boolean }) => void
  /** Open a blank topic conversation in the project. */
  newTopic: (project: SiminProject) => void
  /** Session the workspace owner last reported shown. */
  shown: string | undefined
  /**
   * Show a Session in the active tab's conversation without changing tabs.
   * @param request - workspace and Session selection, as for `aipm-open-project`.
   * @param onReady - receives the Session id once the workspace owner opened it.
   */
  showSession: (request: Omit<SiminOpenRequest, 'requestId'>, onReady?: (sessionId: string) => void) => void
  /** Document tabs opened before their file exists. */
  drafts: ReadonlySet<SiminTabKey>
  /** Open a document tab for a file LZX is about to write; it stays open while the file does not exist yet. */
  openDraft: (project: string, file: string) => void
  /** Show the memory page, focused on a project's memory when given (`aipm-memory-focus`). */
  openMemory: (project?: string) => void
  /** Prefill the draft of the home conversation and show it. */
  homeDraft: (draft: string, linked?: boolean) => void
  /** Project chosen for the next home conversation. */
  linkedProject: SiminProject | undefined
  linkProject: (project?: SiminProject) => void
  /** Open the HELM catalog, brand or a project picker. */
  panel: (name: HelmPanel | null) => void
  search: () => void
  /** Connection state of the shared conversation for the active tab. */
  chatStatus: SiminChatStatus
  retryChat: () => void
  saveSettings: (patch: Partial<SiminSettings>) => void
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  /** Copy text and confirm with a toast. */
  copy: (text: string) => void
}

/** Context carrying the shell services. */
export const SiminShellContext = createContext<SiminShellApi | null>(null)
/**
 * Read the shell services.
 * @returns the services of the enclosing shell.
 */
export function useShell(): SiminShellApi {
  const value = useContext(SiminShellContext)
  if (value === null) throw new Error('LZX shell context is missing')
  return value
}

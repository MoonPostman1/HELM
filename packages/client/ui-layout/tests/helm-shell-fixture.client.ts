/** Typed shell defaults shared by the memory and versioned delivery views. */
import { vi } from 'vitest'
import { HELM_DEFAULT_SETTINGS, type HelmSnapshot } from '../src/client/helm-api.ts'
import { deriveInbox } from '../src/client/helm-model.ts'
import type { HelmShellApi } from '../src/client/shell-api.ts'
import { initialTabState } from '../src/client/tabs-state.ts'

/**
 * @param t - Translator used by the rendered view.
 * @param overrides - State and callbacks needed by the scenario.
 * @returns An isolated shell with a matching inbox and fresh command spies.
 */
export function shellApi(t: HelmShellApi['t'], overrides: Partial<HelmShellApi>): HelmShellApi {
  const snapshot: HelmSnapshot = { root: '/root/projects', home: null, projects: [], trash: [], proposals: [], settings: HELM_DEFAULT_SETTINGS }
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

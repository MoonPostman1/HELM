/**
 * Workbench tabs, history and pinned tiles: pure transitions plus localStorage
 * persistence. Keys are `home`, fixed pages, `project:<name>`,
 * `doc:<project>/<file>` and `chat:<sessionId>`.
 */
/** Pages without a parameter. */
export const SIMIN_FIXED_KEYS = ['home', 'inbox', 'projects', 'memory', 'meetings', 'radar', 'weekly', 'methods', 'automations', 'settings', 'trash'] as const
/** A page without a parameter. */
export type SiminFixedTab = typeof SIMIN_FIXED_KEYS[number]
/** The tab every empty state falls back to. */
export const SIMIN_HOME_TAB = 'home' satisfies SiminFixedTab
/** Any tab key. */
export type HelmSection = 'decisions' | 'assets' | 'task' | 'verify'
/** Every section participates in history, pins and restored tabs. */
export type SiminTabKey = SiminFixedTab | `space:${HelmSection}/${string}` | `project:${string}` | `doc:${string}` | `chat:${string}`
/** A parsed tab key. */
export type SiminTab =
  | { kind: SiminFixedTab }
  | { kind: 'space'; section: HelmSection; project: string }
  | { kind: 'project'; project: string }
  | { kind: 'doc'; project: string; file: string }
  | { kind: 'chat'; sessionId: string }
/** Open tabs, the active tab and its back/forward stacks. */
export interface SiminTabsState { tabs: SiminTabKey[]; active: SiminTabKey; hist: SiminTabKey[]; fwd: SiminTabKey[] }
/** Default pinned tiles. */
export const SIMIN_DEFAULT_PINS: readonly SiminTabKey[] = ['inbox', 'meetings', 'radar', 'weekly', 'memory', 'methods']
/** Most tiles the pin grid holds. */
export const SIMIN_MAX_PINS = 11
const HISTORY_LIMIT = 60
const TABS_KEY = 'aipm.simin.tabs.v1'
const PINS_KEY = 'aipm.simin.pins.v1'
const SIDEBAR_KEY = 'aipm.simin.sidebar.v1'

/**
 * Parse a stored or constructed key.
 * @param key - candidate key.
 * @returns the tab, or null for an unknown or malformed key.
 */
export function parseTab(key: string): SiminTab | null {
  const fixed = SIMIN_FIXED_KEYS.find(item => item === key)
  if (fixed !== undefined) return { kind: fixed }
  if (key.startsWith('space:')) {
    const slash = key.indexOf('/')
    const section = key.slice(6, slash)
    if (slash > 6 && slash < key.length - 1 && (section === 'decisions' || section === 'assets' || section === 'task' || section === 'verify')) {
      return { kind: 'space', section, project: key.slice(slash + 1) }
    }
    return null
  }
  if (key.startsWith('project:') && key.length > 8) return { kind: 'project', project: key.slice(8) }
  if (key.startsWith('chat:') && key.length > 5) return { kind: 'chat', sessionId: key.slice(5) }
  if (key.startsWith('doc:')) {
    const rest = key.slice(4)
    const slash = rest.indexOf('/')
    if (slash > 0 && slash < rest.length - 1) return { kind: 'doc', project: rest.slice(0, slash), file: rest.slice(slash + 1) }
  }
  return null
}
/**
 * Narrow a string to a tab key.
 * @param key - candidate key.
 * @returns whether the key parses.
 */
export function isTabKey(key: string): key is SiminTabKey { return parseTab(key) !== null }
/**
 * Build a document tab key.
 * @param project - project directory name.
 * @param file - file name.
 * @returns the key.
 */
export function docTab(project: string, file: string): SiminTabKey { return `doc:${project}/${file}` }

/**
 * Fresh state with only the home tab.
 * @returns initial state.
 */
export function initialTabState(): SiminTabsState { return { tabs: [SIMIN_HOME_TAB], active: SIMIN_HOME_TAB, hist: [], fwd: [] } }
/**
 * Show a tab, opening it after the active tab when it is not open.
 * @param state - current state.
 * @param key - tab to show.
 * @returns next state; showing the active tab returns `state`.
 */
export function activateTab(state: SiminTabsState, key: SiminTabKey): SiminTabsState {
  if (key === state.active) return state.tabs.includes(key) ? state : { ...state, tabs: [...state.tabs, key] }
  const tabs = [...state.tabs]
  if (!tabs.includes(key)) {
    const at = tabs.indexOf(state.active)
    tabs.splice(at < 0 ? tabs.length : at + 1, 0, key)
  }
  return { tabs, active: key, hist: [...state.hist, state.active].slice(-HISTORY_LIMIT), fwd: [] }
}
/**
 * Replace the active tab in place, keeping its position and a back entry.
 * @param state - current state.
 * @param key - replacement tab.
 * @returns next state; an already open replacement is shown and the active one stays.
 */
export function replaceActiveTab(state: SiminTabsState, key: SiminTabKey): SiminTabsState {
  if (key === state.active) return state
  if (state.tabs.includes(key)) return activateTab(state, key)
  const tabs = state.tabs.map(item => item === state.active ? key : item)
  return { tabs, active: key, hist: [...state.hist, state.active].slice(-HISTORY_LIMIT), fwd: [] }
}
/**
 * Whether in-page links of a tab replace it: home, fixed pages and project folders. Documents and conversations keep their tab.
 * @param key - tab key.
 * @returns true for navigation pages.
 */
export function isNavigationTab(key: SiminTabKey): boolean {
  const tab = parseTab(key)
  return tab !== null && tab.kind !== 'doc' && tab.kind !== 'chat'
}
/**
 * Follow an in-page link: an open target is shown, a navigation page is replaced in place, otherwise a tab opens after the active one.
 * @param state - current state.
 * @param key - link target.
 * @param newTab - open a separate tab regardless of the active tab (⌘-click).
 * @returns next state.
 */
export function navigateTab(state: SiminTabsState, key: SiminTabKey, newTab = false): SiminTabsState {
  if (newTab || state.tabs.includes(key) || !isNavigationTab(state.active)) return activateTab(state, key)
  return replaceActiveTab(state, key)
}
/**
 * Show the home conversation as a new tab right after the active one, moving it there when it is open elsewhere.
 * @param state - current state.
 * @returns next state; an active home tab returns `state`.
 */
export function openHomeTab(state: SiminTabsState): SiminTabsState {
  if (state.active === SIMIN_HOME_TAB) return state
  const tabs: SiminTabKey[] = state.tabs.filter(item => item !== SIMIN_HOME_TAB)
  const at = tabs.indexOf(state.active)
  tabs.splice(at < 0 ? tabs.length : at + 1, 0, SIMIN_HOME_TAB)
  return { tabs, active: SIMIN_HOME_TAB, hist: [...state.hist, state.active].slice(-HISTORY_LIMIT), fwd: [] }
}
/**
 * Close a tab; closing the last tab leaves the home tab.
 * @param state - current state.
 * @param key - tab to close.
 * @returns next state.
 */
export function closeTab(state: SiminTabsState, key: SiminTabKey): SiminTabsState {
  const index = state.tabs.indexOf(key)
  if (index < 0) return state
  const remaining = state.tabs.filter(item => item !== key)
  const tabs: SiminTabKey[] = remaining.length === 0 ? [SIMIN_HOME_TAB] : remaining
  const active = state.active === key ? tabs[Math.min(index, tabs.length - 1)] ?? SIMIN_HOME_TAB : state.active
  return { tabs, active, hist: state.hist.filter(item => item !== key), fwd: state.fwd.filter(item => item !== key) }
}
function step(state: SiminTabsState, direction: 'back' | 'forward'): SiminTabsState {
  const from = [...(direction === 'back' ? state.hist : state.fwd)]
  const to = [...(direction === 'back' ? state.fwd : state.hist)]
  while (from.length > 0) {
    const key = from.pop()
    if (key === undefined || key === state.active) continue
    to.push(state.active)
    // A key missing from the open tabs was replaced in place; swap it back into that position.
    const tabs = state.tabs.includes(key) ? state.tabs : state.tabs.map(item => item === state.active ? key : item)
    return direction === 'back' ? { tabs, active: key, hist: from, fwd: to } : { tabs, active: key, hist: to, fwd: from }
  }
  return state
}
/**
 * Go back to the previous tab, swapping a replaced tab back into place.
 * @param state - current state.
 * @returns next state, or `state` without history.
 */
export function backTab(state: SiminTabsState): SiminTabsState { return step(state, 'back') }
/**
 * Go forward after going back.
 * @param state - current state.
 * @returns next state, or `state` without forward history.
 */
export function forwardTab(state: SiminTabsState): SiminTabsState { return step(state, 'forward') }
/**
 * Drop tabs whose referent no longer exists.
 * @param state - current state.
 * @param valid - whether a tab still resolves.
 * @returns next state, or `state` when nothing changed.
 */
export function pruneTabs(state: SiminTabsState, valid: (key: SiminTabKey) => boolean): SiminTabsState {
  if (state.tabs.every(valid) && state.hist.every(valid) && state.fwd.every(valid) && valid(state.active)) return state
  const kept = state.tabs.filter(valid)
  const tabs: SiminTabKey[] = kept.length === 0 ? [SIMIN_HOME_TAB] : kept
  const active = valid(state.active) && tabs.includes(state.active) ? state.active : tabs[0] ?? SIMIN_HOME_TAB
  return { tabs, active, hist: state.hist.filter(valid), fwd: state.fwd.filter(valid) }
}

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch (error: unknown) { void error; return null }
}
function write(key: string, value: unknown): void {
  // Storage can be unavailable; the state then stays in memory.
  try { localStorage.setItem(key, JSON.stringify(value)) } catch (error: unknown) { void error }
}
function keys(value: unknown): SiminTabKey[] {
  return Array.isArray(value) ? value.filter((item: unknown): item is SiminTabKey => typeof item === 'string' && isTabKey(item)) : []
}
/**
 * Restore open tabs when the remember preference is on.
 * @param remember - the workbench `remember` preference.
 * @returns restored or fresh state; history never persists.
 */
export function loadTabs(remember: boolean): SiminTabsState {
  if (!remember) return initialTabState()
  const data = read(TABS_KEY)
  const source = typeof data === 'object' && data !== null && !Array.isArray(data) ? data as Record<string, unknown> : {}
  const tabs = [...new Set(keys(source.tabs))]
  if (tabs.length === 0) return initialTabState()
  const active = typeof source.active === 'string' && isTabKey(source.active) && tabs.includes(source.active) ? source.active : tabs[0] ?? SIMIN_HOME_TAB
  return { tabs, active, hist: [], fwd: [] }
}
/**
 * Persist open tabs.
 * @param state - state to store.
 */
export function saveTabs(state: SiminTabsState): void { write(TABS_KEY, { tabs: state.tabs, active: state.active }) }

/**
 * Restore pinned tiles.
 * @returns stored tiles, or the defaults on first use.
 */
export function loadPins(): SiminTabKey[] {
  const data = read(PINS_KEY)
  return Array.isArray(data) ? [...new Set(keys(data))].slice(0, SIMIN_MAX_PINS) : [...SIMIN_DEFAULT_PINS]
}
/**
 * Persist pinned tiles.
 * @param pins - tiles in grid order.
 */
export function savePins(pins: readonly SiminTabKey[]): void { write(PINS_KEY, pins) }
/**
 * Pin a tab at the end of the grid.
 * @param pins - current tiles.
 * @param key - tab to pin.
 * @returns next tiles and whether the pin was added, already present or refused at the limit.
 */
export function addPin(pins: readonly SiminTabKey[], key: SiminTabKey): { pins: SiminTabKey[]; result: 'added' | 'exists' | 'full' } {
  if (pins.includes(key)) return { pins: [...pins], result: 'exists' }
  if (pins.length >= SIMIN_MAX_PINS) return { pins: [...pins], result: 'full' }
  return { pins: [...pins, key], result: 'added' }
}

/** Sidebar presentation that survives restarts. */
export interface SiminSidebarState { collapsed: boolean; open: string[] }
/**
 * Restore sidebar collapse and expanded project folders.
 * @returns stored state with defaults.
 */
export function loadSidebar(): SiminSidebarState {
  const data = read(SIDEBAR_KEY)
  const source = typeof data === 'object' && data !== null && !Array.isArray(data) ? data as Record<string, unknown> : {}
  return { collapsed: source.collapsed === true, open: Array.isArray(source.open) ? source.open.filter((item: unknown): item is string => typeof item === 'string') : [] }
}
/**
 * Persist sidebar collapse and expanded project folders.
 * @param state - state to store.
 */
export function saveSidebar(state: SiminSidebarState): void { write(SIDEBAR_KEY, state) }

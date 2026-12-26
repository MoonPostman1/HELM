// @vitest-environment jsdom
/** Workbench tabs, history and pinned tiles. */
import { beforeEach, describe, expect, it } from 'vitest'
import {
  HELM_DEFAULT_PINS, HELM_MAX_PINS, activateTab, addPin, backTab, closeTab, docTab, forwardTab, initialTabState,
  isNavigationTab, loadPins, loadSidebar, loadTabs, navigateTab, openHomeTab, parseTab, pruneTabs, replaceActiveTab, savePins, saveSidebar,
  saveTabs,
} from '../src/client/tabs-state.ts'
import type { HelmTabKey } from '../src/client/tabs-state.ts'

beforeEach(() => { localStorage.clear() })

describe('HELM tab keys', () => {
  it('parses fixed, project, document and conversation keys', () => {
    expect(parseTab('inbox')).toEqual({ kind: 'inbox' })
    expect(parseTab('project:客服 Agent')).toEqual({ kind: 'project', project: '客服 Agent' })
    expect(parseTab(docTab('客服 Agent', 'notes/PRD.md'))).toEqual({ kind: 'doc', project: '客服 Agent', file: 'notes/PRD.md' })
    expect(parseTab('chat:s1')).toEqual({ kind: 'chat', sessionId: 's1' })
    expect(parseTab('doc:missing-file')).toBeNull()
    expect(parseTab('project:')).toBeNull()
    expect(parseTab('journey')).toBeNull()
  })
})

describe('HELM tab history', () => {
  it('opens a new tab after the active one and records history', () => {
    let state = activateTab(initialTabState(), 'inbox')
    state = activateTab(state, 'projects')
    state = activateTab(activateTab(state, 'home'), 'radar')
    expect(state.tabs).toEqual(['home', 'radar', 'inbox', 'projects'])
    expect(state.active).toBe('radar')
    expect(state.hist).toEqual(['home', 'inbox', 'projects', 'home'])
  })
  it('goes back and forward and clears forward history on a new visit', () => {
    let state = activateTab(activateTab(initialTabState(), 'inbox'), 'projects')
    state = backTab(state)
    expect(state.active).toBe('inbox')
    state = backTab(state)
    expect(state.active).toBe('home')
    expect(backTab(state)).toBe(state)
    state = forwardTab(state)
    expect(state.active).toBe('inbox')
    state = activateTab(state, 'memory')
    expect(state.fwd).toEqual([])
    expect(forwardTab(state)).toBe(state)
  })
  it('replaces the home tab with its conversation and swaps it back on back', () => {
    let state = activateTab(activateTab(initialTabState(), 'inbox'), 'home')
    state = replaceActiveTab(state, 'chat:s1')
    expect(state.tabs).toEqual(['chat:s1', 'inbox'])
    state = backTab(state)
    expect(state).toMatchObject({ tabs: ['home', 'inbox'], active: 'home', fwd: ['chat:s1'] })
    state = forwardTab(state)
    expect(state).toMatchObject({ tabs: ['chat:s1', 'inbox'], active: 'chat:s1' })
  })
  it('replaces navigation pages in place for in-page links and keeps history coherent', () => {
    expect(['home', 'projects', 'inbox', 'project:产品'].every(key => isNavigationTab(key as HelmTabKey))).toBe(true)
    expect(isNavigationTab(docTab('产品', 'PRD.md')) || isNavigationTab('chat:s1')).toBe(false)
    let state = activateTab(initialTabState(), 'projects')
    state = navigateTab(state, 'project:产品')
    state = navigateTab(state, docTab('产品', 'PRD.md'))
    expect(state.tabs).toEqual(['home', docTab('产品', 'PRD.md')])
    state = backTab(state)
    expect(state).toMatchObject({ active: 'project:产品', tabs: ['home', 'project:产品'] })
    state = backTab(state)
    expect(state).toMatchObject({ active: 'projects', tabs: ['home', 'projects'] })
    state = forwardTab(forwardTab(state))
    expect(state).toMatchObject({ active: docTab('产品', 'PRD.md'), tabs: ['home', docTab('产品', 'PRD.md')] })
    // A link inside a document opens a separate tab.
    state = navigateTab(state, 'projects')
    expect(state).toMatchObject({ active: 'projects', tabs: ['home', docTab('产品', 'PRD.md'), 'projects'] })
  })
  it('opens a separate tab for ⌘-click and shows an already open target', () => {
    let state = activateTab(initialTabState(), 'projects')
    state = navigateTab(state, 'project:产品', true)
    expect(state.tabs).toEqual(['home', 'projects', 'project:产品'])
    state = navigateTab(activateTab(state, 'projects'), 'home')
    expect(state).toMatchObject({ active: 'home', tabs: ['home', 'projects', 'project:产品'] })
  })
  it('opens the home conversation as a new tab next to the active one', () => {
    let state = activateTab(activateTab(initialTabState(), 'inbox'), 'projects')
    state = openHomeTab(state)
    expect(state).toMatchObject({ active: 'home', tabs: ['inbox', 'projects', 'home'] })
    expect(state.hist.at(-1)).toBe('projects')
    expect(openHomeTab(state)).toBe(state)
  })
  it('closes tabs, choosing the neighbour and dropping them from history', () => {
    let state = activateTab(activateTab(initialTabState(), 'inbox'), 'projects')
    state = closeTab(state, 'projects')
    expect(state).toMatchObject({ tabs: ['home', 'inbox'], active: 'inbox' })
    state = closeTab(closeTab(state, 'home'), 'inbox')
    expect(state).toMatchObject({ tabs: ['home'], active: 'home', hist: [] })
  })
  it('prunes tabs whose referent disappeared', () => {
    const state = activateTab(activateTab(initialTabState(), 'project:A'), 'project:B')
    const pruned = pruneTabs(state, key => key !== 'project:B')
    expect(pruned).toMatchObject({ tabs: ['home', 'project:A'], active: 'home' })
    expect(pruneTabs(pruned, () => true)).toBe(pruned)
  })
})

describe('HELM tab persistence', () => {
  it('restores open tabs only when the remember preference is on', () => {
    saveTabs({ tabs: ['home', 'inbox', 'chat:s1'], active: 'inbox', hist: ['home'], fwd: [] })
    expect(loadTabs(true)).toEqual({ tabs: ['home', 'inbox', 'chat:s1'], active: 'inbox', hist: [], fwd: [] })
    expect(loadTabs(false)).toEqual(initialTabState())
  })
  it('drops unknown keys and falls back on corrupt storage', () => {
    localStorage.setItem('aipm.helm.tabs.v1', JSON.stringify({ tabs: ['journey', 'inbox', 'inbox'], active: 'journey' }))
    expect(loadTabs(true)).toMatchObject({ tabs: ['inbox'], active: 'inbox' })
    localStorage.setItem('aipm.helm.tabs.v1', '{broken')
    expect(loadTabs(true)).toEqual(initialTabState())
  })
})

describe('HELM pins', () => {
  it('starts from the default tiles and persists changes', () => {
    expect(loadPins()).toEqual([...HELM_DEFAULT_PINS])
    savePins(['inbox', 'project:A'])
    expect(loadPins()).toEqual(['inbox', 'project:A'])
  })
  it('adds a pin once and refuses beyond the limit', () => {
    expect(addPin(['inbox'], 'inbox').result).toBe('exists')
    expect(addPin(['inbox'], 'memory')).toEqual({ pins: ['inbox', 'memory'], result: 'added' })
    const full = Array.from({ length: HELM_MAX_PINS }, (_, index): HelmTabKey => `project:${index}`)
    expect(addPin(full, 'inbox')).toEqual({ pins: full, result: 'full' })
  })
  it('persists sidebar collapse and expanded folders', () => {
    expect(loadSidebar()).toEqual({ collapsed: true, open: [] })
    saveSidebar({ collapsed: false, open: [] })
    expect(loadSidebar()).toEqual({ collapsed: false, open: [] })
    saveSidebar({ collapsed: true, open: ['A'] })
    expect(loadSidebar()).toEqual({ collapsed: true, open: ['A'] })
  })
})

/**
 * HELM shell over real local projects and the existing conversation
 * slot: horizontal navigation, optional sidebar, tabs with history, and pages from the tab
 * registry. The single conversation instance follows the active tab through
 * {@link ChatHostProvider}; Session selection is delegated to `ui-workspace`
 * through `aipm-open-project`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import { DocumentReviewProvider, Toast, type DocumentReview } from '@deepseek-ai/dsh-client-ui-primitives'
import { ChatHostProvider } from './ChatHost.tsx'
import { CommandPalette } from './CommandPalette.tsx'
import { Sidebar } from './Sidebar.tsx'
import { HelmDialogs } from './HelmDialogs.tsx'
import { paperGrain } from './helm-print.ts'
import { TopBar } from './TopBar.tsx'
import { HELM_DEFAULT_SETTINGS, helmSaveSettings, helmSnapshot, helmSubscribe } from './helm-api.ts'
import type { HelmProject, HelmSettings, HelmSnapshot } from './helm-api.ts'
import { helmExtensions } from './helm-extensions.tsx'
import { helmZh } from './helm-locales.ts'
import type { HelmKey } from './helm-locales.ts'
import { deriveInbox, sessionRow, shownSession } from './helm-model.ts'
import { helmPages, helmParamPages } from './helm-pages.tsx'
import {
  HELM_MEMORY_FOCUS_EVENT, HELM_WORKSPACE_ERROR_EVENT, HELM_WORKSPACE_READY_EVENT,
  loadHelmPreferences, requestHelmOpen, saveHelmPreferences,
} from './helm-state.ts'
import type { HelmOpenRequest, HelmPreferences } from './helm-state.ts'
import { HelmShellContext } from './shell-api.ts'
import type { HelmChatStatus, HelmDialog, HelmShellApi } from './shell-api.ts'
import { HelmPanels } from './HelmPanels.tsx'
import { ProjectWork } from './pages/ProjectWork.tsx'
import type { HelmPanel } from './shell-api.ts'
import { cx } from './HelmIcons.tsx'
import { onHelmCommand } from './helm-commands.ts'
import { tabInfo } from './tab-info.ts'
import {
  HELM_DEFAULT_PINS, activateTab, addPin, backTab, closeTab, docTab, forwardTab, loadPins, loadSidebar, loadTabs,
  navigateTab, openHomeTab, parseTab, pruneTabs, replaceActiveTab, savePins, saveSidebar, saveTabs,
} from './tabs-state.ts'
import type { HelmSidebarState, HelmTabKey, HelmTabsState } from './tabs-state.ts'
import css from './HelmShell.module.css'

type Copy = PropsLocale<'LZX'>['t']
const initialSnapshot: HelmSnapshot = { root: '', home: null, projects: [], trash: [], proposals: [], settings: HELM_DEFAULT_SETTINGS }
/** Fallback refresh while the change stream is down or missing. */
const FALLBACK_POLL = 15_000
const REQUEST_TTL = 10_000
const DRAWER_WIDTH = 980

/** Why a Session open was requested; decides what happens when it is ready. */
type OpenPurpose = 'home' | 'show' | 'activate'
interface OpenRecord {
  purpose: OpenPurpose
  tab: HelmTabKey
  at: number
  onReady?: ((sessionId: string) => void) | undefined
  /** Active tab when an `activate` request started; still active on ready, it is navigated in place. */
  origin?: HelmTabKey | undefined
}

interface HelmData {
  snapshot: HelmSnapshot
  setSnapshot: (update: (previous: HelmSnapshot) => HelmSnapshot) => void
  loading: boolean
  loadError: boolean
  refresh: () => Promise<void>
}

// Loads the snapshot, then follows the Host change stream with a fallback poll.
function useHelmData(): HelmData {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const inflight = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const queued = (): boolean => again.current
  const refresh = useCallback(async (): Promise<void> => {
    if (inflight.current !== null) { again.current = true; return inflight.current }
    const run = async (): Promise<void> => {
      do {
        again.current = false
        try { const next = await helmSnapshot(); setSnapshot(next); setLoadError(false) }
        catch (error: unknown) { void error; setLoadError(true) }
      } while (queued())
      setLoading(false)
    }
    inflight.current = run().finally(() => { inflight.current = null })
    return inflight.current
  }, [])
  useEffect(() => {
    void refresh()
    const unsubscribe = helmSubscribe(() => { void refresh() })
    const timer = window.setInterval(() => { void refresh() }, FALLBACK_POLL)
    return () => { window.clearInterval(timer); unsubscribe?.() }
  }, [refresh])
  return { snapshot, setSnapshot, loading, loadError, refresh }
}

/**
 * Render the workbench over the existing conversation.
 * @param props - existing conversation, settings host, Session list hook and workbench dictionary.
 * @returns the desktop workbench.
 */
export function HelmShell({ chat, nativeSettings, useSessions, t }: {
  chat: ReactNode
  nativeSettings: ReactNode
  useSessions: UseSessions
  t: Copy
}) {
  const sessions = useSessions(state => state)
  const [prefs, setPrefsState] = useState<HelmPreferences>(loadHelmPreferences)
  const { snapshot, setSnapshot, loading, loadError, refresh } = useHelmData()
  const [tabs, setTabs] = useState<HelmTabsState>(() => loadTabs(loadHelmPreferences().remember))
  const [pins, setPins] = useState<HelmTabKey[]>(loadPins)
  const [sidebar, setSidebar] = useState<HelmSidebarState>(loadSidebar)
  const [drawer, setDrawer] = useState(false)
  const [dialog, setDialog] = useState<HelmDialog | null>(null)
  const [palette, setPalette] = useState(false)
  const [toast, setToast] = useState<{ text: string; seq: number } | null>(null)
  const [panel, setPanel] = useState<HelmPanel | null>(null)
  const [linkedPath, setLinkedPath] = useState<string | null>(null)
  const linkedProject = snapshot.projects.find(item => item.path === linkedPath)
  const [homeSession, setHomeSession] = useState<string | null>(null)
  const linkedEditor = useRef<string | undefined>(undefined)
  linkedEditor.current = linkedPath === null || homeSession === null ? undefined : homeSession
  const [chatError, setChatError] = useState<HelmTabKey | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  // Last Session the workspace owner reported open; stands in for the main-view retain until it lands.
  const [lastReady, setLastReady] = useState<string | null>(null)
  // Document tabs whose file LZX has not written yet; kept open until the file or its proposal appears.
  const [drafts, setDrafts] = useState<ReadonlySet<HelmTabKey>>(() => new Set())
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts
  const requests = useRef(new Map<string, OpenRecord>())
  const previous = useRef<HelmSnapshot | null>(null)
  const memoryPending = helmExtensions.useMemoryPendingCount()
  const inbox = useMemo(() => deriveInbox(snapshot, Date.now(), memoryPending), [snapshot, memoryPending])
  const active = tabs.active
  const activeTab = parseTab(active)
  const shown = shownSession(sessions) ?? lastReady ?? undefined
  const settingsRef = useRef(snapshot.settings)
  settingsRef.current = snapshot.settings

  const notify = useCallback((text: string): void => { setToast({ text, seq: Date.now() }) }, [])
  const notifyKey = useCallback((key: HelmKey): void => { notify(t(key)) }, [notify, t])
  const errorText = useCallback((error: unknown): string => {
    const code = error instanceof Error ? error.message : ''
    return t(code in helmZh ? code as HelmKey : 'io')
  }, [t])
  const setPrefs = useCallback((next: HelmPreferences): void => { setPrefsState(next); saveHelmPreferences(next) }, [])
  const open = useCallback((key: HelmTabKey): void => { setDrawer(false); setTabs(state => activateTab(state, key)) }, [])
  const reviews = useMemo(() => snapshot.proposals.flatMap<DocumentReview>((item) => {
    if (!item.sessionId) return []
    const row = { sessionId: item.sessionId, start: item.createdAt, file: item.file }
    if (item.status !== 'pending') return item.waitEndedAt === undefined ? [] : [{ ...row, end: item.waitEndedAt }]
    const key = docTab(item.project, item.file)
    return [key === active ? row : { ...row, open: () => { open(key) } }]
  }), [snapshot.proposals, active, open])
  const navigate = useCallback((key: HelmTabKey, event?: { metaKey: boolean; ctrlKey: boolean }): void => {
    const separate = event !== undefined && (event.metaKey || event.ctrlKey)
    setDrawer(false)
    setTabs(state => navigateTab(state, key, separate))
  }, [])
  const replace = useCallback((key: HelmTabKey): void => { setTabs(state => replaceActiveTab(state, key)) }, [])
  const close = useCallback((key: HelmTabKey): void => { setTabs(state => closeTab(state, key)) }, [])

  const request = useCallback((detail: Omit<HelmOpenRequest, 'requestId'>, purpose: OpenPurpose, tab: HelmTabKey, onReady?: (sessionId: string) => void, origin?: HelmTabKey): void => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    requests.current.set(requestId, { purpose, tab, at: Date.now(), onReady, origin })
    setChatError(current => current === tab ? null : current)
    const reservedHome = linkedEditor.current
    requestHelmOpen({ ...detail, requestId, ...reservedHome && tab !== 'home' ? { reservedHome } : {} })
  }, [])
  const pendingFor = (tab: HelmTabKey): boolean =>
    [...requests.current.values()].some(item => item.tab === tab && Date.now() - item.at < REQUEST_TTL)

  // Workspace owner answers: settle the request and apply its purpose.
  useEffect(() => {
    const ready = (event: Event): void => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
      if (typeof detail !== 'object' || detail === null || !('requestId' in detail) || typeof detail.requestId !== 'string' || !('sessionId' in detail) || typeof detail.sessionId !== 'string') return
      const record = requests.current.get(detail.requestId)
      if (record === undefined) return
      // A later navigation supersedes earlier ones in the workspace owner; drop them too.
      for (const [id, item] of requests.current) if (item.at <= record.at) requests.current.delete(id)
      setChatError(current => current === record.tab ? null : current)
      if ('keptInput' in detail && detail.keptInput === true) notifyKey('helm.scopeSwitch')
      setLastReady(detail.sessionId)
      record.onReady?.(detail.sessionId)
      if (record.purpose === 'home') setHomeSession(detail.sessionId)
      if (record.purpose === 'activate') {
        const key: HelmTabKey = `chat:${detail.sessionId}`
        setTabs(state => record.origin !== undefined && state.active === record.origin ? navigateTab(state, key) : activateTab(state, key))
      }
    }
    const failed = (event: Event): void => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
      const requestId = typeof detail === 'object' && detail !== null && 'requestId' in detail && typeof detail.requestId === 'string' ? detail.requestId : undefined
      const record = requestId === undefined ? undefined : requests.current.get(requestId)
      if (record === undefined || requestId === undefined) return
      requests.current.delete(requestId)
      setChatError(record.tab)
      if (record.purpose === 'activate') notifyKey('workspaceError')
    }
    window.addEventListener(HELM_WORKSPACE_READY_EVENT, ready)
    window.addEventListener(HELM_WORKSPACE_ERROR_EVENT, failed)
    return () => {
      window.removeEventListener(HELM_WORKSPACE_READY_EVENT, ready)
      window.removeEventListener(HELM_WORKSPACE_ERROR_EVENT, failed)
    }
  }, [notifyKey])

  // Keep the shown Session in step with the active tab.
  const home = linkedProject?.path ?? snapshot.home
  const homeRow = homeSession === null ? undefined : sessionRow(sessions, homeSession)
  const homeUsable = homeRow !== undefined && homeRow.blank && homeRow.cwd === home
  const chatTarget = activeTab?.kind === 'chat' ? sessionRow(sessions, activeTab.sessionId) : undefined
  const chatTargetCwd = chatTarget?.cwd
  useEffect(() => {
    if (chatError === active) return
    if (active === 'home') {
      if (home === null || pendingFor('home')) return
      if (homeSession !== null && homeUsable) { if (shown !== homeSession) request({ path: home, sessionId: homeSession }, 'show', 'home') }
      // A reused blank Session may hold an old unsent draft; a fresh home conversation starts empty.
      else request({ path: home, newSession: true, ...linkedProject ? {} : { draft: '', replaceDraft: true } }, 'home', 'home')
      return
    }
    if (activeTab?.kind === 'chat' && chatTargetCwd !== undefined && shown !== activeTab.sessionId && !pendingFor(active)) {
      request({ path: chatTargetCwd, sessionId: activeTab.sessionId }, 'show', active)
    }
    // pendingFor reads a ref; the listed values decide when to look again.
  }, [active, activeTab?.kind, home, homeSession, homeUsable, shown, chatTargetCwd, chatError, retryNonce, request])

  // The first message turns the home conversation into an ordinary conversation tab.
  const homeStarted = homeRow !== undefined && !homeRow.blank
  useEffect(() => {
    if (!homeStarted || homeSession === null) return
    const id = homeSession
    setHomeSession(null)
    setLinkedPath(null)
    setTabs(state => state.active === 'home' ? replaceActiveTab(state, `chat:${id}`) : state)
  }, [homeStarted, homeSession])

  const chatStatus: HelmChatStatus = (() => {
    if (chatError === active) return 'error'
    if (active === 'home') return home === null ? 'unavailable' : homeSession !== null && shown === homeSession ? 'ready' : 'loading'
    if (activeTab?.kind === 'doc') return pendingFor(active) ? 'loading' : 'ready'
    if (activeTab?.kind === 'chat') {
      if (shown === activeTab.sessionId) return 'ready'
      return chatTarget === undefined && sessions.phase === 'ready' ? 'missing' : 'loading'
    }
    return 'ready'
  })()

  // Snapshot transitions: saved proposals, first documents and vanished tabs.
  useEffect(() => {
    const old = previous.current
    previous.current = snapshot
    if (old === null || loading || loadError) return
    if (snapshot.proposals.some(item => item.status === 'saved' && old.proposals.some(prior => prior.id === item.id && prior.status !== 'saved'))) notifyKey('saved')
    setTabs(state => pruneTabs(state, (key) => {
      const tab = parseTab(key)
      if (tab?.kind === 'project' || tab?.kind === 'space') return snapshot.projects.some(item => item.name === tab.project)
      if (tab?.kind === 'doc') {
        const proposed = snapshot.proposals.some(item => item.project === tab.project && item.file === tab.file)
        const drafting = draftsRef.current.has(key) || proposed
        if (drafting) return snapshot.projects.some(item => item.name === tab.project)
        return snapshot.projects.some(item => item.name === tab.project && item.files.some(file => file.name === tab.file))
      }
      return tab !== null
    }))
    if (!prefs.autoOpen) return
    const current = parseTab(active)
    const cwd = current?.kind === 'chat' ? sessionRow(sessions, current.sessionId)?.cwd : undefined
    const project = snapshot.projects.find(item => item.path === cwd)
    const before = project === undefined ? undefined : old.projects.find(item => item.name === project.name)
    const first = project?.documents[0]
    if (project !== undefined && before !== undefined && before.documents.length === 0 && first !== undefined) setTabs(state => activateTab(state, `doc:${project.name}/${first}`))
    // Runs once per snapshot; the other values are read at that moment.
  }, [snapshot])

  useEffect(() => { if (prefs.remember) saveTabs(tabs) }, [tabs, prefs.remember])
  useEffect(() => { savePins(pins) }, [pins])
  useEffect(() => { saveSidebar(sidebar) }, [sidebar])

  const toggleSidebar = useCallback((): void => {
    if (window.innerWidth <= DRAWER_WIDTH) setDrawer(value => !value)
    else setSidebar(state => ({ ...state, collapsed: !state.collapsed }))
  }, [])
  const toggleFolder = useCallback((name: string): void => {
    setSidebar(state => ({ ...state, open: state.open.includes(name) ? state.open.filter(item => item !== name) : [...state.open, name] }))
  }, [])
  const back = useCallback((): void => { setTabs(backTab) }, [])
  const forward = useCallback((): void => { setTabs(forwardTab) }, [])
  const newChat = useCallback((): void => { open('home') }, [open])

  // Keyboard commands arrive through the shortcut service (helm-commands.ts); Esc stays local to close the drawer.
  useEffect(() => onHelmCommand((command) => {
    switch (command) {
      case 'palette': setPalette(value => !value); return
      case 'newChat': newChat(); return
      case 'newTab': setDrawer(false); setTabs(openHomeTab); return
      case 'closeTab': setTabs(state => closeTab(state, state.active)); return
      case 'back': back(); return
      case 'forward': forward(); return
      case 'toggleSidebar': toggleSidebar(); return
      default: { const never: never = command; void never }
    }
  }), [newChat, back, forward, toggleSidebar])
  useEffect(() => {
    const key = (event: KeyboardEvent): void => { if (event.key === 'Escape' && !event.isComposing) setDrawer(false) }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key) }
  }, [])

  const saveSettings = useCallback((patch: Partial<HelmSettings>): void => {
    const before = settingsRef.current
    setSnapshot(state => ({ ...state, settings: { ...state.settings, ...patch } }))
    helmSaveSettings(patch)
      .then((settings) => { setSnapshot(state => ({ ...state, settings })); notify(t('settings.saved')) })
      .catch((error: unknown) => { setSnapshot(state => ({ ...state, settings: before })); notify(errorText(error)) })
  }, [setSnapshot, notify, t, errorText])

  const pin = (key: HelmTabKey): void => {
    const result = addPin(pins, key)
    setPins(result.pins)
    if (result.result !== 'added') { notifyKey(result.result === 'full' ? 'pin.full' : 'pin.exists'); return }
    notify(t('pin.added', { title: tabInfo(key, snapshot, sessions, t, drafts)?.title ?? key }))
  }
  const api: HelmShellApi = {
    t, snapshot, loading, sessions, inbox, prefs, setPrefs, tabs, pins,
    open, navigate, replace, close,
    pin,
    unpin: (key) => { setPins(current => current.filter(item => item !== key)); notifyKey('pin.removed') },
    resetPins: () => { setPins([...HELM_DEFAULT_PINS]); notifyKey('pin.reset') },
    notify, notifyKey, errorText, refresh,
    begin: setDialog,
    openMainThread: (project: HelmProject, draft?: string, options?: { submit?: boolean }) => {
      const send = options?.submit === true && draft !== undefined && draft.trim() !== ''
      request({ path: project.path, ...draft === undefined ? {} : { draft }, ...send ? { replaceDraft: true, submit: true } : {} }, 'activate', `project:${project.name}`, undefined, active)
    },
    newTopic: (project: HelmProject) => { request({ path: project.path, newSession: true }, 'activate', `project:${project.name}`, undefined, active) },
    shown,
    showSession: (detail, onReady) => { request(detail, 'show', active, onReady) },
    drafts,
    openDraft: (project: string, file: string) => {
      const key = docTab(project, file)
      setDrafts(current => current.has(key) ? current : new Set([...current, key]))
      open(key)
    },
    openMemory: (project?: string) => {
      open('memory')
      if (project !== undefined) window.dispatchEvent(new CustomEvent(HELM_MEMORY_FOCUS_EVENT, { detail: project }))
    },
    panel: (name) => { setDrawer(false); setPanel(name) },
    search: () => { setDrawer(false); setPalette(true) },
    linkedProject,
    linkProject: (project) => {
      const path = project?.path ?? snapshot.home
      if (path === null || path === home || pendingFor('home')) return
      setLinkedPath(project?.path ?? null)
      setHomeSession(null)
      request({ path, newSession: true, ...homeSession === null ? {} : { fromHome: homeSession } }, 'home', 'home')
    },
    homeDraft: (draft, linked = false) => {
      open('home')
      const path = linked ? home : snapshot.home
      if (path === null) return
      if (!linked) setLinkedPath(null)
      if (homeSession !== null && homeUsable && path === home) request({ path, sessionId: homeSession, draft, ...linked ? { prefixDraft: true } : {} }, 'show', 'home')
      else { setHomeSession(null); request({ path, newSession: true, draft }, 'home', 'home') }
    },
    chatStatus,
    retryChat: () => { setChatError(null); requests.current.clear(); setRetryNonce(value => value + 1) },
    saveSettings,
    sidebarCollapsed: sidebar.collapsed,
    toggleSidebar,
    copy: (text: string) => {
      navigator.clipboard.writeText(text).then(() => { notifyKey('copied') }).catch((error: unknown) => { notify(errorText(error)) })
    },
  }

  const page = (() => {
    if (activeTab === null) return null
    switch (activeTab.kind) {
      case 'space': {
        const project = snapshot.projects.find(item => item.name === activeTab.project)
        return project === undefined ? null : <ProjectWork project={project} section={activeTab.section} />
      }
      case 'project': {
        const project = snapshot.projects.find(item => item.name === activeTab.project)
        return project === undefined ? null : <helmParamPages.project project={project} />
      }
      case 'doc': {
        const project = snapshot.projects.find(item => item.name === activeTab.project)
        return project === undefined ? null : <helmParamPages.doc project={project} file={activeTab.file} />
      }
      case 'chat': return <helmParamPages.chat sessionId={activeTab.sessionId} />
      default: {
        const Page = helmPages[activeTab.kind]
        return <Page />
      }
    }
  })()
  const fixedContent = activeTab?.kind === 'space' || activeTab?.kind === 'chat' || activeTab?.kind === 'doc'
  const paper: CSSProperties & { '--helm-grain': string } = { '--helm-grain': 'url(' + paperGrain + ')' }
  return <HelmShellContext.Provider value={api}>
    <ChatHostProvider chat={<DocumentReviewProvider value={reviews}>{chat}</DocumentReviewProvider>} className={css.chatHost ?? ''} parkClassName={css.chatPark ?? ''}>
      <div className={cx(css.shell, sidebar.collapsed && css.collapsed, drawer && css.drawer)} data-helm-page={activeTab?.kind ?? 'home'} data-reduced={prefs.reduced || undefined}>
        <Sidebar expanded={sidebar.open} toggleFolder={toggleFolder} onCollapse={toggleSidebar}
          newChat={newChat} />
        {drawer && <button type="button" className={css.sideMask} aria-label={t('close')} onClick={() => { setDrawer(false) }} />}
        <main className={css.main}>
          <div className={css.panel} style={paper}>
            <TopBar onBack={back} onForward={forward} onToggleSidebar={toggleSidebar} />
            {loadError && <div className={css.notice} role="status">{t('loadingError')}<button type="button" className={css.btnSm} onClick={() => { void refresh() }}>{t('retry')}</button></div>}
            <div key={active} className={cx(css.content, fixedContent && css.contentFixed, activeTab?.kind === 'home' && css.contentHome, css.enter)}>
              {loading && activeTab?.kind !== 'home' && activeTab?.kind !== 'chat' ? <div className={css.chatLoading}><span className={css.spinner} /></div> : page}
            </div>
          </div>
        </main>
        <div className={css.nativeHost}>{nativeSettings}</div>
      </div>
      {toast !== null && <Toast key={toast.seq} text={toast.text} onDone={() => { setToast(null) }} />}
      <HelmDialogs dialog={dialog} onClose={() => { setDialog(null) }} onCreated={(project, idea) => {
        setSnapshot(state => state.projects.some(item => item.name === project.name)
          ? state
          : { ...state, projects: [...state.projects, project] })
        if (idea) api.openMainThread(project, idea)
        else open(`project:${project.name}`)
      }} />
      {panel !== null && <HelmPanels panel={panel} />}
      <CommandPalette open={palette} onClose={() => { setPalette(false) }} />
    </ChatHostProvider>
  </HelmShellContext.Provider>
}

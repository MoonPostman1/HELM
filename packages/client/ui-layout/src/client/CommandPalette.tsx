/** ⌘K palette over pages, projects, documents (with full-text matches) and conversations. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { MenuSurface, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { siminSearchDocuments } from './simin-api.ts'
import type { SiminConversationHit } from './simin-api.ts'
import { chatRows, plainName } from './simin-model.ts'
import { SIMIN_SEARCH_EVENT, SIMIN_SEARCH_RESULTS_EVENT } from './simin-state.ts'
import { openApiSettings } from './HelmPanels.tsx'
import type { HelmPanel } from './shell-api.ts'
import { useShell } from './shell-api.ts'
import { Icon, cx } from './SiminIcons.tsx'
import type { SiminIconName } from './SiminIcons.tsx'
import { fileIcon, tabInfo } from './tab-info.ts'
import { SIMIN_FIXED_KEYS, docTab } from './tabs-state.ts'
import type { SiminTabKey } from './tabs-state.ts'
import css from './SiminShell.module.css'

/** One palette result. */
type PaletteItem = { key: string; group: string; label: string; hint: string; icon: SiminIconName } &
  ({ tab: SiminTabKey } | { action: HelmPanel | 'api' | 'idea' })

const actions = [
  ['tools', 'helm.all', 'grid'], ['write', 'helm.write', 'edit'], ['task', 'helm.task', 'code'],
  ['verify', 'helm.verify', 'check'], ['api', 'api.setup', 'settings'], ['idea', 'helm.idea', 'bulb'],
  ['brand', 'helm.about', 'sun'], ['account', 'helm.personal', 'settings'],
] as const
const LIMIT = 40
const EMPTY_CHATS = 5
const SEARCH_DELAY = 220

/**
 * Render the command palette.
 * @param props - open state and close handler.
 * @returns the palette modal.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const api = useShell()
  const { t, snapshot, sessions } = api
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [docHits, setDocHits] = useState<Set<string> | null>(null)
  const [chatHits, setChatHits] = useState<SiminConversationHit[]>([])
  const [searchError, setSearchError] = useState(false)
  const list = useRef<HTMLDivElement | null>(null)
  const phrase = query.trim().toLowerCase()
  useEffect(() => { if (!open) { setQuery(''); setIndex(0) } }, [open])
  useEffect(() => {
    setDocHits(null); setChatHits([]); setSearchError(false)
    if (!open || !phrase) return
    const controller = new AbortController()
    const id = `${Date.now()}-${Math.random()}`
    const answer = (event: Event): void => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
      if (typeof detail !== 'object' || detail === null || !('id' in detail) || detail.id !== id) return
      if ('error' in detail && detail.error === true) setSearchError(true)
      if ('items' in detail && Array.isArray(detail.items)) setChatHits(detail.items.filter((item: unknown): item is SiminConversationHit => typeof item === 'object' && item !== null && 'sessionId' in item && typeof item.sessionId === 'string' && 'title' in item && typeof item.title === 'string'))
    }
    window.addEventListener(SIMIN_SEARCH_RESULTS_EVENT, answer)
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent(SIMIN_SEARCH_EVENT, { detail: { id, query: phrase } }))
      siminSearchDocuments(phrase, controller.signal)
        .then((hits) => { if (!controller.signal.aborted) setDocHits(new Set(hits.map(hit => `${hit.project}/${hit.file}`))) })
        .catch((error: unknown) => { if (!controller.signal.aborted) { void error; setDocHits(new Set()) } })
    }, SEARCH_DELAY)
    return () => { window.clearTimeout(timer); controller.abort(); window.removeEventListener(SIMIN_SEARCH_RESULTS_EVENT, answer) }
  }, [open, phrase])
  const items = useMemo((): PaletteItem[] => {
    const matches = (text: string): boolean => phrase === '' || text.toLowerCase().includes(phrase)
    const shortcuts: PaletteItem[] = phrase === '' ? [] : actions.flatMap(([action, name, icon]) => {
      const label = t(name)
      return matches(label) ? [{ key: `action:${action}`, action, label, hint: '', group: t('palette.pages'), icon }] : []
    })
    const pages = SIMIN_FIXED_KEYS.flatMap((key) => {
      const info = tabInfo(key, snapshot, sessions, t)
      if (info === null) return []
      const alias = key === 'home' || key === 'projects' || key === 'inbox' ? t(`helm.${key}`)
        : key === 'settings' ? t('helm.preference') : key === 'meetings' ? t('helm.meeting') : ''
      const label = matches(info.title) ? info.title : alias
      return !matches(label) ? [] : [{ key: `page:${key}`, group: t('palette.pages'), label, hint: '', icon: info.icon === 'orb' ? 'sun' : info.icon, tab: key }]
    })
    const projects = snapshot.projects.filter(project => matches(project.name)).map(project => ({
      key: `project:${project.path}`, group: t('palette.projects'), label: project.name, hint: t('folder.count', { count: project.files.length }), icon: 'folder' as const, tab: `project:${project.name}` as const,
    }))
    const docs = snapshot.projects.flatMap(project => project.files.filter(file => phrase === '' || matches(`${file.name} ${file.preview}`) || docHits?.has(`${project.name}/${file.name}`) === true).map(file => ({
      key: `doc:${project.name}/${file.name}`, group: t('palette.docs'), label: plainName(file.name), hint: project.name, icon: fileIcon(file.kind), tab: docTab(project.name, file.name),
    })))
    const rows = chatRows(sessions, snapshot)
    // Local rows match the labels the sidebar shows (「项目 · 主线」, 专题 · 项目), not only the Session title.
    const local = rows.filter((row) => {
      if (phrase === '') return false
      const info = tabInfo(`chat:${row.id}`, snapshot, sessions, t)
      return matches([row.title, info?.title, info?.sub, row.project].filter(Boolean).join(' '))
    }).map(row => row.id)
    const remote = chatHits.map(hit => hit.sessionId)
    const chatIds = phrase === '' ? rows.slice(0, EMPTY_CHATS).map(row => row.id) : [...new Set([...local, ...remote])]
    const chats = chatIds.flatMap((id) => {
      const info = tabInfo(`chat:${id}`, snapshot, sessions, t)
      const hit = chatHits.find(item => item.sessionId === id)
      return info === null ? [] : [{ key: `chat:${id}`, group: t('palette.chats'), label: info.title, hint: hit?.snippet ?? info.sub ?? '', icon: 'chat' as const, tab: `chat:${id}` as const }]
    })
    const results = [...projects, ...chats, ...docs]
    return (phrase ? [...shortcuts, ...pages, ...results] : [...results, ...pages]).slice(0, LIMIT)
  }, [phrase, snapshot, sessions, t, docHits, chatHits])
  useEffect(() => { setIndex(current => Math.min(current, Math.max(0, items.length - 1))) }, [items.length])
  useEffect(() => { list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }) }, [index])
  const run = (item: PaletteItem | undefined): void => {
    if (item === undefined) { if (query.trim()) { onClose(); api.homeDraft(query.trim()) } return }
    onClose()
    if ('tab' in item) api.open(item.tab)
    else if (item.action === 'api') openApiSettings()
    else if (item.action === 'idea') api.homeDraft(t('helm.ideaPrompt'), true)
    else api.panel(item.action)
  }
  let group = ''
  return <Modal open={open} onClose={onClose} title={t('palette.title')} headless className={css.palette ?? ''}>
    <div className={css.palInput}>
      <Icon name="search" size={17} />
      <input data-modal-autofocus autoComplete="off" aria-label={t('palette.title')} placeholder={t('palette.placeholder')} value={query}
        onChange={(event) => { setQuery(event.target.value); setIndex(0) }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const size = Math.max(1, items.length)
            setIndex(current => (current + (event.key === 'ArrowDown' ? 1 : -1) + size) % size)
          }
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); run(items[index]) }
        }} />
      <span className={css.kbd}>{t('key.esc')}</span>
    </div>
    <MenuSurface ref={list} className={css.palList} role="listbox" aria-label={t('palette.title')}>
      {items.map((item, position) => {
        const head = item.group !== group ? item.group : null
        group = item.group
        return <div key={item.key}>
          {head !== null && <div className={css.palGroup}>{head}</div>}
          <button type="button" role="option" aria-selected={position === index} data-active={position === index} className={cx(css.palItem, position === index && css.palItemOn)} onMouseEnter={() => { setIndex(position) }} onClick={() => { run(item) }}>
            <Icon name={item.icon} size={15} />
            <span className={css.palLabel}>{item.label}</span>
            <span className={css.palHint}>{item.hint}</span>
          </button>
        </div>
      })}
      {items.length === 0 && phrase !== '' && <div className={css.empty}><p>{t('palette.empty', { query: query.trim() })}</p><button type="button" className={css.btnSm} onClick={() => { run(undefined) }}><Icon name="spark" size={12} />{t('palette.ask')}</button></div>}
      {searchError && <p className={css.formError}>{t('searchError')}</p>}
    </MenuSurface>
    <div className={css.palFoot}><span><span className={css.kbd}>↑↓</span>{t('palette.select')}</span><span><span className={css.kbd}>↵</span>{t('palette.open')}</span></div>
  </Modal>
}

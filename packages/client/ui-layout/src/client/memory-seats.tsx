/** Memory occupants of the workbench seats: inbox suggestions, the project memory card and the composer memory menu. */
import { carriedMemory, siminMemoryOp, siminMemoryStore, useSiminMemory } from './memory-api.ts'
import type { SiminProject } from './simin-api.ts'
import { useShell } from './shell-api.ts'
import { Icon, cx } from './SiminIcons.tsx'
import { PopoverMenu, Tag } from './SiminWidgets.tsx'
import type { MenuItem } from './SiminWidgets.tsx'
import { SuggestionRow } from './pages/MemoryPage.tsx'
import { parseTab } from './tabs-state.ts'
import type { SiminTab } from './tabs-state.ts'
import shell from './SiminShell.module.css'
import css from './pages/MemoryPage.module.css'

/** Items the folder card previews. */
const CARD_PREVIEW = 3
/** Tab kinds whose page shows the shared conversation beside the composer controls. */
const CHAT_TABS: ReadonlySet<SiminTab['kind']> = new Set(['home', 'chat', 'doc', 'space'])

/**
 * Inbox group of memory suggestions, each confirmable in place.
 * @returns the group, or nothing without suggestions.
 */
export function InboxMemory() {
  const { t } = useShell()
  const { state } = useSiminMemory()
  if (state.pending.length === 0) return null
  return <section className={shell.igroup} aria-label={t('mem.inboxTitle')}>
    <div className={shell.igroupHead}>
      <b>{t('mem.inboxTitle')}</b><span className={shell.mono}>{state.pending.length}</span><span className={shell.spacer} /><span className={shell.faint}>{t('mem.inboxHint')}</span>
    </div>
    <div className={shell.ilist}>{state.pending.map(item => <SuggestionRow key={item.id} item={item} compact />)}</div>
  </section>
}

/**
 * Body of the project folder's memory card: count, waiting suggestions and the first items.
 * @param props - project.
 * @returns the card body; it sits inside the card's button, so it holds no controls.
 */
export function ProjectMemoryCard({ project }: { project: SiminProject }) {
  const { t } = useShell()
  const { state } = useSiminMemory()
  const items = state.projects[project.name] ?? []
  const pending = state.pending.filter(item => item.scope === 'project' && item.project === project.name).length
  return <>
    {items.length === 0
      ? <span className={css.cardEmpty}>{t('mem.cardEmpty')}</span>
      : <span className={css.cardList}>{items.slice(0, CARD_PREVIEW).map(item => <span key={item.id}>{item.text}</span>)}</span>}
    <span className={css.cardMeta}>{t('mem.cardCount', { count: items.length })}{pending > 0 && <Tag tone="warn">{t('mem.cardPending', { count: pending })}</Tag>}</span>
  </>
}

/**
 * Memory part of the home footnote: what new conversations remember.
 * @param props - number of finalized documents, which conversations read as default references.
 * @returns the personal item count, the number of projects with memory and `finals`; the local-storage note before
 * anything is remembered; the default-off note when memory is left out by default.
 */
export function HomeMemoryNote({ finals }: { finals: number }) {
  const { t, snapshot } = useShell()
  const { state } = useSiminMemory()
  const projects = Object.values(state.projects).filter(items => items.length > 0).length
  const text = snapshot.settings.memoryOff ? t('home.noteMemoryOff')
    : state.me.length + projects + finals === 0 ? t('home.noteMemory')
      : t('home.noteRemember', { me: state.me.length, projects, finals })
  return <><Icon name="brain" size={13} /><span>{text}</span></>
}

/**
 * Composer memory control: what this conversation carries and the per-conversation opt-out.
 * @param props - project directory name when the conversation belongs to a project.
 * @returns the control and its menu.
 */
export function ComposerMemory({ project }: { project?: string | undefined }) {
  const api = useShell()
  const { t } = api
  const { state } = useSiminMemory()
  const off = api.snapshot.settings.memoryOff
  // Only home, conversation and document tabs show their conversation; elsewhere `shown` is a previous tab's Session.
  const showsChat = CHAT_TABS.has(parseTab(api.tabs.active)?.kind ?? 'projects')
  const session = showsChat && api.chatStatus === 'ready' ? api.shown : undefined
  const skipped = session !== undefined && state.skippedSessions.includes(session)
  const without = off || skipped
  const counts = carriedMemory(state, project)
  const toggleSkip = (): void => {
    if (off) { api.notify(t('mem.offToast')); return }
    if (session === undefined) { api.notify(t('mem.skipUnavailable')); return }
    const skip = !skipped
    siminMemoryOp({ op: 'skipSession', sessionId: session, skip })
      .then(() => { api.notify(t(skip ? 'mem.skipOn' : 'mem.skipOff')) })
      .catch((error: unknown) => { api.notify(api.errorText(error)) })
  }
  const items: MenuItem[] = [
    { key: 'me', icon: 'brain', tone: 'mem', label: t('mem.menuMe', { count: counts.me }), onSelect: () => { siminMemoryStore.focus({ scope: 'me' }); api.openMemory() } },
    project === undefined
      ? { key: 'project', icon: 'folder', label: t('mem.menuNoProject'), onSelect: () => { api.openMemory() } }
      : { key: 'project', icon: 'brain', tone: 'mem', label: t('mem.menuProject', { project, count: counts.project }), onSelect: () => { api.openMemory(project) } },
    { key: 'skip', icon: 'eye', label: t('mem.skip'), checked: without, onSelect: toggleSkip },
    { key: 'manage', icon: 'settings', label: t('mem.manage'), onSelect: () => { if (project === undefined) siminMemoryStore.focus({ scope: 'me' }); api.openMemory(project) } },
  ]
  return <PopoverMenu label={t('mem.control')} triggerClassName={cx(shell.cbtn, without ? css.cbtnOff : css.cbtnMem)}
    trigger={<><Icon name="brain" size={13} /><span className={shell.cbtnLabel}>{without ? t('mem.off') : t('mem.count', { count: counts.me + counts.project })}</span><Icon name="chevD" size={11} className={shell.cbtnChev} /></>}
    header={<div className={css.menuHead}>{t('mem.menuHead')}</div>}
    items={items}
    footer={<p className={shell.menuHint}>{t(off ? 'mem.offHint' : 'mem.skipHint')}</p>} />
}

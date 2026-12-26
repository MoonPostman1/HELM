/** Horizontal workbench navigation and window controls. */
import { useShell } from './shell-api.ts'
import { Icon, cx } from './HelmIcons.tsx'
import { chatRow, isRequirementsDocument } from './helm-model.ts'
import { openRequirements } from './HelmPanels.tsx'
import { parseTab } from './tabs-state.ts'
import shell from './HelmShell.module.css'
import css from './TopBar.module.css'

/** Refresh, pin and inbox controls shared with the document toolbar.
 * @returns Controls for the current tab.
 */
export function TabActions() {
  const api = useShell()
  const { t, tabs, pins, inbox } = api
  const pinned = pins.includes(tabs.active)
  return <div className={css.topActions}>
    <button type="button" className={shell.iconButton} aria-label={t('top.refresh')} title={t('top.refresh')} onClick={() => { void api.refresh().then(() => { api.notifyKey('top.refreshed') }) }}><Icon name="refresh" size={15} /></button>
    <button type="button" className={cx(shell.iconButton,pinned && shell.iconButtonOn)} aria-label={t(pinned ? 'top.pinned' : 'top.pin')} title={t(pinned ? 'top.pinned' : 'top.pin')} onClick={() => { if (pinned) api.unpin(tabs.active); else api.pin(tabs.active) }}><Icon name="pin" size={15} /></button>
    <button type="button" className={shell.iconButton} aria-label={t('top.inbox')} title={t('top.inbox')} onClick={() => { api.open('inbox') }}><Icon name="bell" size={15} />{inbox.count > 0 && <span className={shell.badgeDot} />}</button>
  </div>
}

/** Render the workbench or project navigation.
 * @param props - History and sidebar commands.
 * @returns The draggable header.
 */
export function TopBar({ onBack, onForward, onToggleSidebar }: { onBack: () => void; onForward: () => void; onToggleSidebar: () => void }) {
  const api = useShell()
  const { t, tabs, inbox, sessions, snapshot, open } = api
  const active = tabs.active
  const home = active === 'home'
  const tab = parseTab(active)
  const target = tab?.kind === 'chat' ? chatRow(sessions, snapshot, tab.sessionId)?.project
    : tab && 'project' in tab ? tab.project : undefined
  const project = snapshot.projects.find(row => row.name === target)
  const nav = (label: string, onClick: () => void, selected = false, count = 0) =>
    <button type="button" aria-current={selected ? 'page' : undefined} aria-label={label} onClick={onClick}>
      {label}{count > 0 && <span className={css.navCount}>{count}</span>}
    </button>
  return <header className={css.top} data-window-drag="" data-project={!!project || undefined}>
    <button type="button" className={css.wordmark} title={t(home ? 'helm.about' : 'helm.back')} aria-label={t(home ? 'helm.about' : 'helm.home')}
      onClick={() => { if (home) api.panel('brand'); else open('home') }}>
      <svg aria-hidden="true" viewBox="-26 -26 52 52" fill="currentColor">
        <path d="M0 -25L4 -7L16 -16L7 -4L25 0L7 4L16 16L4 7L0 25L-4 7L-16 16L-7 4L-25 0L-7 -4L-16 -16L-4 -7Z" />
        <circle r="3.5" fill="var(--surface)" />
      </svg>{t('brand')}
    </button>
    {(!home || tabs.hist.length > 0 || tabs.fwd.length > 0) && <>
      <button type="button" className={shell.iconButton} aria-label={t('top.back')} title={t('top.back')} disabled={!tabs.hist.length} onClick={onBack}><Icon name="chevL" /></button>
      <button type="button" className={shell.iconButton} aria-label={t('top.forward')} title={t('top.forward')} disabled={!tabs.fwd.length} onClick={onForward}><Icon name="chevR" /></button>
    </>}
    {project && <button type="button" className={css.projectSwitch} onClick={() => { api.panel('switch') }} title={t('helm.change')}>
      <span>{project.name}</span><Icon name="chevD" size={13} />
    </button>}
    <nav className={css.navLinks} aria-label={t(project ? 'helm.space' : 'helm.home')}>
      {project ? <>
        {nav(t('helm.overview'),() => { open(`project:${project.name}`) },tab?.kind === 'project')}
        {nav(t('helm.draft'),() => { openRequirements(api, project) },tab?.kind === 'doc' && isRequirementsDocument(tab.file, project))}
        {nav(t('helm.decisions'),() => { open(`space:decisions/${project.name}`) },active === `space:decisions/${project.name}`,project.records.decisions.filter(row => row.status === 'pending').length)}
        {nav(t('helm.assets'),() => { open(`space:assets/${project.name}`) },active === `space:assets/${project.name}` || (tab?.kind === 'doc' && !isRequirementsDocument(tab.file, project)))}
        {nav(t('helm.task'),() => { open(`space:task/${project.name}`) },active === `space:task/${project.name}`)}
        {nav(t('helm.verify'),() => { open(`space:verify/${project.name}`) },active === `space:verify/${project.name}`)}
      </> : <>
        {nav(t('helm.home'), () => { open('home') }, home)}
        {nav(t('helm.projects'), () => { open('projects') }, active === 'projects')}
        {nav(t('helm.inbox'), () => { open('inbox') }, active === 'inbox', inbox.count)}
      </>}
      <button type="button" onClick={() => { api.panel('tools') }} aria-current={['meetings','weekly','radar','automations','methods','memory','trash'].includes(active) ? 'page' : undefined}>
        {project && <Icon name="grid" size={14} />}{t('helm.all')}{!project && <Icon name="chevD" size={12} />}
      </button>
      {!project && <button type="button" title={t('top.toggle')} onClick={onToggleSidebar}>{t('helm.quick')}<Icon name="chevD" size={12} /></button>}
    </nav>
    <span className={css.topDrag} />
    {project && <button type="button" className={shell.iconButton} title={t('helm.quick')} aria-label={t('top.toggle')} onClick={onToggleSidebar}><Icon name="sidebar" size={15} /></button>}
    {!home && tab?.kind !== 'doc' && <TabActions />}
    <button type="button" className={css.topSearch} aria-label={t('side.search')} onClick={api.search}><Icon name="search" size={16} />
      {!project && <span>{t('helm.find')} <kbd>{t('helm.searchKey')}</kbd></span>}
    </button>
    <button type="button" className={css.accountLink} title={t('helm.preference')} aria-label={t('helm.preference')} onClick={() => { api.panel('account') }}>{t('me')}<Icon name="chevD" size={12} /></button>
  </header>
}

/** Navigation stays reachable when the sidebar is collapsed. */
import { useShell } from './shell-api.ts'
import { Icon, cx } from './SiminIcons.tsx'
import { isRequirementsDocument } from './simin-model.ts'
import { tabInfo } from './tab-info.ts'
import { parseTab } from './tabs-state.ts'
import css from './SiminShell.module.css'

/** Render window controls and the active project breadcrumb. */
export function TopBar({ onBack, onForward, onToggleSidebar }: { onBack: () => void; onForward: () => void; onToggleSidebar: () => void }) {
  const api = useShell()
  const { t, tabs, pins, inbox } = api
  const tab = parseTab(tabs.active)
  const home = tabs.active === 'home'
  const info = tabInfo(tabs.active, api.snapshot, api.sessions, t, api.drafts)
  const section = tab?.kind === 'project' ? t('helm.overview')
    : tab?.kind === 'doc' ? t(isRequirementsDocument(tab.file) ? 'helm.draft' : 'helm.assets') : info?.title
  const pinned = pins.includes(tabs.active)
  return <header className={css.top} data-window-drag="">
    <button type="button" className={cx(css.iconButton, css.sideToggle)} aria-label={t('top.toggle')} title={t('top.toggle')} onClick={onToggleSidebar}><Icon name="sidebar" /></button>
    {(!home || tabs.hist.length > 0 || tabs.fwd.length > 0) && <>
      <button type="button" className={css.iconButton} aria-label={t('top.back')} title={t('top.back')} disabled={!tabs.hist.length} onClick={onBack}><Icon name="chevL" /></button>
      <button type="button" className={css.iconButton} aria-label={t('top.forward')} title={t('top.forward')} disabled={!tabs.fwd.length} onClick={onForward}><Icon name="chevR" /></button>
    </>}
    {!home && <div className={css.topTitle}>
      {tab && 'project' in tab && <><button type="button" className={css.breadcrumb} onClick={event => { api.navigate(`project:${tab.project}`, event) }}>{tab.project}</button><Icon name="chevR" size={12} /></>}
      <span className={css.topTab}><b>{section}</b></span>
    </div>}
    <span className={css.topDrag} />
    {!home && <div className={css.topActions}>
      <button type="button" className={css.iconButton} aria-label={t('top.refresh')} title={t('top.refresh')} onClick={() => { void api.refresh().then(() => { api.notifyKey('top.refreshed') }) }}><Icon name="refresh" size={15} /></button>
      <button type="button" className={cx(css.iconButton,pinned && css.iconButtonOn)} aria-label={t(pinned ? 'top.pinned' : 'top.pin')} title={t(pinned ? 'top.pinned' : 'top.pin')} onClick={() => { if (pinned) api.unpin(tabs.active); else api.pin(tabs.active) }}><Icon name="pin" size={15} /></button>
      <button type="button" className={css.iconButton} aria-label={t('top.inbox')} title={t('top.inbox')} onClick={() => { api.open('inbox') }}><Icon name="bell" size={15} />{inbox.count > 0 && <span className={css.badgeDot} />}</button>
    </div>}
    <button type="button" className={css.topSearch} aria-label={t('side.search')} onClick={api.search}><Icon name="search" size={15} /><span>{t('helm.find')}</span><span className={css.kbd}>{t('helm.searchKey')}</span></button>
    <button type="button" className={css.iconButton} title={t('helm.preference')} aria-label={t('helm.preference')} onClick={() => { api.panel('account') }}><Icon name="settings" /></button>
  </header>
}

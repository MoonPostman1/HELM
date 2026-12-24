/** Aside-style sidebar: new conversation, pinned tiles, projects, conversations, open tabs and the account footer. */
import { useMemo, useState } from 'react'
import type { HelmProject } from './helm-api.ts'
import { chatRow, chatRows, isRequirementsDocument, plainName, projectUpdatedAt } from './helm-model.ts'
import { useShell } from './shell-api.ts'
import type { HelmIconName } from './HelmIcons.tsx'
import { Icon, Orb, cx } from './HelmIcons.tsx'
import { openRequirements } from './HelmPanels.tsx'
import { fileIcon, tabInfo } from './tab-info.ts'
import type { HelmTabInfo } from './tab-info.ts'
import { docTab, parseTab } from './tabs-state.ts'
import type { HelmTabKey } from './tabs-state.ts'
import css from './HelmShell.module.css'

const VISIBLE_CHATS = 5

function TileIcon({ info }: { info: HelmTabInfo }) {
  if (info.icon === 'orb') return <Orb size="sm" />
  const style = info.color === undefined ? undefined : { background: info.color }
  return <span className={css.tileIcon} style={style}><Icon name={info.icon} size={13} /></span>
}
function RowIcon({ info }: { info: HelmTabInfo }) {
  return info.icon === 'orb' ? <Orb size="xs" /> : <Icon name={info.icon} size={15} />
}

/**
 * Render the sidebar.
 * @param props - expanded project folders, their toggle, and the drawer/collapse closers.
 * @returns the sidebar column.
 */
export function Sidebar({ expanded, toggleFolder, onCollapse, newChat }: {
  expanded: readonly string[]
  toggleFolder: (name: string) => void
  onCollapse: () => void
  newChat: () => void
}) {
  const api = useShell()
  const { t, snapshot, sessions, tabs, pins, inbox, open } = api
  const [allChats, setAllChats] = useState(false)
  const chats = useMemo(() => chatRows(sessions, snapshot), [sessions, snapshot])
  const active = tabs.active
  const info = (key: HelmTabKey): HelmTabInfo | null => tabInfo(key, snapshot, sessions, t, api.drafts)
  const pinTiles = pins.flatMap((key) => { const item = info(key); return item === null ? [] : [{ key, item }] })
  const folder = (project: HelmProject) => {
    const isOpen = expanded.includes(project.name)
    const projectKey: HelmTabKey = `project:${project.name}`
    return <div key={project.path}>
      <button type="button" className={cx(css.row, active === projectKey && css.rowOn)} title={project.name} aria-expanded={isOpen} onClick={() => { toggleFolder(project.name) }}>
        <Icon name="folder" size={15} /><span className={css.rowName}>{project.name}</span><span className={css.rowMeta}>{project.files.length}</span><Icon name="chevD" size={13} className={cx(css.chev, isOpen && css.chevOpen)} />
      </button>
      {isOpen && <div className={css.tree}>
        <button type="button" className={cx(css.row, active === projectKey && css.rowOn)} onClick={() => { open(projectKey) }}><Icon name="folderOpen" size={14} /><span className={css.rowName}>{t('side.openFolder')}</span></button>
        <button type="button" className={css.row} onClick={() => { api.openMemory(project.name) }}><Icon name="brain" size={14} /><span className={css.rowName}>{t('side.projectMemory')}</span></button>
        {project.files.map((file) => {
          const key = docTab(project.name, file.name)
          return <button key={file.name} type="button" className={cx(css.row, active === key && css.rowOn)} title={file.name} onClick={() => { open(key) }}>
            <Icon name={fileIcon(file.kind)} size={14} /><span className={css.rowName}>{plainName(file.name)}</span>
            {project.docs[file.name]?.final === true && <span className={css.finalMark} title={t('side.final')} aria-label={t('side.final')}><Icon name="check" size={9} /></span>}
          </button>
        })}
        <button type="button" className={css.row} onClick={() => { api.begin({ kind: 'newDoc', project: project.name }) }}><Icon name="plus" size={14} /><span className={css.rowName}>{t('side.newDoc')}</span></button>
      </div>}
    </div>
  }

  const tab = parseTab(active)
  const target = tab?.kind === 'chat' ? chatRow(sessions, snapshot, tab.sessionId)?.project
    : tab && 'project' in tab ? tab.project : undefined
  const project = snapshot.projects.find(row => row.name === target)
  const lastChat = new Map<string, number>()
  for (const chat of chats) {
    if (chat.project && !lastChat.has(chat.project)) lastChat.set(chat.project, chat.updatedAt)
  }
  const updated = (item: HelmProject) => Math.max(projectUpdatedAt(item), lastChat.get(item.name) ?? 0)
  const recent = [...snapshot.projects].sort((a, b) => updated(b) - updated(a)).slice(0, 3)
  const nav = (icon: HelmIconName, label: string, onClick: () => void, selected = false, count = 0) =>
    <button type="button" className={cx(css.navRow, selected && css.navOn)} aria-current={selected ? 'page' : undefined}
      title={label} aria-label={label} onClick={onClick}>
      <Icon name={icon} size={16} /><span className={css.rowName}>{label}</span>
      {count > 0 && <span className={css.counter}>{count}</span>}
    </button>
  const tools = nav('grid', t('helm.all'), () => { api.panel('tools') }, ['meetings','weekly','radar','automations','methods','memory','trash'].includes(active))
  return <aside className={css.side} aria-label={t('brand')}>
    <div className={css.sideTop} data-window-drag="">
      <button type="button" className={css.helmName} aria-label={t('helm.about')} onClick={() => { api.panel('brand') }}>{t('brand')}<Icon name="chevD" size={12} /></button>
      <span className={css.spacer} />
      <button type="button" className={css.iconButton} aria-label={t('side.collapse')} title={t('side.collapse')} onClick={onCollapse}><Icon name="sidebar" size={16} /></button>
    </div>
    <div className={css.sideScroll}>
      {project ? <>
        <button type="button" className={css.toHome} onClick={newChat}><Icon name="chevL" size={15} />{t('helm.home')}</button>
        <button type="button" className={css.projectSelect} onClick={() => { api.panel('switch') }} title={t('helm.change')}>
          <Icon name="folder" size={16} /><span className={css.rowName}>{project.name}</span><Icon name="chevD" size={14} />
        </button>
        <div className={css.navTitle}>{t('helm.space')}</div>
        <nav className={css.helmNav}>
          {nav('grid',t('helm.overview'),() => { open(`project:${project.name}`) },tab?.kind === 'project')}
          {nav('doc',t('helm.draft'),() => { openRequirements(api, project) },tab?.kind === 'doc' && isRequirementsDocument(tab.file))}
          {nav('list',t('helm.decisions'),() => { open(`space:decisions/${project.name}`) },active === `space:decisions/${project.name}`,project.records.decisions.filter(row => row.status === 'pending').length)}
          {nav('layers',t('helm.assets'),() => { open(`space:assets/${project.name}`) },active === `space:assets/${project.name}` || (tab?.kind === 'doc' && !isRequirementsDocument(tab.file)))}
          {nav('code',t('helm.task'),() => { open(`space:task/${project.name}`) },active === `space:task/${project.name}`)}
          {nav('check',t('helm.verify'),() => { open(`space:verify/${project.name}`) },active === `space:verify/${project.name}`)}
        </nav>
        <div className={css.projectExtra}>{tools}</div>
      </> : <>
        <nav className={css.helmNav}>
          {nav('home',t('helm.home'),newChat,active === 'home')}
          {nav('folder',t('helm.projects'),() => { open('projects') },active === 'projects')}
          {nav('inbox',t('helm.inbox'),() => { open('inbox') },active === 'inbox',inbox.count)}
          {tools}
        </nav>
        <div className={css.navTitle}>{t('helm.recent')}
          <button type="button" className={css.iconButton} aria-label={t('side.newProject')} title={t('side.newProject')} onClick={() => { api.begin({ kind:'create' }) }}><Icon name="plus" size={14} /></button>
        </div>
        <nav className={css.recent}>
          {recent.map(item => <div key={item.path}>{nav('folder',item.name,() => { open(`project:${item.name}`) })}</div>)}
          {recent.length === 0 && !api.loading && <button type="button" className={css.navRow} onClick={() => { api.begin({ kind:'create' }) }}><Icon name="plus" />{t('create')}</button>}
        </nav>
      </>}
      <details className={css.legacy}>
        <summary><Icon name="chevR" size={13} />{t('helm.quick')}</summary>
        <div className={css.pins}>
          {pinTiles.map(({ key, item }) => <div key={key} className={cx(css.pin, active === key && css.pinOn)}>
            <button type="button" className={css.pinButton} title={item.title} aria-label={item.title} onClick={() => { open(key) }}><TileIcon info={item} /></button>
            {key === 'inbox' && inbox.count > 0 && <span className={css.badge}>{inbox.count}</span>}
            <button type="button" className={css.unpin} title={t('side.unpin')} aria-label={t('side.unpin')} onClick={() => { api.unpin(key) }}><Icon name="x" size={9} /></button>
          </div>)}
          <button type="button" className={cx(css.pin, css.pinAdd)} title={t('side.pinAdd')} aria-label={t('side.pinAdd')} onClick={() => { api.pin(active) }}><Icon name="plus" size={16} /></button>
        </div>
        <div className={css.section}>
          <div className={css.sectionHead}>
            <button type="button" className={cx(css.sectionLink, active === 'projects' && css.sectionLinkOn)} onClick={() => { open('projects') }}>{t('side.projects')}</button>
            <span className={css.spacer} />
            <button type="button" className={cx(css.iconButton, css.iconButtonSm, css.sectionAction)} aria-label={t('create')} title={t('side.newProject')} onClick={() => { api.begin({ kind: 'create' }) }}><Icon name="plus" size={14} /></button>
          </div>
          {snapshot.projects.length === 0 && !api.loading && <p className={css.sideEmpty}>{t('side.noProjects')}</p>}
          {snapshot.projects.map(folder)}
        </div>
        <div className={css.section}>
          <div className={css.sectionHead}><span>{t('side.chats')}</span></div>
          {chats.length === 0 && <p className={css.sideEmpty}>{t('side.noChats')}</p>}
          {chats.slice(0, allChats ? chats.length : VISIBLE_CHATS).map((row) => {
            const key: HelmTabKey = `chat:${row.id}`
            const title = row.role === 'main' && row.project !== undefined ? t('tab.mainThread', { project: row.project }) : row.title
            return <button key={row.id} type="button" className={cx(css.row, active === key && css.rowOn)} title={title} onClick={() => { open(key) }}>
              <span className={css.rowName}>{title}</span>{row.running && <span className={css.liveDot} />}
            </button>
          })}
          {chats.length > VISIBLE_CHATS && <button type="button" className={cx(css.row, css.mutedRow)} onClick={() => { setAllChats(!allChats) }}><span className={css.rowName}>{t(allChats ? 'side.less' : 'side.more')}</span></button>}
        </div>
        <div className={css.section}>
          <div className={css.sectionHead}><span>{t('side.tabs')}</span></div>
          {tabs.tabs.map((key) => {
            const item = info(key)
            if (item === null) return null
            return <div key={key} className={cx(css.row, css.tabRow, active === key && css.rowOn)}>
              <button type="button" className={css.tabOpen} title={item.title} onClick={() => { open(key) }}><RowIcon info={item} /><span className={css.rowName}>{item.title}</span></button>
              <button type="button" className={css.tabClose} title={t('side.closeTab')} aria-label={t('side.closeTab')} onClick={() => { api.close(key) }}><Icon name="x" size={12} /></button>
            </div>
          })}
        </div>
      </details>
    </div>
    <div className={css.sideFoot}>
      <button type="button" className={css.me} aria-label={t('helm.personal')} onClick={() => { api.panel('account') }}>
        <span className={css.avatar}>{t('avatar')}</span><span>{t('me')}</span><span className={css.spacer} /><Icon name="settings" size={16} />
      </button>
    </div>
  </aside>
}

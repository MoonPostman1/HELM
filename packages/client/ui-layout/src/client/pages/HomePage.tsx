/** One workspace entry, backed by the native conversation and real local activity. */
import { ChatSlot } from '../ChatHost.tsx'
import { ComposerControls } from '../ComposerControls.tsx'
import { briefLine, chatRows, plainName, projectUpdatedAt, shortDate } from '../helm-model.ts'
import { helmExtensions } from '../helm-extensions.tsx'
import { useShell } from '../shell-api.ts'
import { Icon } from '../HelmIcons.tsx'
import { docTab } from '../tabs-state.ts'
import { openRequirements } from '../HelmPanels.tsx'
import { lighthouse } from '../helm-print.ts'
import shell from '../HelmShell.module.css'
import css from './HomePage.module.css'

/** Whether decorative motion should be skipped. */
export function prefersLessMotion(reduced: boolean): boolean {
  return reduced || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

function ResumeWork() {
  const { t, snapshot, sessions, inbox, open, begin, loading } = useShell()
  if (loading) return null
  const chats = chatRows(sessions, snapshot)
  const chat = chats[0]
  const lastChat = new Map<string, number>()
  for (const row of chats) {
    if (row.project && !lastChat.has(row.project)) lastChat.set(row.project, row.updatedAt)
  }
  const updated = (item: typeof snapshot.projects[number]) => Math.max(projectUpdatedAt(item), lastChat.get(item.name) ?? 0)
  const recent = [...snapshot.projects].sort((a, b) => updated(b) - updated(a)).slice(0, 3)
  const doc = snapshot.projects.flatMap(project => project.files.map(file => ({ project, file })))
    .sort((a, b) => b.file.modifiedAt - a.file.modifiedAt)[0]
  const proposal = inbox.proposals[0]
  const resume = chat && chat.updatedAt >= (doc?.file.modifiedAt ?? 0)
  const target = proposal
    ? { title: proposal.project, stamp: plainName(proposal.file), sub: t('helm.writeHintShort'), cta: t('helm.review'), go: () => { open(docTab(proposal.project, proposal.file)) } }
    : resume ? { title: chat.project ?? chat.title, stamp: chat.project ? chat.title : '', sub: chat.running ? t('helm.active') : t('helm.recentFile', { date: shortDate(chat.updatedAt) }), cta: t('helm.continue'), go: () => { open(`chat:${chat.id}`) } }
      : doc ? { title: doc.project.name, stamp: plainName(doc.file.name), sub: doc.file.preview || t('helm.recentFile', { date: shortDate(doc.file.modifiedAt) }), cta: t('helm.open'), go: () => { open(docTab(doc.project.name, doc.file.name)) } }
        : { title: t('helm.start'), stamp: '', sub: t('helm.newHint'), cta: t('side.newProject'), go: () => { begin({ kind:'create' }) } }
  const label = [target.title, target.stamp].filter(Boolean).join(' · ')
  return <div className={css.spread}>
    <section className={css.continued}>
      <h2 className={css.caption}>{t(chat || doc || proposal ? 'helm.resume' : 'helm.home')}</h2>
      <button type="button" className={css.resume} title={label} onClick={target.go}>
        <span className={css.story}>
          <strong><span>{target.title}</span>{target.stamp && <em>{target.stamp}</em>}</strong>
          <small>{target.sub}</small>
        </span>
        <span className={css.cta}>{target.cta}<Icon name="arrowR" size={18} /></span>
      </button>
    </section>
    <section className={css.contents}>
      <h2 className={css.caption}>{t('helm.recent')}
        <button type="button" className={shell.iconButton} aria-label={t('side.newProject')} title={t('side.newProject')} onClick={() => { begin({ kind: 'create' }) }}><Icon name="plus" size={17} /></button>
      </h2>
      {recent.map((project, index) => <button type="button" className={css.entry} key={project.path}
        title={project.name} onClick={() => { open(`project:${project.name}`) }}>
        <span>{project.name}</span><i /><em aria-hidden="true">{String(index + 1).padStart(2, '0')}</em>
      </button>)}
      {!recent.length && <button type="button" className={css.entry} onClick={() => { begin({ kind: 'create' }) }}>
        <Icon name="plus" size={16} />{t('create')}
      </button>}
    </section>
  </div>
}

/** Home is a fresh draft. Existing conversations reopen only from an explicit action. */
export function HomePage() {
  const api = useShell()
  const { t, inbox, linkedProject } = api
  const hour = new Date().getHours()
  const greeting = hour < 6 ? 'helm.night' : hour < 12 ? 'morning' : hour < 14 ? 'helm.noon' : hour < 18 ? 'afternoon' : 'helm.evening'
  const hello = t(greeting)
  const user = t('me')
  const homeReady = api.snapshot.home !== null
  const MemoryNote = helmExtensions.HomeMemoryNote
  const finals = api.snapshot.projects.reduce((count, project) => count + Object.values(project.docs).filter(meta => meta.final).length, 0)
  return <div className={css.home}>
    <div className={css.lead}>
      <img className={css.shore} src={lighthouse()} alt="" draggable={false} />
      <div className={css.column}>
        <h1 className={css.hello}>{hello.endsWith(user) ? <>{hello.slice(0, -user.length)}<span>{user}
          <svg aria-hidden="true" viewBox="0 0 130 18"><path d="M1 14Q62 0 123 5T92 7Q35 10 1 14" fill="currentColor" /></svg>
        </span></> : hello}</h1>
        {!api.loading && <button type="button" className={css.digest} onClick={(event) => { api.navigate('inbox', event) }}>
          <span>{briefLine(inbox, t).split(/(\d+)/u).map((part, index) => index % 2 ? <b key={index}>{part}</b> : part)}</span>
          <Icon name="arrowR" size={16} />
        </button>}
        {!homeReady && !api.loading && <p className={shell.notice}>{t('home.unavailable')}</p>}
        {homeReady && <div className={css.homeComposer}>
          {api.chatStatus === 'error' && <div className={shell.notice}>{t('workspaceError')}<button type="button" className={shell.btnSm} onClick={api.retryChat}>{t('retry')}</button></div>}
          <div className={css.homeChat} data-status={api.chatStatus}>
            {api.chatStatus === 'loading' && <div className={shell.chatLoading} aria-label={t('home.preparing')}><span className={shell.spinner} /></div>}
            <ChatSlot className={shell.chatSlot} />
          </div>
          <div className={css.homeOptions}>
            <button type="button" className={shell.linkProject} aria-label={linkedProject ? t('helm.link') + ' · ' + linkedProject.name : t('helm.link')} disabled={api.chatStatus !== 'ready'} onClick={() => { api.panel('link') }} title={t('helm.link')}>
              <Icon name="folder" size={14} /><span>{linkedProject?.name ?? t('helm.link')}</span><Icon name="chevD" size={12} />
            </button>
            <ComposerControls project={linkedProject?.name} home />
          </div>
        </div>}
        <div className={css.suggest}>
          <button type="button" disabled={!homeReady} onClick={() => { api.homeDraft(t('helm.ideaPrompt'),true) }}><Icon name="bulb" size={17} />{t('helm.idea')}</button>
          <button type="button" onClick={() => { api.open('meetings') }}><Icon name="calendar" size={17} />{t('helm.meeting')}</button>
          <button type="button" onClick={() => { if (linkedProject) openRequirements(api,linkedProject); else api.panel('write') }}><Icon name="edit" size={17} />{t('helm.write')}</button>
        </div>
      </div>
    </div>
    {api.snapshot.notices && <div className={shell.taskAlerts}>
      {api.snapshot.notices.map(({ job,outcome,failed }) => <button key={job} type="button" className={shell.btnSm} onClick={() => { api.open('automations') }}>
        <Icon name="clock" size={13} />{t(`auto.${job}`)} · {t(failed ? 'auto.issue' : outcome === 'remind' ? 'auto.due' : outcome === 'draft' ? 'auto.ready' : 'auto.done')}
      </button>)}
    </div>}
    <ResumeWork />
    <div className={css.foot}><MemoryNote finals={finals} /><span className={shell.dotSep} /><Icon name="shield" size={13} /><span>{t(api.snapshot.settings.readOnly ? 'home.noteReadOnly' : 'home.noteConfirm')}</span></div>
  </div>
}

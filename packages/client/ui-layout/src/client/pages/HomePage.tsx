/** One workspace entry, backed by the native conversation and real local activity. */
import { ChatSlot } from '../ChatHost.tsx'
import { ComposerControls } from '../ComposerControls.tsx'
import { briefLine, chatRows, plainName, shortDate } from '../helm-model.ts'
import { helmExtensions } from '../helm-extensions.tsx'
import { useShell } from '../shell-api.ts'
import { Icon, Orb, cx } from '../HelmIcons.tsx'
import { docTab } from '../tabs-state.ts'
import { openRequirements } from '../HelmPanels.tsx'
import css from '../HelmShell.module.css'

/** Whether decorative motion should be skipped. */
export function prefersLessMotion(reduced: boolean): boolean {
  return reduced || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

function ResumeWork() {
  const { t, snapshot, sessions, inbox, open, begin, loading } = useShell()
  if (loading) return null
  const chat = chatRows(sessions, snapshot)[0]
  const doc = snapshot.projects.flatMap(project => project.files.map(file => ({ project, file })))
    .sort((a, b) => b.file.modifiedAt - a.file.modifiedAt)[0]
  const proposal = inbox.proposals[0]
  const resume = chat && chat.updatedAt >= (doc?.file.modifiedAt ?? 0)
  const target = proposal
    ? { title: proposal.project + ' · ' + plainName(proposal.file), sub: t('inbox.proposalSub', { project: proposal.project }), cta: t('helm.review'), go: () => { open(docTab(proposal.project, proposal.file)) } }
    : resume ? { title: chat.project ? chat.project + ' · ' + chat.title : chat.title, sub: chat.running ? t('helm.active') : t('helm.recentFile', { date: shortDate(chat.updatedAt) }), cta: t('helm.continue'), go: () => { open(`chat:${chat.id}`) } }
      : doc ? { title: doc.project.name + ' · ' + plainName(doc.file.name), sub: doc.file.preview || t('helm.recentFile', { date: shortDate(doc.file.modifiedAt) }), cta: t('helm.open'), go: () => { open(docTab(doc.project.name, doc.file.name)) } }
        : { title: t('helm.start'), sub: t('helm.newHint'), cta: t('side.newProject'), go: () => { begin({ kind:'create' }) } }
  return <section className={css.resume}>
    {(chat || doc || proposal) && <div className={css.resumeHead}>{t('helm.resume')}</div>}
    <button type="button" className={css.resumeItem} onClick={target.go}>
      <span className={css.toolSymbol}><Icon name={resume && !proposal ? 'chat' : 'doc'} size={17} /></span>
      <span className={css.resumeText}><strong>{target.title}</strong><small>{target.sub}</small></span>
      <span className={css.continueLabel}>{target.cta}</span><Icon name="arrowR" size={15} />
    </button>
  </section>
}

/** Home is a fresh draft. Existing conversations reopen only from an explicit action. */
export function HomePage() {
  const api = useShell()
  const { t, inbox, linkedProject } = api
  const hour = new Date().getHours()
  const greeting = hour < 6 ? 'helm.night' : hour < 12 ? 'morning' : hour < 14 ? 'helm.noon' : hour < 18 ? 'afternoon' : 'helm.evening'
  const homeReady = api.snapshot.home !== null
  const MemoryNote = helmExtensions.HomeMemoryNote
  const finals = api.snapshot.projects.reduce((count, project) => count + Object.values(project.docs).filter(meta => meta.final).length, 0)
  return <div className={css.home}>
    <div className={css.hero}>
      <button type="button" className={css.brandMark} onClick={() => { api.panel('brand') }} title={t('helm.about')} aria-label={t('helm.about')}><Orb size="xl" /></button>
      <h1 className={css.hello}>{t(greeting)}</h1>
      {(inbox.count > 0 || inbox.openTodos > 0) && <button type="button" className={css.briefLine} onClick={(event) => { api.navigate('inbox', event) }}>{briefLine(inbox, t)}</button>}
    </div>
    {!homeReady && !api.loading && <p className={css.notice}>{t('home.unavailable')}</p>}
    {homeReady && <div className={css.homeComposer}>
      {api.chatStatus === 'error' && <div className={css.notice}>{t('workspaceError')}<button type="button" className={css.btnSm} onClick={api.retryChat}>{t('retry')}</button></div>}
      <div className={css.homeChat} data-status={api.chatStatus}>
        {api.chatStatus === 'loading' && <div className={css.chatLoading} aria-label={t('home.preparing')}><span className={css.spinner} /></div>}
        <ChatSlot className={css.chatSlot} />
      </div>
      <div className={css.homeOptions}>
        <button type="button" className={css.linkProject} disabled={api.chatStatus !== 'ready'} onClick={() => { api.panel('link') }} title={t('helm.link')}>
          <Icon name="folder" size={14} /><span>{linkedProject?.name ?? t('helm.link')}</span><Icon name="chevD" size={12} />
        </button>
        <ComposerControls project={linkedProject?.name} home />
      </div>
    </div>}
    <div className={css.suggest}>
      <button type="button" className={css.chip} disabled={!homeReady} onClick={() => { api.homeDraft(t('helm.ideaPrompt'),true) }}><Icon name="bulb" size={15} />{t('helm.idea')}</button>
      <button type="button" className={css.chip} onClick={() => { api.open('meetings') }}><Icon name="calendar" size={15} />{t('helm.meeting')}</button>
      <button type="button" className={css.chip} onClick={() => { if (linkedProject) openRequirements(api,linkedProject); else api.panel('write') }}><Icon name="edit" size={15} />{t('helm.write')}</button>
    </div>
    {api.snapshot.notices && <div className={css.taskAlerts}>
      {api.snapshot.notices.map(({ job,outcome,failed }) => <button key={job} type="button" className={css.btnSm} onClick={() => { api.open('automations') }}>
        <Icon name="clock" size={13} />{t(`auto.${job}`)} · {t(failed ? 'auto.issue' : outcome === 'remind' ? 'auto.due' : outcome === 'draft' ? 'auto.ready' : 'auto.done')}
      </button>)}
    </div>}
    <ResumeWork />
    <div className={cx(css.homeFoot, css.homeMemory)}><MemoryNote finals={finals} /><span className={css.dotSep} /><Icon name="shield" size={13} /><span>{t(api.snapshot.settings.readOnly ? 'home.noteReadOnly' : 'home.noteConfirm')}</span></div>
  </div>
}

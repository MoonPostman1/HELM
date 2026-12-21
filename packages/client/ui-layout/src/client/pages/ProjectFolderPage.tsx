/** An open project folder: progress, files as paper cards, records, conversations and a main-thread composer with its control row. */
import { useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ComposerControls } from '../ComposerControls.tsx'
import { SIMIN_RECORD_KINDS, siminRecord } from '../simin-api.ts'
import type { SiminFile, SiminProject, SiminRecord, SiminRecordKind } from '../simin-api.ts'
import { chatRows, plainName, projectStage, shortDate, stageKey } from '../simin-model.ts'
import type { SiminKey } from '../simin-locales.ts'
import { siminExtensions } from '../simin-extensions.tsx'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import type { SiminIconName } from '../SiminIcons.tsx'
import { FolderArt, Tag } from '../SiminWidgets.tsx'
import { fileIcon } from '../tab-info.ts'
import { docTab } from '../tabs-state.ts'
import { TodoRow } from './InboxPage.tsx'
import css from '../SiminShell.module.css'

const RECORD_ICONS: Record<SiminRecordKind, SiminIconName> = { decisions: 'scale', evidence: 'flag', reqs: 'kanban', todos: 'list' }
const RECORD_DEFAULT_STATUS: Record<SiminRecordKind, string> = { decisions: 'pending', evidence: 'kept', reqs: 'idea', todos: 'open' }
const STATUS_KEYS: Record<string, SiminKey> = {
  pending: 'record.status.pending', decided: 'record.status.decided', open: 'record.status.open', done: 'record.status.done',
  idea: 'record.status.idea', planned: 'record.status.planned', kept: 'record.status.kept',
}

/** The same file card is used in the project overview and the files section. */
export function PaperCard({ project, file }: { project: SiminProject; file: SiminFile }) {
  const api = useShell()
  const { t } = api
  const meta = project.docs[file.name]
  const final = meta?.final === true && !meta.dirty
  const tag = file.kind !== 'document' ? <Tag>{t(`kind.${file.kind}`)}</Tag>
    : meta?.dirty === true ? <Tag tone="warn">{t('folder.dirtyTag', { ver: meta.ver ?? '' })}</Tag>
      : final ? <Tag tone="good">{t('folder.finalTag', { ver: meta.ver ?? '' })}</Tag>
        : <Tag>{t('folder.draftTag')}</Tag>
  return <button type="button" className={cx(css.paperCard, final && css.paperFinal)} onClick={(event) => { api.navigate(docTab(project.name, file.name), event) }}>
    <span className={css.pcTitle}><Icon name={fileIcon(file.kind)} size={14} />{plainName(file.name)}</span>
    <span className={css.pcPreview}>{file.preview}</span>
    <span className={css.pcFoot}>{tag}{final ? <span className={css.ref}><Icon name="spark" size={11} />{t('folder.defaultRef')}</span> : <><span className={css.spacer} /><span className={css.faint}>{shortDate(file.modifiedAt)}</span></>}</span>
  </button>
}

/** Edit the project records through the existing confirmed actions. */
export function RecordList({ project, kind }: { project: SiminProject; kind: SiminRecordKind }) {
  const api = useShell()
  const { t } = api
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const items = project.records[kind]
  const run = (op: 'add' | 'remove', item: Partial<SiminRecord>, done: SiminKey): void => {
    setBusy(true)
    void siminRecord(op, project.name, kind, item).then(async () => { if (op === 'add') setDraft(''); api.notifyKey(done); await api.refresh() })
      .catch((error: unknown) => { api.notify(api.errorText(error)) }).finally(() => { setBusy(false) })
  }
  const add = (): void => { if (draft.trim() && !busy) run('add', { text: draft.trim(), status: RECORD_DEFAULT_STATUS[kind] }, 'record.added') }
  return <div className={css.recordPanel}>
    {items.length === 0 && <p className={css.listEmpty}>{t('record.empty')}</p>}
    {items.map(item => kind === 'todos'
      ? <TodoRow key={item.id} project={project} item={item} showProject={false} />
      : <div key={item.id} className={css.recordRow}>
        <span className={css.todoBody}><span className={css.t1}>{item.text}</span>{(item.choice ?? item.source) !== undefined && <span className={css.t2}>{[item.choice, item.source].filter(Boolean).join(' · ')}</span>}</span>
        {STATUS_KEYS[item.status] !== undefined && <Tag tone={item.status === 'pending' ? 'warn' : item.status === 'decided' || item.status === 'done' ? 'good' : undefined}>{t(STATUS_KEYS[item.status] ?? 'record.status.kept')}</Tag>}
        {kind === 'decisions' && item.status === 'pending' && <button type="button" className={css.btnSm} onClick={() => { api.begin({ kind: 'decide', project: project.name, decision: item }) }}><Icon name="scale" size={12} />{t('inbox.decideAction')}</button>}
        <button type="button" className={cx(css.iconButton, css.iconButtonSm)} aria-label={t('record.remove')} title={t('record.remove')} disabled={busy} onClick={() => { run('remove', { id: item.id }, 'record.removed') }}><Icon name="x" size={12} /></button>
      </div>)}
    <div className={css.recordAdd}>
      <input value={draft} placeholder={t('record.addPlaceholder', { kind: t(`record.${kind}`) })} aria-label={t('record.add')} onChange={(event) => { setDraft(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) add() }} />
      <button type="button" className={css.btnSm} disabled={busy || !draft.trim()} onClick={add}><Icon name="plus" size={12} />{t('record.add')}</button>
    </div>
  </div>
}

function FolderComposer({ project }: { project: SiminProject }) {
  const api = useShell()
  const { t } = api
  const [text, setText] = useState('')
  const send = (): void => { if (text.trim()) { api.openMainThread(project, text.trim(), { submit: true }); setText('') } }
  const key = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const mod = event.metaKey || event.ctrlKey
    if (api.prefs.sendMode === 'enter' ? !event.shiftKey && !mod : mod) { event.preventDefault(); send() }
  }
  return <div className={css.folderComposer}>
    <div className={cx(css.cbox, text.trim() !== '' && css.cboxHas)}>
      <textarea rows={1} value={text} placeholder={t('folder.composer')} aria-label={t('folder.main')} onChange={(event) => { setText(event.target.value) }} onKeyDown={key} />
      <button type="button" className={css.csend} aria-label={t('folder.send')} disabled={!text.trim()} onClick={send}><Icon name="arrowUp" size={15} /></button>
    </div>
    <ComposerControls project={project.name} />
  </div>
}

/**
 * Render a `project:<name>` tab.
 * @param props - project.
 * @returns the folder page.
 */
export function ProjectFolderPage({ project }: { project: SiminProject }) {
  const api = useShell()
  const { t } = api
  const [expanded, setExpanded] = useState<SiminRecordKind | null>(null)
  const threads = useMemo(() => chatRows(api.sessions, api.snapshot).filter(row => row.project === project.name)
    .sort((a, b) => Number(b.role === 'main') - Number(a.role === 'main')), [api.sessions, api.snapshot, project.name])
  const stage = projectStage(project)
  const finals = Object.values(project.docs).filter(meta => meta.final).length
  const Strip = siminExtensions.StageStrip
  const MemoryCard = siminExtensions.ProjectMemoryCard
  const count = (kind: SiminRecordKind): number => kind === 'todos' ? project.records.todos.filter(item => item.status !== 'done').length : project.records[kind].length
  const pendingDecisions = project.records.decisions.filter(item => item.status === 'pending').length
  return <div className={css.proj}>
    <div className={css.projHead}>
      <span className={css.miniFolder} aria-hidden="true"><FolderArt project={project} t={t} mini /></span>
      <div className={css.projHeadBody}>
        <div className={css.eyebrow}>{t('folder.eyebrow', { name: project.name })}</div>
        <h1>{project.name}{stage >= 0 && <Tag tone="accent">{t(stageKey(stage))}</Tag>}</h1>
      </div>
      <div className={css.projActions}>
        <button type="button" className={css.btn} onClick={() => { api.openMainThread(project) }}><Icon name="chat" size={14} />{t('folder.main')}</button>
        <button type="button" className={css.btnPrimary} onClick={() => { api.begin({ kind: 'newDoc', project: project.name }) }}><Icon name="plus" size={14} />{t('newDoc')}</button>
      </div>
    </div>
    <div className={css.sectionTitle}><Icon name="target" size={14} /><span>{t('folder.progress')}</span><span className={css.faint}>{t('folder.progressHint')}</span></div>
    <Strip project={project} />
    <div className={css.sectionTitle}><Icon name="doc" size={14} /><span>{t('folder.files')}</span><span className={css.faint}>{t('folder.filesHint', { count: project.files.length, final: finals })}</span></div>
    <div className={css.papersGrid}>
      <button type="button" className={cx(css.paperCard, css.paperMemory)} onClick={() => { api.openMemory(project.name) }}>
        <span className={css.pcTitle}><Icon name="brain" size={14} />{t('folder.memoryCard')}</span>
        {MemoryCard === null ? <span className={css.pcPreview}>{t('folder.memoryPending')}</span> : <MemoryCard project={project} />}
        <span className={css.pcFoot}><span className={css.spacer} /><span className={css.faint}>{t('folder.memoryFoot')}</span></span>
      </button>
      {project.files.map(file => <PaperCard key={file.name} project={project} file={file} />)}
      <button type="button" className={cx(css.paperCard, css.paperAdd)} onClick={() => { api.begin({ kind: 'newDoc', project: project.name }) }}><Icon name="plus" size={18} /><span>{t('newDoc')}</span></button>
    </div>
    <div className={css.sectionTitle}><Icon name="list" size={14} /><span>{t('folder.records')}</span><span className={css.faint}>{t('folder.recordsHint')}</span></div>
    <div className={css.recs}>{SIMIN_RECORD_KINDS.map(kind => <button key={kind} type="button" className={cx(css.rec, expanded === kind && css.recOn)} aria-expanded={expanded === kind} onClick={() => { setExpanded(expanded === kind ? null : kind) }}>
      <span className={css.pic}><Icon name={RECORD_ICONS[kind]} size={14} /></span>
      <span><b>{t(`record.${kind}`)} <span className={css.mono}>{count(kind)}</span></b><small>{kind === 'decisions' && pendingDecisions > 0 ? t('record.pendingCount', { count: pendingDecisions }) : kind === 'todos' ? t('record.open') : t('record.items')}</small></span>
    </button>)}</div>
    {expanded !== null && <RecordList project={project} kind={expanded} />}
    <div className={css.sectionTitle}><Icon name="chat" size={14} /><span>{t('folder.chats')}</span><span className={css.spacer} /><button type="button" className={css.more} onClick={() => { api.newTopic(project) }}><Icon name="plus" size={11} />{t('folder.newTopic')}</button></div>
    <div className={css.threads}>
      {threads.length === 0 && <button type="button" className={css.lrow} onClick={() => { api.openMainThread(project) }}><Icon name="pin" size={15} /><span className={css.irowBody}><span className={css.t1}>{t('folder.mainRow')}</span><span className={css.t2}>{t('folder.noChats')}</span></span><Icon name="arrowR" size={14} className={css.go} /></button>}
      {threads.map(row => <button key={row.id} type="button" className={css.lrow} onClick={(event) => { api.navigate(`chat:${row.id}`, event) }}>
        <Icon name={row.role === 'main' ? 'pin' : 'hash'} size={15} />
        <span className={css.irowBody}><span className={css.t1}>{row.role === 'main' ? t('folder.mainRow') : t('folder.topicRow', { title: row.title })}</span><span className={css.t2}>{shortDate(row.updatedAt)}</span></span>
        {row.running && <span className={css.liveDot} />}<Icon name="arrowR" size={14} className={css.go} />
      </button>)}
    </div>
    <FolderComposer project={project} />
  </div>
}

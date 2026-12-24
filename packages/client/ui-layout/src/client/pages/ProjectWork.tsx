/** Project sections share the project's conversation and use the existing document and record APIs. */
import { useEffect, useRef, useState } from 'react'
import { ChatSlot } from '../ChatHost.tsx'
import { ComposerControls } from '../ComposerControls.tsx'
import { openRequirements } from '../HelmPanels.tsx'
import { Icon, Orb, cx } from '../HelmIcons.tsx'
import { PageHead, Reading } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { helmVersion } from '../helm-api.ts'
import type { HelmProject } from '../helm-api.ts'
import { isRequirementsDocument, openProposalsFor } from '../helm-model.ts'
import { docTab } from '../tabs-state.ts'
import type { HelmSection } from '../tabs-state.ts'
import { PaperCard, RecordList } from './ProjectFolderPage.tsx'
import { DraftActions } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import split from './DocView.module.css'
import ui from './WorkTools.module.css'

const tests = ['helm.test1','helm.test2','helm.test3'] as const
function Brief({ project, file, version, verify }: { project: HelmProject; file: string; version: string; verify: boolean }) {
  const api = useShell()
  const { t } = api
  const [text, setText] = useState<string>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [checked, setChecked] = useState<boolean[]>([])
  const [notes, setNotes] = useState('')
  useEffect(() => {
    let current = true
    setError('')
    void helmVersion(project.name,file,version).then((content) => {
      if (current) setText(content)
    }).catch((cause: unknown) => { if (current) setError(api.errorText(cause)) })
    return () => { current = false }
  }, [project.name,file,version,attempt])
  if (error) return <div role="alert" className={css.notice}>{error}<button type="button" className={css.btn} onClick={() => { retry(attempt + 1) }}>{t('retry')}</button></div>
  if (text === undefined) return <div className={css.empty}><span className={css.spinner} /></div>
  const title = t(verify ? 'helm.acceptance' : 'helm.delivery')
  const decisions = project.records.decisions.filter(item => item.status === 'decided').map(item =>
    '- ' + [item.text, item.choice].filter(Boolean).join(' — '))
  const source = [project.name,file,version].join(' / ')
  const lines = ['# ' + title + ' · ' + project.name, source]
  if (!verify) lines.push(t('helm.rules'))
  if (decisions.length) lines.push('## ' + t('helm.choices'), decisions.join('\n'))
  if (verify) lines.push(tests.map((label,i) => '- [' + (checked[i] ? 'x' : ' ') + '] ' + t(label)).join('\n'),
    '## ' + t('helm.notesTitle'), notes.trim() || t('helm.noNotes'))
  lines.push('## ' + t('helm.scopeDoc'),text)
  return <>
    {verify && <div className={ui.box}>
      {tests.map((label,i) => <label key={label} className={ui.check}>
        <input type="checkbox" checked={checked[i] ?? false} onChange={(event) => {
          const next = checked.slice()
          next[i] = event.target.checked
          setChecked(next)
        }} />{t(label)}
      </label>)}
      <textarea className={css.verifyNotes} rows={4} aria-label={t('helm.notesTitle')} placeholder={t('helm.notes')} value={notes} onChange={(event) => { setNotes(event.target.value) }} />
    </div>}
    <DraftActions project={project.name} title={title} value={lines.join('\n\n')} prompt={t('helm.refine')} />
    <div className={css.briefPaper}><Reading text={lines.join('\n\n')} t={t} /></div>
  </>
}

function Delivery({ project, verify }: { project: HelmProject; verify: boolean }) {
  const api = useShell()
  const { t } = api
  const [selection, select] = useState('')
  const files = project.documents
  const file = files.includes(selection)
    ? selection
    : files.find(isRequirementsDocument) ?? files.find(name => project.docs[name]?.final) ?? files[0]
  const meta = file ? project.docs[file] : undefined
  const pending = file && openProposalsFor(api.snapshot.proposals, project.name, file).length > 0
  return <div className={ui.stack}>
    {file && <label className={ui.row}>{t('helm.source')}
      <select className={ui.input} value={file} onChange={(event) => { select(event.target.value) }}>
        {files.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>}
    {file && meta?.final && !meta.dirty && meta.ver && !pending
      ? <Brief key={JSON.stringify([file,meta.ver])} project={project} file={file} version={meta.ver} verify={verify} />
      : <div className={css.startDoc}>
        <p>{t(pending ? 'helm.pending' : verify ? 'helm.needDoc' : 'helm.noFinal')}</p>
        <button type="button" className={css.btnPrimary} onClick={() => {
          if (file) api.open(docTab(project.name,file))
          else openRequirements(api,project)
        }}>{t(file ? 'helm.open' : 'helm.write')}<Icon name="arrowR" size={14} /></button>
      </div>}
  </div>
}

function Discussion({ project, section, close }: { project: HelmProject; section: HelmSection; close: () => void }) {
  const api = useShell()
  const { t } = api
  const current = useRef(api)
  current.current = api
  const [id, setId] = useState<string>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    current.current.showSession({ path: project.path }, setId)
  }, [project.path,attempt])
  const ready = id !== undefined && api.shown === id
  return <aside className={split.dside} aria-label={t('helm.discuss')}>
    <div className={split.dsideHead}>
      <Orb size="sm" /><b>{t('brand')}</b><span className={css.spacer} />
      <button type="button" className={css.btnGhost} disabled={!ready} onClick={() => {
        if (id) api.showSession({ path: project.path, sessionId: id, prefixDraft: true, draft: t('helm.options', { doc: project.name + ' · ' + t(`helm.${section}`) }) + '\n\n' })
      }}>{t('helm.ask')}</button>
      <button type="button" className={css.iconButton} onClick={close} aria-label={t('doc.hideSide')} title={t('doc.hideSide')}><Icon name="x" size={15} /></button>
    </div>
    {api.chatStatus === 'error' ? <div className={css.notice}>{t('workspaceError')}<button type="button" className={css.btn} onClick={() => { api.retryChat(); retry(attempt + 1) }}>{t('retry')}</button></div>
      : !ready ? <div className={css.chatLoading}><span className={css.spinner} /></div>
        : <div className={split.dchat}><div className={split.dchatBody}><ChatSlot className={css.chatSlot} /></div>
          <div className={split.dfoot}><ComposerControls project={project.name} /></div>
        </div>}
  </aside>
}

/** Render a project section next to its native main thread. */
export function ProjectWork({ project, section }: { project: HelmProject; section: HelmSection }) {
  const api = useShell()
  const { t } = api
  const [discuss, setDiscuss] = useState(() => window.innerWidth > 760)
  return <div className={cx(split.split,!discuss && split.noside)}>
    <section className={cx(split.docMain,css.workScroll)}>
      <div className={css.workPaper}>
        <PageHead title={t(`helm.${section}`)} lead={project.name}>
          <button type="button" className={css.btnSm} onClick={() => { setDiscuss(!discuss) }}>{t(discuss ? 'helm.focus' : 'helm.expand')}</button>
        </PageHead>
        {section === 'decisions' ? <>
          <p className={css.pickerHint}>{t('helm.decisionHint')}</p><RecordList project={project} kind="decisions" />
        </> : section === 'assets' ? <>
          <p className={css.pickerHint}>{t('helm.assetHint')}</p>
          <div className={cx(css.papersGrid,css.assetGrid)}>
            {project.files.map(file => <PaperCard key={file.name} project={project} file={file} />)}
            <button type="button" className={cx(css.paperCard,css.paperAdd)} onClick={() => { api.begin({ kind:'newDoc', project:project.name }) }}><Icon name="plus" size={17} />{t('newDoc')}</button>
          </div>
        </> : <Delivery project={project} verify={section === 'verify'} />}
      </div>
    </section>
    {discuss && <Discussion project={project} section={section} close={() => { setDiscuss(false) }} />}
  </div>
}

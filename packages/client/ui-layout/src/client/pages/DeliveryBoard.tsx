/** Versioned task planning and manual evidence review inside the existing project panes. */
import { useEffect, useMemo, useState } from 'react'
import { checks, choiceLine, complete, design, format, modes, planFor, results, toChoice } from '../delivery-model.ts'
import type { Delivery, Evidence, Mode, Progress, Requirement, Scenario } from '../delivery-model.ts'
import { deliveryDocument, readiness, reportTitle, scenarioText, taskText } from '../delivery-document.ts'
import { helmRequest } from '../helm-api.ts'
import type { HelmProject } from '../helm-api.ts'
import { useShell } from '../shell-api.ts'
import { Reading } from '../HelmWidgets.tsx'
import { docTab } from '../tabs-state.ts'
import { DraftActions, useDiscuss } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'
import styles from './DeliveryBoard.module.css'

interface Props { project: HelmProject; file: string; version: string; verify: boolean }
const route = '/aipm/delivery'

function empty(mode: Mode): Progress {
  return { mode, format, attested: false, checks: checks.map(() => false), reviewed: false, notes: '', rows: [], reviewer: '', associations: [] }
}

function CaseRow({ item, row, onChange }: {
  item: Scenario
  row: Evidence | undefined
  onChange?: ((value: Evidence) => void) | undefined
}) {
  const { t } = useShell()
  const value: Evidence = row ?? { key: item.key, actual: '', status: 'unrun', proof: '', environment: '' }
  const fields = ['environment', 'actual', 'proof'] as const
  const eligible = fields.every(key => value[key].trim())
  return <div className={styles.case} data-delivery-case={item.key}>
    <div className={styles.lines}>{scenarioText(item, t)}</div>
    {onChange ? <>
      <label className={ui.row}>{t('ship.status')}
        <select className={ui.input} aria-label={item.id + ' ' + t('ship.status')} value={value.status}
          onChange={(e) => {
            const status = results.find(s => s === e.target.value)
            if (status && (status !== 'passed' || eligible)) onChange({ ...value, status })
          }}>
          {results.map(status => <option key={status} value={status} disabled={status === 'passed' && !eligible}>{t(`ship.${status}`)}</option>)}
        </select>
        {!eligible && <span className={ui.hint}>{t('ship.missingProof')}</span>}
      </label>
      {fields.map(key => <label key={key} className={styles.field}>{t(`ship.${key}`)}
        <input className={ui.input} value={value[key]} maxLength={key === 'environment' ? 200 : 4000}
          aria-label={item.id + ' ' + t(`ship.${key}`)}
          onChange={(e) => { onChange({ ...value, [key]: e.target.value, status: value.status === 'passed' ? 'blocked' : value.status }) }} />
      </label>)}
    </> : <span className={ui.hint}>{t('ship.unrun')}</span>}
  </div>
}

function RequirementCard({ mode, row, progress, record, open, version }: {
  mode: Mode
  row: Requirement
  progress: Progress
  record: (value: Evidence) => void
  open: () => void
  version: string
}) {
  const { t } = useShell()
  const [expanded, setExpanded] = useState(false)
  const passed = row.cases.filter(c => complete(progress.rows.find(item => item.key === c.key))).length
  return <details className={styles.card} data-delivery-item={row.id} open={expanded}
    onToggle={(e) => { setExpanded(e.currentTarget.open) }}>
    <summary>
      <span className={styles.name}>{row.id} · {t(`ship.${row.kind}`)} · {version} · {t('ship.line', { n: row.line })}
        {mode === 'verify' && ' · ' + String(passed) + ' / ' + String(row.cases.length)}</span>
      <div className={styles.title}>{row.text}</div>
    </summary>
    {expanded && <div className={styles.body}>
      {row.section && <span className={ui.hint}>{row.section}</span>}
      {mode === 'tasks' && taskText(row, t).map(text => <div key={text}>{text}</div>)}
      {mode === 'agent' && design(row, t).map(text => <div key={text}>{text}</div>)}
      {(mode === 'verify' || mode === 'plan') && row.cases.map(item => <CaseRow key={item.key} item={item}
        row={progress.rows.find(result => result.key === item.key)} onChange={mode === 'verify' ? record : undefined} />)}
      <div><button className={css.btnSm} type="button" onClick={open}>{t('ship.viewSource')}</button></div>
    </div>}
  </details>
}

function Worksheet({ project, file, version, verify, data, reload }: Props & { data: Delivery; reload: () => void }) {
  const api = useShell()
  const { t } = api
  const readOnly = api.snapshot.settings.readOnly
  const discuss = useDiscuss()
  const prior = data.saved?.format === format ? data.saved : null
  const [preview, setPreview] = useState(!verify && prior?.mode === 'changes')
  const [mode, setMode] = useState<Mode>(() => verify ? 'verify' : modes.find(m => m === prior?.mode && m !== 'verify') ?? 'tasks')
  const [progress, setProgress] = useState(() => prior ?? empty(mode))
  const [revision, setRevision] = useState(data.revision)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<'continuing' | 'saved' | 'unsaved' | 'resume'>(prior ? 'continuing' : 'resume')
  const plan = useMemo(() => planFor(data.markdown), [data.markdown])
  const state = readiness(plan, progress)
  const source = project.name + ' / ' + file + ' / ' + version
  const open = () => { api.open(docTab(project.name, file)) }
  const title = reportTitle(mode, t)
  const document = useMemo(() => deliveryDocument({ file, version, project: project.name, mode, progress, data, plan }, t),
    [file, version, project.name, mode, progress, data, plan, t])
  const command = mode === 'plan' ? '/aipm-eval-design ' : mode === 'changes' ? '/aipm-iteration-review ' : '/aipm-delivery-check '
  const prompt = command + t('helm.refine') + ' ' + t('ship.talk') + ' ' + t('ship.warning')
  const priority = plan.requirements.find(item => item.kind === 'write') ?? plan.requirements[0]
  const question = priority?.kind === 'write' ? t('ship.clarifyWrite') : priority?.kind === 'query' ? t('ship.clarifyRead') : ''
  const focus = [source, priority?.text, question, t('ship.talk'), t('ship.warning')].filter(Boolean).join('\n')
  const remaining = plan.requirements.flatMap(row => row.cases).filter(c => !complete(progress.rows.find(r => r.key === c.key)))
  const next = remaining.find(c => progress.rows.some(r => r.key === c.key && r.status === 'failed')) ?? remaining[0]
  const archived = new Set((data.frozen ?? []).map(choiceLine))
  const available = project.records.decisions.filter(item => item.status === 'decided' && !archived.has(choiceLine(toChoice(item))))
  const choices = [...progress.associations, ...available.filter(item => !progress.associations.some(a => a.id === item.id)).map(toChoice)]
  function change(patch: Partial<Progress>) {
    setProgress(old => ({ ...old, reviewer: '', attested: false, ...patch }))
    setStatus('unsaved')
  }
  function record(value: Evidence) {
    change({ rows: [...progress.rows.filter(row => row.key !== value.key), value] })
  }
  async function save() {
    if (saving || readOnly) return
    setSaving(true)
    setError('')
    try {
      const response = await helmRequest(route, { project: project.name, op: 'save', file, ver: version, revision,
        progress: { ...progress, mode, reviewer: state.ready ? progress.reviewer.trim() : '' } }) as { revision: string }
      setRevision(response.revision)
      setStatus('saved')
    } catch (cause) { setError(cause instanceof Error && cause.message === 'conflict' ? t('ship.stale') : api.errorText(cause)) }
    finally { setSaving(false) }
  }
  return <div className={ui.stack}>
    <nav className={ui.row} aria-label={source}>
      {modes.map(value => <button key={value} type="button" aria-pressed={mode === value} disabled={saving}
        className={mode === value ? css.btnPrimary : css.btn} onClick={() => { setPreview(value === 'changes'); setMode(value) }}>{t(`ship.${value}`)}</button>)}
    </nav>
    <div className={styles.intro}>
      <span className={ui.hint}>{source}</span>
      <strong>{t('ship.summary', { count: plan.requirements.length, cases: state.total, gaps: plan.gaps.length })}</strong>
      <span className={ui.hint}>{t(mode === 'verify' ? 'ship.verifyHint' : mode === 'agent' ? 'ship.agentHint' : 'ship.ruleHint')}</span>
      {plan.overflow && <span className={ui.warning}>{t('ship.limit')}</span>}
      {!plan.requirements.length && <span className={ui.hint}>{t('ship.empty')}</span>}
      {mode === 'verify' && <div className={ui.row}>
        <strong>{t('ship.passedCount', state)}</strong>
        {next && <button type="button" className={css.btnSm} onClick={(e) => {
          const container = e.currentTarget.closest('section')
          const card = container?.querySelector<HTMLDetailsElement>('[data-delivery-item="' + next.id.slice(0, next.id.indexOf('-')) + '"]')
          if (!card) return
          const scroll = () => requestAnimationFrame(() => {
            const item = card.querySelector('[data-delivery-case="' + next.key + '"]')
            const target = item ?? card
            target.scrollIntoView({ block: 'center' })
          })
          if (card.open) scroll()
          else { card.addEventListener('toggle', scroll, { once: true }); card.open = true }
        }}>{t('ship.followUp')} · {next.id}</button>}
      </div>}
      {mode === 'agent' && <><strong>{t('ship.useAI')}</strong>{t('ship.manual')} {t('ship.rules')}</>}
      {mode === 'plan' && <span>{t('ship.score')}</span>}
    </div>
    {data.saved && !prior && <details className={styles.card}>
      <summary>{t('ship.outdated')}</summary>
      <pre className={ui.result}>{JSON.stringify(data.saved, null, 2)}</pre>
    </details>}
    <fieldset className={styles.fields} disabled={saving || readOnly}>
      <details className={styles.card}>
        <summary>{t('ship.link')} · {data.frozen?.length ?? 0} / {t('ship.unbound')} · {available.length}</summary>
        <div className={styles.body}>
          {data.frozen?.length ? <><strong>{t('helm.choices')}</strong>{data.frozen.map(item => <div key={item.id} title={item.id}>{[item.text, item.choice, item.source].filter(Boolean).join(' · ')}
            {item.options?.length ? <div className={ui.hint}>{t('ship.scopeOptions')} · {item.options.join(' / ')}</div> : null}</div>)}</>
            : <span>{t(data.frozen ? 'ship.noScope' : 'ship.legacy')}</span>}
          {choices.length > 0 && <>
            <span className={ui.hint}>{t('ship.linkHint')}</span>
            {choices.map((item) => {
              const current = available.find(row => row.id === item.id)
              const later = data.frozen && current && current.createdAt > (project.docs[file]?.finalizedAt ?? Infinity)
              const bound = progress.associations.some(a => a.id === item.id)
              return <label className={ui.check} key={item.id}>
                <input type="checkbox" checked={bound} onChange={(e) => { change({ associations: e.target.checked
                  ? [...progress.associations, item] : progress.associations.filter(row => row.id !== item.id) }) }} />
                <span title={item.id}>{t(bound ? 'ship.extra' : later ? 'ship.later' : 'ship.unbound')} · {[item.text, item.choice, item.source].filter(Boolean).join(' · ')}</span>
              </label>
            })}
          </>}
        </div>
      </details>
      {plan.gaps.length > 0 && <details className={styles.card}>
        <summary>{t('ship.gap')} · {plan.gaps.length}</summary>
        <div className={styles.body}>
          <span className={ui.hint}>{t('ship.notice')}</span>
          {plan.gaps.map(gap => <div key={gap.line}>{t('ship.line', { n: gap.line })} · {gap.text}</div>)}
          {mode === 'verify' && <label className={ui.check}><input type="checkbox" checked={progress.reviewed}
            onChange={(e) => { change({ reviewed: e.target.checked }) }} />{t('ship.confirmGap')}</label>}
        </div>
      </details>}
      {mode !== 'changes' && plan.requirements.map(row => <RequirementCard key={row.id} row={row} progress={progress}
        mode={mode} record={record} version={version} open={open} />)}
      {mode === 'agent' && <div className={styles.intro}>{t('ship.memory')} {t('ship.observe')}<b>{t('ship.prompt')}</b>{t('ship.promptText')}</div>}
      {mode === 'verify' && <div className={ui.box}>
        <strong>{t('ship.all')}</strong>
        {checks.map((key, i) => <label key={key} className={ui.check}>
          <input type="checkbox" checked={progress.checks[i] ?? false} onChange={(e) => {
            change({ checks: progress.checks.map((old, j) => i === j ? e.target.checked : old) })
          }} />{t(key)}
        </label>)}
        <textarea className={ui.area} rows={3} maxLength={20000} aria-label={t('helm.notesTitle')} placeholder={t('helm.notes')}
          value={progress.notes} onChange={(e) => { change({ notes: e.target.value }) }} />
        <span className={ui.hint}>{t(state.ready ? 'ship.reviewHelp' : 'ship.needReview')}</span>
        <label className={styles.field}>{t('ship.reviewer')}
          <input className={ui.input} disabled={!state.ready} maxLength={160} value={state.ready ? progress.reviewer : ''}
            onChange={(e) => { change({ reviewer: e.target.value }) }} />
        </label>
        {state.ready && <label className={ui.check}>
          <input type="checkbox" disabled={!progress.reviewer.trim()} checked={progress.attested} onChange={(e) => { change({
            reviewer: progress.reviewer, attested: e.target.checked,
          }) }} />{t('ship.attest')}
        </label>}
        <span>{t(state.ready && progress.attested && progress.reviewer.trim() ? 'ship.signed' : 'ship.await')}</span>
      </div>}
    </fieldset>
    <div className={ui.row}>
      <button type="button" className={css.btnPrimary} disabled={saving || readOnly} onClick={() => { void save() }}>{t(saving ? 'ship.saving' : 'ship.save')}</button>
      <span className={ui.hint} role="status">{t(`ship.${status}`)}</span>
      {readOnly && <span className={ui.hint}>{t('ship.readonly')}</span>}
      <button type="button" className={css.btnSm} onClick={() => { discuss(project.name, focus) }}>{t('ship.discuss')}</button>
    </div>
    {error && <div role="alert" className={ui.warning}>{error} <button type="button" className={css.btnSm} onClick={reload}>{t('retry')}</button></div>}
    <DraftActions key={mode} project={project.name} readOnly={readOnly} title={title + '-' + version} value={document} prompt={prompt} />
    <details className={styles.card} key={'preview-' + mode} open={preview} onToggle={(e) => { setPreview(e.currentTarget.open) }}>
      <summary>{t('ship.render')} · {title}</summary>
      <div className={css.briefPaper}>{preview && <Reading text={document} t={t} />}</div>
    </details>
    <details className={styles.card}>
      <summary>{t('ship.viewSource')} · {version}</summary>
      <pre className={ui.result}>{data.markdown}</pre>
    </details>
  </div>
}

/**
 * @param props - visible project, confirmed source and section.
 * @returns the same versioned worksheet in the task and acceptance panes.
 */
export function DeliveryBoard(props: Props) {
  const { project, file, version } = props
  const api = useShell()
  const { t } = api
  const [state, setState] = useState<Delivery>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  function reload() { setError(''); setState(undefined); setAttempt(n => n + 1) }
  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ project: project.name, file, ver: version })
    void helmRequest(route + '?' + query.toString(), undefined, controller.signal).then((raw) => {
      const response = raw as Delivery
      if (typeof response.markdown !== 'string' || typeof response.revision !== 'string') throw new Error('invalidData')
      if (!controller.signal.aborted) setState(response)
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error && cause.message === 'conflict' ? t('ship.stale') : api.errorText(cause))
    })
    return () => { controller.abort() }
  }, [project.name, file, version, attempt])
  if (error) return <div role="alert" className={ui.warning}>{error} <button type="button" className={css.btn} onClick={reload}>{t('retry')}</button></div>
  return state ? <Worksheet {...props} data={state} reload={reload} /> : <div className={ui.hint}>{t('doc.loading')}</div>
}

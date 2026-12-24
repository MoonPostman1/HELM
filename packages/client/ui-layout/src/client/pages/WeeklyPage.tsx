/** User-controlled weekly draft, generated from local project records. */
import { useState } from 'react'
import { PageHead, Tag } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { command, DraftActions, problem, ProjectChoice } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

/** Show current and previous weeks without ever posting to the model on load. */
export function WeeklyPage() {
  const { t } = useShell()
  const [project, setProject] = useState('')
  const [previous, setPrevious] = useState(false)
  const [report, setReport] = useState('')
  const [count, setCount] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function build() {
    setBusy(true)
    setError('')
    try {
      const data = await command<{ report: string; count: number }>('report', { project, previous })
      setCount(data.count)
      setReport(data.report)
    } catch (cause) { setError(problem(t, cause)) }
    finally { setBusy(false) }
  }
  return <div className={css.page}>
    <PageHead title={t('tab.weekly')} lead={t('brief.intro')} />
    <div className={ui.stack}>
      <section className={ui.box}>
        <div className={ui.row}>
          <ProjectChoice all project={project} disabled={busy} change={(name) => { setProject(name); setCount(undefined); setReport('') }} />
          <select aria-label={t('tab.weekly')} disabled={busy} className={ui.input} value={previous ? 'previous' : 'current'} onChange={(event) => { setPrevious(event.target.value === 'previous'); setReport(''); setCount(undefined) }}>
            <option value="current">{t('brief.current')}</option><option value="previous">{t('brief.previous')}</option>
          </select>
          <span className={css.spacer} />
          <button type="button" className={css.btnPrimary} disabled={busy} onClick={() => { void build() }}>{t(busy ? 'kit.busy' : 'brief.make')}</button>
        </div>
        <p className={ui.hint}>{t('brief.hint')}</p>
        {error && <div className={ui.warning} role="alert">{error}</div>}
      </section>
      {count !== undefined && <section className={ui.box}>
        <div className={ui.row}><h3>{t('brief.edit')}</h3><Tag tone="accent">{t('brief.count', { count })}</Tag></div>
        <textarea aria-label={t('brief.edit')} value={report} onChange={(event) => { setReport(event.target.value) }} className={ui.area} rows={15} />
        <DraftActions project={project} title={t('tab.weekly')} value={report} prompt={t('brief.prompt')} />
      </section>}
    </div>
  </div>
}

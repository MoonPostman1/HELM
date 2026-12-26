/** Local opt-in timers, run history and manual triggers. */
import { useEffect, useState } from 'react'
import { PageHead, Tag } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { command, problem } from './WorkTools.tsx'
import type { IntegrationState, Job, Level } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

const jobs: Job[] = ['minutes', 'changes', 'radar', 'weekly', 'morning']
const links = { changes: 'projects', morning: 'inbox', radar: 'radar', minutes: 'meetings', weekly: 'weekly' } as const

/** A successful toggle is persisted before the UI displays the new schedule. */
export function AutomationsPage() {
  const api = useShell()
  const { t } = api
  const [state, setState] = useState<IntegrationState>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [preview, setPreview] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    void command<IntegrationState>('state', {}, controller.signal).then((value) => { if (!controller.signal.aborted) setState(value) })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(problem(t, cause)) })
    return () => { controller.abort() }
  }, [t])
  async function update(op: 'state' | 'schedule' | 'run', job?: Job, enabled?: boolean, time?: string, level?: Level) {
    setBusy(op + (job ?? ''))
    setError('')
    try {
      setState(await command<IntegrationState>(op, { job, enabled, time, level }))
      if (op === 'run' && job) setPreview(job)
    } catch (cause) { setError(problem(t, cause)) }
    finally { setBusy('') }
  }
  return <div className={css.page}>
    <PageHead title={t('tab.automations')} lead={t('auto.intro')}>
      <button type="button" className={css.btnSm} disabled={!!busy} onClick={() => { void update('state') }}>{t('kit.refresh')}</button>
    </PageHead>
    <div className={ui.stack}>
      <p className={ui.note}>{t('auto.safe')}</p>
      {error && <div role="alert" className={ui.warning}>{error}</div>}
      {!state && !error && <div className={css.empty}><span className={css.spinner} /></div>}
      {state && jobs.map((key) => {
        const available: Partial<IntegrationState['jobs']> = state.jobs
        const item = available[key]
        if (!item) return null
        const name = t(`auto.${key}`)
        const link = links[key]
        return <section key={key} className={ui.box}>
          <div className={ui.row}>
            <div className={ui.heading}>
              <div className={ui.row}><h3>{name}</h3><Tag tone={item.enabled ? 'good' : undefined}>{t(item.enabled ? 'auto.on' : 'auto.off')}</Tag></div>
              <p className={ui.hint}>{t(`auto.${key}Hint`)}</p>
            </div>
            <select className={ui.input} value={item.level ?? 'draft'} aria-label={name + ' · ' + t('auto.level')} disabled={!!busy}
              onChange={(event) => {
                const level = event.target.value
                if (level === 'manual' || level === 'remind' || level === 'draft' || level === 'auto') {
                  void update('schedule', key, level !== 'manual' && item.enabled, item.time, level)
                }
              }}>
              {(['manual','remind','draft','auto'] as const).map(level => <option key={level} value={level}>{t(`auto.${level}`)}</option>)}
            </select>
            <input type="time" aria-label={name + ' · ' + t('auto.when')} className={ui.input} disabled={!!busy} value={item.time}
              onChange={(event) => { if (event.target.value) void update('schedule', key, item.enabled, event.target.value) }} />
            <label className={ui.check}>
              <input type="checkbox" role="switch" checked={item.enabled} disabled={!!busy || item.level === 'manual'}
                aria-label={name} onChange={(event) => { void update('schedule', key, event.target.checked, item.time) }} />
              {t(item.enabled ? 'auto.on' : 'auto.off')}
            </label>
            <button type="button" className={css.btn} disabled={!!busy} onClick={() => { void update('run', key) }}>{t(busy === 'run' + key ? 'kit.busy' : 'auto.run')}</button>
          </div>
          <div className={ui.row}>
            <span className={ui.hint}>{item.last ? t('auto.last') + ' · ' + new Date(item.last).toLocaleString() : t('auto.notYet')}</span>
            {item.result && <button type="button" className={css.btnSm} onClick={() => { setPreview(preview === key ? '' : key) }}>{t(preview === key ? 'collapse' : 'auto.view')}</button>}
            <span className={css.spacer} />
            <button type="button" className={css.btnSm} onClick={() => { api.open(link) }}>{t(`tab.${link}`)}</button>
          </div>
          {item.error && <p className={ui.warning} role="alert">{problem(t, item.error)}</p>}
          {item.result && preview === key && <div>
            <button type="button" className={css.btnSm} onClick={() => { api.copy(item.result) }}>{t('kit.copy')}</button>
            <pre className={ui.result}>{item.result}</pre>
          </div>}
        </section>
      })}
    </div>
  </div>
}

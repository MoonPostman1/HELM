/** Read-only Feishu sources and a local notes editor. Authorization stays in the user's CLI. */
import { useEffect, useState } from 'react'
import { PageHead, Tag } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { command, DraftActions, problem, ProjectChoice } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

interface Connection { loggedIn: boolean; userName: string; loginCommand: string }
interface Agenda { rows: { title: string; at: number; token: string }[]; more: boolean }
type Operation = 'auth' | 'minutes' | 'calendar' | 'detail'

/** Keep calendar and Minutes available independently, with a paste path for restricted accounts. */
export function MeetingsPage() {
  const api = useShell()
  const { t } = api
  const [connection, setConnection] = useState<Connection>()
  const loggedIn = connection?.loggedIn
  const [days, setDays] = useState<7 | 30>(7)
  const [project, setProject] = useState('')
  const [busy, setBusy] = useState<Operation>()
  const [error, setError] = useState('')
  const [agenda, setAgenda] = useState<Agenda>()
  const [notes, setNotes] = useState('')
  const [kind, setKind] = useState<'calendar' | 'minutes'>('calendar')
  useEffect(() => {
    const controller = new AbortController()
    void command<Connection>('auth', {}, controller.signal).then((result) => { if (!controller.signal.aborted) setConnection(result) })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(problem(t, cause)) })
    return () => { controller.abort() }
  }, [t])
  async function load(op: Operation, token?: string) {
    setBusy(op)
    setError('')
    try {
      if (op === 'auth') setConnection(await command<Connection>('auth'))
      else if (op === 'detail') {
        const result = await command<{ title: string; summary: string; todos: string[] }>('detail', { token })
        if (!result.summary && !result.todos.length) { setError(t('meet.blank')); return }
        const entry = ['## ' + result.title, result.summary, ...result.todos.map(todo => '- [ ] ' + todo)].join('\n')
        setNotes(current => current.trim() ? current + '\n\n' + entry : entry)
      } else {
        setAgenda(undefined)
        setKind(op)
        setAgenda(await command<Agenda>(op, { days }))
        if (!loggedIn) setConnection(await command<Connection>('auth'))
      }
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'larkLogin') {
        setConnection(value => value && { ...value, loggedIn: false, userName: '' })
      }
      setError(problem(t, cause))
    }
    finally { setBusy(undefined) }
  }
  return <div className={css.page}>
    <PageHead title={t('tab.meetings')} lead={t('meet.intro')}><ProjectChoice project={project} change={setProject} /></PageHead>
    <div className={ui.stack}>
      <section className={ui.box}>
        <div className={ui.row}>
          <h3>{t('meet.link')}</h3>
          {loggedIn !== undefined && <Tag tone={loggedIn ? 'good' : 'warn'}>{t(loggedIn ? 'meet.signed' : 'meet.out')}{loggedIn && connection?.userName ? ' · ' + connection.userName : ''}</Tag>}
          <span className={css.spacer} />
          <button type="button" className={css.btnSm} disabled={!!busy} onClick={() => { void load('auth') }}>{t('meet.check')}</button>
          <button type="button" className={css.btnSm} disabled={!connection?.loginCommand} onClick={() => { if (connection?.loginCommand) api.copy(connection.loginCommand) }}>{t('meet.login')}</button>
        </div>
        <p className={ui.hint}>{t('meet.permission')}</p>
        {!loggedIn && <p className={ui.note}>{t('meet.setup')}</p>}
        <div className={ui.row}>
          <select className={ui.input} aria-label={t('meet.range')} value={days} disabled={!!busy}
            onChange={(event) => { setDays(event.target.value === '30' ? 30 : 7); setAgenda(undefined); setError('') }}>
            <option value="7">{t('meet.week')}</option>
            <option value="30">{t('meet.month')}</option>
          </select>
          {(['calendar', 'minutes'] as const).map(key => <button type="button" key={key} className={css.btn} disabled={!!busy}
            onClick={() => { void load(key) }}>{t(busy === key ? 'kit.busy' : key === 'calendar' ? 'meet.calendar' : 'meet.minutes')}</button>)}
        </div>
        {error && <div className={ui.warning} role="alert">{error}</div>}
        {agenda && <div className={ui.list}>
          {agenda.rows.length === 0 && <p className={ui.hint}>{t('meet.empty')}</p>}
          {agenda.rows.map((row, index) => <div className={ui.item} key={index}>
            <div className={ui.heading}>
              <b>{row.title}</b>
              {row.at > 0 && <p className={ui.hint}>{new Date(row.at).toLocaleString()}</p>}
            </div>
            {kind === 'minutes' && row.token && <button type="button" className={css.btnSm} disabled={!!busy}
              onClick={() => { void load('detail', row.token) }}>{t('meet.load')}</button>}
            <button type="button" className={css.btnSm} onClick={() => { api.copy(row.title) }}>{t('copy')}</button>
          </div>)}
          {agenda.more && <p className={ui.hint}>{t('meet.more')}</p>}
        </div>}
      </section>
      <section className={ui.box}>
        <h3>{t('meet.notes')}</h3>
        <textarea aria-label={t('meet.notes')} placeholder={t('meet.input')} className={ui.area} rows={10} value={notes} onChange={(event) => { setNotes(event.target.value) }} />
        <DraftActions meeting project={project} value={notes} title={t('meet.name')} prompt={t('meet.prompt')} />
      </section>
    </div>
  </div>
}

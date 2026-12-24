/** Pull only approved public sources. Explicit saves place a citation in an existing project. */
import { useEffect, useState } from 'react'
import { helmRecord } from '../helm-api.ts'
import { PageHead, Tag } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { command, problem, ProjectChoice, useDiscuss } from './WorkTools.tsx'
import type { IntegrationState } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

const feeds = [['qbit', '量子位'], ['huggingface', 'Hugging Face'], ['openai', 'OpenAI']] as const

/** Local title matching works on the latest saved refresh without disclosing keywords to publishers. */
export function RadarPage() {
  const api = useShell()
  const { t } = api
  const [project, setProject] = useState('')
  const [state, setState] = useState<IntegrationState>()
  const [keywords, setKeywords] = useState('')
  const [repos, setRepos] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [only, setOnly] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const discuss = useDiscuss()

  useEffect(() => {
    const controller = new AbortController()
    void command<IntegrationState>('state', {}, controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setState(value)
      setKeywords(value.keywords)
      setChecked(value.sources.filter(name => !name.includes('/')))
      setRepos(value.sources.filter(name => name.includes('/')).join('\n'))
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(problem(t, cause)) })
    return () => { controller.abort() }
  }, [t])

  const scope = api.snapshot.projects.find(row => row.name === project)
  const words = keywords.toLowerCase().split(/[\s,，、;；]+/u).filter(Boolean)
  const matches = (item: IntegrationState['news'][number]) => words.some(word => (item.title + ' ' + item.source).toLowerCase().includes(word))
  const hits = state?.news.filter(matches) ?? []
  async function refresh() {
    setBusy(true)
    setError('')
    try {
      const sources = [...checked, ...repos.split(/[\s,，]+/u).filter(Boolean)]
      setState(await command<IntegrationState>('watch', { sources, keywords }))
      setState(await command<IntegrationState>('run', { job: 'radar' }))
    } catch (cause) { setError(problem(t, cause)) }
    finally { setBusy(false) }
  }
  async function record(item: IntegrationState['news'][number]) {
    if (!scope) return
    setBusy(true)
    setError('')
    try {
      await helmRecord('add', scope.name, 'evidence', { text: item.source + ' · ' + item.title, source: item.url })
      await api.refresh()
      api.notifyKey('record.added')
    } catch (cause) { setError(problem(t, cause)) }
    finally { setBusy(false) }
  }

  return <div className={css.page}>
    <PageHead title={t('tab.radar')} lead={t('feed.intro')}><ProjectChoice project={project} change={setProject} /></PageHead>
    <div className={ui.stack}>
      {error && <div className={ui.warning} role="alert">{error}</div>}
      {state && <>
        <section className={ui.box}>
          <div className={ui.row}>
            <h3>{t('feed.source')}</h3>
            {feeds.map(([key, name]) => <label className={ui.check} key={key}>
              <input type="checkbox" disabled={busy} checked={checked.includes(key)} onChange={(event) => {
                setChecked(event.target.checked ? [...checked, key] : checked.filter(item => item !== key))
              }} />{name}</label>)}
          </div>
          <div className={ui.grid}>
            <label className={ui.field}>{t('feed.terms')}<input className={ui.input} disabled={busy} value={keywords} maxLength={300} placeholder={t('feed.termsHint')} onChange={(event) => { setKeywords(event.target.value); setOnly(false) }} /></label>
            <label className={ui.field}>{t('feed.git')}<textarea rows={2} className={ui.area} disabled={busy} value={repos} placeholder={t('feed.gitHint')} onChange={(event) => { setRepos(event.target.value) }} /></label>
          </div>
          <div className={ui.row}>
            <span className={ui.hint}>{t('feed.max')}</span><span className={css.spacer} />
            <button type="button" className={css.btn} onClick={() => { api.open('automations') }}>{t('auto.link')}</button>
            <button type="button" className={css.btnPrimary} disabled={busy} onClick={() => { void refresh() }}>{t(busy ? 'kit.busy' : 'feed.get')}</button>
          </div>
        </section>
        {state.jobs.radar.error && <div className={ui.warning} role="alert">{problem(t, state.jobs.radar.error)}</div>}
        {!!state.failed.length && <p className={ui.warning}>{t('feed.partial', { name: state.failed.join(' · ') })}</p>}
        <section className={ui.box}>
          <div className={ui.row}>
            <button type="button" className={only ? css.btnSm : css.btnPrimarySm} onClick={() => { setOnly(false) }}>{t('feed.all')} · {state.news.length}</button>
            <button type="button" className={only ? css.btnPrimarySm : css.btnSm} disabled={!words.length} onClick={() => { setOnly(true) }}>{t('feed.tracked')} · {hits.length}</button>
            <span className={css.spacer} />
            {!!state.jobs.radar.last && <span className={ui.hint}>{t('auto.last')} · {new Date(state.jobs.radar.last).toLocaleString()}</span>}
          </div>
          {!state.news.length ? <p className={ui.hint}>{t(state.jobs.radar.last ? 'kit.empty' : 'feed.empty')}</p>
            : only && !hits.length ? <p className={ui.hint}>{t('feed.none')}</p> : null}
          <div className={ui.list}>{(only ? hits : state.news).map((item) => {
            const saved = scope?.records.evidence.some(row => row.source === item.url)
            return <article key={item.url} className={ui.item}>
              <div className={ui.heading}>
                <a href={item.url} target="_blank" rel="noreferrer noopener">{item.title}</a>
                <div className={ui.row}><span className={ui.hint}>{item.source}{item.at > 0 && ' · ' + new Date(item.at).toLocaleDateString()}</span>{matches(item) && <Tag tone="accent">{t('feed.tracked')}</Tag>}</div>
              </div>
              <button className={css.btnSm} type="button" onClick={() => { api.copy(item.url) }}>{t('feed.link')}</button>
              <button className={css.btnSm} type="button" onClick={() => { discuss(project, [t('feed.ask'), item.title, item.url].join('\n')) }}>{t('kit.draft')}</button>
              {scope && <button className={css.btnSm} type="button" disabled={busy || saved} onClick={() => { void record(item) }}>{t(saved ? 'feed.saved' : 'feed.add')}</button>}
            </article>
          })}</div>
        </section>
      </>}
    </div>
  </div>
}

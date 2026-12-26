/** Shared workbench actions. Drafting never submits content to the model. */
import { useState } from 'react'
import { helmRequest } from '../helm-api.ts'
import { useShell } from '../shell-api.ts'
import type { HelmKey } from '../helm-locales.ts'
import type { HelmTranslate } from '../helm-model.ts'
import { docTab } from '../tabs-state.ts'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

export type Job = 'morning' | 'radar' | 'minutes' | 'weekly' | 'changes'
export type Level = 'manual' | 'remind' | 'draft' | 'auto'
export interface IntegrationState {
  jobs: Record<Job, { level?: Level; outcome?: Level; enabled: boolean; time: string; last: number; result: string; error: string }>
  sources: string[]
  keywords: string
  failed: string[]
  news: { title: string; source: string; url: string; at: number }[]
}
export async function command<T>(op: string, args: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  return await helmRequest('/aipm/integrations', { ...args, op }, signal) as T
}
export function problem(t: HelmTranslate, cause: unknown): string {
  const key = cause instanceof Error ? cause.message : String(cause)
  if (key === 'conflict' || key === 'duplicate') return t('kit.conflict')
  if (['larkFailed', 'larkLogin', 'larkScope', 'larkPolicy', 'noLark', 'jobBusy', 'invalidData', 'sourcesDown'].includes(key)) return t(('kit.err.' + key) as HelmKey)
  return t('kit.alert')
}
export function ProjectChoice({ project, change, all = false, disabled = false }: {
  project: string
  change: (project: string) => void
  all?: boolean
  disabled?: boolean
}) {
  const { snapshot, t } = useShell()
  return <label className={ui.row}>{t('kit.project')}
    <select disabled={disabled} className={ui.input} value={project} onChange={(event) => { change(event.target.value) }}>
      <option value="">{t(all ? 'kit.all' : 'kit.home')}</option>
      {snapshot.projects.map(row => <option key={row.name} value={row.name}>{row.name}</option>)}
    </select>
  </label>
}
export function useDiscuss() {
  const api = useShell()
  return (project: string, text: string): void => {
    const row = api.snapshot.projects.find(item => item.name === project)
    if (row) api.openMainThread(row, text)
    else if (!project) api.homeDraft(text)
    else api.notifyKey('missing')
  }
}

/** Explicit, create-only save. Reusing a name refuses instead of replacing the previous draft. */
export function DraftActions({ project, title, value, prompt, meeting = false, readOnly = false }: {
  project: string
  title: string
  value: string
  prompt: string
  meeting?: boolean
  readOnly?: boolean
}) {
  const api = useShell()
  const { t } = api
  const discuss = useDiscuss()
  const [name, setName] = useState(() => title + '-' + new Date().toLocaleDateString('sv-SE') + '.md')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    const file = /\.(md|txt)$/iu.test(name.trim()) ? name.trim() : name.trim() + '.md'
    setBusy(true)
    setError('')
    try {
      await helmRequest('/aipm/mutate', { op: 'save', project, file, markdown: value, version: null })
      await api.refresh()
      api.open(docTab(project, file))
      api.notifyKey('kit.saved')
    } catch (cause) { setError(problem(t, cause)) }
    finally { setBusy(false) }
  }
  return <>
    <div className={ui.row}>
      <button type="button" className={css.btnPrimary} disabled={!value.trim()} onClick={() => { discuss(project, prompt + '\n\n' + value) }}>{t(meeting ? 'meet.draft' : 'kit.draft')}</button>
      <button type="button" className={css.btn} disabled={!value.trim()} onClick={() => { api.copy(value) }}>{t('kit.copy')}</button>
      <span className={ui.hint}>{t('kit.confirm')}</span>
    </div>
    {project && !readOnly ? <div className={ui.row}>
      <input aria-label={t('kit.filename')} className={ui.input} value={name} onChange={(event) => { setName(event.target.value); setError('') }} />
      <button type="button" className={css.btn} disabled={busy || !value.trim() || !name.trim()} onClick={() => { void save() }}>{t('kit.save')}</button>
    </div> : null}
    {error && <div className={ui.warning} role="alert">{error}</div>}
  </>
}

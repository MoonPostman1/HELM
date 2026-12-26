/**
 * Default 梳理进度 strip: eight stages derived from which main documents exist
 * and are finalized. A missing stage opens its document beside a new
 * conversation whose draft asks LZX to write the first version.
 */
import { useState } from 'react'
import { helmRequest } from '../helm-api.ts'
import ui from './WorkTools.module.css'
import { queueDocDraft } from '../doc-sessions.ts'
import type { HelmProject } from '../helm-api.ts'
import { plainName, projectStage, stageDocKey, stageKey, stageMethodKey, stageQuestionKey, stageSlots } from '../helm-model.ts'
import type { HelmTranslate } from '../helm-model.ts'
import { useShell } from '../shell-api.ts'
import { cx } from '../HelmIcons.tsx'
import { docTab } from '../tabs-state.ts'
import css from '../HelmShell.module.css'

/**
 * The opening draft that asks LZX to write a stage's main document.
 * @param index - stage index.
 * @param file - document file name.
 * @param t - workbench dictionary.
 * @returns the draft naming the method, the file and the questions the stage answers.
 */
export function stageCowriteDraft(index: number, file: string, t: HelmTranslate): string {
  const doc = t(stageDocKey(index))
  const method = stageMethodKey(index)
  const question = t(stageQuestionKey(index))
  return method === null
    ? t('folder.cowriteDraftNoMethod', { doc, file, question })
    : t('folder.cowriteDraft', { doc, file, question, method: t(method) })
}

/**
 * Render the stage strip of a project.
 * @param props - project.
 * @returns the strip; finalized stages are solid, drafts dashed, missing stages offer 「+ 一起写……」.
 */
export function StageStrip({ project }: { project: HelmProject }) {
  const api = useShell()
  const { t } = api
  const current = projectStage(project)
  const slots = stageSlots(project)
  const [editing, setEditing] = useState<number>()
  const [skip, setSkip] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = api.inbox.proposals.find(item => item.project === project.name)
  const decision = project.records.decisions.find(item => item.status === 'pending')
  const choose = slots.find(item => item.state === 'choose')
  const changed = slots.find(item => item.state === 'changed')
  const prd = slots[4]
  function suggestion() {
    if (pending) return { reason: t('ship.resolve'), action: () => { api.open(docTab(project.name, pending.file)) } }
    if (choose) return { reason: t('ship.ambig'), action: () => { setEditing(choose.index) } }
    const dirty = changed?.file
    if (dirty) return { reason: t('ship.review'), action: () => { api.open(docTab(project.name, dirty)) } }
    if (decision) return { reason: t('ship.openDecision'), action: () => { api.open(`space:decisions/${project.name}`) } }
    if (prd?.state !== 'done') return undefined
    if (slots[5]?.state === 'none') return { reason: t('ship.startTask'), action: () => { api.open(`space:task/${project.name}`) } }
    if (slots[5]?.state === 'done' && slots[6]?.state === 'none') {
      return { reason: t('ship.startVerify'), action: () => { api.open(`space:verify/${project.name}`) } }
    }
    return undefined
  }
  const guide = suggestion()
  const next = slots.find(slot => slot.state === 'doing') ?? slots.find(slot => slot.state === 'none' && slot.index > current)
    ?? slots.find(slot => slot.state === 'none')
  const reason = guide?.reason ?? (next ? t(stageQuestionKey(next.index)) : t('ship.allDone'))
  const reminder = project.name + reason + (pending?.file ?? decision?.id ?? '')
  async function bind(stage: number, file: string) {
    setBusy(true)
    try {
      await helmRequest('/aipm/delivery', { op: 'bind', project: project.name, stage, file })
      await api.refresh()
      setEditing(undefined)
    } catch (cause) { api.notify(api.errorText(cause)) }
    finally { setBusy(false) }
  }
  const cowrite = (index: number): void => {
    const doc = t(stageDocKey(index))
    if (api.snapshot.settings.readOnly) { api.notify(t('folder.readOnlyCowrite', { doc })); return }
    const file = `${doc}.md`
    if (!api.tabs.tabs.includes(docTab(project.name, file))) queueDocDraft(project.path, file, stageCowriteDraft(index, file, t))
    api.openDraft(project.name, file)
  }
  const openNext = () => {
    if (guide) guide.action()
    else if (next?.file) api.open(docTab(project.name, next.file))
    else if (next) cowrite(next.index)
    else api.open(`space:verify/${project.name}`)
  }
  return <div className={ui.stack}>
    {skip !== reminder && <div className={ui.row}>
      <button type="button" className={css.btnSm} onClick={openNext}>{t('ship.next')} →</button>
      <span className={ui.hint}>{reason}</span>
      <button type="button" className={css.btnGhost} onClick={() => { api.openMainThread(project, reason + '\n' + t('helm.options', { doc: project.name })) }}>{t('kit.draft')}</button>
      <button type="button" className={css.btnGhost} onClick={() => { setSkip(reminder) }}>{t('ship.skip')}</button>
    </div>}
    <div className={css.strip}>{slots.map((slot) => {
      const doc = t(stageDocKey(slot.index))
      return <button key={slot.index} type="button" className={cx(css.stageButton, css[`stage_${slot.state}`], slot.index === current && css.stageCurrent)}
        data-stage-state={slot.state}
        title={slot.state === 'choose' ? t('ship.ambig') : slot.file ?? t('folder.cowrite', { doc })}
        onClick={(event) => { if (slot.file !== null) api.navigate(docTab(project.name, slot.file), event); else if (slot.state === 'choose') setEditing(slot.index); else cowrite(slot.index) }}>
        <i /><span className={css.stageName}>{t(stageKey(slot.index))}</span>
        <span className={cx(css.stageDoc, slot.file === null && css.stageAdd)}>{slot.state === 'choose' ? t('ship.choose') : slot.state === 'changed' ? t('ship.changed') : slot.file === null ? t('folder.cowrite', { doc }) : plainName(slot.file)}</span>
      </button>
    })}</div>
    <div className={ui.row}>
      <span className={ui.hint}>{t('ship.stageHint')}</span>
      {project.documents.length > 0 && <button type="button" className={css.btnSm} aria-expanded={editing !== undefined}
        onClick={() => { setEditing(editing === undefined ? choose?.index ?? 4 : undefined) }}>{t('ship.assign')}</button>}
      {editing !== undefined && <>
        <select className={ui.input} aria-label={t('ship.assign')} value={editing} disabled={busy} onChange={(e) => { setEditing(Number(e.target.value)) }}>
          {slots.map(slot => <option key={slot.index} value={slot.index}>{t(stageKey(slot.index))}</option>)}
        </select>
        <select className={ui.input} aria-label={t('ship.choose')} value={project.stageFiles?.[String(editing)] ?? ''}
          disabled={busy || api.snapshot.settings.readOnly} onChange={(e) => { void bind(editing, e.target.value) }}>
          <option value="">{t('ship.auto')}</option>
          {project.documents.map(file => <option key={file} value={file}>{file}</option>)}
        </select>
      </>}
    </div>
  </div>
}

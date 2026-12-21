/**
 * Default 梳理进度 strip: eight stages derived from which main documents exist
 * and are finalized. A missing stage opens its document beside a new
 * conversation whose draft asks LZX to write the first version.
 */
import { queueDocDraft } from '../doc-sessions.ts'
import type { SiminProject } from '../simin-api.ts'
import { plainName, projectStage, stageDocKey, stageKey, stageMethodKey, stageQuestionKey, stageSlots } from '../simin-model.ts'
import type { SiminTranslate } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import { cx } from '../SiminIcons.tsx'
import { docTab } from '../tabs-state.ts'
import css from '../SiminShell.module.css'

/**
 * The opening draft that asks LZX to write a stage's main document.
 * @param index - stage index.
 * @param file - document file name.
 * @param t - workbench dictionary.
 * @returns the draft naming the method, the file and the questions the stage answers.
 */
export function stageCowriteDraft(index: number, file: string, t: SiminTranslate): string {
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
export function StageStrip({ project }: { project: SiminProject }) {
  const api = useShell()
  const { t } = api
  const current = projectStage(project)
  const cowrite = (index: number): void => {
    const doc = t(stageDocKey(index))
    if (api.snapshot.settings.readOnly) { api.notify(t('folder.readOnlyCowrite', { doc })); return }
    const file = `${doc}.md`
    if (!api.tabs.tabs.includes(docTab(project.name, file))) queueDocDraft(project.path, file, stageCowriteDraft(index, file, t))
    api.openDraft(project.name, file)
  }
  return <div className={css.strip}>{stageSlots(project).map((slot) => {
    const doc = t(stageDocKey(slot.index))
    return <button key={slot.index} type="button" className={cx(css.stageButton, css[`stage_${slot.state}`], slot.index === current && css.stageCurrent)}
      data-stage-state={slot.state}
      title={slot.file ?? t('folder.cowrite', { doc })}
      onClick={(event) => { if (slot.file !== null) api.navigate(docTab(project.name, slot.file), event); else cowrite(slot.index) }}>
      <i /><span className={css.stageName}>{t(stageKey(slot.index))}</span>
      <span className={cx(css.stageDoc, slot.file === null && css.stageAdd)}>{slot.file === null ? t('folder.cowrite', { doc }) : plainName(slot.file)}</span>
    </button>
  })}</div>
}

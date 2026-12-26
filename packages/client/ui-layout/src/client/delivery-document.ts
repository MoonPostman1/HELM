/** One source for the user-facing delivery preview, clipboard and new project documents. */
import { changesFor, checks, choiceLine, complete, design, format, planFor } from './delivery-model.ts'
import type { Delivery, Evidence, Mode, Plan, Progress, Requirement, Scenario } from './delivery-model.ts'
import type { HelmTranslate } from './helm-model.ts'

/** Source, output view and evidence used to render a single version of a delivery document. */
export interface Report {
  project: string
  file: string
  version: string
  data: Delivery
  plan: Plan
  mode: Mode
  progress: Progress
}

/**
 * Name the document according to the selected delivery view.
 * @param mode - selected output.
 * @param t - current locale.
 * @returns user-facing name of the output.
 */
export function reportTitle(mode: Mode, t: HelmTranslate): string {
  return mode === 'tasks' ? t('helm.delivery') : mode === 'verify' ? t('helm.acceptance') : t(`ship.${mode}`)
}

/**
 * Keep manual sign-off unavailable until all cases, review items and checks are complete for this format.
 * @param plan - proposals traceable to the current version.
 * @param progress - user-entered evidence for this version.
 * @returns counts and readiness for the owner's manual sign-off.
 */
export function readiness(plan: Plan, progress: Progress): {
  n: number
  total: number
  failed: number
  rest: number
  ready: boolean
} {
  const cases = plan.requirements.flatMap(item => item.cases)
  const results = new Map(progress.rows.map(row => [row.key, row]))
  const n = cases.filter(item => complete(results.get(item.key))).length
  const failed = cases.filter(item => results.get(item.key)?.status === 'failed').length
  const total = cases.length
  const ready = total > 0 && n === total && !plan.overflow && (!plan.gaps.length || progress.reviewed)
    && progress.checks.length === checks.length && progress.checks.every(Boolean) && progress.format === format
  return { n, total, failed, rest: total - n - failed, ready }
}

/**
 * Describe the test input, expected outcome, prohibited action and supporting evidence.
 * @param row - one suggested case.
 * @param t - current locale.
 * @returns required actions and proof for both plan and review.
 */
export function scenarioText(row: Scenario, t: HelmTranslate): string {
  return [row.id + ' · ' + t(row.input), t('ship.expect') + ' · ' + t(row.expect),
    t('ship.avoid') + ' · ' + t(row.avoid), t('ship.evidence') + ' · ' + t(row.evidence)].join('\n')
}

/**
 * Link the suggested implementation and its constraints to the referenced requirements and cases.
 * @param row - one scoped requirement.
 * @param t - current locale.
 * @returns task details.
 */
export function taskText(row: Requirement, t: HelmTranslate): string[] {
  const refs = row.text.match(/\b(?:FR|REQ|R)[-_. ]?\d+(?:[.-]\d+)*/giu)?.filter(value => value.toUpperCase() !== row.tag) ?? []
  return [...(refs.length ? [t('ship.needsLink') + ' · ' + refs.join(' / ')] : []), t('ship.dep') + ' · ' + t(row.dep), t('ship.work') + ' · ' + t(row.work),
    t('ship.boundary') + ' · ' + t(row.boundary), row.cases.map(c => c.id).join(' / ')]
}

function observation(row: Evidence, t: HelmTranslate): string {
  return [t(`ship.${row.status}`), row.environment, row.actual, row.proof].filter(Boolean).join(' · ')
}

function previous(data: Delivery, plan: Plan, t: HelmTranslate): string[] {
  const old = data.previous
  if (!old) return [t(data.historyError ? 'ship.historyError' : 'ship.baseline')]
  const prior = planFor(old.markdown)
  const parts = ['## ' + t('ship.prior') + ' · ' + old.ver]
  if (!old.frozen || !data.frozen) parts.push(t('ship.unknownScope'))
  else if (JSON.stringify(old.frozen) !== JSON.stringify(data.frozen)) parts.push(t('ship.scopeDiff'))
  if (old.frozen) parts.push(...old.frozen.map(choiceLine))
  parts.push(...changesFor(plan, prior, t))
  if (old.saved) {
    parts.push('## ' + t('ship.old') + ' · ' + old.ver)
    if (old.saved.format !== format) parts.push(t('ship.outdated'))
    parts.push(...old.saved.rows.map(row => row.key + ' · ' + observation(row, t)), old.saved.notes)
    if (old.saved.reviewer && old.saved.attested) parts.push(t('ship.reviewer') + ' · ' + old.saved.reviewer)
    parts.push(...old.saved.associations.map(choiceLine))
  }
  return parts
}

/**
 * Render one version for preview, copying or saving as an independent document.
 * @param report - matching version, decision snapshot and current observations.
 * @param t - workbench translations.
 * @returns editable Markdown with the exact source text appended.
 */
export function deliveryDocument(report: Report, t: HelmTranslate): string {
  const { data, plan, project, file, version, mode, progress } = report
  const lines = ['# ' + reportTitle(mode, t) + ' · ' + project, project + ' / ' + file + ' / ' + version, t('ship.ruleHint')]
  if (mode === 'tasks') lines.push(t('helm.rules'))
  if (data.frozen?.length) lines.push('## ' + t('helm.choices'), ...data.frozen.map(choiceLine), t('ship.choicesHint'))
  else lines.push(t(data.frozen ? 'ship.noScope' : 'ship.legacy'))
  if (progress.associations.length) lines.push('## ' + t('ship.extra'), ...progress.associations.map(choiceLine))
  if (plan.overflow) lines.push(t('ship.limit'))
  if (!plan.requirements.length) lines.push(t('ship.empty'))
  if (plan.gaps.length) {
    lines.push('## ' + t('ship.gap'), ...plan.gaps.map(row => t('ship.line', { n: row.line }) + ' · ' + row.text))
    if (mode === 'verify' && progress.reviewed) lines.push(t('ship.confirmGap'))
  }
  if (mode === 'plan' || mode === 'verify') lines.push(t('ship.score'))
  if (mode === 'agent') lines.push('## ' + t('ship.useAI'), t('ship.agentHint'), t('ship.manual'), t('ship.rules'))
  if (mode === 'changes') lines.push(...previous(data, plan, t))
  const observations = new Map(progress.rows.map(row => [row.key, row]))
  if (mode !== 'changes') for (const row of plan.requirements) {
    lines.push('## ' + [row.id, t('ship.line', { n: row.line }), row.section].filter(Boolean).join(' · '), row.text)
    if (mode === 'tasks') lines.push(...taskText(row, t))
    else if (mode === 'agent') lines.push(...design(row, t))
    else for (const c of row.cases) {
      const result = observations.get(c.key)
      lines.push('### ' + scenarioText(c, t).split('\n').join('\n\n'))
      lines.push(mode === 'verify' && result ? observation(result, t) : t('ship.unrun'))
    }
  }
  if (mode === 'agent') lines.push(t('ship.memory'), t('ship.observe'), '## ' + t('ship.prompt'), t('ship.promptText'))
  if (mode === 'verify') {
    const state = readiness(plan, progress)
    lines.push(t('ship.passedCount', state), ...checks.map((key, i) => '- [' + (progress.checks[i] ? 'x' : ' ') + '] ' + t(key)),
      '## ' + t('helm.notesTitle'), progress.notes.trim() || t('helm.noNotes'),
      state.ready && progress.attested && progress.reviewer.trim() ? t('ship.signed') + ' · ' + progress.reviewer : t('ship.await'))
  }
  lines.push('## ' + t('helm.scopeDoc'), data.markdown)
  return lines.join('\n\n')
}

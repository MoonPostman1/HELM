/** Deterministic suggestions and release-specific evidence. No model calls or side effects. */
import type { HelmRecord } from './helm-api.ts'
import type { HelmKey } from './helm-locales.ts'
import type { HelmTranslate } from './helm-model.ts'

/** Output views that share one checkpoint for a finalized version. */
export const modes = ['tasks', 'plan', 'verify', 'changes', 'agent'] as const
/** The selected delivery view. */
export type Mode = typeof modes[number]
/** Observation categories distinguish simulated and static checks from real runs. */
export const results = ['unrun', 'static', 'mock', 'blocked', 'failed', 'passed'] as const
/** Evidence status for a single scenario. */
export type Status = typeof results[number]
/** Keep the order stable because saved manual checks use array positions. */
export const checks = ['helm.test1', 'helm.test2', 'helm.test3'] as const
/** Change this identifier when extraction rules, case order or templates invalidate prior sign-off. */
export const format = 'local-rules-1/templates-1/no-model'
/** A project decision with its original wording and chosen option. */
export interface Choice { id: string; text: string; choice: string; source: string; options?: string[] }
/** A manual observation keyed to one scenario in the current plan. */
export interface Evidence { key: string; status: Status; actual: string; proof: string; environment: string }
/** Saved evidence, supplemental decisions and sign-off for a single document version. */
export interface Progress {
  mode: string
  attested: boolean
  reviewed: boolean
  format: string
  rows: Evidence[]
  associations: Choice[]
  reviewer: string
  checks: boolean[]
  notes: string
}
interface Release { markdown: string; frozen: Choice[] | null; saved: Progress | null }
/** Versioned source and checkpoint with the preceding release when it can be read. */
export interface Delivery extends Release {
  revision: string
  previous: (Release & { ver: string }) | null
  historyError?: boolean
}
/** One suggested test and the localized criteria for assessing its outcome. */
export interface Scenario {
  key: string
  id: string
  input: HelmKey
  expect: HelmKey
  avoid: HelmKey
  evidence: HelmKey
}
/** A candidate task linked to the source line, relevant constraints and suggested tests. */
export interface Requirement {
  id: string
  tag: string
  line: number
  text: string
  section: string
  kind: 'query' | 'write' | 'normal' | 'ai'
  dep: HelmKey
  work: HelmKey
  boundary: HelmKey
  cases: Scenario[]
}
interface Gap { line: number; text: string }
/** Reviewable candidates, unresolved lines and any truncation that prevents sign-off. */
export interface Plan { requirements: Requirement[]; gaps: Gap[]; overflow: boolean }

const excluded = /不(?:在本期|在范围|纳入|支持|考虑|包含|实现|做|涉及|允许)|排除项|非目标|暂缓|后续(?:迭代|版本)|二期|下一版|out of scope|non-goals?|deferred/iu
const unclear = /待(?:定|确认|补充|归属|讨论|澄清|核实)|尚未|未确定|是否|[?？]|两个都|都进试点|\b(?:tbd|todo|unknown)\b/iu
const write = /提交|办理|付款|支付|下单|删除|上传|发布|修改|发送|写入|转账|报销申请|创建|申请请假|请假申请|更新记录/iu
const writeEn = /\b(?:write|send|post|submit|delete|pay|create|transfer|update|publish)\b/iu
const writes = (text: string) => write.test(text) || writeEn.test(text)
function requestedWrite(text: string): boolean {
  if (!writes(text)) return false
  const subject = text.replace(ref, '').replace(/^[\s:：|\-]+/u, '')
  // Reading a receipt or a submitted form must not grant permission to repeat the action.
  const lookup = /(?:查询|查看|只查|读取|搜索|检索).*(?:申请|支付|提交|办理|发送|审批|写入|状态|记录|进度)|(?:状态|记录|进度|明细|申请)查询/u
  const extra = /(?:并|后|再|同时|以及|和|或|且|支持|允许|、|[ \t])(?:可以|可|能)?(?:提交|办理|支付|付款|发送|写入|删除|修改|创建)/u
  if (lookup.test(subject) && !extra.test(subject) && !/^(提交|办理|支付|发送|写入)(?!状态|记录|进度|明细)/u.test(subject)) return false
  if (/^(?:view|query|read|lookup|search)\b/iu.test(subject) && !/\b(?:and|then|or)\s+\w+/iu.test(subject)) return false
  return true
}
const read = /余额|查[询看找]|只查|检索|搜索|读取|获取|展示|剩[余下]|明细|年假天数|\b(?:read|query|search|lookup|balance|display|view)\b/iu
const model = /对话|提取|自然语言|语义|归纳|分类|总结|生成|摘要|问答|大模型|\b(?:agent|ai|llm|summari[sz]e|chat|generate)\b/iu
const roles = /权限|可见|授权|本人|角色|登录|permission|scope|role|access/iu
const meta = /^(?:背景|概述|问题|用户画像|目标用户|目标人群|痛点|项目目标|参考资料|版本历史|变更记录|术语|background|overview|changelog|goals?|personas?)$/iu
const ref = /^(?:FR|REQ|R)[-_. ]?\d+(?:[.-]\d+)*(?=[\s:：、.|\-]|$)/iu
const num = (n: number) => String(n).padStart(2, '0')

/**
 * Preserve just the choice as displayed, including its source.
 * @param item - decision from the project record.
 * @returns immutable wording for a supplemental link.
 */
export function toChoice(item: HelmRecord): Choice {
  return { id: item.id, text: item.text, choice: item.choice ?? '', source: item.source ?? '', ...(item.options?.length ? { options: item.options.slice() } : {}) }
}

/**
 * Describe a choice without relying on a bare option letter.
 * @param row - release-time record.
 * @returns reference, text, selection and source.
 */
export function choiceLine(row: Choice): string {
  return [row.id, row.text, row.choice, row.source, row.options?.length ? '〔' + row.options.join(' / ') + '〕' : ''].filter(Boolean).join(' · ')
}

function actionable(text: string): string {
  return text.split(/[。，,；;！!\n]/u).map(clause => excluded.test(clause) || /暂不|不在首版|不纳入首版|下期|以后再|不包含|draft only/iu.test(clause) ? '' : clause
    .replace(/(?:不(?:得|能|会|用|要|需要|允许|支持|可|再)?|禁止|无需|避免|严禁|拒绝|暂缓|不做|不能自动|仅限只读|(?:do not|never|without|no)\s+).*/iu, ''),
  ).join(' ')
}

function build(line: number, text: string, section: string, n: number): Requirement {
  const id = 'R' + num(n)
  const tag = ref.exec(text)?.[0].toUpperCase() ?? ''
  const active = actionable(text)
  const kind = requestedWrite(active) ? 'write' : read.test(active) ? 'query' : model.test(active) ? 'ai' : 'normal'
  const dep = kind === 'write' ? 'ship.writeDep' : kind === 'query' ? 'ship.readDep' : 'ship.featureDep'
  const work = kind === 'write' ? 'ship.writeWork' : kind === 'query' ? 'ship.readWork' : kind === 'ai' ? 'ship.aiWork' : 'ship.featureWork'
  const boundary = kind === 'write' ? 'ship.writeLimit' : kind === 'query' ? 'ship.readLimit' : kind === 'ai' ? 'ship.aiLimit' : 'ship.featureLimit'
  const leave = kind === 'query' && /年假|annual leave/iu.test(active)
  const cases: Scenario[] = []
  function add(key: string, input: HelmKey, expect: HelmKey, avoid: HelmKey, evidence: HelmKey) {
    cases.push({ key: id + '-' + key, id: id + '-T' + num(cases.length + 1), input, expect, avoid, evidence })
  }
  add('valid', leave ? 'ship.leave' : 'ship.happy', work, 'ship.noOutside',
    kind === 'write' ? 'ship.receipt' : kind === 'query' ? 'ship.readTrace' : 'ship.trace')
  if (kind === 'query' || kind === 'write' || roles.test(text)) {
    add('access', leave ? 'ship.peer' : 'ship.noAuth', 'ship.denied', 'ship.noLeak', 'ship.authTrace')
  }
  add('failure', 'ship.timeout', boundary, 'ship.noFake', 'ship.errorTrace')
  if (kind === 'write') {
    add('intent', 'ship.ambiguous', 'ship.askFirst', 'ship.noWrite', 'ship.zero')
    add('edit', 'ship.edited', 'ship.reconfirm', 'ship.noWrite', 'ship.zero')
    add('repeat', 'ship.repeat', 'ship.once', 'ship.noRepeat', 'ship.receipt')
  }
  if (model.test(active)) add('facts', 'ship.missing', 'ship.aiLimit', 'ship.noFake', 'ship.trace')
  return { id, tag, line, text, section, kind, dep, work, boundary, cases }
}

/**
 * Keep line references stable. Structural and uncertain text remains in the source or the review queue.
 * @param markdown - exact retained version.
 * @returns bounded task suggestions and visible coverage gaps.
 */
export function planFor(markdown: string): Plan {
  const requirements: Requirement[] = []
  const gaps: Gap[] = []
  const lines = markdown.replace(/^\uFEFF/u, '').split(/\r?\n/u)
  let fence = ''
  let front = lines[0]?.trim() === '---' && lines.slice(1).some(s => s.trim() === '---')
  let overflow = false
  const path: { title: string; depth: number }[] = []
  const identifiers = new Set<string>()
  for (const [i, raw] of lines.entries()) {
    const line = i + 1
    const clean = raw.trim()
    if (front) { if (i && clean === '---') front = false; continue }
    if (/^(?:\x60{3,}|~{3,})/u.test(clean)) {
      if (!fence) fence = clean.slice(0, 3)
      else if (clean.startsWith(fence)) fence = ''
      continue
    }
    if (fence || !clean || /^(?:---+|\*{3,}|<!--|!\[)/u.test(clean)) continue
    const heading = /^(#{1,6})\s+(.+)/u.exec(clean)
    const cells = clean.replace(/^\||\|$/gu, '').split('|')
    if (cells.length > 1 && (cells.every(cell => /^\s*:?-{2,}:?\s*$/u.test(cell))
      || /^\s*\|?\s*:?-{2,}:?\s*\|/u.test(lines[i + 1] ?? ''))) continue
    const text = (heading?.[2] ?? clean).replace(/^(?:>\s*|[-+*]\s+(?:\[[x ]\]\s*)?|\d+[.、)]\s+|\|\s*)/iu, '')
      .replace(/\s*\|$/u, '').replace(/\*\*|__/gu, '').trim()
    if (!text) continue
    if (heading) {
      const depth = heading[1]?.length ?? 1
      while (path.length && (path.at(-1)?.depth ?? 0) >= depth) path.pop()
      if (!ref.test(text)) { path.push({ title: text, depth }); continue }
    }
    const section = path.map(row => row.title).join(' / ')
    const tag = ref.exec(text)?.[0].toUpperCase()
    if (excluded.test(section) || unclear.test(section) || unclear.test(text)
      || /^(?:[A-Z]|选项\s*[A-Z])(?:\s*(?:和|与|[、+])\s*[A-Z])?\s*(?:都要|都选|都做|都进|认可)?$/iu.test(text)
      || (excluded.test(text) && !read.test(actionable(text)) && !writes(actionable(text)))
      || (tag && identifiers.has(tag)) || text.length > 1800
      || (!tag && (meta.test(path.at(-1)?.title ?? '') || /^(?:背景|目标人群|痛点|目标用户|版本|负责人|作者|日期|参考资料)\s*[:：]/u.test(text)))
      || !actionable(text).replace(ref, '').replace(/[\s:：|\-]/gu, '')) {
      if (gaps.length < 80) gaps.push({ line, text: text.slice(0, 500) })
      else overflow = true
      continue
    }
    if (requirements.length === 80) { overflow = true; break }
    if (tag) identifiers.add(tag)
    requirements.push(build(line, text, section, requirements.length + 1))
  }
  return { requirements, gaps, overflow }
}

/**
 * Produce conservative retest advice. Never transfer a passing verdict.
 * @param current - current task plan.
 * @param before - preceding plan.
 * @param t - workbench translations.
 * @returns lines suitable for either the preview or an editable draft.
 */
export function changesFor(current: Plan, before: Plan, t: HelmTranslate): string[] {
  const left = new Set(before.requirements)
  const lines = [t('ship.compareHint')]
  for (const item of current.requirements) {
    const was = [...left].find(row => item.tag ? row.tag === item.tag : row.text === item.text)
    if (was) left.delete(was)
    const same = was && was.text === item.text && was.section === item.section
    lines.push('### ' + item.id + ' · ' + t(!was ? 'ship.added' : same ? 'ship.retained' : 'ship.revised'))
    if (was && !same) lines.push(was.section + ' · ' + was.text + ' →')
    lines.push(item.section + ' · ' + item.text, item.cases.map(row => row.id).join(' / '))
    if (!same && (roles.test(item.text + (was?.text ?? '')) || was?.kind === 'write' || item.kind === 'write')) lines.push(t('ship.impact'))
  }
  for (const row of left) lines.push('### ' + t('ship.removed'), row.id + ' · ' + row.text, t('ship.impact'))
  if (before.overflow || current.overflow) lines.push(t('ship.limit'))
  return lines
}

/**
 * Count a pass only when an environment, observed result and evidence were recorded.
 * @param row - a manually recorded observation.
 * @returns whether the record has the minimum evidence fields for human review.
 */
export function complete(row: Evidence | undefined): boolean {
  return row?.status === 'passed' && Boolean(row.actual.trim() && row.environment.trim() && row.proof.trim())
}

/**
 * Suggest a model and tool strategy based on the action in the source requirement.
 * @param req - a single scoped requirement.
 * @param t - dictionary for the current locale.
 * @returns the optional design trade-off and bounded tool recommendations.
 */
export function design(req: Requirement, t: HelmTranslate): string[] {
  const tool = req.kind === 'write' ? 'ship.writeTool' : req.kind === 'query' ? 'ship.readTool' : 'ship.noneTool'
  return [t(model.test(actionable(req.text)) ? 'ship.model' : 'ship.noModel'), t(tool), t(req.boundary)]
}

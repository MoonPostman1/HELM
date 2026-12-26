// @vitest-environment jsdom
/** Offline delivery regressions including the boundary between drafts and actual observations. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checks, complete, format, planFor, changesFor, design } from '../src/client/delivery-model.ts'
import type { Delivery, Evidence, Progress } from '../src/client/delivery-model.ts'
import { deliveryDocument, readiness } from '../src/client/delivery-document.ts'
import { DeliveryBoard } from '../src/client/pages/DeliveryBoard.tsx'
import { scanSource, sourceDraft } from '../src/client/source-review.ts'
import { helmZh, type HelmKey } from '../src/client/helm-locales.ts'
import { isRequirementsDocument, stageSlots, stageMethodKey } from '../src/client/helm-model.ts'
import { decodeSnapshot, HELM_DEFAULT_SETTINGS, type HelmProject } from '../src/client/helm-api.ts'
import { HelmShellContext } from '../src/client/shell-api.ts'
import { stageCowriteDraft } from '../src/client/pages/StageStrip.tsx'
import { shellApi } from './helm-shell-fixture.client.ts'

const t = (key: HelmKey, params?: Record<string, unknown>): string =>
  helmZh[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] as string | number | undefined ?? ''))
const progress: Progress = { format, attested: false, reviewed: false, mode: 'tasks', checks: [false, false, false], notes: '', rows: [], associations: [], reviewer: '' }
const markdown = '# PRD\n## 试点\nFR-01 查询本人年假余额，不提交申请。\nFR-02 确认后提交请假申请。'
const data: Delivery = { markdown, frozen: [{ id: '1', text: '范围', choice: '本人', source: '试点' }], saved: null, revision: 'a', previous: null }
const plan = planFor(markdown)
const project: HelmProject = {
  name: '样例', path: '/样例', files: [], documents: ['prd.md'], docs: { 'prd.md': { final: true, dirty: false, ver: 'v0.1', finalizedAt: 1 } },
  records: { todos: [], evidence: [], reqs: [], decisions: [{ id: '2', text: '额外的支付需求', status: 'decided', createdAt: 2 }] },
}
const report = { project: project.name, file: 'prd.md', version: 'v0.1', plan, data, progress }
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('document selection and co-writing', () => {
  it('recognizes lowercase PRDs, Chinese titles and dirty final documents', () => {
    expect(stageSlots(project)[4]?.state).toBe('done')
    expect(stageSlots({ ...project, documents: ['产品需求文档.md'] })[4]?.file).toBe('产品需求文档.md')
    expect(stageSlots({ ...project, docs: { 'prd.md': { ...project.docs['prd.md']!, dirty: true } } })[4]?.state).toBe('changed')
    expect(stageSlots({ ...project, documents: ['研发任务书-PRD.md', '访谈原始记录.md'] }).every(row => row.state === 'none')).toBe(true)
  })
  it('leaves multiple candidates unassigned until an explicit selection', () => {
    const many = { ...project, documents: ['PRD A.md', 'PRD B.md', '讨论稿.md'] }
    expect(stageSlots(many)[4]).toEqual({ file: null, index: 4, state: 'choose' })
    const snapshot = decodeSnapshot({ root: '/', projects: [{ ...many, stageFiles: { 4: '讨论稿.md' } }], trash: [], proposals: [] })
    expect(stageSlots(snapshot.projects[0]!)[4]?.file).toBe('讨论稿.md')
    expect(isRequirementsDocument('讨论稿.md', snapshot.projects[0])).toBe(true)
    expect(stageSlots({ ...many, stageFiles: { 4: '不存在.md' } })[4]?.state).toBe('choose')
  })
  it('routes the three later stages to installed methods', () => {
    for (const [index, method] of ['eval-design', 'delivery-check', 'iteration-review'].entries()) {
      expect(stageMethodKey(index + 5)).toBe('stageMethod.' + String(index + 5))
      expect(stageCowriteDraft(index + 5, 'sample.md', t)).toContain('/aipm-' + method)
    }
  })
})

describe('task and evaluation design', () => {
  it('maps read and write scenarios to exact source lines and distinct boundaries', () => {
    const [read, write] = plan.requirements
    expect(read).toMatchObject({ id: 'R01', line: 3, kind: 'query', tag: 'FR-01' })
    expect(write).toMatchObject({ id: 'R02', line: 4, kind: 'write' })
    expect(read!.cases.map(c => c.input)).toEqual(['ship.leave', 'ship.peer', 'ship.timeout'])
    expect(write!.cases.map(c => c.input)).toEqual(['ship.happy', 'ship.noAuth', 'ship.timeout', 'ship.ambiguous', 'ship.edited', 'ship.repeat'])
    expect(design(read!, t).join('')).not.toContain('受控办理')
    expect(design(write!, t).join('')).toContain('只读查单')
  })
  it('never turns excluded, unclear, duplicate or code sample lines into active writes', () => {
    const source = ['---', 'name: 提交', '---', '# PRD', '## 首版', 'FR-01 查询资料，禁止提交。', 'FR-01 创建订单',
      '两个都进试点', '~~~', '提交申请', '~~~', '## 待确认', '允许付款', '## 本期不做', '自动提交'].join('\n')
    const result = planFor(source)
    expect(result.requirements.map(item => item.kind)).toEqual(['query'])
    expect(result.gaps.map(row => row.line)).toEqual([7, 8, 13, 15])
  })
  it('distinguishes checking an existing submission from creating a new one', () => {
    const text = 'FR-01 查询请假申请状态\nFR-02 查看支付记录\nFR-03 查询余额并提交申请'
    expect(planFor(text).requirements.map(row => row.kind)).toEqual(['query', 'query', 'write'])
  })
  it('extracts feature rows from Markdown tables and reports omissions explicitly', () => {
    const extracted = planFor('| 编号 | 描述 |\n| --- | --- |\n| FR-1 | 查询记录 |\n| FR-2 | 发送申请 |')
    expect(extracted.requirements.map(r => r.tag)).toEqual(['FR-1', 'FR-2'])
    expect(planFor('查询项目\n'.repeat(81)).overflow).toBe(true)
    expect(planFor('# PRD\n> 待补充').requirements).toHaveLength(0)
  })
  it('keeps the original text, source, selected choices and actionable checks in the draft', () => {
    const doc = deliveryDocument({ ...report, mode: 'tasks' }, t)
    for (const text of [markdown, '范围 · 本人 · 试点', 'R01-T01', 'R02-T06', '原文第 3 行', '超时先查原单', '样例 / prd.md / v0.1']) expect(doc).toContain(text)
    expect(doc).not.toContain('额外的支付需求')
    expect(deliveryDocument({ ...report, mode: 'plan' }, t)).toContain('禁止动作')
    expect(deliveryDocument({ ...report, mode: 'agent' }, t)).toContain('建议行为提示词')
  })
  it('compares stable IDs, additions, removals, permission changes and retest cases', () => {
    const current = planFor(markdown.replace('本人', '授权员工') + '\nFR-03 生成明细')
    const previous = planFor(markdown + '\nFR-04 发送消息')
    const diff = changesFor(current, previous, t).join('\n')
    for (const text of ['原文沿用', '新增', '移出', '变更', '授权员工', 'R01-T02', '复核身份']) expect(diff).toContain(text)
    const version = { ...data, previous: { markdown, ver: 'v0.0', frozen: null, saved: { ...progress, notes: '前次结果' } } }
    expect(deliveryDocument({ ...report, data: version, mode: 'changes' }, t)).toContain('前次结果')
    expect(deliveryDocument({ ...report, data: version, mode: 'verify' }, t)).not.toContain('前次结果')
  })
  it('keeps explicit dependency references and holds ambiguous or deferred work back', () => {
    const extracted = planFor('FR-01 查询年假，提交暂不支持。\nFR-02 依赖 FR-01 办理申请\nA和B')
    expect(extracted.requirements.map(row => row.kind)).toEqual(['query', 'write'])
    expect(extracted.gaps[0]?.line).toBe(3)
    const text = deliveryDocument({ ...report, mode: 'tasks', plan: extracted }, t)
    expect(text).toContain('任务依赖 · 先核对 · FR-01')
  })
  it('records manual attestation only after completion and explicit approval', () => {
    const rows: Evidence[] = plan.requirements.flatMap(r => r.cases)
      .map(c => ({ key: c.key, proof: 'trace', actual: 'ok', status: 'passed', environment: 'qa' }))
    const full = { ...progress, rows, checks: [true, true, true], reviewer: '测试负责人' }
    const exportLog = (p: Progress) => deliveryDocument({ ...report, progress: p, mode: 'verify' }, t)
    expect(exportLog(full)).toContain(t('ship.await'))
    expect(exportLog({ ...full, attested: true })).toContain(t('ship.signed'))
    expect(exportLog({ ...full, rows: [], attested: true })).toContain(t('ship.await'))
  })
  it('requires all observations and manual checks before sign-off', () => {
    const rows: Evidence[] = plan.requirements.flatMap(r => r.cases).map(c => ({ key: c.key, proof: 'trace', actual: 'ok', status: 'passed', environment: 'qa' }))
    const all = { ...progress, rows, checks: [true, true, true] }
    expect(readiness(plan, all).ready).toBe(true)
    for (const status of ['unrun', 'mock', 'static', 'blocked', 'failed'] as const) expect(complete({ ...rows[0]!, status })).toBe(false)
    for (const key of ['proof', 'environment', 'actual']) expect(complete({ ...rows[0]!, [key]: ' ' })).toBe(false)
    for (const change of [{ checks: [false, true, true] }, { format: 'old' }, { rows: rows.slice(1) }]) expect(readiness(plan, { ...all, ...change }).ready).toBe(false)
    expect(readiness({ ...plan, overflow: true }, all).ready).toBe(false)
    expect(readiness(planFor(''), all).ready).toBe(false)
  })
})

describe('local source analysis', () => {
  function sample(path: string, text: string) {
    const read = vi.fn(async () => text)
    return Object.assign(new File([text], path), { text: read, read })
  }
  it('separates documentation, UI, logic and tests without emitting file content or reading private trees', async () => {
    const privateFiles = ['demo/.env', 'demo/.git/x.ts', 'demo/node_modules/y.ts', 'demo/projects/a.ts', 'demo/secrets.json', 'demo/api-key.ts'].map(path => sample(path, 'secret'))
    const files = [sample('demo/about.md', '# Sample text'), sample('demo/button.tsx', '<button onClick={save}/>'),
      sample('demo/store.ts', 'function saveAction() {\n  checkPermission()\n  writeFile("hidden payload")\n}'),
      sample('demo/tests/app.test.ts', 'it("test", () => save())'), sample('demo/language.ts', '"save": "submit() and fetch()"'), ...privateFiles]
    const index = await scanSource(files, new AbortController().signal)
    expect(index.skipped).toBe(privateFiles.length)
    for (const file of privateFiles) expect(file.read).not.toHaveBeenCalled()
    expect(index.hits.logic).toEqual(['demo/store.ts#1 · saveAction'])
    expect(index.hits.guard).toEqual(['demo/store.ts#2'])
    for (const hit of Object.values(index.hits)) expect(hit.length).toBe(1)
    expect(sourceDraft(index, t)).not.toMatch(/Sample text|hidden payload/u)
  })
  it('honors cancellation before reading', async () => {
    const controller = new AbortController()
    controller.abort()
    const file = sample('test.ts', '')
    await expect(scanSource([file], controller.signal)).rejects.toBeDefined()
    expect(file.read).not.toHaveBeenCalled()
  })
})

describe('delivery pane', () => {
  it('keeps extra choices separate, saves explicitly, restores without replay and respects read-only', async () => {
    const copy = vi.fn()
    let checkpoint = data
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === 'POST') {
        const body = JSON.parse(options.body as string) as { progress: Progress }
        checkpoint = { ...data, saved: body.progress, revision: 'b' }
        return { ok: true, json: async () => ({ revision: 'b' }) }
      }
      return { ok: true, json: async () => checkpoint }
    })
    vi.stubGlobal('fetch', fetchMock)
    function mount(readOnly: boolean) {
      const settings = { ...HELM_DEFAULT_SETTINGS, readOnly }
      const api = shellApi(t, {
        copy, errorText: String,
        snapshot: { root: '/root/projects', home: null, projects: [project], trash: [], proposals: [], settings },
      })
      return render(<HelmShellContext.Provider value={api}>
        <DeliveryBoard project={project} file="prd.md" version="v0.1" verify />
      </HelmShellContext.Provider>)
    }
    const first = mount(false)
    await screen.findByText(t('ship.save'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText(t('kit.copy')))
    expect(copy.mock.calls[0]?.[0]).not.toContain('额外的支付需求')
    fireEvent.click(screen.getByText(/定稿后的变更/u))
    fireEvent.click(screen.getByLabelText(t(checks[0])))
    fireEvent.change(screen.getByLabelText(t('helm.notesTitle')), { target: { value: '等待现场验证' } })
    fireEvent.click(screen.getByText(t('ship.save')))
    await screen.findByText(t('ship.saved'))
    expect(checkpoint.saved?.associations).toHaveLength(1)
    first.unmount()
    mount(true)
    await waitFor(() => { expect(screen.getByText(t('ship.continuing'))).toBeDefined() })
    expect(screen.getByLabelText<HTMLTextAreaElement>(t('helm.notesTitle')).value).toBe('等待现场验证')
    expect(screen.getByText<HTMLButtonElement>(t('ship.save')).disabled).toBe(true)
    expect(screen.queryByText(t('kit.save'))).toBeNull()
    expect(fetchMock.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1)
  })
})

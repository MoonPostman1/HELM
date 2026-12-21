// @vitest-environment jsdom
/** Host data decoding, inbox derivation and the home brief. */
import { describe, expect, it } from 'vitest'
import { SIMIN_DEFAULT_SETTINGS, decodeSnapshot, siminFileKind } from '../src/client/simin-api.ts'
import type { SiminProject, SiminSnapshot } from '../src/client/simin-api.ts'
import { siminZh } from '../src/client/simin-locales.ts'
import type { SiminKey } from '../src/client/simin-locales.ts'
import { briefLine, deriveInbox, projectStage, stageSlots } from '../src/client/simin-model.ts'

const t = (key: SiminKey, params?: Record<string, unknown>): string =>
  siminZh[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] as string | number | undefined ?? ''))
const file = (name: string, modifiedAt = 1) => ({ name, modifiedAt, bytes: 1, preview: '' })
const v1State = { root: '/projects', projects: [{ name: 'A', path: '/projects/A', documents: ['PRD.md'], files: [file('PRD.md'), file('mock.html')] }], trash: [], proposals: [] }

describe('Simin snapshot decoding', () => {
  it('fills defaults for fields an older Host omits', () => {
    const snapshot = decodeSnapshot(v1State)
    expect(snapshot.home).toBeNull()
    expect(snapshot.settings).toEqual(SIMIN_DEFAULT_SETTINGS)
    expect(snapshot.projects[0]).toMatchObject({ docs: {}, records: { decisions: [], evidence: [], reqs: [], todos: [] } })
    expect(snapshot.projects[0]?.files.map(item => item.kind)).toEqual(['document', 'html'])
  })
  it('decodes home, kinds, document metadata, records and settings', () => {
    const snapshot = decodeSnapshot({
      ...v1State,
      home: '/projects/.simin/home',
      settings: { readOnly: true, memoryOff: true, memorySuggest: false },
      projects: [{
        ...v1State.projects[0],
        files: [{ ...file('PRD.md'), kind: 'document' }, { ...file('shot.bin'), kind: 'image' }],
        docs: { 'PRD.md': { ver: 'v0.2', final: true, dirty: false, finalizedAt: 5 }, 'bad.md': 'x' },
        records: {
          decisions: [{ id: 'd1', text: '首版不做自动退款', status: 'pending', createdAt: 2, options: ['做', '不做', 3] }, { text: 'no id' }],
          todos: [{ id: 't1', text: '补评测口径', status: 'open', due: '周四' }],
        },
      }],
    })
    expect(snapshot.home).toBe('/projects/.simin/home')
    expect(snapshot.settings).toEqual({ readOnly: true, memoryOff: true, memorySuggest: false })
    const project = snapshot.projects[0]
    expect(project?.files.map(item => item.kind)).toEqual(['document', 'image'])
    expect(project?.docs).toEqual({ 'PRD.md': { ver: 'v0.2', final: true, dirty: false, finalizedAt: 5 } })
    expect(project?.records.decisions).toEqual([{ id: 'd1', text: '首版不做自动退款', status: 'pending', createdAt: 2, options: ['做', '不做'] }])
    expect(project?.records.todos).toEqual([{ id: 't1', text: '补评测口径', status: 'open', createdAt: 0, due: '周四' }])
  })
  it('still rejects malformed required fields', () => {
    expect(() => decodeSnapshot({ ...v1State, projects: [{ name: 'A' }] })).toThrow('invalidData')
    expect(() => decodeSnapshot(null)).toThrow('invalidData')
  })
  it('infers file families from extensions', () => {
    expect(['a.md', 'a.HTM', 'a.jpeg', 'a.svg', 'a.pdf', 'a.txt'].map(siminFileKind)).toEqual(['document', 'html', 'image', 'image', 'pdf', 'document'])
  })
})

function project(overrides: Partial<SiminProject>): SiminProject {
  return { name: 'A', path: '/projects/A', documents: [], files: [], docs: {}, records: { decisions: [], evidence: [], reqs: [], todos: [] }, ...overrides }
}
function snapshot(projects: SiminProject[], proposals: SiminSnapshot['proposals'] = []): SiminSnapshot {
  return { root: '/projects', home: null, projects, trash: [], proposals, settings: SIMIN_DEFAULT_SETTINGS }
}
const proposal = (id: string, status: string) => ({ id, project: 'A', file: 'PRD.md', sessionId: 's', createdAt: 1, before: null, after: 'x', version: null, status })

describe('Simin inbox', () => {
  it('counts open proposals, pending decisions and memory suggestions, and lists open todos first', () => {
    const now = 10 * 24 * 60 * 60 * 1000
    const data = snapshot([project({
      documents: ['PRD.md', 'Old.md'],
      docs: { 'PRD.md': { ver: 'v0.3', final: true, dirty: false, finalizedAt: now - 1000 }, 'Old.md': { ver: 'v0.1', final: true, dirty: false, finalizedAt: 0 } },
      records: {
        decisions: [{ id: 'd1', text: 'Q1', status: 'pending', createdAt: 1 }, { id: 'd2', text: 'Q2', status: 'decided', createdAt: 1 }],
        evidence: [], reqs: [],
        todos: [{ id: 't1', text: 'done', status: 'done', createdAt: 9 }, { id: 't2', text: 'open', status: 'open', createdAt: 1 }],
      },
    })], [proposal('p1', 'pending'), proposal('p2', 'saved'), proposal('p3', 'failed')])
    const inbox = deriveInbox(data, now, 2)
    expect(inbox.proposals.map(item => item.id)).toEqual(['p1', 'p3'])
    expect(inbox.decisions.map(row => row.item.id)).toEqual(['d1'])
    expect(inbox.fresh.map(row => row.file)).toEqual(['PRD.md'])
    expect(inbox.todos.map(row => row.item.id)).toEqual(['t2', 't1'])
    expect(inbox).toMatchObject({ count: 5, openTodos: 1 })
  })
  it('writes the home brief from the counts', () => {
    expect(briefLine({ count: 3, openTodos: 2 }, t)).toBe('收件箱有 3 件事等你确认或拍板，还有 2 条待办。')
    expect(briefLine({ count: 0, openTodos: 0 }, t)).toBe('收件箱已经清空。')
  })
})

describe('Simin stages', () => {
  it('derives stage slots and the furthest stage from document names', () => {
    const data = project({ documents: ['问题定义卡.md', 'PRD-客服.md'], docs: { '问题定义卡.md': { ver: 'v1.0', final: true, dirty: false, finalizedAt: 1 } } })
    const slots = stageSlots(data)
    expect(slots[0]).toEqual({ index: 0, file: '问题定义卡.md', state: 'done' })
    expect(slots[4]).toEqual({ index: 4, file: 'PRD-客服.md', state: 'doing' })
    expect(slots[1]?.state).toBe('none')
    expect(projectStage(data)).toBe(4)
    expect(projectStage(project({}))).toBe(-1)
  })
})

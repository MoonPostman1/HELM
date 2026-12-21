/** File, schedule, feed, credential and export boundaries using isolated data. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createSiminWorkbench, type SiminWorkbench } from '../src/aipm-products.ts'
import { siminDue } from '../src/simin-integrations.ts'
import { siminLarkStatus, siminMeetings, siminMinute } from '../src/simin-meetings.ts'
import { siminModelTest } from '../src/simin-model-test.ts'
import { parseSiminFeed, siminNews, siminSources } from '../src/simin-news.ts'
import { siminReport } from '../src/simin-reports.ts'

let root: string
let work: SiminWorkbench
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'simin-kit-'))
  work = createSiminWorkbench(root, { memoryRoot: join(root, '.simin', 'me') })
})
afterEach(async () => {
  work.integrations.close()
  work.events.close()
  work.proposals.dispose()
  await rm(root, { recursive: true, force: true })
})
it('runs no jobs by default and persists a single daily attempt across ticks', async () => {
  const early = new Date(2026, 11, 17, 8)
  const later = new Date(2026, 11, 17, 10)
  await work.integrations.tick(later)
  const api = work.integrations
  const initial = await api.command({ op: 'state' }) as { jobs: Record<string, { enabled: boolean; last: number }> }
  expect(Object.values(initial.jobs).every(job => !job.enabled && !job.last)).toBe(true)
  await api.command({ op: 'schedule', job: 'morning', time: '09:00', enabled: true })
  await api.tick(early)
  expect(await api.command({ op: 'state' })).toMatchObject({ jobs: { morning: { last: 0 } } })
  await api.tick(later)
  await api.tick(new Date(2026, 11, 17, 11))
  expect(await api.command({ op: 'state' })).toMatchObject({ jobs: { morning: { last: later.getTime(), result: expect.stringContaining('晨间简报') } } })
  await expect(api.command({ op: 'schedule', job: 'morning', time: '25:00', enabled: true })).rejects.toMatchObject({ code: 'invalidData' })
  await expect(api.command({ op: 'run', job: 'constructor' })).rejects.toMatchObject({ code: 'invalidData' })
})
it('only schedules weekly runs on Friday after the configured time', () => {
  const item = { enabled: true, time: '14:30', last: 0, error: '', result: '' }
  expect(siminDue('weekly', item, new Date(2026, 11, 17, 16))).toBe(false)
  expect(siminDue('weekly', item, new Date(2026, 11, 18, 14, 29))).toBe(false)
  expect(siminDue('weekly', item, new Date(2026, 11, 18, 14, 30))).toBe(true)
})
it('separates drafts and finalized versions, project scope, prior weeks and changed decisions', async () => {
  await work.files.create('一')
  await work.files.create('二')
  await work.records.apply('add', '二', 'evidence', { text: '不应引用' })
  const d = await work.records.apply('add', '一', 'decisions', { text: '允许代提交吗' })
  await work.records.apply('update', '一', 'decisions', { id: d?.id, status: 'decided', choice: '只读' })
  const saved = await work.files.save('一', 'PRD.md', '不输出正文', null)
  await work.docs.finalize('一', 'PRD.md', saved.version)
  await work.files.save('一', 'PRD.md', '草稿正文', saved.version)
  const now = new Date(Date.now() + 100)
  const { report } = await siminReport(work, now, '一')
  expect(report).toContain('PRD.md v0.1（另有未定稿修改）')
  expect(report).toContain('允许代提交吗 → 只读')
  expect(report).not.toMatch(/不应引用|正文/u)
  expect((await siminReport(work, now, '一', false, true)).count).toBe(0)
  expect(await work.integrations.command({ op: 'run', job: 'weekly' })).toMatchObject({ jobs: { weekly: { result: expect.stringContaining('已拍板') } } })
  expect((await work.files.projects()).find(project => project.name === '一')?.documents).toEqual(['PRD.md'])
})
it('allows only predefined feeds and public GitHub coordinates and refuses other schemes', async () => {
  for (const source of ['http://internal', '../a', 'a/..', 'constructor', 'a/b?q=1', 'token@github.com/a']) {
    expect(() => siminSources([source])).toThrow()
  }
  expect(parseSiminFeed('<rss><channel><item><link>javascript:alert(1)</link><title>X</title></item></channel></rss>', 'test')).toEqual([])
  expect(() => parseSiminFeed('<!DOCTYPE rss><rss/>', 'test')).toThrow()
  await expect(work.integrations.command({ op: 'watch', sources: [], keywords: '' })).rejects.toThrow()
  await work.integrations.command({ op: 'watch', sources: ['qbit', 'org/product'], keywords: 'agent' })
  expect(await work.integrations.command({ op: 'state' })).toMatchObject({ sources: ['qbit', 'org/product'], keywords: 'agent' })
})
it('parses RSS and Atom, preserving working sources on partial failures', async () => {
  const rss = parseSiminFeed('<rss><channel><item><title><![CDATA[AI 新版]]></title><link>https://example.com/a</link></item></channel></rss>', 'test')
  expect(rss[0]?.title).toBe('AI 新版')
  const output = await siminNews(['org/product', 'qbit'], async (source, url) => {
    if (source !== 'org/product') throw new Error()
    expect(url).toBe('https://github.com/org/product/releases.atom')
    return parseSiminFeed('<feed><entry><title>v1</title><link href="https://example.com/v1"/></entry></feed>', source)
  })
  expect(output).toMatchObject({ news: [{ title: 'v1' }], failed: ['量子位'] })
  await expect(siminNews(['qbit'], async () => { throw new Error() })).rejects.toMatchObject({ code: 'sourcesDown' })
})
it('uses only user-identity read operations and never requests transcripts', async () => {
  expect(await siminLarkStatus(async () => ({ identity: 'bot', identities: { user: { available: false } } }))).toMatchObject({ loggedIn: false, userName: '' })
  const read = vi.fn(async (args: string[]) => {
    expect(args).toContain('user')
    if (args[1] === '+detail') return { ok: true, data: { minutes: [{ title: '周会', artifacts: { summary: '结论', todos: [{ content: '写方案' }] } }] } }
    return { ok: true, data: { items: [{ minute_token: 'abcd1234', title: '周会', start_time: { timestamp: '1725020000' } }] } }
  })
  const { rows } = await siminMeetings('minutes', new Date(), read)
  expect(rows[0]).toEqual({ title: '周会', token: 'abcd1234', at: 1725020000000 })
  expect(await siminMinute(['abcd1234'], read)).toMatchObject([{ summary: '结论', todos: ['写方案'] }])
  expect(read.mock.calls[1]?.[0]).not.toContain('--transcript')
  await expect(siminMinute(['--bad;token'], read)).rejects.toThrow()
  expect(read).toHaveBeenCalledTimes(2)
  await expect(siminMeetings('calendar', new Date(), async () => ({ ok: false, error: { code: 21001 } }))).rejects.toMatchObject({ code: 'larkPolicy' })
})
it('returns only the active display name and quotes the isolated sign-in directory', async () => {
  try {
    vi.stubEnv('SIMIN_FEISHU_CONFIG_DIR', "/local/User's files/feishu")
    const status = await siminLarkStatus(async () => ({ identities: {
      user: { available: true, userName: '测试人员', openId: 'internal', scope: 'internal' },
    } }))
    expect(status).toEqual({ loggedIn: true, userName: '测试人员',
      loginCommand: expect.stringContaining("LARKSUITE_CLI_CONFIG_DIR='/local/User'\\''s files/feishu' lark-cli auth login") })
    expect(status.loginCommand).toContain('calendar:calendar:read calendar:calendar.event:read')
    expect(status.loginCommand).not.toMatch(/update|create|delete|write|internal/u)
    vi.stubEnv('SIMIN_FEISHU_CONFIG_DIR', 'relative')
    await expect(siminLarkStatus(async () => ({}))).rejects.toMatchObject({ code: 'larkLogin' })
  } finally { vi.unstubAllEnvs() }
})
it('reads CLI search title lines without excerpts and keeps month and week windows separate', async () => {
  const now = new Date(2026, 2, 5, 11)
  const read = vi.fn(async (_args: string[]) => ({ ok: true, data: { items: [
    { token: 'abcdefgh', display_info: '&lt;b&gt;产品&lt;/b&gt;计划 &amp; 讨论\n<b>关键词:</b> 摘要\n参与者: 内部人员',
      meta_data: { description: '参与者: 内部人员 开始时间: 2026.02.12 10:03:04 时长: 1 分' } },
  ] } }))
  const result = await siminMeetings('minutes', now, read, 30)
  expect(result.rows).toEqual([{ title: '产品计划 & 讨论', token: 'abcdefgh', at: new Date(2026, 1, 12, 10, 3, 4).getTime() }])
  expect(read.mock.calls[0]?.[0]).toContain(new Date(2026, 1, 4).toISOString())
  await siminMeetings('minutes', now, read)
  expect(read.mock.calls[1]?.[0]).toContain(new Date(2026, 1, 27).toISOString())
  await expect(work.integrations.command({ op: 'minutes', days: 365 })).rejects.toMatchObject({ code: 'invalidData' })
})
it('accepts empty calendar arrays and excludes cancelled events', async () => {
  const empty = await siminMeetings('calendar', new Date(), async () => ({ ok: true, data: [] }))
  expect(empty.rows).toEqual([])
  const entries = await siminMeetings('calendar', new Date(), async args => {
    expect(args.slice(0, 4)).toEqual(['calendar', '+agenda', '--as', 'user'])
    return { ok: true, data: [{ summary: '评审', start_time: { timestamp: '1760000000' } }, { status: 'cancelled', summary: '已取消' }] }
  })
  expect(entries.rows).toEqual([{ title: '评审', at: 1760000000000, token: '' }])
})
it('tests the selected saved route with a fixed short request and hides upstream error details', async () => {
  const routes = {
    listProviders: () => [{ id: 'test', name: 'Test' }],
    listModels: async () => [{ id: 'm1', name: 'M1', provider: 'test' }],
    stream: vi.fn(async function* () {
      yield { type: 'text-delta' as const, index: 0, text: 'OK' }
      yield { type: 'finish' as const, reason: { kind: 'stop' as const } }
    }),
  }
  expect(await siminModelTest(routes, { provider: 'test' })).toEqual({ models: ['m1'] })
  expect(routes.stream).not.toHaveBeenCalled()
  await expect(siminModelTest(routes, { provider: 'test', model: 'unknown' })).rejects.toThrow()
  const body = { provider: 'test', model: 'm1', messages: ['private notes'] }
  expect(await siminModelTest(routes, body)).toMatchObject({ status: 'ok' })
  expect(JSON.stringify(routes.stream.mock.calls)).not.toContain('private notes')
  expect(await siminModelTest({ ...routes, stream() { throw new Error('401 never expose anything after this') } }, body)).toEqual({ status: 'auth' })
})

it('reminds without fetching Feishu and respects per-task scheduling choices', async () => {
  const api = work.integrations
  const now = new Date(2026, 11, 17, 19)
  await api.command({op: 'schedule', job: 'minutes', time:'18:00', enabled:true, level:'remind'})
  await api.command({op: 'schedule', job: 'weekly', time:'17:00', enabled:true, level:'manual'})
  await api.tick(now)
  expect(await api.notices(now)).toEqual([{job:'minutes',outcome:'remind',last:now.getTime(),failed:false}])
  expect(await api.notices(new Date(2026, 11, 18))).toEqual([])
  expect(await api.command({op:'state'})).toMatchObject({jobs:{
    minutes:{level:'remind',result:expect.stringContaining('未执行任务')},
    weekly:{enabled:false},changes:{level:'draft',enabled:false},
  }})
  await expect(api.command({op:'schedule',job:'minutes',enabled:true,time:'18:00',level:'unsupported'})).rejects.toMatchObject({code:'invalidData'})
})

it('detects changes against the retained text without modifying the draft', async () => {
  await work.files.create('测试')
  const saved = await work.files.save('测试','PRD.md','原始范围',null)
  await work.docs.finalize('测试','PRD.md',saved.version)
  await work.files.save('测试','PRD.md','新的范围',saved.version)
  const result = await work.integrations.command({op:'run', job:'changes'})
  expect(result).toMatchObject({jobs:{changes:{outcome:'manual',result:expect.stringContaining('+ 新的范围\n- 原始范围')}}})
  expect((await work.files.read('测试','PRD.md')).markdown).toBe('新的范围')
})

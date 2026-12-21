/** Replay a completed HELM reply over the full host in an isolated local project. */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { expect, it } from 'vitest'
import { createAssistantMessage, createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { SESSION_FORMAT_VERSION, Session, SessionId } from '@deepseek-ai/dsh-session'
import { launchWebScaffold, seedSession } from './scaffold.ts'
import { expandOwningTurnProcess } from './support.ts'

const reply = [
  '## 建议先让员工一句话查到年假余额',
  '',
  '查询只需读取已有信息。提交请假申请还涉及审批、重复提交和操作留痕，可以先把两类场景分开验证。',
  '',
  '| 对比项 | 查询类 | 办理类 |',
  '| --- | --- | --- |',
  '| 典型场景 | 查年假余额、查客户信息 | 提交请假申请、报销、申请用印 |',
  '| 员工怎么说 | “我还剩几天年假？” | “帮我请下周一的年假。” |',
  '| 系统怎么做 | 核对身份，读取余额并注明更新时间 | 补齐日期和假别，确认后提交审批 |',
  '| 省掉的步骤 | 找入口、翻记录、自己算余额 | 找表单、逐项填写、手动发起流程 |',
  '| 主要风险 | 数据过期、查询越权 | 填错日期、重复提交、查不到提交记录 |',
  '',
  '### 第一期先做什么？',
  '',
  '优先验证查询准确性与权限隔离，等员工能顺利查到余额，再考虑接入请假申请。',
].join('\n')

function documentFixture(): string {
  const session = Session.create(SessionId('helm-doc-layout'))
  session.append('turn/start', { turn: 1 })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: '员工想查年假余额，也想直接在对话里请假。第一版要一起做吗？' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('step/start', { turn: 1, step: 1 })
  session.append('assistant/message', {
    stream: [], turn: 1, step: 1,
    message: createAssistantMessage({
      content: [{ type: 'text', text: reply }], source: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
    }),
  }, { surfaceOp: 'append' })
  session.append('step/end', { turn: 1, step: 1 })
  session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
  return [
    JSON.stringify({ type: 'session', version: SESSION_FORMAT_VERSION, id: '{{sessionId}}', createdAt: 0, cwd: '{{cwd}}', isSeeded: false, delegationDepth: 0 }),
    ...session.snapshotEvents().map(event => JSON.stringify(event)), '',
  ].join('\n')
}

it('offers LZX_remember in an existing document session and keeps project memories pending until confirmed', async () => {
  const host = await launchWebScaffold()
  const workspaceCwd = join(host.workspaceCwd, 'projects', '演练')
  const file = '问题定义卡.md'
  const memory = join(workspaceCwd, '.simin', 'memory.md')
  const previous = '# 记忆\n\n## 约束\n\n- 只能查询本人余额 <!-- simin:{"id":"prior","source":"对话","at":5} -->\n'
  const note = '请假申请需要本人确认'
  let browser: Browser | undefined
  const requests: string[] = []
  const release = host.ctx.on('llm/stream', async function* (request, next) {
    const prompt = JSON.stringify(request.messages)
    if (!prompt.includes('请把演练约束加入项目记忆')) { yield* next(); return }
    requests.push(JSON.stringify({ messages: request.messages, tools: request.tools }))
    if (requests.length === 1) {
      const id = ToolCallId('helm-memory')
      const name = 'LZX_remember'
      const args = JSON.stringify({ scope: 'project', type: '约束', text: note, reason: '演练确认' })
      yield { type: 'block-start', index: 0, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: args }
      yield { type: 'block-end', index: 0, block: { type: 'tool-call', name, id, arguments: args } }
      yield { type: 'finish', reason: { kind: 'tool-calls' } }
      return
    }
    const text = '请审阅这条项目记忆建议。'
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  try {
    await mkdir(join(workspaceCwd, '.simin'), { recursive: true })
    await writeFile(memory, previous)
    await writeFile(join(workspaceCwd, file), '# 问题定义卡\n\n> 待补充\n')
    const session = await seedSession({ ...host, workspaceCwd }, documentFixture(), 'helm-memory-e2e')
    browser = await chromium.launch(process.platform === 'darwin' ? { channel: 'chrome' } : {})
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1240, height: 850 } })
    page.setDefaultTimeout(9000)
    await page.addInitScript(({ cwd, file, session }) => {
      const active = 'doc:演练/' + file
      localStorage.setItem('aipm.simin.tabs.v1', JSON.stringify({ active, tabs: [active], hist: [], fwd: [] }))
      localStorage.setItem('aipm.simin.docSessions.v1', JSON.stringify({ [cwd + '\n' + file]: session }))
    }, { cwd: workspaceCwd, file, session })
    await page.goto(host.authenticatedUrl)
    await page.locator('[data-doc-mode]').waitFor()
    for (const label of ['我知道了', '继续', '稍后配置']) {
      const dismiss = page.getByRole('button', { name: label, exact: true }).first()
      if (await dismiss.isVisible()) await dismiss.click()
    }
    const chat = page.locator('[data-simin-chat-slot]')
    const composer = chat.locator('[contenteditable=true]').first()
    await composer.fill('请把演练约束加入项目记忆')
    await composer.press('Enter')
    await chat.getByText('请审阅这条项目记忆建议。', { exact: true }).first().waitFor()
    expect(requests).toHaveLength(2)
    expect(requests[0]).toContain('只能查询本人余额')
    expect(requests[0]).toContain('"name":"LZX_remember"')
    expect(requests[0]).not.toContain('simin_remember')
    expect(requests[1]).toContain('已提交为项目记忆建议')
    expect(await readFile(memory, 'utf8')).toBe(previous)
    await chat.locator('[data-chat-running]').waitFor({ state: 'hidden' })
    const tool = chat.getByText(/LZX_remember/u).first()
    await expect.poll(async () => {
      await expandOwningTurnProcess(page, tool)
      return tool.isVisible()
    }).toBe(true)
    const shots = process.env.HELM_LAYOUT_SHOTS
    if (shots) await page.screenshot({ path: join(shots, 'memory-tool.png'), animations: 'disabled' })
    await page.getByRole('button', { name: '工作台', exact: true }).first().click()
    await page.getByRole('button', { name: /待确认/u }).first().click()
    await page.getByText(note, { exact: true }).first().waitFor()
    if (shots) await page.screenshot({ path: join(shots, 'memory-confirm.png'), animations: 'disabled' })
    await page.getByRole('button', { name: '记住', exact: true }).first().click()
    await expect.poll(() => readFile(memory, 'utf8')).toContain(note + ' <!-- LZX:')
    expect(await readFile(memory, 'utf8')).toContain('只能查询本人余额 <!-- LZX:{"id":"prior"')
  } finally {
    release()
    await browser?.close()
    await host.close()
  }
})

it('reviews a real write over an edited draft and recovers a stopped request without calling the model again', async () => {
  const host = await launchWebScaffold()
  const workspaceCwd = join(host.workspaceCwd, 'projects', '演练')
  const file = '问题定义卡.md'
  const path = join(workspaceCwd, file)
  const original = '# 问题定义卡\n\n> 待补充\n'
  const changed = '# 问题定义卡\n\n查询和办理都进入试点。'
  const updated = changed + '\n\n第一周记录完成率。'
  let calls = 0
  let browser: Browser | undefined
  // Only the model is scripted. The actual tool, gate, event stream and file are shared with Desktop.
  const release = host.ctx.on('llm/stream', async function* (request, next) {
    if (!JSON.stringify(request.messages).includes('请写入演练修订')) { yield* next(); return }
    calls++
    if (calls === 2 || calls >= 6) {
      const text = calls === 2 ? '未采纳本次修改。' : '已完成本次修订。'
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'finish', reason: { kind: 'stop' } }
      return
    }
    const id = ToolCallId('helm-review-' + String(calls))
    // A live replacement must observe the version saved during recovery first.
    const name = calls === 4 ? 'read' : 'write'
    const args = JSON.stringify(name === 'read' ? { file_path: path } : { file_path: path, content: calls === 5 ? updated : changed })
    yield { type: 'block-start', index: 0, blockType: 'tool-call' }
    yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: args }
    yield { type: 'block-end', index: 0, block: { type: 'tool-call', name, id, arguments: args } }
    yield { type: 'finish', reason: { kind: 'tool-calls' } }
  })
  try {
    await mkdir(workspaceCwd, { recursive: true })
    await writeFile(path, original)
    const session = await seedSession({ ...host, workspaceCwd }, documentFixture(), 'helm-review-e2e')
    browser = await chromium.launch(process.platform === 'darwin' ? { channel: 'chrome' } : {})
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1188, height: 850 } })
    page.setDefaultTimeout(9000)
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    const capture = async (name: string) => {
      const dir = process.env.HELM_LAYOUT_SHOTS
      if (dir) await page.screenshot({ path: join(dir, name + '.png'), animations: 'disabled' })
    }
    await page.addInitScript(({ cwd, file, session }) => {
      const active = 'doc:演练/' + file
      localStorage.setItem('aipm.simin.tabs.v1', JSON.stringify({ active, tabs: [active], hist: [], fwd: [] }))
      localStorage.setItem('aipm.simin.docSessions.v1', JSON.stringify({ [cwd + '\n' + file]: session }))
      localStorage.setItem('aipm.simin.preferences.v1', JSON.stringify({ remember: true, reduced: true }))
    }, { cwd: workspaceCwd, file, session })
    const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
    const composer = page.locator('[data-simin-chat-slot] [contenteditable=true]').first()
    const editor = page.getByRole('textbox', { name: '文档 Markdown' })
    const wait = page.locator('[data-review-wait]')
    const checkActions = async () => {
      const boxes = await Promise.all(['预览草稿', '全部拒绝', '全部接受'].map(label => button(label).boundingBox()))
      expect(boxes.every(box => box && box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0))).toBe(true)
      expect(new Set(boxes.map(box => box && Math.round(box.y + box.height / 2))).size).toBe(1)
    }
    try {
      await page.goto(host.authenticatedUrl)
      await page.locator('[data-doc-mode]').waitFor()
      for (const label of ['我知道了', '继续', '稍后配置']) {
        if (await button(label).isVisible()) await button(label).click()
      }
      await button('预览草稿').click()
      await button('自己编辑').click()
      await editor.fill('旧稿中自己写的内容')
      for (const decision of ['全部拒绝', '停止生成']) {
        await composer.fill('请写入演练修订')
        await composer.press('Enter')
        await wait.waitFor()
        await button('全部接受').waitFor()
        expect(await wait.innerText()).toContain('等待你确认《问题定义卡.md》的修改')
        expect(await page.getByText(/深度求索中/u).count()).toBe(0)
        expect(await readFile(path, 'utf8')).toBe(original)
        await checkActions()
        await capture('review-wait')
        await button(decision).click()
        await wait.waitFor({ state: 'hidden' })
        if (decision === '全部拒绝') {
          await page.getByText('未采纳本次修改。', { exact: true }).first().waitFor()
          await editor.waitFor()
          expect(await editor.inputValue()).toBe('旧稿中自己写的内容')
          expect(await readFile(path, 'utf8')).toBe(original)
        }
      }
      await page.getByText('上次保存尚未完成，预览已保留').waitFor()
      expect(await readFile(path, 'utf8')).toBe(original)
      const chat = page.locator('[data-simin-chat-slot]')
      await expect.poll(() => chat.getByText('文件修改请求', { exact: true }).count()).toBe(2)
      expect(await chat.getByText('已写入文件', { exact: true }).count()).toBe(0)
      await page.setViewportSize({ width: 430, height: 850 })
      await checkActions()
      await capture('review-stopped')
      await button('全部接受').click()
      await expect.poll(() => readFile(path, 'utf8')).toBe(changed)
      await page.getByText('查看之前的草稿（仅本页保留）').click()
      await page.getByText('旧稿中自己写的内容').waitFor()
      expect(calls).toBe(3)
      await page.setViewportSize({ width: 1440, height: 920 })
      await composer.fill('请写入演练修订，补充完成率')
      await composer.press('Enter')
      await wait.waitFor()
      await button('全部接受').waitFor()
      expect(await readFile(path, 'utf8')).toBe(changed)
      await checkActions()
      // Advance only this page's clock. The host and the user's clock stay untouched.
      const processing = (await wait.innerText()).match(/处理 [^·]+/u)?.[0]
      expect(processing).toBeTruthy()
      await page.clock.setFixedTime(new Date(Date.now() + 85 * 60_000))
      await expect.poll(() => wait.innerText()).toContain('等待确认 1小时25分')
      expect(await wait.innerText()).toContain(processing)
      expect(await wait.innerText()).toContain('请接受或拒绝修订')
      expect(await readFile(path, 'utf8')).toBe(changed)
      await capture('review-85m')
      await page.clock.setFixedTime(new Date())
      await button('全部接受').click()
      await wait.waitFor({ state: 'hidden' })
      await chat.getByText('已完成本次修订。', { exact: true }).first().waitFor()
      await expect.poll(() => readFile(path, 'utf8')).toBe(updated)
      await expect.poll(async () => (await chat.locator('[data-process-activity]').allTextContents())
        .some(title => title.endsWith('写入文件'))).toBe(true)
      await page.getByText('保存未完成，可以重新审阅').waitFor({ state: 'detached' })
      await button('全部接受').waitFor({ state: 'detached' })
      expect(calls).toBe(6)
      expect(errors).toEqual([])
    } catch (error) { await capture('review-failure'); throw error }
  } finally {
    release()
    await browser?.close()
    await host.close()
  }
})

it('keeps replies, edits and project files separate while adapting live document tables', async () => {
  const host = await launchWebScaffold()
  const workspaceCwd = join(host.workspaceCwd, 'projects', '业务中台')
  const file = '问题定义卡.md'
  const path = join(workspaceCwd, file)
  const empty = '# 问题定义卡\n\n> 待补充\n'
  let browser: Browser | undefined
  try {
    await mkdir(workspaceCwd, { recursive: true })
    await writeFile(path, empty)
    const session = await seedSession({ ...host, workspaceCwd }, documentFixture(), 'helm-doc-e2e')
    browser = await chromium.launch(process.platform === 'darwin' ? { channel: 'chrome' } : {})
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1728, height: 1084 } })
    page.setDefaultTimeout(12000)
    const errors: string[] = []
    page.on('pageerror', (error) => { errors.push(error.message) })
    const capture = async (name: string) => {
      const dir = process.env.HELM_LAYOUT_SHOTS
      if (dir) await page.screenshot({ path: join(dir, name + '.png'), animations: 'disabled' })
    }
    await page.addInitScript(({ cwd, file, session }) => {
      const active = 'doc:业务中台/' + file
      localStorage.setItem('aipm.simin.tabs.v1', JSON.stringify({ active, tabs: [active], hist: [], fwd: [] }))
      localStorage.setItem('aipm.simin.docSessions.v1', JSON.stringify({ [cwd + '\n' + file]: session }))
      localStorage.setItem('aipm.simin.preferences.v1', JSON.stringify({ remember: true, reduced: true }))
    }, { cwd: workspaceCwd, file, session })
    const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
    const tab = (name: string) => page.getByRole('tab', { name, exact: true })
    const chat = page.locator('[data-simin-chat-slot]')
    const workspace = page.locator('[data-doc-mode]')
    const composer = chat.locator('[contenteditable=true]').first()
    const noOverflow = async () => {
      await expect.poll(() => workspace.evaluate(el => [...el.querySelectorAll('table, th, td, dd, dl, [data-conversation-scroll], [data-simin-chat-host], article, aside, [role="tabpanel"]')]
        .filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.tagName))).toEqual([])
    }
    try {
      await page.goto(host.authenticatedUrl)
      await workspace.waitFor()
      for (const label of ['我知道了', '继续', '稍后配置']) {
        if (await button(label).isVisible()) await button(label).click()
      }
      await chat.getByText('查询类', { exact: true }).first().waitFor()
      await button('预览草稿').waitFor()
      expect(await workspace.getAttribute('data-doc-mode')).toBe('talk')
      expect(await chat.getByRole('table').count()).toBe(1)
      expect(await button('确认定稿').isVisible()).toBe(false)
      await noOverflow()
      await capture('talk')
      await composer.fill('保留未发送的补充')
      await button('先做办理类').click()
      await button('预览草稿').click()
      await button('采纳草稿').waitFor()
      const content = workspace.locator('article').first()
      expect(await content.innerText()).toContain('帮我请下周一的年假')
      expect(await content.innerText()).not.toContain('我还剩几天年假')
      await button('放弃预览').click()
      expect(await readFile(path, 'utf8')).toBe(empty)
      await button('分两期做').click()
      await button('预览草稿').click()
      await button('采纳草稿').waitFor()
      expect(await content.innerText()).toContain('第一期 · 查询类')
      expect(await content.innerText()).toContain('第二期 · 办理类')
      await button('放弃预览').click()
      await button('完整回复').click()
      await button('预览草稿').click()
      await button('采纳草稿').waitFor()
      expect(await workspace.getAttribute('data-doc-mode')).toBe('split')
      expect(await readFile(path, 'utf8')).toBe(empty)
      await expect.poll(() => chat.locator('dl').count()).toBe(2)
      await noOverflow()
      await capture('compare')
      await chat.getByRole('button', { name: '展开对比' }).click()
      const dialog = page.getByRole('dialog', { name: '完整对比' })
      await dialog.getByRole('table').waitFor()
      expect(await dialog.getByText('办理类').count()).toBe(1)
      await capture('expanded')
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      await tab('文档').click()
      expect(await chat.isVisible()).toBe(false)
      await capture('document')
      await tab('对照').click()
      expect(await composer.innerText()).toContain('保留未发送的补充')
      for (const width of [1440, 1120, 900, 735, 430]) {
        await page.setViewportSize({ width, height: 900 })
        await chat.getByText('办理类').first().waitFor()
        await noOverflow()
        if (width === 1120 || width === 430) await capture('split-' + String(width))
      }
      await page.setViewportSize({ width: 1440, height: 900 })
      await button('自己编辑').click()
      const source = page.getByRole('textbox', { name: '文档 Markdown' })
      await source.fill(reply + '\n\n补充验收标准。')
      await tab('讨论').click()
      await tab('对照').click()
      expect(await source.inputValue()).toContain('补充验收标准。')
      await button('完成编辑').click()
      expect(await readFile(path, 'utf8')).toBe(empty)
      await button('采纳草稿').click()
      const saved = '# 问题定义卡\n\n' + reply + '\n\n补充验收标准。'
      await expect.poll(() => readFile(path, 'utf8')).toBe(saved)
      await button('确认定稿').waitFor()
      await button('自己编辑').click()
      await source.fill(saved + '\n\n手工修改。')
      await tab('讨论').click()
      await tab('文档').click()
      expect(await readFile(path, 'utf8')).toBe(saved)
      await button('完成编辑').click()
      await expect.poll(() => readFile(path, 'utf8')).toBe(saved + '\n\n手工修改。')
      const list = [
        saved + '\n\n手工修改。',
        '',
        '| 任务 | 负责人 | 状态 | 优先级 | 迭代 | 编号 | 备注 |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        '| 查询余额 | 研发 | 待开始 | 高 | 一期 | ' + 'A'.repeat(128) + ' | 核对权限[^check] |',
        '| 请假申请 | 产品 | 待评审 | 中 | 二期 | B2 | 提交前确认 |',
        '',
        '[^check]: 跨部门时需单独验证。',
      ].join('\n')
      await button('自己编辑').click()
      await source.fill(list)
      await button('完成编辑').click()
      await expect.poll(() => readFile(path, 'utf8')).toBe(list)
      await content.getByText('跨部门时需单独验证。', { exact: false }).waitFor()
      await page.setViewportSize({ width: 430, height: 900 })
      await expect.poll(() => content.locator('dl').count()).toBe(4)
      await noOverflow()
      await page.setViewportSize({ width: 1440, height: 900 })
      await tab('讨论').click()
      await button('先做查询类').click()
      await button('预览草稿').click()
      await button('追加到文末').waitFor()
      expect(await readFile(path, 'utf8')).toBe(list)
      await button('追加到文末').click()
      await expect.poll(async () => (await readFile(path, 'utf8')).startsWith(list + '\n\n## 查询类')).toBe(true)
      expect(errors).toEqual([])
    } catch (error) {
      await capture('failure')
      throw error
    }
  } finally {
    await browser?.close()
    await host.close()
  }
})

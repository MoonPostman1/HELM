// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { DocumentReviewProvider, useDocumentReview, type DocumentReview } from '@deepseek-ai/dsh-client-ui-primitives'
import { zh as commonZh } from '@deepseek-ai/dsh-client-locale/src/locales/zh.ts'
import { RunningStatus } from '../src/client/chat/RunningStatus.tsx'
import { zh } from '../src/client/locale.ts'

const t = makeTranslate(zh, commonZh)

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(5_000) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function statusHarness(startTime?: number) {
  const view = render(<RunningStatus startTime={startTime} t={t} />)
  return {
    ...view,
    content: () => view.container.querySelector('[data-chat-running] > :last-child'),
    set: (nextStartTime?: number) => { view.rerender(<RunningStatus startTime={nextStartTime} t={t} />) },
  }
}

describe('RunningStatus', () => {
  function WithReview({ session = 's', start = 2000 }: { session?: string; start?: number }) {
    const review = useDocumentReview(session, start)
    return <RunningStatus startTime={start} review={review} t={t} />
  }

  it('pauses work during review, reminds after a minute and excludes the full wait on resume', () => {
    const open = vi.fn()
    const row = { sessionId: 's', start: 5000, file: '问题定义卡.md', open }
    const clock = (rows: DocumentReview[], session = 's', start = 2000) =>
      <DocumentReviewProvider value={rows}><WithReview session={session} start={start} /></DocumentReviewProvider>
    const view = render(clock([row]))
    expect(view.getByRole('status').textContent).toContain('等待你确认《问题定义卡.md》的修改')
    expect(view.container.textContent).not.toContain('深度求索中')
    expect(view.container.textContent).toContain('处理 3秒 · 等待确认 0秒')
    act(() => { vi.advanceTimersByTime(59_000) })
    expect(view.container.textContent).not.toContain('请接受或拒绝')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(view.getByRole('status').textContent).toContain('请接受或拒绝')
    act(() => { vi.setSystemTime(5_104_000); vi.advanceTimersByTime(1000) })
    expect(view.container.textContent).toContain('处理 3秒 · 等待确认 1小时25分0秒')
    expect(open).not.toHaveBeenCalled()
    view.getByRole('button', { name: '查看修订' }).click()
    expect(open).toHaveBeenCalledOnce()
    const done = { ...row, end: Date.now() }
    view.rerender(clock([done]))
    act(() => { vi.advanceTimersByTime(2000) })
    expect(view.container.textContent).toContain('深度求索中，用时 5秒')
    view.rerender(clock([row], 'other'))
    expect(view.container.textContent).not.toContain('等待你确认')
    view.rerender(clock([done, row], 's', done.end))
    expect(view.container.textContent).toContain('深度求索中，用时 2秒')
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('counts overlapping reviews once, including while another request is pending', () => {
    const a = { sessionId: 's', file: 'a.md', start: 3000, end: 5000 }
    const b = { sessionId: 's', file: 'b.md', start: 4000 }
    const view = render(<DocumentReviewProvider value={[b, a]}><WithReview /></DocumentReviewProvider>)
    expect(view.container.textContent).toContain('处理 1秒 · 等待确认 2秒')
    view.rerender(<DocumentReviewProvider value={[{ ...b, end: 5000 }, a]}><WithReview /></DocumentReviewProvider>)
    expect(view.container.textContent).toContain('深度求索中，用时 1秒')
  })

  it('waits for an open Turn start before allocating its clock', () => {
    const view = statusHarness()
    expect(view.content()?.textContent).toBe('深度求索中')
    expect(vi.getTimerCount()).toBe(0)
    view.set(1_000)
    expect(view.content()?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(view.content()?.querySelectorAll('[data-shimmer="true"]')).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(1)
    view.set()
    expect(view.content()?.textContent).toBe('深度求索中')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the indicator mounted while a continuous run moves to the next Turn', () => {
    const view = statusHarness(1_000)
    const content = view.content()
    const status = view.getByRole('status')
    const initialText = content?.textContent
    act(() => { vi.advanceTimersByTime(2_000) })
    expect(content?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(content?.textContent).not.toBe(initialText)
    view.set(7_000)
    expect(view.content()).toBe(content)
    expect(content?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(vi.getTimerCount()).toBe(1)
    const nextTurnText = content?.textContent
    act(() => { vi.advanceTimersByTime(2_000) })
    expect(content?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(content?.textContent).not.toBe(nextTurnText)
    expect(view.getByRole('status')).toBe(status)
    expect(status.textContent).toBe('深度求索中')
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the duration nonnegative when the start is ahead of the local clock', () => {
    const view = statusHarness(6_000)
    expect(view.content()?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(view.content()?.textContent).not.toContain('-')
    act(() => { vi.advanceTimersByTime(3_000) })
    expect(view.content()?.textContent).toMatch(/^深度求索中，用时 \d+秒 ···$/)
    expect(view.content()?.textContent).not.toContain('-')
  })

})

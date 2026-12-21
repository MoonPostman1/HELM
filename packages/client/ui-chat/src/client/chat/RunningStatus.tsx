/** Running Turn clock isolated from the transcript's render cycle. */
import { memo, useEffect, useState } from 'react'
import { TextShimmer, type useDocumentReview } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { formatRunDuration, LIVE_RUN_CLOCK_INTERVAL_MS } from './message-chrome.ts'
import { RunningWhaleTail } from './RunningWhaleTail.tsx'
import a11yCss from './accessibility.module.css'
import css from './ChatView.module.css'

interface RunningStatusProps {
  readonly startTime: number | undefined
  readonly review?: ReturnType<typeof useDocumentReview>
  readonly t: ChatViewSlotProps['t']
}

const REVIEW_REMINDER_MS = 60_000

/**
 * Keep the live processing clock separate from document confirmation time.
 * Announce a pending request and one reminder without announcing clock ticks.
 * @param props - Current Turn start time and localized copy.
 * @returns the blue running indicator; mount only while the Session is running.
 */
export const RunningStatus = memo(function RunningStatus({ startTime, review, t }: RunningStatusProps) {
  const [now, setNow] = useState(Date.now)
  const pending = review?.pending
  const clockStart = pending?.start ?? startTime
  useEffect(() => {
    if (clockStart === undefined) return
    setNow(Date.now())
    const timer = setInterval(() => { setNow(Date.now()) }, LIVE_RUN_CLOCK_INTERVAL_MS)
    return () => { clearInterval(timer) }
  }, [clockStart])
  const format = (ms: number) => formatRunDuration(ms, t).map(part => part.text).join('')
  const waited = review?.waited ?? 0
  if (pending) {
    const elapsed = Math.max(0, now - pending.start)
    const wait = format(waited + elapsed)
    return <div className={css.running} data-chat-running data-review-wait="">
      <span className={css.runningDivider} aria-hidden="true" />
      <div className={css.reviewNotice} role="status">
        {t('chat.reviewWaiting', { file: pending.file })}
        {elapsed >= REVIEW_REMINDER_MS && <div>{t('chat.reviewReminder')}</div>}
      </div>
      <div className={css.reviewActions}>
        <span>{startTime === undefined ? t('chat.waitOnly', { wait })
          : t('chat.reviewTime', { work: format(pending.start - startTime - waited), wait })}</span>
        {pending.open && <button type="button" onClick={pending.open}>{t('chat.reviewOpen')}</button>}
      </div>
    </div>
  }
  const label = startTime === undefined ? t('chat.deepDiving') : t('chat.deepDivingFor', {
    duration: format(Math.max(1000, now - startTime - waited)),
  })
  return (
    <div className={css.running} data-chat-running>
      <span className={a11yCss.visuallyHidden} role="status" aria-live="polite" aria-atomic="true">{t('chat.deepDiving')}</span>
      <span className={css.runningDivider} aria-hidden="true" />
      <span className={css.runningContent}>
        <RunningWhaleTail />
        <TextShimmer active className={css.runningText}>{label}</TextShimmer>
      </span>
    </div>
  )
})

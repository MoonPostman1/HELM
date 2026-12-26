/** Local source input for product teardown. Only the reviewed summary can become a draft. */
import { useEffect, useRef, useState } from 'react'
import { scanSource, sourceDraft } from '../source-review.ts'
import { useShell } from '../shell-api.ts'
import { DraftActions } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

/**
 * @param props - optional project selected on the method map.
 * @returns a static review with an explicit handoff to the existing conversation flow.
 */
export function SourceReview({ project }: { project: string }) {
  const { t, snapshot } = useShell()
  const input = useRef<HTMLInputElement>(null)
  const scanner = useRef<AbortController | null>(null)
  const [scanning, setScanning] = useState(false)
  const [index, setIndex] = useState<Awaited<ReturnType<typeof scanSource>>>()
  useEffect(() => {
    input.current?.setAttribute('webkitdirectory', '')
    return () => scanner.current?.abort()
  }, [])
  function reset() {
    scanner.current?.abort()
    setScanning(false)
    setIndex(undefined)
  }
  async function inspect(files: File[]) {
    reset()
    const controller = new AbortController()
    scanner.current = controller
    setScanning(true)
    try {
      const result = await scanSource(files, controller.signal)
      if (!controller.signal.aborted) setIndex(result)
    } catch { if (!controller.signal.aborted) setIndex(undefined) }
    finally { if (!controller.signal.aborted) setScanning(false) }
  }
  const value = index ? sourceDraft(index, t) : ''
  return <details className={ui.box}>
    <summary>{t('ship.source')}</summary>
    <div className={ui.stack}>
      <p className={ui.hint}>{t('ship.sourceHint')} {t('ship.caps')}</p>
      <div className={ui.row}>
        <input type="file" ref={input} hidden multiple aria-label={t('ship.select')} onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? [])
          e.currentTarget.value = ''
          if (files.length) void inspect(files)
        }} />
        <button type="button" className={css.btn} disabled={scanning} onClick={() => input.current?.click()}>{t(scanning ? 'ship.scan' : 'ship.select')}</button>
        {(scanning || index) && <button type="button" className={css.btnSm} onClick={reset}>{t(scanning ? 'ship.stop' : 'ship.reset')}</button>}
      </div>
      {index && <>
        <span className={ui.hint} role="status">{t('ship.count', { count: index.count, skip: index.skipped })}</span>
        {index.failed && <span className={ui.warning}>{t('ship.readFail')}</span>}
        {index.count === 0 ? <span>{t('ship.noFiles')}</span> : <>
          <pre className={ui.result}>{value}</pre>
          <DraftActions project={project} readOnly={snapshot.settings.readOnly} title={t('ship.sourceDraft')} value={value}
            prompt={'/aipm-product-teardown ' + t('ship.warning') + ' ' + t('ship.talk')} />
        </>}
      </>}
    </div>
  </details>
}

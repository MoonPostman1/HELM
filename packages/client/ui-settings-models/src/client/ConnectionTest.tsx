/** The Host uses a saved route. No secret or conversation data enters the probe payload. */
import { useState } from 'react'
import type { en } from './locales.ts'
import styles from './ModelsSection.module.css'

/** Show the model selector before sending a potentially metered probe. */
export function ConnectionTest({ provider, t }: { provider: string; t: (key: keyof typeof en) => string }) {
  const [models, setModels] = useState<string[]>()
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = async (target?: string): Promise<void> => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/aipm/model-test', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider, model: target }), signal: AbortSignal.timeout(30_000),
      })
      if (!response.ok) throw new Error()
      const data = await response.json() as { models?: string[]; status?: string; elapsed?: number }
      if (target === undefined) {
        if (!data.models?.length) { setMessage(t('probeEmpty')); return }
        setModels(data.models)
        setModel(data.models[0] ?? '')
      } else if (data.status === 'ok') setMessage(t('probeOk') + ' · ' + String(data.elapsed) + ' ms')
      else setMessage(t(data.status === 'auth' ? 'probeAuth' : data.status === 'quota' ? 'probeQuota' : data.status === 'timeout' ? 'probeTimeout' : 'probeError'))
    } catch { setMessage(t('probeError')) }
    finally { setBusy(false) }
  }
  return <div className={styles['probe']}>
    {models === undefined
      ? <button type="button" className={styles['secondaryButton']} disabled={busy} onClick={() => { void request() }}>{t('probe')}</button>
      : <>
        <select className={`${styles['input']} ${styles['selectInput']}`} aria-label={t('model')} value={model} disabled={busy} onChange={(event) => { setModel(event.target.value); setMessage('') }}>
          {models.map(id => <option key={id} value={id}>{id}</option>)}
        </select>
        <button type="button" className={styles['secondaryButton']} disabled={busy} onClick={() => { void request(model) }}>{t(busy ? 'probeWait' : 'probeGo')}</button>
        <button type="button" className={styles['secondaryButton']} disabled={busy} onClick={() => { setModels(undefined); setMessage('') }}>{t('cancel')}</button>
        <small>{t('probeHint')}</small>
      </>}
    {message && <span role="status">{message}</span>}
  </div>
}

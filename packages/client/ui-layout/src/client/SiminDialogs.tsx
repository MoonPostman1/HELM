/** Shell-owned modals: project creation, new document, rename, trash, purge, previews and decisions. */
import { useEffect, useState } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { siminRecord, siminRequest } from './simin-api.ts'
import type { SiminProject } from './simin-api.ts'
import type { SiminKey } from './simin-locales.ts'
import { useShell } from './shell-api.ts'
import type { SiminDialog } from './shell-api.ts'
import { cx } from './SiminIcons.tsx'
import { Reading } from './SiminWidgets.tsx'
import { docTab } from './tabs-state.ts'
import css from './SiminShell.module.css'

function titleKey(dialog: SiminDialog | null, previewing: boolean): SiminKey {
  switch (dialog?.kind) {
    case 'create': return 'create'
    case 'rename': return 'rename'
    case 'trash': return 'remove'
    case 'purge': return 'permanent'
    case 'newDoc': return previewing ? 'preview' : 'newDoc'
    case 'decide': return 'decide.title'
    default: return 'preview'
  }
}
function confirmKey(dialog: SiminDialog | null, previewing: boolean): SiminKey {
  switch (dialog?.kind) {
    case 'create': return 'create'
    case 'rename': return 'rename'
    case 'trash': return 'remove'
    case 'purge': return 'permanent'
    case 'newDoc': return previewing ? 'confirm' : 'preview'
    case 'decide': return 'decide.confirm'
    default: return 'confirm'
  }
}

/**
 * Render the active shell dialog.
 * @param props - dialog, its closer and the handler for a created project.
 * @returns the modal.
 */
export function SiminDialogs({ dialog, onClose, onCreated }: {
  dialog: SiminDialog | null
  onClose: () => void
  onCreated: (project: SiminProject, idea: string) => void
}) {
  const api = useShell()
  const { t } = api
  const [name, setName] = useState('')
  const [body, setBody] = useState('')
  const [choice, setChoice] = useState('')
  const [previewing, setPreviewing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    setName(dialog !== null && 'file' in dialog ? dialog.file : '')
    setBody(dialog?.kind === 'create' ? dialog.idea ?? '' : '')
    setChoice(dialog?.kind === 'decide' ? dialog.decision.options?.[0] ?? '' : '')
    setPreviewing(false); setBusy(false); setError('')
  }, [dialog])
  const close = (): void => { if (!busy) onClose() }
  const commit = async (): Promise<void> => {
    if (dialog === null || busy) return
    setBusy(true); setError('')
    try {
      switch (dialog.kind) {
        case 'create': {
          const data = await siminRequest('/aipm/projects', { name })
          if (typeof data !== 'object' || data === null || !('name' in data) || !('path' in data) || typeof data.name !== 'string' || typeof data.path !== 'string') throw new Error('invalidData')
          const records = { decisions: [], evidence: [], reqs: [], todos: [] }
          onCreated({ name: data.name, path: data.path, documents: [], files: [], docs: {}, records }, body.trim())
          break
        }
        case 'newDoc': {
          if (!previewing) {
            if (!name.trim() || !body.trim()) throw new Error('invalidName')
            if (!/\.(md|txt)$/iu.test(name)) setName(`${name.trim()}.md`)
            setPreviewing(true); setBusy(false)
            return
          }
          await siminRequest('/aipm/mutate', { op: 'save', project: dialog.project, file: name, markdown: body, version: null })
          api.notifyKey('saved')
          api.open(docTab(dialog.project, name))
          break
        }
        case 'rename':
          await siminRequest('/aipm/mutate', { op: 'rename', project: dialog.project, file: dialog.file, name, version: dialog.version })
          api.notifyKey('renamed')
          if (api.tabs.active === docTab(dialog.project, dialog.file)) api.replace(docTab(dialog.project, name))
          break
        case 'trash':
          await siminRequest('/aipm/mutate', { op: 'trash', project: dialog.project, file: dialog.file, version: dialog.version })
          api.notifyKey('removed')
          api.close(docTab(dialog.project, dialog.file))
          break
        case 'purge':
          await siminRequest('/aipm/mutate', { op: 'purge', id: dialog.deleted.id, version: dialog.deleted.version })
          api.notifyKey('purged')
          break
        case 'decide':
          if (!choice.trim()) throw new Error('invalidName')
          await siminRecord('update', dialog.project, 'decisions', { id: dialog.decision.id, status: 'decided', choice: choice.trim() })
          api.notifyKey('decide.saved')
          break
        case 'preview':
          break
      }
      onClose()
      await api.refresh()
    } catch (failure: unknown) { setError(api.errorText(failure)) }
    finally { setBusy(false) }
  }
  const footer = dialog?.kind === 'preview'
    ? <button type="button" className={css.btn} onClick={close}>{t('close')}</button>
    : <>
      <button type="button" className={css.btn} disabled={busy} onClick={close}>{t('cancel')}</button>
      <button type="button" className={css.btnPrimary} disabled={busy} onClick={() => { void commit() }}>{t(busy ? 'busy' : confirmKey(dialog, previewing))}</button>
    </>
  const submitOnEnter = (event: { key: string; nativeEvent: KeyboardEvent }): void => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) void commit() }
  return <Modal open={dialog !== null} onClose={close} title={t(titleKey(dialog, previewing))} closeLabel={t('close')} className={css.dialog ?? ''} footer={footer}>
    {dialog?.kind === 'create' && <>
      <label className={css.field}>{t('projectName')}<input data-modal-autofocus value={name} placeholder={t('namePlaceholder')} onChange={(event) => { setName(event.target.value) }} onKeyDown={submitOnEnter} /></label>
      <label className={css.field}>{t('idea')}<textarea value={body} placeholder={t('ideaPlaceholder')} onChange={(event) => { setBody(event.target.value) }} /></label>
      <p className={css.hint}>{t('createHint')}</p>
    </>}
    {dialog?.kind === 'rename' && <><p>{t('renameHint')}</p><label className={css.field}>{t('filename')}<input data-modal-autofocus value={name} onChange={(event) => { setName(event.target.value) }} onKeyDown={submitOnEnter} /></label></>}
    {dialog?.kind === 'trash' && <p>{dialog.file}<br />{t('removeHint')}</p>}
    {dialog?.kind === 'purge' && <p>{dialog.deleted.file}<br />{t('permanentHint')}</p>}
    {dialog?.kind === 'newDoc' && (!previewing
      ? <><label className={css.field}>{t('filename')}<input data-modal-autofocus value={name} onChange={(event) => { setName(event.target.value) }} /></label><label className={css.field}>{t('content')}<textarea className={css.editor} value={body} onChange={(event) => { setBody(event.target.value) }} /></label></>
      : <><h3>{name}</h3><Reading text={body} t={t} /><p className={css.hint}>{t('proposalHint')}</p></>)}
    {dialog?.kind === 'preview' && <><h3>{dialog.file}</h3><Reading text={dialog.markdown} t={t} /></>}
    {dialog?.kind === 'decide' && <>
      <h3>{dialog.decision.text}</h3>
      {(dialog.decision.options ?? []).length > 0 && <div className={css.options} role="radiogroup" aria-label={t('decide.choice')}>
        {(dialog.decision.options ?? []).map(option => <button key={option} type="button" role="radio" aria-checked={choice === option} className={cx(css.option, choice === option && css.optionOn)} onClick={() => { setChoice(option) }}>{option}</button>)}
      </div>}
      <label className={css.field}>{t('decide.choice')}<input data-modal-autofocus value={choice} placeholder={t('decide.choicePlaceholder')} onChange={(event) => { setChoice(event.target.value) }} onKeyDown={submitOnEnter} /></label>
      <p className={css.hint}>{t('decide.hint')}</p>
    </>}
    {error && <p className={css.formError} role="alert">{error}</p>}
  </Modal>
}

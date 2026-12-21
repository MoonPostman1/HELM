/**
 * Document tab: discussion, comparison and focused reading. Pending
 * proposals render inline as revisions with per-hunk 接受 / 拒绝; the toolbar
 * finalizes versions, browses retained versions and toggles the user's own
 * editing. HTML, image and PDF files keep the sandboxed preview beside the
 * same conversation without revisions or finalization.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { MarkdownLayoutProvider, Modal, SegmentedControl, type MarkdownLayout } from '@deepseek-ai/dsh-client-ui-primitives'
import { ChatSlot } from '../ChatHost.tsx'
import { ComposerControls } from '../ComposerControls.tsx'
import { siminDecidePayload, siminInlineDiff, siminMergeRevision, siminRevisionHunks, siminRevisionParts } from '../doc-revisions.ts'
import type { SiminHunkDecision, SiminHunkDecisions, SiminRevisionHunk, SiminRevisionPart } from '../doc-revisions.ts'
import { rememberDocSession, rememberedDocSession, takeDocDraft } from '../doc-sessions.ts'
import {
  siminDecide, siminDocument, siminFileKind, siminFinalize, siminRawUrl, siminSaveDocument, siminVersion, siminVersions,
} from '../simin-api.ts'
import type { SiminDocVersion, SiminDocument, SiminProject, SiminProposal } from '../simin-api.ts'
import { openProposalsFor, plainName, sessionRow, shortDate } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import type { SiminShellApi } from '../shell-api.ts'
import { Icon, Orb, cx } from '../SiminIcons.tsx'
import type { SiminIconName } from '../SiminIcons.tsx'
import type { SiminKey } from '../simin-locales.ts'
import { PopoverMenu, Reading, Tag } from '../SiminWidgets.tsx'
import { fileIcon } from '../tab-info.ts'
import { docTab } from '../tabs-state.ts'
import shell from '../SiminShell.module.css'
import css from './DocView.module.css'

const FLASH_MS = 1600
type Mode = 'talk' | 'split' | 'focus'
type Side = 'chat' | 'review' | 'off'
/** Blank-conversation suggestions: chip label, the draft it puts in the composer, and its icon. */
const DOC_SUGGESTIONS = [
  ['doc.suggestReview', 'doc.suggestReviewDraft', 'shield'],
  ['doc.suggestStructure', 'doc.suggestStructureDraft', 'list'],
  ['doc.suggestConcise', 'doc.suggestConciseDraft', 'spark'],
] as const satisfies readonly (readonly [SiminKey, SiminKey, SiminIconName])[]

/**
 * Whether a file is a PRD, which gets the 评审 tab and a finalization confirmation.
 * @param file - file name.
 * @returns whether the name contains PRD.
 */
export function isPrdFile(file: string): boolean { return /PRD/iu.test(file) }

interface DocChat {
  sessionId: string | undefined
  loading: boolean
  error: boolean
  retry: () => void
  /** Put text into the conversation's input; `replace` overwrites unsent text. */
  prefill: (text: string, replace: boolean) => void
}

// Opens the document's remembered conversation, or a new topic conversation with the opening draft.
function useDocChat(api: SiminShellApi, project: SiminProject, file: string, opening: string): DocChat {
  const [sessionId, setSessionId] = useState<string | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const path = project.path
  const listed = api.sessions.phase === 'ready'
  const apiRef = useRef(api)
  apiRef.current = api
  // `newSession` may reuse the project's blank Session, whose unsent draft belongs to another document or tab; the new draft replaces it.
  const start = useCallback((draft: string): void => {
    apiRef.current.showSession({ path, newSession: true, draft, replaceDraft: true }, (id) => {
      rememberDocSession(path, file, id)
      setSessionId(id)
    })
  }, [path, file])
  useEffect(() => {
    if (!listed) return
    const current = apiRef.current
    const pending = takeDocDraft(path, file)
    if (pending !== undefined) { start(pending); return }
    const remembered = rememberedDocSession(path, file)
    const row = remembered === undefined ? undefined : sessionRow(current.sessions, remembered)
    // A blank remembered Session may since have been reused elsewhere; reopen it only while it is still shown here.
    if (remembered !== undefined && row !== undefined && row.cwd === path && (!row.blank || current.shown === remembered)) {
      setSessionId(remembered)
      if (current.shown !== remembered) current.showSession({ path, sessionId: remembered })
      return
    }
    start(opening)
    // One request per mount, list readiness and retry; the opening draft is read at that moment.
  }, [listed, path, file, attempt, start])
  const prefill = (text: string, replace: boolean): void => {
    if (sessionId === undefined) { start(text); return }
    api.showSession({ path, sessionId, draft: text, ...replace ? { replaceDraft: true } : {} })
  }
  return {
    sessionId,
    loading: sessionId === undefined || api.shown !== sessionId,
    error: api.chatStatus === 'error',
    retry: () => { api.retryChat(); setAttempt(value => value + 1) },
    prefill,
  }
}

// Reads a document and its content token, again whenever the file changes on disk.
interface DocumentState { document: SiminDocument | null; failed: boolean; reload: () => void }
function useDocument(project: string, file: string, modifiedAt: number, enabled: boolean): DocumentState {
  const [document, setDocument] = useState<SiminDocument | null>(null)
  const [failed, setFailed] = useState(false)
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    if (!enabled) { setDocument(null); return }
    const controller = new AbortController()
    siminDocument(project, file, controller.signal)
      .then((next) => { if (!controller.signal.aborted) { setDocument(next); setFailed(false) } })
      .catch((error: unknown) => { if (!controller.signal.aborted) { void error /* shown as the read failure notice */; setFailed(true) } })
    return () => { controller.abort() }
  }, [project, file, modifiedAt, enabled, nonce])
  return { document, failed, reload: () => { setNonce(value => value + 1) } }
}

function lineClass(text: string): string | undefined {
  if (/^#\s/u.test(text)) return css.lineH1
  if (/^##\s/u.test(text)) return css.lineH2
  if (/^#{3,6}\s/u.test(text)) return css.lineH3
  if (/^\s*([-*+]|\d+[.)])\s/u.test(text)) return css.lineList
  if (/^>/u.test(text)) return css.lineQuote
  if (/^\s*(```|~~~)/u.test(text)) return css.lineFence
  return undefined
}
function Lines({ lines }: { lines: readonly string[] }) {
  return <>{lines.map((line, index) => <div key={index} className={cx(css.line, lineClass(line))}>{line.replace(/^#{1,6}\s+/u, '') || ' '}</div>)}</>
}

function HunkView({ hunk, decision, isNew, flash, busy, onDecide }: {
  hunk: SiminRevisionHunk
  decision: SiminHunkDecision | undefined
  isNew: boolean
  flash: boolean
  busy: boolean
  onDecide: (decision: SiminHunkDecision | undefined) => void
}) {
  const { t } = useShell()
  const removed = hunk.removed.join('\n')
  const added = hunk.added.join('\n')
  const edited = hunk.removed.length > 0 && hunk.added.length > 0
  const inline = useMemo(() => edited ? siminInlineDiff(removed, added) : null, [edited, removed, added])
  if (decision !== undefined) {
    return <div className={cx(css.chg, css.chgDecided)} data-hunk={hunk.id}>
      <Lines lines={decision === 'accept' ? hunk.added : hunk.removed} />
      <span className={css.cBar}>
        <span className={css.who}>{t(decision === 'accept' ? 'doc.hunkAccepted' : 'doc.hunkRejected')}</span>
        <button type="button" className={css.cNo} disabled={busy} onClick={() => { onDecide(undefined) }}>{t('doc.undo')}</button>
      </span>
    </div>
  }
  return <div className={cx(css.chg, flash && css.flash)} data-hunk={hunk.id}>
    {inline !== null
      ? <div className={css.inlineDiff}>{inline.map((span, index) => span.kind === 'same' ? <span key={index}>{span.text}</span>
        : <span key={index} className={span.kind === 'del' ? css.cDelInline : css.cInsInline}>{span.text}</span>)}</div>
      : <>
        {hunk.removed.length > 0 && <div className={css.cDel}><Lines lines={hunk.removed} /></div>}
        {hunk.added.length > 0 && <div className={css.cIns}><Lines lines={hunk.added} /></div>}
      </>}
    <span className={css.cBar}>
      <span className={css.who}><Orb size="xs" />{t(isNew ? 'doc.newFile' : 'doc.revisionBy')}</span>
      <button type="button" className={css.cOk} disabled={busy} onClick={() => { onDecide('accept') }}><Icon name="check" size={11} />{t('doc.accept')}</button>
      <button type="button" className={css.cNo} disabled={busy} onClick={() => { onDecide('reject') }}><Icon name="x" size={11} />{t('doc.reject')}</button>
    </span>
  </div>
}

function RevisionBody({ parts, decisions, isNew, flashId, busy, onDecide }: {
  parts: readonly SiminRevisionPart[]
  decisions: SiminHunkDecisions
  isNew: boolean
  flashId: number | null
  busy: boolean
  onDecide: (id: number, decision: SiminHunkDecision | undefined) => void
}) {
  return <div className={css.revision}>{parts.map((part, index) => part.kind === 'same'
    ? <Lines key={`s${index}`} lines={part.lines} />
    : <HunkView key={`c${part.id}`} hunk={part} decision={decisions[part.id]} isNew={isNew} flash={flashId === part.id} busy={busy} onDecide={(decision) => { onDecide(part.id, decision) }} />)}</div>
}

// Only a single document title and a placeholder can count as an empty template.
// An unknown template, fenced example or other user text always counts as content.
function emptyBody(text: string, file: string): boolean {
  if (!/\.md$/iu.test(file)) return !text.trim()
  const body = text.trim().replace(/^#[ \t]+[^\r\n]*(?:\r?\n|$)/u, '').trim()
  return !body || /^(?:>\s*)?(?:待补充|待填写|待完善|TBD|To be completed)[。.…]*$/iu.test(body)
}

interface Draft {
  base: SiminDocument | null
  text: string
  editing: boolean
}

function draftText(base: SiminDocument | null, file: string, reply: string): string {
  if (base && !emptyBody(base.markdown, file)) return base.markdown + '\n\n' + reply
  if (!/\.md$/iu.test(file)) return reply
  const heading = base?.markdown.trim().match(/^#[ \t]+[^\r\n]+/u)?.[0]
  if (reply.startsWith('# ') && (!heading || reply.split('\n', 1)[0]?.trim() === heading)) return reply
  return (heading ?? '# ' + plainName(file)) + '\n\n' + reply
}

function DocumentPane({ project, file, proposals, exists, chat }: {
  project: SiminProject
  file: string
  proposals: readonly SiminProposal[]
  exists: boolean
  chat: DocChat
}) {
  const api = useShell()
  const { t } = api
  const entry = project.files.find(item => item.name === file)
  const meta = project.docs[file]
  const { document, failed, reload } = useDocument(project.name, file, entry?.modifiedAt ?? 0, exists)
  const active = proposals[0]
  const older = proposals.slice(1)
  const parts = useMemo(() => active === undefined ? [] : siminRevisionParts(active.before, active.after), [active])
  const hunks = useMemo(() => siminRevisionHunks(parts), [parts])
  const [decisions, setDecisions] = useState<SiminHunkDecisions>({})
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [flashId, setFlashId] = useState<number | null>(null)
  const [justFinal, setJustFinal] = useState<string | null>(null)
  const [confirmPrd, setConfirmPrd] = useState(false)
  const [versions, setVersions] = useState<SiminDocVersion[]>([])
  const [viewing, setViewing] = useState<{ ver: string; markdown: string } | null>(null)
  const [editing, setEditing] = useState<{ base: SiminDocument; text: string } | null>(null)
  const scroller = useRef<HTMLDivElement | null>(null)
  const isNew = active?.before === null
  const stale = active !== undefined && (active.before === null ? exists : document !== null && active.version !== document.version)
  const revising = active !== undefined
  const activeId = active?.id
  const writeFailed = active?.status === 'failed'
  const [requested, setMode] = useState<Mode | null>(null)
  const [preview, setPreview] = useState<Draft | null>(null)
  // A local draft is never part of a proposed write. A rejection resumes it,
  // while an accepted write leaves the old text available only for copying.
  const [retained, setRetained] = useState<string | null>(null)
  const localText = preview?.text ?? (editing && editing.text !== editing.base.markdown ? editing.text : null)
  const heldText = revising ? localText ?? retained : retained
  const showPreview = preview !== null && !revising
  const [formatted, setFormatted] = useState(false)
  const empty = !exists || (document !== null && emptyBody(document.markdown, file))
  const pendingLoad = exists && document === null && !failed
  const mode = requested ?? (!revising && (empty || (pendingLoad && !entry?.preview)) ? 'talk' : 'split')
  const readOnly = api.snapshot.settings.readOnly
  const append = preview?.base != null && !emptyBody(preview.base.markdown, file)
  const changed = preview !== null && (preview.base === null ? exists : preview.base.version !== document?.version)
  const previewReply = (text: string, edit = false): void => {
    if (revising || editing || preview || viewing || busy || (exists && !document)) {
      api.notify(t('doc.previewBlocked'))
      setMode('split')
      return
    }
    setPreview({ base: document, text, editing: edit })
    setMode('split')
    if (scroller.current) scroller.current.scrollTop = 0
  }
  const adopt = async (): Promise<void> => {
    if (!preview || busy || changed || readOnly || revising || !preview.text.trim()) return
    setBusy(true)
    try {
      await siminSaveDocument(project.name, file, draftText(preview.base, file, preview.text), preview.base?.version ?? null)
      setPreview(null)
      setJustFinal(null)
      api.notify(t('doc.previewSaved'))
    } catch (error: unknown) { api.notify(api.errorText(error)) }
    finally { setBusy(false); reload(); await api.refresh() }
  }

  // Reopen the same changes for review if a live tool failed after approval.
  useEffect(() => {
    setDecisions({})
    setFormatted(false)
    setConflict(false)
    if (activeId === undefined) return
    setMode(current => current === 'talk' ? 'split' : current)
    setViewing(null)
    setConfirmPrd(false)
    const first = hunks[0]
    if (first === undefined) return
    setFlashId(first.id)
    const timer = window.setTimeout(() => { setFlashId(null) }, FLASH_MS)
    const frame = window.requestAnimationFrame(() => {
      const element = scroller.current?.querySelector(`[data-hunk="${first.id}"]`)
      if (element instanceof HTMLElement && typeof element.scrollIntoView === 'function') element.scrollIntoView({ block: 'center', behavior: api.prefs.reduced ? 'auto' : 'smooth' })
    })
    return () => { window.clearTimeout(timer); window.cancelAnimationFrame(frame) }
    // Keyed by the proposal; hunks and the motion preference are read when it changes.
  }, [activeId, writeFailed])

  const metaVer = meta?.ver ?? null
  useEffect(() => {
    if (metaVer === null) { setVersions([]); return }
    const controller = new AbortController()
    siminVersions(project.name, file, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setVersions(rows) })
      .catch((error: unknown) => { void error /* the menu lists nothing until versions can be read */ })
    return () => { controller.abort() }
  }, [project.name, file, metaVer])

  const submit = async (payload: { id: string; allow: boolean; merged?: string }, accepted: number): Promise<void> => {
    setBusy(true)
    try {
      await siminDecide(payload)
      if (payload.allow) {
        if (localText !== null) setRetained(localText)
        setPreview(null)
        setEditing(null)
      }
      api.notify(!payload.allow ? t('doc.rejectedToast')
        : payload.merged !== undefined ? t('doc.partialToast', { count: accepted })
          : active?.status === 'pending' ? t('doc.approvedToast') : t('doc.acceptedToast', { count: accepted }))
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'conflict') setConflict(true)
      else api.notify(api.errorText(error))
    } finally {
      setBusy(false)
      reload()
      await api.refresh()
    }
  }
  const settle = (next: SiminHunkDecisions): void => {
    setDecisions(next)
    if (active === undefined || busy || !hunks.every(hunk => next[hunk.id] !== undefined)) return
    void submit(siminDecidePayload(active.id, parts, next), hunks.filter(hunk => next[hunk.id] === 'accept').length)
  }
  const decideHunk = (id: number, decision: SiminHunkDecision | undefined): void => {
    const next: Record<number, SiminHunkDecision> = Object.fromEntries(Object.entries(decisions).filter(([key]) => Number(key) !== id))
    if (decision !== undefined) next[id] = decision
    settle(next)
  }
  const decideAll = (decision: SiminHunkDecision): void => {
    if (active === undefined || busy) return
    if (hunks.length === 0) { void submit({ id: active.id, allow: decision === 'accept' }, 0); return }
    const next: Record<number, SiminHunkDecision> = { ...decisions }
    for (const hunk of hunks) next[hunk.id] ??= decision
    settle(next)
  }
  const rejectOlder = async (): Promise<void> => {
    setBusy(true)
    try { for (const item of older) await siminDecide({ id: item.id, allow: false }) }
    catch (error: unknown) { api.notify(api.errorText(error)) }
    finally { setBusy(false); await api.refresh() }
  }

  // Own editing saves on toggle, ⌘S and when the tab unmounts.
  const editingRef = useRef(editing)
  editingRef.current = editing
  const saveEdit = useCallback(async (state: { base: SiminDocument; text: string }, quiet: boolean): Promise<boolean> => {
    if (state.text === state.base.markdown) return true
    try {
      await siminSaveDocument(project.name, file, state.text, state.base.version)
      if (!quiet) api.notify(t('doc.editSaved'))
      return true
    } catch (error: unknown) { api.notify(api.errorText(error)); return false }
  }, [project.name, file, api, t])
  const saveRef = useRef(saveEdit)
  saveRef.current = saveEdit
  useEffect(() => () => {
    const state = editingRef.current
    if (state !== null) void saveRef.current(state, false).then(async () => { await api.refresh() })
    // Unmount only: the latest edit is read through refs.
  }, [])
  const finishEdit = async (): Promise<void> => {
    if (editing === null) return
    const state = editing
    if (await saveEdit(state, false)) { setEditing(null); reload(); await api.refresh() }
  }
  const toggleEdit = (): void => {
    if (revising) { api.notify(t('doc.editBlocked')); return }
    if (editing !== null) { void finishEdit(); return }
    if (document === null) return
    setViewing(null)
    setEditing({ base: document, text: document.markdown })
    api.notify(t('doc.editHint'))
  }
  const editorKey = (event: ReactKeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      if (editing === null) return
      const state = editing
      void saveEdit(state, false).then(async (saved) => {
        if (!saved) return
        const fresh = await siminDocument(project.name, file)
        setEditing(current => current === null ? null : { base: fresh, text: current.text })
        await api.refresh()
      }).catch((error: unknown) => { api.notify(api.errorText(error)) })
    }
  }

  const pendingCount = hunks.filter(hunk => decisions[hunk.id] === undefined).length
  const finalizable = exists && document !== null && !emptyBody(editing?.text ?? document.markdown, file)
    && !(meta?.final === true && !meta.dirty)
  const finalize = async (confirmed: boolean): Promise<void> => {
    if (revising) { api.notify(t('doc.finalizePending', { count: Math.max(1, pendingCount) })); return }
    if (!confirmed && isPrdFile(file) && meta?.final !== true) { setConfirmPrd(true); return }
    setConfirmPrd(false)
    setBusy(true)
    try {
      if (editing !== null && !await saveEdit(editing, true)) return
      setEditing(null)
      const current = await siminDocument(project.name, file)
      const ver = await siminFinalize(project.name, file, current.version)
      setJustFinal(ver)
      api.notify(t('doc.finalized', { ver }))
      if (api.snapshot.settings.memorySuggest) {
        chat.prefill(t('doc.memoryPrompt', { doc: plainName(file), ver }), false)
        setMode('split')
      }
    } catch (error: unknown) { api.notify(api.errorText(error)) }
    finally { setBusy(false); reload(); await api.refresh() }
  }
  const openVersion = (ver: string): void => {
    if (editing || busy || revising) { api.notify(t('doc.previewBlocked')); return }
    siminVersion(project.name, file, ver)
      .then((markdown) => { setEditing(null); setViewing({ ver, markdown }) })
      .catch((error: unknown) => { api.notify(api.errorText(error)) })
  }

  const final = meta?.final === true && !meta.dirty
  const statusTag = meta?.dirty === true ? <Tag tone="warn">{t('folder.dirtyTag', { ver: meta.ver ?? '' })}</Tag>
    : final ? <Tag tone="good">{t('folder.finalTag', { ver: meta.ver ?? '' })}</Tag>
      : <Tag>{t('folder.draftTag')}</Tag>
  const banner = (() => {
    if (revising) {
      return <div className={css.banner} role="status">
        <Orb size="xs" />
        <span className={css.bannerText}>{t('doc.bannerLead')} <b>{pendingCount}</b> {t('doc.bannerTail')}{active.status !== 'pending' && <><br /><span className={shell.faint}>{t(active.status === 'interrupted' ? 'interrupted' : 'failedProposal')}</span></>}</span>
        <div className={css.reviewActions}>
          <button type="button" className={shell.btnSm} onClick={() => { setFormatted(!formatted) }}>{t(formatted ? 'doc.changes' : 'doc.showDraft')}</button>
          <button type="button" className={shell.btnGhost} disabled={busy} onClick={() => { decideAll('reject') }}>{t('doc.rejectAll')}</button>
          <button type="button" className={shell.btnPrimarySm} disabled={busy || stale} onClick={() => { decideAll('accept') }}>{t('doc.acceptAll')}</button>
        </div>
      </div>
    }
    if (justFinal !== null && !meta?.dirty) return <div className={cx(css.banner, css.bannerFinal)} role="status"><Icon name="spark" size={15} /><span className={css.bannerText}>{t('doc.bannerFinal', { ver: justFinal })}</span></div>
    if (meta?.dirty === true) return <div className={cx(css.banner, css.bannerOk)} role="status"><Icon name="check" size={15} /><span className={css.bannerText}>{t('doc.bannerDirty')}</span></div>
    return null
  })()

  const body = (() => {
    if (revising) {
      return <article className={shell.reader}>
        {(conflict || stale) && <p className={css.warn} role="alert">{t(conflict ? 'doc.conflict' : 'doc.stale')}</p>}
        {older.length > 0 && <p className={css.older}><span>{t('doc.older', { count: older.length })}</span><button type="button" className={shell.btnGhost} disabled={busy} onClick={() => { void rejectOlder() }}>{t('doc.rejectOthers')}</button></p>}
        {formatted ? <Reading text={siminMergeRevision(parts, Object.fromEntries(hunks.map(hunk => [hunk.id, decisions[hunk.id] ?? 'accept'])))} t={t} />
          : <RevisionBody parts={parts} decisions={decisions} isNew={isNew} flashId={flashId} busy={busy || stale} onDecide={decideHunk} />}
      </article>
    }
    if (viewing !== null) return <><div className={cx(css.banner, css.bannerFinal)}><Icon name="clock" size={15} /><span className={css.bannerText}>{t('doc.versionView', { ver: viewing.ver })}</span><button type="button" className={shell.btnSm} onClick={() => { setViewing(null) }}>{t('doc.backToCurrent')}</button></div><article className={shell.reader}><Reading text={viewing.markdown} t={t} /></article></>
    if (editing !== null) return <article className={cx(shell.reader, css.editing)}><textarea className={css.editor} aria-label={t('doc.editLabel')} value={editing.text} spellCheck={false} autoFocus onChange={(event) => { const text = event.target.value; setEditing(current => current === null ? null : { ...current, text }) }} onKeyDown={editorKey} /></article>
    if (empty && !failed) return <div className={css.begin}>
      <Icon name="doc" size={24} /><h2>{plainName(file)}</h2>
      <p>{t('doc.newTitle')}</p>
      <div className={css.dsuggest}>
        <button type="button" className={shell.btn} onClick={() => { setMode('talk') }}><Icon name="chat" size={14} />{t('doc.startTalk')}</button>
        {!readOnly && <button type="button" className={shell.btnPrimary} onClick={() => { if (exists) toggleEdit(); else previewReply('', true) }}><Icon name="edit" size={14} />{t('doc.write')}</button>}
      </div>
    </div>
    return <article className={shell.reader}>
      {failed && <p className={shell.notice}>{t('fileError')}</p>}
      {document === null && !failed ? <div className={shell.chatLoading} aria-label={t('doc.loading')}><span className={shell.spinner} /></div> : <Reading text={document?.markdown ?? ''} t={t} />}
    </article>
  })()

  return <Workspace project={project} file={file} mode={mode} setMode={setMode} chat={chat}
    empty={empty} pending={revising} preview={showPreview} suggest={exists}
    onPreview={!preview && !editing && !viewing && !revising && !busy && !pendingLoad && !failed ? previewReply : undefined}>
    {showPreview ? <div className={css.docMain}>
      <div className={cx(shell.docBar, css.docBar)}>
        <Tag>{t('doc.previewTitle')}</Tag>
        <span className={shell.spacer} />
        <button type="button" className={shell.iconButton} aria-label={t('copy')} title={t('copy')} onClick={() => { api.copy(preview.text) }}><Icon name="copy" size={14} /></button>
        <button type="button" className={shell.btnGhost} disabled={busy} onClick={() => { setPreview(null); if (empty) setMode('talk') }}>{t('doc.dismissPreview')}</button>
        <button type="button" className={shell.btnSm} disabled={busy} onClick={() => { setPreview({ ...preview, editing: !preview.editing }) }}>
          <Icon name={preview.editing ? 'check' : 'edit'} size={14} />{t(preview.editing ? 'doc.editDone' : 'doc.edit')}
        </button>
        <button type="button" className={shell.btnPrimarySm} disabled={busy || readOnly || changed || !preview.text.trim()} onClick={() => { void adopt() }}>
          <Icon name="check" size={13} />{t(append ? 'doc.append' : 'doc.adopt')}
        </button>
      </div>
      <div className={shell.docScroll}>
        <article className={shell.reader}>
          <div className={css.previewHint}>{t(append ? 'doc.appendHint' : 'doc.previewHint')}</div>
          {(readOnly || changed) && <p className={css.warn} role="alert">{t(readOnly ? 'readOnly' : 'doc.previewConflict')}</p>}
          {preview.editing
            ? <textarea className={css.editor} aria-label={t('doc.editLabel')} spellCheck={false} autoFocus value={preview.text} disabled={busy}
              onChange={(event) => { setPreview({ ...preview, text: event.target.value }) }} />
            : <Reading text={append ? preview.text : draftText(preview.base, file, preview.text)} t={t} />}
        </article>
      </div>
    </div> : <div className={css.docMain}>
      <div className={cx(shell.docBar, css.docBar)}>
        {statusTag}
        {final && <span className={shell.ref} title={t('side.final')}><Icon name="spark" size={11} />{t('folder.defaultRef')}</span>}
        <span className={shell.spacer} />
        {versions.length > 0 && <PopoverMenu label={t('doc.versions')} align="end" triggerClassName={cx(shell.iconButton, shell.iconButtonSm)} trigger={<Icon name="clock" size={14} />}
          items={versions.map(row => ({ key: row.ver, icon: 'doc' as const, label: t('doc.versionItem', { ver: row.ver, date: shortDate(row.finalizedAt) }), checked: viewing?.ver === row.ver, onSelect: () => { openVersion(row.ver) } }))} />}
        {exists && <button type="button" className={shell.btnSm} aria-pressed={!revising && editing !== null} title={t(revising ? 'doc.finalizeBlocked' : editing !== null ? 'doc.editDone' : 'doc.edit')} disabled={document === null || busy || !!viewing} onClick={toggleEdit}><Icon name={!revising && editing !== null ? 'check' : 'edit'} size={14} />{t(!revising && editing !== null ? 'doc.editDone' : 'doc.edit')}</button>}
        {exists && <button type="button" className={cx(shell.iconButton, shell.iconButtonSm)} aria-label={t('copy')} title={t('copy')} onClick={() => { api.copy(viewing?.markdown ?? editing?.text ?? document?.markdown ?? '') }}><Icon name="copy" size={14} /></button>}
        {finalizable && !viewing && <button type="button" className={cx(revising ? shell.btnSm : shell.btnPrimarySm, meta?.dirty === true && !revising && css.nudge)} disabled={busy || revising} title={revising ? t('doc.finalizeBlocked') : undefined} onClick={() => { void finalize(false) }}><Icon name="check" size={12} />{t('doc.finalize')}</button>}
        {mode === 'focus' && <button type="button" className={shell.btnSm} onClick={() => { setMode('split') }}><Icon name="chat" size={12} />{t('doc.chat')}</button>}
      </div>
      {revising && banner}
      <div ref={scroller} className={shell.docScroll}>
        {!revising && banner}
        {heldText && <details className={css.heldDraft}>
          <summary>{t('doc.heldDraft')}</summary>
          <button type="button" className={shell.btnSm} onClick={() => { api.copy(heldText) }}>{t('doc.copyHeld')}</button>
          <pre>{heldText}</pre>
        </details>}
        {body}
      </div>
      <Modal open={confirmPrd} onClose={() => { setConfirmPrd(false) }} title={t('doc.prdConfirmTitle')} closeLabel={t('close')} className={shell.dialog ?? ''} footer={<>
        <button type="button" className={shell.btn} onClick={() => { setConfirmPrd(false) }}>{t('doc.prdConfirmCancel')}</button>
        <button type="button" className={shell.btnPrimary} onClick={() => { void finalize(true) }}><Icon name="check" size={13} />{t('doc.finalize')}</button>
      </>}>
        <p>{t('doc.prdConfirm')}</p>
      </Modal>
    </div>}
  </Workspace>
}

function RawPane({ project, file, chat }: { project: SiminProject; file: string; chat: DocChat }) {
  const { t } = useShell()
  const [mode, setMode] = useState<Mode>('split')
  const kind = project.files.find(item => item.name === file)?.kind ?? siminFileKind(file)
  const raw = siminRawUrl(project.name, file)
  return <Workspace project={project} file={file} mode={mode} setMode={setMode} chat={chat} raw>
    <div className={css.docMain}>
      <div className={cx(shell.docBar, css.docBar)}>
        <Icon name={fileIcon(kind)} size={15} /><Tag>{t(`kind.${kind}`)}</Tag>
        <span className={shell.spacer} />
        {mode === 'focus' && <button type="button" className={shell.btnSm} onClick={() => { setMode('split') }}><Icon name="chat" size={12} />{t('doc.chat')}</button>}
      </div>
      <div className={shell.docScroll}>
        {kind === 'html' && <iframe className={shell.rawFrame} src={raw} sandbox="" title={file} />}
        {kind === 'image' && <div className={shell.rawImage}><img src={raw} alt={file} /></div>}
        {kind === 'pdf' && <iframe className={shell.rawFrame} src={raw} title={file} />}
      </div>
    </div>
  </Workspace>
}

function SidePanel({ project, file, side, setSide, chat, suggest, empty, layout }: {
  project: SiminProject
  file: string
  side: Exclude<Side, 'off'>
  setSide: (side: Side) => void
  chat: DocChat
  /** Whether the blank conversation offers edit suggestions; only an existing Markdown or text document takes revisions. */
  suggest: boolean
  empty: boolean
  layout: MarkdownLayout
}) {
  const api = useShell()
  const { t } = api
  const prd = isPrdFile(file)
  const blank = chat.sessionId !== undefined && sessionRow(api.sessions, chat.sessionId)?.blank === true
  return <aside className={css.dside} aria-label={t('doc.chat')}>
    <div className={css.dsideHead}>
      <div className={cx(shell.seg, css.segSm)} role="tablist">
        <button type="button" role="tab" aria-selected={side === 'chat'} className={cx(side === 'chat' && shell.segOn)} onClick={() => { setSide('chat') }}><Icon name="chat" size={13} />{t('doc.chat')}</button>
        {prd && <button type="button" role="tab" aria-selected={side === 'review'} className={cx(side === 'review' && shell.segOn)} onClick={() => { setSide('review') }}><Icon name="shield" size={13} />{t('doc.review')}</button>}
      </div>
      <span className={shell.spacer} />
      <button type="button" className={shell.btnGhost} disabled={chat.loading || chat.error} onClick={() => {
        if (chat.sessionId === undefined) return
        setSide('chat')
        api.showSession({ path: project.path, sessionId: chat.sessionId, prefixDraft: true, draft: t('helm.options', { doc: plainName(file) }) + '\n\n' })
      }}>{t('helm.ask')}</button>
      <button type="button" className={cx(shell.iconButton, shell.iconButtonSm)} aria-label={t('doc.hideSide')} title={t('doc.hideSide')} onClick={() => { setSide('off') }}><Icon name="sidebar" size={14} /></button>
    </div>
    {side === 'review'
      ? <div className={css.reviewPanel}>
        <h3><Icon name="shield" size={15} />{t('doc.reviewTitle')}</h3>
        <p>{t('doc.reviewHint')}</p>
        <button type="button" className={shell.btnPrimary} onClick={() => { chat.prefill(t('doc.reviewPrompt'), true); setSide('chat') }}><Icon name="spark" size={13} />{t('doc.reviewAsk')}</button>
      </div>
      : <div className={css.dchat}>
        {chat.error && <div className={shell.notice}>{t('workspaceError')}<button type="button" className={shell.btnSm} onClick={chat.retry}>{t('retry')}</button></div>}
        {blank && <div className={css.dempty}>
          <Orb size="lg" /><b>{t(empty ? 'doc.start' : 'doc.emptyTitle')}</b><p>{t(empty ? 'doc.startHint' : 'doc.emptyHint')}</p>
          {suggest && <div className={css.dsuggest}>{DOC_SUGGESTIONS.map(([label, draft, icon]) =>
            <button key={label} type="button" className={shell.chip} onClick={() => { chat.prefill(t(draft, { doc: plainName(file) }), true) }}>
              <Icon name={icon} size={13} />{t(label)}
            </button>)}</div>}
        </div>}
        <div className={css.dchatBody} data-status={chat.loading ? 'loading' : 'ready'}>
          {chat.loading && !chat.error && <div className={shell.chatLoading} aria-label={t('chat.preparing')}><span className={shell.spinner} /></div>}
          <ChatSlot className={shell.chatSlot} layout={layout} />
        </div>
        <div className={css.dfoot}><ComposerControls project={project.name} /></div>
      </div>}
  </aside>
}

// Keep both panes mounted across layout changes, including uncommitted source edits.
function Workspace({
  project, file, mode, setMode, children, chat, raw = false, suggest = false, empty = false, pending = false, preview = false, onPreview,
}: {
  project: SiminProject
  file: string
  mode: Mode
  setMode: (mode: Mode) => void
  children: ReactNode
  chat: DocChat
  raw?: boolean
  suggest?: boolean
  empty?: boolean
  pending?: boolean
  preview?: boolean
  onPreview?: ((text: string) => void) | undefined
}) {
  const api = useShell()
  const { t } = api
  const id = useId()
  const [side, setSide] = useState<Exclude<Side, 'off'>>('chat')
  const select = useRef(onPreview)
  select.current = onPreview
  const canPreview = !!onPreview && !chat.loading && !chat.error
  const layout = useMemo<MarkdownLayout>(() => ({
    expand: t('doc.tableExpand'), close: t('close'), title: t('doc.tableTitle'),
    action: canPreview ? {
      label: t('doc.showDraft'), select: (text) => { select.current?.(text) },
      choices: (text, columns) => {
        const options = [{ label: t('doc.scopeAll'), text }]
        const phased = /试点|分期|第一期|第一版|分阶段|先做|pilot|first release|phases/iu.test(text)
        const phases: string[] = []
        for (const { title, content } of columns) {
          options.push({
            label: t(phased ? 'doc.scopeFirst' : 'doc.scopeOnly', { title }),
            text: '## ' + title + '\n\n' + content,
          })
          phases.push('## ' + t(phases.length ? 'doc.phaseTwo' : 'doc.phaseOne', { title }) + '\n\n' + content)
        }
        if (phased) options.push({ label: t('doc.scopeBoth'), text: phases.join('\n\n') })
        return options
      },
    } : undefined,
  }), [t, canPreview])
  const chatLayout = useMemo(() => ({ ...layout, preferCards: mode === 'split' }), [layout, mode])
  const requestDraft = (): void => {
    if (!chat.sessionId || chat.loading || chat.error || api.snapshot.settings.readOnly) return
    setSide('chat')
    api.showSession({ path: project.path, sessionId: chat.sessionId, prefixDraft: true, draft: t('doc.requestDraft', { file }) + '\n\n' })
    api.notify(t('doc.requestReady'))
  }
  const changeMode = (next: Mode): void => {
    if (next === 'talk') setSide('chat')
    setMode(next)
  }
  return <section className={css.workspace} data-doc-mode={mode} aria-label={plainName(file)}>
    <div className={css.modeBar}>
      <span className={css.filename} title={file}><Icon name="doc" size={15} /> <b>{plainName(file)}</b></span>
      <span className={shell.spacer} />
      {mode === 'talk' && (pending || preview || (!empty && !raw))
        ? <button type="button" className={shell.btnSm} onClick={() => { setMode('split') }}>
          {t(pending ? 'doc.revisionReady' : preview ? 'doc.backToPreview' : 'doc.viewDocument')}<Icon name="arrowR" size={13} />
        </button>
        : mode === 'talk' && empty && !api.snapshot.settings.readOnly &&
          <button type="button" className={shell.btnPrimarySm} onClick={requestDraft} disabled={chat.loading || chat.error}>
            <Icon name="spark" size={13} />{t('doc.promptDraft')}
          </button>}
      <SegmentedControl<Mode> id={id} value={mode} label={t('doc.layout')} className={css.modeTabs}
        options={[{ value: 'talk', label: t('doc.talk') }, { value: 'split', label: t('doc.split') }, { value: 'focus', label: t('doc.focus') }]}
        onChange={changeMode} />
    </div>
    <div id={id + '-' + mode + '-panel'} aria-labelledby={id + '-' + mode} role="tabpanel" className={css.split}>
      <MarkdownLayoutProvider value={layout}>{children}</MarkdownLayoutProvider>
      <SidePanel project={project} file={file} side={side} setSide={(next) => {
        if (next === 'off') changeMode('focus')
        else setSide(next)
      }} chat={chat} layout={chatLayout} suggest={suggest && !empty} empty={empty} />
    </div>
  </section>
}

function DocSplit({ project, file, exists }: { project: SiminProject; file: string; exists: boolean }) {
  const api = useShell()
  const { t } = api
  const chat = useDocChat(api, project, file, t('doc.draft', { doc: plainName(file) }))
  const kind = project.files.find(item => item.name === file)?.kind ?? siminFileKind(file)
  const proposals = openProposalsFor(api.snapshot.proposals, project.name, file)
  return kind === 'document'
    ? <DocumentPane project={project} file={file} proposals={proposals} exists={exists} chat={chat} />
    : <RawPane project={project} file={file} chat={chat} />
}

/**
 * Render a `doc:<project>/<file>` tab.
 * @param props - project and file name.
 * @returns the split document view, or the missing notice for a file that neither exists nor is being drafted.
 */
export function DocView({ project, file }: { project: SiminProject; file: string }) {
  const api = useShell()
  const exists = project.files.some(item => item.name === file)
  const drafting = api.drafts.has(docTab(project.name, file)) || openProposalsFor(api.snapshot.proposals, project.name, file).length > 0
  if (!exists && !drafting) return <div className={shell.empty}><Icon name="doc" size={26} /><p>{api.t('doc.missing')}</p></div>
  return <DocSplit key={`${project.name}/${file}`} project={project} file={file} exists={exists} />
}

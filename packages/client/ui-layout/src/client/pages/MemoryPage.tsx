/**
 * The `memory` tab: suggestions waiting for confirmation, personal and project
 * memory grouped by type, recently forgotten items, and the memory settings.
 * Every change goes through `/aipm/memory`; the page re-reads the shared store.
 */
import { useEffect, useMemo, useState } from 'react'
import { Switch, Toast } from '@deepseek-ai/dsh-client-ui-primitives'
import { SIMIN_MEMORY_TYPES, siminMemoryOp, siminMemoryStore, useSiminMemory, useSiminMemoryFocus } from '../memory-api.ts'
import type { SiminMemoryItem, SiminMemoryScope, SiminMemoryState, SiminMemorySuggestion } from '../memory-api.ts'
import type { SiminKey } from '../simin-locales.ts'
import { shortDate } from '../simin-model.ts'
import type { SiminTranslate } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import { PageHead } from '../SiminWidgets.tsx'
import shell from '../SiminShell.module.css'
import css from './MemoryPage.module.css'

/** Tab value of personal memory; project tabs use the project name. */
const ME = '\u0000me'

/**
 * Types of a scope in display order, followed by any hand-written types found in the items.
 * @param scope - memory scope.
 * @param items - items of the section.
 * @returns ordered type names.
 */
export function memoryTypes(scope: SiminMemoryScope, items: readonly SiminMemoryItem[]): string[] {
  const known = SIMIN_MEMORY_TYPES[scope]
  return [...known, ...new Set(items.map(item => item.type).filter(type => !known.includes(type)))]
}
/**
 * Where an item lives, for rows outside its own section.
 * @param item - memory item.
 * @param t - workbench dictionary.
 * @returns `关于你` or the project name.
 */
export function memoryWhere(item: Pick<SiminMemoryItem, 'scope' | 'project'>, t: SiminTranslate): string {
  return item.scope === 'project' && item.project !== undefined ? item.project : t('mem.me')
}
function scopeOf(item: SiminMemoryItem): { scope: SiminMemoryScope; project?: string } {
  return item.scope === 'project' && item.project !== undefined ? { scope: 'project', project: item.project } : { scope: 'me' }
}

/** Run a memory mutation and report the outcome as a toast. */
function useMemoryAction(): (run: () => Promise<unknown>, done?: string) => Promise<boolean> {
  const api = useShell()
  return async (run, done) => {
    try {
      await run()
      if (done !== undefined) api.notify(done)
      return true
    } catch (error: unknown) {
      api.notify(api.errorText(error))
      return false
    }
  }
}

interface TypeSelectProps {
  scope: SiminMemoryScope
  items: readonly SiminMemoryItem[]
  value: string
  onChange: (type: string) => void
  t: SiminTranslate
}
function TypeSelect({ scope, items, value, onChange, t }: TypeSelectProps) {
  return <select value={value} aria-label={t('mem.type')} onChange={(event) => { onChange(event.target.value) }}>
    {memoryTypes(scope, items).map(type => <option key={type} value={type}>{type}</option>)}
  </select>
}

type Forget = (item: SiminMemoryItem) => void
function MemoryRow({ item, siblings, onForget }: { item: SiminMemoryItem; siblings: readonly SiminMemoryItem[]; onForget: Forget }) {
  const { t } = useShell()
  const act = useMemoryAction()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(item.text)
  const [type, setType] = useState(item.type)
  const [busy, setBusy] = useState(false)
  const begin = (): void => { setText(item.text); setType(item.type); setEditing(true) }
  const save = async (): Promise<void> => {
    if (!text.trim()) return
    setBusy(true)
    const ok = await act(() => siminMemoryOp({ op: 'update', id: item.id, ...scopeOf(item), text: text.trim(), ...type === item.type ? {} : { type } }), t('mem.updatedToast'))
    setBusy(false)
    if (ok) setEditing(false)
  }
  const meta = t('mem.meta', { source: item.source || t('mem.me'), date: item.at > 0 ? shortDate(item.at) : '' }).replace(/ · $/u, '')
  if (editing) {
    return <div className={css.row}>
      <div className={css.edit}>
        <textarea value={text} aria-label={t('mem.editLabel')} autoFocus onChange={(event) => { setText(event.target.value) }} />
        <div className={css.editBar}>
          <TypeSelect scope={item.scope} items={siblings} value={type} onChange={setType} t={t} />
          <span className={shell.spacer} />
          <button type="button" className={shell.btnGhost} onClick={() => { setEditing(false) }}>{t('mem.cancel')}</button>
          <button type="button" className={shell.btnPrimarySm} disabled={busy || !text.trim()} onClick={() => { void save() }}>{t('mem.save')}</button>
        </div>
      </div>
    </div>
  }
  return <div className={css.row}>
    <span className={css.body}><span className={css.t1}>{item.text}</span><span className={css.t2}><Icon name="doc" size={11} />{meta}</span></span>
    <span className={css.acts}>
      <button type="button" className={cx(shell.iconButton, shell.iconButtonSm)} aria-label={t('mem.edit')} title={t('mem.edit')} onClick={begin}><Icon name="edit" size={13} /></button>
      <button type="button" className={cx(shell.iconButton, shell.iconButtonSm)} aria-label={t('mem.forget')} title={t('mem.forget')} onClick={() => { onForget(item) }}><Icon name="x" size={13} /></button>
    </span>
  </div>
}

/**
 * One memory suggestion with inline editing, 记住 and 忽略.
 * @param props - suggestion and whether to show where it belongs.
 * @returns the suggestion row.
 */
export function SuggestionRow({ item, compact = false }: { item: SiminMemorySuggestion; compact?: boolean }) {
  const { t } = useShell()
  const act = useMemoryAction()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(item.text)
  const [busy, setBusy] = useState(false)
  const run = async (accept: boolean): Promise<void> => {
    setBusy(true)
    const edited = editing && text.trim() !== '' && text.trim() !== item.text ? text.trim() : undefined
    await (accept
      ? act(() => siminMemoryOp({ op: 'accept', id: item.id, ...edited === undefined ? {} : { text: edited } }), t('mem.acceptedToast', { text: edited ?? item.text }))
      : act(() => siminMemoryOp({ op: 'dismiss', id: item.id }), t('mem.dismissedToast')))
    setBusy(false)
  }
  const sub = [t('mem.where', { where: memoryWhere(item, t), source: item.source }), item.reason === undefined ? '' : t('mem.reason', { reason: item.reason })].filter(Boolean).join(' · ')
  return <div className={compact ? css.irow : css.row}>
    {compact && <span className={cx(shell.pic, shell.pic_mem)}><Icon name="brain" size={14} /></span>}
    {editing
      ? <div className={css.edit}><textarea value={text} aria-label={t('mem.editLabel')} autoFocus onChange={(event) => { setText(event.target.value) }} /></div>
      : <span className={compact ? css.irowBody : css.body}>
        <span className={css.t1}>{item.text}</span><span className={css.t2}>{sub}</span>
      </span>}
    <span className={cx(css.acts, css.actsOn, compact && css.irowActs)}>
      {!editing && <button type="button" className={cx(shell.iconButton, shell.iconButtonSm)} aria-label={t('mem.edit')} title={t('mem.edit')} onClick={() => { setText(item.text); setEditing(true) }}><Icon name="edit" size={13} /></button>}
      <button type="button" className={shell.btnGhost} disabled={busy} onClick={() => { void run(false) }}>{t('mem.dismiss')}</button>
      <button type="button" className={shell.btnPrimarySm} disabled={busy || (editing && !text.trim())} onClick={() => { void run(true) }}><Icon name="check" size={12} />{t('mem.accept')}</button>
    </span>
  </div>
}

function AddRow({ scope, project, items }: { scope: SiminMemoryScope; project?: string | undefined; items: readonly SiminMemoryItem[] }) {
  const { t } = useShell()
  const act = useMemoryAction()
  const [text, setText] = useState('')
  const [type, setType] = useState(SIMIN_MEMORY_TYPES[scope][0] ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setType(SIMIN_MEMORY_TYPES[scope][0] ?? '') }, [scope, project])
  const add = async (): Promise<void> => {
    if (!text.trim() || busy) return
    setBusy(true)
    const ok = await act(() => siminMemoryOp({ op: 'add', scope, ...project === undefined ? {} : { project }, type, text: text.trim() }), t('mem.addedToast'))
    setBusy(false)
    if (ok) setText('')
  }
  return <div className={css.add}>
    <TypeSelect scope={scope} items={items} value={type} onChange={setType} t={t} />
    <input value={text} placeholder={t('mem.addPlaceholder')} aria-label={t('mem.addPlaceholder')} onChange={(event) => { setText(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) void add() }} />
    <button type="button" className={shell.btnSm} disabled={busy || !text.trim()} onClick={() => { void add() }}><Icon name="plus" size={12} />{t('mem.add')}</button>
  </div>
}

interface SectionProps { scope: SiminMemoryScope; project?: string | undefined; items: readonly SiminMemoryItem[]; onForget: Forget }
function Section({ scope, project, items, onForget }: SectionProps) {
  const { t } = useShell()
  const groups = memoryTypes(scope, items)
    .map(type => [type, items.filter(item => item.type === type)] as const)
    .filter(([, rows]) => rows.length > 0)
  return <section aria-label={project ?? t('mem.me')}>
    {groups.length === 0 && <div className={css.empty}><Icon name="brain" size={15} />{t('mem.empty')}</div>}
    {groups.map(([type, rows]) => <div key={type} className={css.group}>
      <h4>{type}</h4>
      {rows.map(item => <MemoryRow key={item.id} item={item} siblings={items} onForget={onForget} />)}
    </div>)}
    <AddRow scope={scope} project={project} items={items} />
  </section>
}

function Forgotten({ items }: { items: readonly SiminMemoryItem[] }) {
  const { t } = useShell()
  const act = useMemoryAction()
  const [open, setOpen] = useState(false)
  if (items.length === 0) return null
  return <>
    <button type="button" className={css.forgotHead} aria-expanded={open} onClick={() => { setOpen(!open) }}>
      <Icon name="chevD" size={12} className={cx(css.chev, open && css.chevOpen)} /><span>{t('mem.forgotten', { count: items.length })}</span><span className={css.hint}>{t('mem.forgottenHint')}</span>
    </button>
    {open && <div className={css.forgotList}>{items.map(item => <div key={item.id} className={css.row}>
      <span className={css.body}><span className={css.t1}>{item.text}</span><span className={css.t2}>{[memoryWhere(item, t), item.type, item.at > 0 ? shortDate(item.at) : ''].filter(Boolean).join(' · ')}</span></span>
      <button type="button" className={shell.btnSm} onClick={() => { void act(() => siminMemoryOp({ op: 'restore', id: item.id }), t('mem.restoredToast')) }}><Icon name="refresh" size={12} />{t('mem.restore')}</button>
    </div>)}</div>}
  </>
}

/**
 * Location of a project's memory file.
 * @param projectsRoot - projects directory.
 * @param project - project directory name.
 * @returns `<projectsRoot>/<project>/.simin/memory.md`.
 */
export function projectMemoryFile(projectsRoot: string, project: string): string {
  return [projectsRoot, project, '.simin', 'memory.md'].join('/')
}

function Foot({ tab, state, root }: { tab: string; state: SiminMemoryState; root: string }) {
  const { t } = useShell()
  const projectsRoot = state.paths?.projectsRoot ?? (root || 'projects')
  return <div className={css.foot}>
    <Icon name="lock" size={14} />
    <span>{tab === ME
      ? <>{t('mem.footMe')} <span className={css.path}>{state.paths?.me ?? t('mem.footMeFallback')}</span></>
      : <>{t('mem.footProject')} <span className={css.path}>{projectMemoryFile(projectsRoot, tab)}</span>{t('mem.footProjectTail')}</>}
    {t('mem.footTail')}</span>
  </div>
}

/**
 * Render the memory tab.
 * @returns the memory page.
 */
export function MemoryPage() {
  const api = useShell()
  const { t, snapshot } = api
  const { state, loaded, error } = useSiminMemory()
  const focus = useSiminMemoryFocus()
  const [tab, setTab] = useState(ME)
  const [undo, setUndo] = useState<{ item: SiminMemoryItem; seq: number } | null>(null)
  const act = useMemoryAction()
  const projects = useMemo(
    () => [...new Set([...snapshot.projects.map(item => item.name), ...Object.keys(state.projects)])],
    [snapshot.projects, state.projects],
  )

  useEffect(() => {
    if (focus === null) return
    setTab(focus.value.scope === 'me' ? ME : focus.value.project)
    siminMemoryStore.clearFocus(focus.seq)
  }, [focus])
  const current = tab === ME || projects.includes(tab) ? tab : ME
  const items = current === ME ? state.me : state.projects[current] ?? []

  const forget = (item: SiminMemoryItem): void => {
    void act(() => siminMemoryOp({ op: 'forget', id: item.id, ...scopeOf(item) })).then((ok) => { if (ok) setUndo({ item, seq: Date.now() }) })
  }
  const restore = (item: SiminMemoryItem): void => {
    setUndo(null)
    void act(() => siminMemoryOp({ op: 'restore', id: item.id }), t('mem.restoredToast'))
  }
  const toggle = (key: 'memorySuggest' | 'memoryOff', label: SiminKey) => <span className={css.swl}><span>{t(label)}</span>
    <Switch className={shell.switch} label={t(label)} checked={snapshot.settings[key]}
      onChange={(checked) => { api.saveSettings({ [key]: checked }) }} /></span>

  return <div className={css.page}>
    <PageHead title={t('tab.memory')} lead={t('memory.lead')}>
      <div className={css.toggles}>{toggle('memorySuggest', 'mem.suggestToggle')}{toggle('memoryOff', 'mem.offToggle')}</div>
    </PageHead>
    {error && <p className={css.notice} role="status">{t('mem.loadError')}</p>}
    {state.pending.length > 0 && <section className={css.pend} aria-label={t('mem.pendingTitle', { count: state.pending.length })}>
      <div className={css.pendHead}><Icon name="brain" size={15} /><b>{t('mem.pendingTitle', { count: state.pending.length })}</b><span className={css.hint}>{t('mem.pendingHint')}</span></div>
      <div className={css.pendList}>{state.pending.map(item => <SuggestionRow key={item.id} item={item} />)}</div>
    </section>}
    <div className={css.tabs} role="tablist" aria-label={t('mem.tabs')}>
      {[ME, ...projects].map(key => <button key={key} type="button" role="tab" aria-selected={current === key} className={cx(css.tab, current === key && css.tabOn)} onClick={() => { setTab(key) }}>
        {key === ME ? t('mem.me') : key}<span className={css.count}>{(key === ME ? state.me : state.projects[key] ?? []).length}</span>
      </button>)}
    </div>
    {loaded && <Section key={current} scope={current === ME ? 'me' : 'project'} project={current === ME ? undefined : current} items={items} onForget={forget} />}
    <Forgotten items={state.forgotten} />
    <Foot tab={current} state={state} root={snapshot.root} />
    {undo !== null && <Toast key={undo.seq} text={t('mem.forgotToast')} actions={[{ label: t('mem.undo'), onClick: () => { restore(undo.item) } }]} onDone={() => { setUndo(null) }} />}
  </div>
}

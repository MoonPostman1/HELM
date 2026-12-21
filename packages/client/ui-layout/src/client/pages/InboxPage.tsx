/** Inbox: revisions to confirm, decisions to make, recently finalized documents and todos. */
import { useState } from 'react'
import type { ReactNode } from 'react'
import { siminRecord } from '../simin-api.ts'
import type { SiminProject, SiminRecord } from '../simin-api.ts'
import { plainName, shortDate } from '../simin-model.ts'
import { siminExtensions } from '../simin-extensions.tsx'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import type { SiminIconName } from '../SiminIcons.tsx'
import { PageHead } from '../SiminWidgets.tsx'
import { docTab } from '../tabs-state.ts'
import css from '../SiminShell.module.css'

const VISIBLE_TODOS = 5

/**
 * One actionable inbox row.
 * @param props - icon, two text lines, action label and handler.
 * @returns the row.
 */
export function InboxRow({ icon, title, sub, action, onClick, tone }: { icon: SiminIconName; title: string; sub: string; action: string; onClick: (event: { metaKey: boolean; ctrlKey: boolean }) => void; tone?: 'warn' | 'mem' }) {
  return <button type="button" className={css.irow} onClick={onClick}>
    <span className={cx(css.pic, tone !== undefined && css[`pic_${tone}`])}><Icon name={icon} size={14} /></span>
    <span className={css.irowBody}><span className={css.t1}>{title}</span><span className={css.t2}>{sub}</span></span>
    <span className={css.btnSm}>{action}</span>
  </button>
}
/**
 * A titled inbox group.
 * @param props - title, count, hint and rows.
 * @returns the group, or nothing without rows.
 */
export function InboxGroup({ title, count, hint, children }: { title: string; count: number; hint: string; children: ReactNode }) {
  return <section className={css.igroup}>
    <div className={css.igroupHead}>
      <b>{title}</b><span className={css.mono}>{count}</span><span className={css.spacer} /><span className={css.faint}>{hint}</span>
    </div>
    <div className={css.ilist}>{children}</div>
  </section>
}
/**
 * A todo row with its completion box.
 * @param props - project and todo.
 * @returns the row.
 */
export function TodoRow({ project, item, showProject = true }: { project: SiminProject; item: SiminRecord; showProject?: boolean }) {
  const api = useShell()
  const { t } = api
  const done = item.status === 'done'
  const toggle = (): void => {
    void siminRecord('update', project.name, 'todos', { id: item.id, status: done ? 'open' : 'done' })
      .then(() => api.refresh()).catch((error: unknown) => { api.notify(api.errorText(error)) })
  }
  const meta = [showProject ? project.name : '', item.due ?? '', item.source ?? ''].filter(Boolean).join(' · ')
  return <div className={cx(css.todo, done && css.todoDone)}>
    <button type="button" className={cx(css.check, done && css.checkOn)} role="checkbox" aria-checked={done} aria-label={t(done ? 'todo.reopen' : 'todo.done')} onClick={toggle} />
    <span className={css.todoBody}><span className={css.t1}>{item.text}</span>{meta !== '' && <span className={css.t2}>{meta}</span>}</span>
  </div>
}

/**
 * Render the inbox tab.
 * @returns the inbox page.
 */
export function InboxPage() {
  const api = useShell()
  const { t, inbox } = api
  const [allTodos, setAllTodos] = useState(false)
  const InboxMemory = siminExtensions.InboxMemory
  const proposalSub = (status: string, name: string): string => t(status === 'interrupted' ? 'inbox.interruptedSub' : status === 'failed' ? 'inbox.failedSub' : 'inbox.proposalSub', { project: name })
  const confirmCount = inbox.proposals.length
  const clear = inbox.count === 0
  return <div className={css.inbox}>
    <PageHead title={t('tab.inbox')} lead={t('inbox.lead')} />
    {clear && <div className={css.emptyCard}><Icon name="check" size={16} />{t('inbox.empty')}</div>}
    {confirmCount > 0 && <InboxGroup title={t('inbox.confirm')} count={confirmCount} hint={t('inbox.confirmHint')}>
      {inbox.proposals.map(item => <InboxRow key={item.id} icon="diff" title={t('inbox.proposal', { file: plainName(item.file) })} sub={proposalSub(item.status, item.project)} action={t('inbox.viewChange')} onClick={(event) => { api.navigate(docTab(item.project, item.file), event) }} />)}
    </InboxGroup>}
    <InboxMemory />
    {inbox.decisions.length > 0 && <InboxGroup title={t('inbox.decide')} count={inbox.decisions.length} hint={t('inbox.decideHint')}>
      {inbox.decisions.map(row => <InboxRow key={`${row.project.name}/${row.item.id}`} icon="scale" tone="warn" title={row.item.text} sub={row.item.due === undefined ? row.project.name : t('inbox.due', { project: row.project.name, due: row.item.due })} action={t('inbox.decideAction')} onClick={() => { api.begin({ kind: 'decide', project: row.project.name, decision: row.item }) }} />)}
    </InboxGroup>}
    {inbox.fresh.length > 0 && <InboxGroup title={t('inbox.fresh')} count={inbox.fresh.length} hint={t('inbox.freshHint')}>
      {inbox.fresh.map(row => <InboxRow key={`${row.project.name}/${row.file}`} icon="doc" title={t('inbox.finalized', { file: plainName(row.file) })} sub={t('inbox.finalizedSub', { project: row.project.name, ver: row.meta.ver ?? '', date: shortDate(row.meta.finalizedAt ?? 0) })} action={t('inbox.open')} onClick={(event) => { api.navigate(docTab(row.project.name, row.file), event) }} />)}
    </InboxGroup>}
    <InboxGroup title={t('inbox.todos')} count={inbox.openTodos} hint={t('inbox.todosHint')}>
      {inbox.todos.length === 0 && <p className={css.listEmpty}>{t('inbox.noTodos')}</p>}
      {inbox.todos.slice(0, allTodos ? inbox.todos.length : VISIBLE_TODOS).map(row => <TodoRow key={`${row.project.name}/${row.item.id}`} project={row.project} item={row.item} />)}
      {inbox.todos.length > VISIBLE_TODOS && <button type="button" className={css.moreRow} onClick={() => { setAllTodos(!allTodos) }}>{allTodos ? t('inbox.lessTodos') : t('inbox.allTodos', { count: inbox.todos.length })}</button>}
    </InboxGroup>
  </div>
}

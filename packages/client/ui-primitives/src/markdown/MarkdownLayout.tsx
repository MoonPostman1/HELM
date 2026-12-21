/** Optional document layout for GFM tables and owner actions on settled Markdown. */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { TableCell, TableRow } from 'mdast'
import { Modal } from '../Modal.tsx'
import { parseGfmWithMath } from './parse.ts'
import css from './MarkdownLayout.module.css'
import markdown from './MarkdownText.module.css'

/** Layout labels and an optional owner action for one settled text reply. */
export interface MarkdownLayout {
  expand: string
  close: string
  title: string
  /** Keep multi-column results in cards alongside an open document. */
  preferCards?: boolean
  action?: {
    label: string
    select: (text: string) => void
    /** Optionally offer a subset of a single, unambiguous comparison. */
    choices?: (text: string, columns: readonly { title: string; content: string }[]) => { label: string; text: string }[]
  } | undefined
}

const Layout = createContext<MarkdownLayout | null>(null)

/** Opt in without replacing the current Markdown navigation or image handlers. */
export const MarkdownLayoutProvider = Layout.Provider

/**
 * Read the presentation requested by the current document.
 * @returns The current owner settings or null for the standard transcript.
 */
export function useMarkdownLayout(): MarkdownLayout | null {
  return useContext(Layout)
}

/**
 * Offer the owner's action for the same text that the user can copy.
 * @param props - Completed reply, excluding tools and reasoning.
 * @returns The localized action, or nothing outside an opted-in document.
 */
export function MarkdownTextAction({ text }: { text: string }) {
  const action = useMarkdownLayout()?.action
  if (!action || !text.trim()) return null
  return <TextAction key={text} text={text} action={action} />
}

const comparisonKey = /^(?:对比项|对比|比较项|维度|项目|指标|类别|分类|比较维度|对比维度|选项|feature|criteria|comparison|attribute|item)?$/iu

/**
 * Identify labeled comparison columns before rendering the cells.
 * @param row - Parsed table header, including inline emphasis.
 * @returns Whether the first column labels the other columns’ attributes.
 */
export function isComparisonHeader(row: TableRow): boolean {
  if (row.children.length < 3) return false
  const items = row.children[0]?.children ?? []
  if (!items.length) return true
  const first = items[0]
  if (!first || items.length !== 1) return false
  const text = first.type === 'strong' || first.type === 'emphasis' ? first.children[0] : first
  return text?.type === 'text' && comparisonKey.test(text.value.trim())
}

// Slice parsed cells using source offsets. Splitting on pipes corrupts inline
// code and escaped separators. Keep the full reply for ambiguous tables.
function comparisonColumns(text: string) {
  if (!text.includes('|') || text.length > 50000) return []
  const tables = parseGfmWithMath(text).children.filter(node => node.type === 'table')
  const [head, ...rows] = tables[0]?.children ?? []
  if (tables.length !== 1 || head?.children.length !== 3 || !isComparisonHeader(head) || !rows.length) return []
  const source = (cell?: TableCell): string => {
    const start = cell?.children[0]?.position?.start.offset
    const end = cell?.children.at(-1)?.position?.end.offset
    return start === undefined || end === undefined ? '' : text.slice(start, end).trim()
  }
  const [, a, b] = head.children.map(cell => source(cell).replaceAll('**', ''))
  if (!a || !b || a === b || [a, b].some(title => title.length > 16 || /[[\]<>]/u.test(title))) return []
  if (rows.some(row => row.children.length !== 3 || row.children.some(cell => !source(cell)))) return []
  return [a, b].map((title, i) => ({
    title,
    content: rows.map(row => '- ' + source(row.children[0]) + ' · ' + source(row.children[i + 1])).join('\n'),
  }))
}

function TextAction({ text, action }: { text: string; action: NonNullable<MarkdownLayout['action']> }) {
  const [index, setIndex] = useState(0)
  const options = useMemo(() => {
    if (!action.choices) return []
    const columns = comparisonColumns(text)
    return columns.length ? action.choices(text, columns) : []
  }, [text, action])
  return <div className={css.replyActions}>
    {options.map((option, i) => <button key={i} type="button" className={css.choice} aria-pressed={index === i}
      onClick={() => { setIndex(i) }}>{option.label}</button>)}
    <button type="button" className={css.action} onClick={() => { action.select(options[index]?.text ?? text) }}>{action.label}</button>
  </div>
}

interface Matrix {
  headers: ReactNode[][]
  rows: ReactNode[][][]
  align: readonly ('left' | 'center' | 'right' | null)[] | null
  comparison: boolean
}

// A comparison typically has one option per column. Ordinary lists have one record per row.
function Cards({ headers, rows, comparison }: Matrix) {
  const first = headers[0] ?? []
  const labels = comparison ? rows.map(row => row[0]) : headers.slice(1)
  const groups = comparison
    ? headers.slice(1).map((title, col) => ({ title, values: rows.map(row => row[col + 1]) }))
    : rows.map(row => ({ title: row[0], values: row.slice(1) }))
  return <div className={css.stack}>
    {groups.map(({ title, values }, i) => <section className={css.card} key={i}>
      <div className={css.heading}>{!comparison && first.length > 0 && <span>{first}</span>}{title}</div>
      <dl>{values.map((value, j) => <div key={j}><dt>{labels[j]}</dt><dd>{value}</dd></div>)}</dl>
    </section>)}
  </div>
}

function FittedTable({ matrix, expanded = false, preferCards = false }: { matrix: Matrix; expanded?: boolean; preferCards?: boolean }) {
  const { headers, rows, align } = matrix
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = host.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => { if (el.clientWidth) setWidth(el.clientWidth) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => { observer.disconnect() }
  }, [])
  const floor = expanded ? 116 : headers.length === 3 ? 188 : 158
  const stacked = (preferCards && headers.length > 2) || (width > 0 && width < headers.length * floor)
  return <div ref={host} className={css.fit}>
    {stacked ? <Cards {...matrix} /> : <table>
      <thead><tr>{headers.map((header, i) =>
        <th scope="col" key={i} style={{ textAlign: align?.[i] ?? 'start' }}>{header}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>
        {row.map((value, j) => <td key={j} style={{ textAlign: align?.[j] ?? 'start' }}>{value}</td>)}
      </tr>)}</tbody>
    </table>}
  </div>
}

/**
 * Reflow cells with their headers according to the actual available column width.
 * @param props - Sanitized GFM cells, alignment and localized controls.
 * @returns A table or labeled records, with a wider reading dialog.
 */
export function AdaptiveTable({ labels, ...matrix }: Matrix & { labels: MarkdownLayout }) {
  const [open, setOpen] = useState(false)
  return <div className={css.block}>
    <div className={css.controls}>
      <button className={css.expand} type="button" onClick={() => { setOpen(true) }} aria-haspopup="dialog">
        <svg width="14" height="14" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" /></svg>
        {labels.expand}
      </button>
    </div>
    <FittedTable matrix={matrix} preferCards={labels.preferCards === true} />
    <Modal open={open} onClose={() => { setOpen(false) }} title={labels.title} closeLabel={labels.close}
      className={css.dialog ?? ''} contentClassName={css.content ?? ''}>
      <div className={markdown.markdown}><FittedTable matrix={matrix} expanded /></div>
    </Modal>
  </div>
}

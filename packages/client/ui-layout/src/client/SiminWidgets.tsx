/** Small presentational pieces shared by workbench pages. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { MarkdownText, MenuSurface } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SiminProject } from './simin-api.ts'
import type { SiminTranslate } from './simin-model.ts'
import { plainName } from './simin-model.ts'
import { Icon, cx } from './SiminIcons.tsx'
import type { SiminIconName } from './SiminIcons.tsx'
import css from './SiminShell.module.css'

// Normalized coordinates keep the pocket proportional at every card size.
const pocketOutline = 'M.005 .0923 Q.005 .0077 .06 .0077 H.345 Q.385 .0077 .41 .0462 L.495 .1769 Q.52 .2154 .56 .2154 H.94 Q.995 .2154 .995 .3 V.8308 Q.995 .9923 .89 .9923 H.11 Q.005 .9923 .005 .8308 Z'

/**
 * The v1 black folder with up to three paper previews.
 * @param props - project, dictionary and whether to draw the compact variant without text.
 * @returns the folder art.
 */
export function FolderArt({ project, t, mini = false }: { project: SiminProject; t: SiminTranslate; mini?: boolean }) {
  const pocketId = useId()
  return <span className={cx(css.folderArt, mini && css.folderMini)}>
    <svg className={css.folderBack} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d={pocketOutline} /></svg>
    <span className={css.paperStack}>{project.files.slice(0, 3).map((file, index) => <span key={file.name} className={cx(css.paper, css[`paper${index}`])}>
      <span className={css.paperTitle}>{index === 0 ? project.name : plainName(file.name)}</span>
      {index === 0 && <span className={css.paperFile}>{plainName(file.name)}</span>}
      <span className={css.paperPreview}>{file.preview}</span>
    </span>)}</span>
    <svg className={css.pocket} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${pocketId}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".78" /><stop offset=".55" stopColor="#fff" stopOpacity=".58" /><stop offset="1" stopColor="#fff" stopOpacity=".66" />
        </linearGradient>
      </defs>
      <path d={pocketOutline} fill={`url(#${pocketId}-fill)`} />
    </svg>
    {project.files.length === 0 && <span className={css.emptyFolderName}>{project.name}</span>}
    <span className={css.folderCount}><Icon name="doc" size={10} />{t('folder.count', { count: project.files.length })}</span>
  </span>
}

/**
 * A small status label.
 * @param props - text and tone.
 * @returns the label.
 */
export function Tag({ children, tone }: { children: ReactNode; tone?: 'good' | 'warn' | 'bad' | 'accent' | 'mem' | undefined }) {
  return <span className={cx(css.tag, tone !== undefined && css[`tag_${tone}`])}>{children}</span>
}

/**
 * Page title, lead sentence and optional trailing actions.
 * @param props - title, lead and actions.
 * @returns the page header.
 */
export function PageHead({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return <div className={css.pageHead}>
    <div><h1>{title}</h1>{lead !== undefined && <p>{lead}</p>}</div>
    {children !== undefined && <><span className={css.spacer} />{children}</>}
  </div>
}

/**
 * Rendered Markdown with workbench labels.
 * @param props - Markdown text and dictionary.
 * @returns the reading view.
 */
export function Reading({ text, t }: { text: string; t: SiminTranslate }) {
  return <MarkdownText text={text} labels={{ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('read') }} />
}

/** One popover menu row. */
export interface MenuItem { key: string; icon: SiminIconName; label: string; checked?: boolean; tone?: 'mem'; onSelect: () => void }
/**
 * A popover menu anchored to a trigger; Escape and outside clicks close it.
 * @param props - accessible label, trigger content and class, optional heading, rows, footer and placement.
 * @returns the trigger and, while open, the menu.
 */
export function PopoverMenu({ label, trigger, triggerClassName, header, items, footer, align = 'start' }: { label: string; trigger: ReactNode; triggerClassName: string | undefined; header?: ReactNode; items: readonly MenuItem[]; footer?: ReactNode; align?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement | null>(null)
  const menu = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    if (!open || anchor.current === null || menu.current === null) return
    const rect = anchor.current.getBoundingClientRect()
    const width = menu.current.offsetWidth
    const height = menu.current.offsetHeight
    const left = Math.max(8, Math.min(align === 'end' ? rect.right - width : rect.left, window.innerWidth - width - 8))
    const top = rect.bottom + 6 + height > window.innerHeight - 8 ? Math.max(8, rect.top - 6 - height) : rect.bottom + 6
    setPosition({ left, top })
  }, [open, align])
  useEffect(() => {
    if (!open) return
    const key = (event: KeyboardEvent): void => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false) } }
    window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('keydown', key, true) }
  }, [open])
  return <>
    <button ref={anchor} type="button" className={triggerClassName} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => { setOpen(!open); setPosition(null) }}>{trigger}</button>
    {open && createPortal(<div className={css.menuLayer} onClick={() => { setOpen(false) }}>
      <MenuSurface ref={menu} role="menu" aria-label={label} className={css.menu} style={position === null ? { visibility: 'hidden' } : position} onClick={(event) => { event.stopPropagation() }}>
        {header}
        {items.map(item => <button key={item.key} type="button" role="menuitemcheckbox" aria-checked={item.checked === true} className={cx(css.menuItem, item.tone === 'mem' && css.menuMem)} onClick={() => { setOpen(false); item.onSelect() }}>
          <Icon name={item.icon} size={14} /><span>{item.label}</span>{item.checked === true && <Icon name="check" size={13} className={css.menuCheck} />}
        </button>)}
        {footer}
      </MenuSurface>
    </div>, document.body)}
  </>
}

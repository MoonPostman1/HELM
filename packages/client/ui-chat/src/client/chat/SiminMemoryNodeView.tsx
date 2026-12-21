/** One compact row naming the LZX long-term memory a Turn carried; it expands to the logged text. */
import { memo, useId, useState } from 'react'
import { IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ChatNodeViewProps } from '../contract/slots.ts'
import css from './SiminMemoryNodeView.module.css'

function BrainIcon() {
  return <svg className={css.icon} width={13} height={13} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18z" />
    <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18z" />
    <path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" />
  </svg>
}

/** Memory snapshot keyed Chat renderer: 「带上记忆 · <项目> N 条、关于你 M 条」, or a muted line when nothing is carried. */
export const SiminMemoryNodeView = memo(function SiminMemoryNodeView({ node, t }: Pick<ChatNodeViewProps<'LZX-memory'>, 'node' | 't'>) {
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const { counts, project, text } = node.data
  const withdrawn = counts.me === 0 && counts.project === 0
  const label = withdrawn ? t('message.LZXMemory.off')
    : project === undefined ? t('message.LZXMemory.me', { me: counts.me })
      : t('message.LZXMemory.project', { project, count: counts.project, me: counts.me })
  return (
    <section className={withdrawn ? css.rootOff : css.root} data-simin-memory>
      <button className={css.header} type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => { setOpen(!open) }}>
        <BrainIcon />
        <span className={css.title}>{label}</span>
        <IconChevronDownOutlineRegular size={12} className={open ? css.openChevron : css.chevron} />
      </button>
      {open && <div id={bodyId} className={css.body}>{text}</div>}
    </section>
  )
})

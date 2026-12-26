/** The product methods are installed in .agents/skills and selected in an editable conversation. */
import { useState } from 'react'
import { Icon } from '../HelmIcons.tsx'
import { PageHead } from '../HelmWidgets.tsx'
import { useShell } from '../shell-api.ts'
import { SourceReview } from './SourceReview.tsx'
import { ProjectChoice, useDiscuss } from './WorkTools.tsx'
import css from '../HelmShell.module.css'
import ui from './WorkTools.module.css'

const phases = [
  { label: 'map.group1', commands: ['problem-definition', 'user-segmentation', 'user-research'] },
  { label: 'map.group2', commands: ['product-teardown', 'competitive-analysis', 'project-initiation'] },
  { label: 'map.group3', commands: ['requirements-management', 'prioritization-scope'] },
  { label: 'map.group4', commands: ['journey-collaboration', 'prd-writing-review'] },
  { label: 'map.group5', commands: ['eval-design', 'delivery-check', 'iteration-review'] },
] as const

/** Render the map in decision order and keep the prompt editable until sent. */
export function MethodsPage() {
  const { t } = useShell()
  const [project, setProject] = useState('')
  const discuss = useDiscuss()
  return <div className={css.page}>
    <PageHead title={t('tab.methods')} lead={t('map.intro')}><ProjectChoice project={project} change={setProject} /></PageHead>
    <div className={ui.stack}>{phases.map((phase, index) => <section key={phase.label}>
      <h3 className={ui.group}><span className={ui.number}>{String(index + 1).padStart(2, '0')}</span>{t(phase.label)}</h3>
      <div className={ui.grid}>{phase.commands.map((method) => {
        const command = '/aipm-' + method
        const name = t(`map.${method}`)
        return <button type="button" key={method} className={ui.tile} onClick={() => { discuss(project, command + ' ' + t('map.request', { name })) }}>
          <b>{name}</b>
          <span className={ui.hint}>{t(`map.${method}.hint`)}</span>
          <span className={ui.code}>{command}</span>
          <span className={ui.link}>{t('map.go')}<Icon name="arrowR" size={13} /></span>
        </button>
      })}</div>
      {index === 1 && <SourceReview project={project} />}
    </section>)}</div>
  </div>
}

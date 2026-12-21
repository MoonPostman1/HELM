/** Projects overview: the v1 black folder cards with name, stage and update date. */
import { projectStage, projectUpdatedAt, shortDate, stageKey } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import { Icon } from '../SiminIcons.tsx'
import { FolderArt, PageHead } from '../SiminWidgets.tsx'
import css from '../SiminShell.module.css'

/**
 * Render the projects tab.
 * @returns the folder grid.
 */
export function ProjectsPage() {
  const api = useShell()
  const { t, snapshot } = api
  return <div className={css.page}>
    <PageHead title={t('tab.projects')} lead={t('projects.lead')}>
      <button type="button" className={css.btnPrimary} onClick={() => { api.begin({ kind: 'create' }) }}><Icon name="plus" size={14} />{t('create')}</button>
    </PageHead>
    <div className={css.folders}>
      {snapshot.projects.map((project) => {
        const stage = projectStage(project)
        const updated = projectUpdatedAt(project)
        const stageName = stage < 0 ? t('projects.noStage') : t(stageKey(stage))
        return <div key={project.path} className={css.folderWrap}>
          <button type="button" className={css.folderCard} title={project.name} aria-label={project.name} onClick={(event) => { api.navigate(`project:${project.name}`, event) }}><FolderArt project={project} t={t} /></button>
          <div className={css.folderCaption}><b>{project.name}</b><small>{updated > 0 ? t('projects.caption', { stage: stageName, date: shortDate(updated) }) : stageName}</small></div>
        </div>
      })}
      <div className={css.folderWrap}>
        <button type="button" className={css.folderCard} aria-label={t('create')} onClick={() => { api.begin({ kind: 'create' }) }}><span className={css.folderAdd}><Icon name="plus" size={26} /></span></button>
        <div className={css.folderCaption}><b>{t('create')}</b><small>{t('projects.newHint')}</small></div>
      </div>
    </div>
  </div>
}

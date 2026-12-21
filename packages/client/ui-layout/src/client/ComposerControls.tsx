/** Controls under the conversation composer: write mode, scope and the memory menu seat. */
import { useShell } from './shell-api.ts'
import { Icon, cx } from './SiminIcons.tsx'
import { PopoverMenu } from './SiminWidgets.tsx'
import { siminExtensions } from './simin-extensions.tsx'
import css from './SiminShell.module.css'

/**
 * Render the composer control row.
 * @param props - project directory name when the conversation is fixed to a project.
 * @returns the control row.
 */
export function ComposerControls({ project, home = false }: { project?: string | undefined; home?: boolean }) {
  const api = useShell()
  const { t } = api
  const readOnly = api.snapshot.settings.readOnly
  const Memory = siminExtensions.ComposerMemory
  return <div className={css.cbar}>
    <PopoverMenu label={t('mode.label')} triggerClassName={cx(css.cbtn, css.cbtnMode, readOnly && css.cbtnReadOnly)} trigger={<><Icon name={readOnly ? 'eye' : 'shield'} size={13} /><span className={css.cbtnLabel}>{t(readOnly ? 'mode.readOnly' : 'mode.confirm')}</span><Icon name="chevD" size={11} className={css.cbtnChev} /></>} items={[
      { key: 'confirm', icon: 'shield', label: t('mode.confirm'), checked: !readOnly, onSelect: () => { api.saveSettings({ readOnly: false }) } },
      { key: 'readOnly', icon: 'eye', label: t('mode.readOnly'), checked: readOnly, onSelect: () => { api.saveSettings({ readOnly: true }) } },
    ]} footer={<p className={css.menuHint}>{t(readOnly ? 'mode.readOnlyHint' : 'mode.confirmHint')}</p>} />
    {!home && <span className={css.cbtn} title={t('scope.label')}><Icon name="folder" size={13} /><span className={css.cbtnLabel}>{project ?? t('scope.all')}</span></span>}
    <Memory project={project} />
  </div>
}

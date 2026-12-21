/** Trash: removed documents with preview, restore and permanent deletion. */
import { siminRequest } from '../simin-api.ts'
import type { SiminTrash } from '../simin-api.ts'
import { plainName, shortDate } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import { PageHead } from '../SiminWidgets.tsx'
import css from '../SiminShell.module.css'

/**
 * Render the trash tab.
 * @returns the trash page.
 */
export function TrashPage() {
  const api = useShell()
  const { t, snapshot } = api
  const restore = (item: SiminTrash): void => {
    void siminRequest('/aipm/mutate', { op: 'restore', id: item.id, version: item.version })
      .then(async () => { api.notifyKey('restored'); await api.refresh() })
      .catch((error: unknown) => { api.notify(api.errorText(error)) })
  }
  return <div className={css.page}>
    <PageHead title={t('tab.trash')} lead={t('trashHint')} />
    {snapshot.trash.length === 0
      ? <div className={css.empty}><Icon name="trash" size={26} /><b>{t('trashEmpty')}</b><p>{t('trashEmptyHint')}</p></div>
      : <div className={css.tableWrap}><table className={css.table}>
        <thead><tr><th>{t('filename')}</th><th>{t('originalProject')}</th><th>{t('deleted')}</th><th>{t('actions')}</th></tr></thead>
        <tbody>{snapshot.trash.map(item => <tr key={item.id}>
          <td><button type="button" className={css.fileName} onClick={() => { api.begin({ kind: 'preview', markdown: item.markdown, file: item.file }) }}><Icon name="doc" size={14} />{plainName(item.file)}</button></td>
          <td>{item.project}</td>
          <td>{shortDate(item.deletedAt)}</td>
          <td><div className={css.rowActions}>
            <button type="button" className={css.btnSm} onClick={() => { restore(item) }}>{t('restore')}</button>
            <button type="button" className={cx(css.iconButton, css.iconButtonSm)} aria-label={t('permanent')} title={t('permanent')} onClick={() => { api.begin({ kind: 'purge', deleted: item }) }}><Icon name="trash" size={13} /></button>
          </div></td>
        </tr>)}</tbody>
      </table></div>}
  </div>
}

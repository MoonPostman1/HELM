/** A conversation tab: thread chips for project conversations, the shared conversation and composer controls. */
import { useMemo } from 'react'
import { ChatSlot } from '../ChatHost.tsx'
import { ComposerControls } from '../ComposerControls.tsx'
import { chatRow, chatRows } from '../simin-model.ts'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import { Tag } from '../SiminWidgets.tsx'
import css from '../SiminShell.module.css'

/**
 * Render a `chat:<sessionId>` tab.
 * @param props - the conversation's Session id.
 * @returns the conversation page.
 */
export function ChatPage({ sessionId }: { sessionId: string }) {
  const api = useShell()
  const { t, snapshot, sessions } = api
  const row = chatRow(sessions, snapshot, sessionId)
  const project = row?.project === undefined ? undefined : snapshot.projects.find(item => item.name === row.project)
  const threads = useMemo(() => project === undefined ? [] : chatRows(sessions, snapshot).filter(item => item.project === project.name)
    .sort((a, b) => Number(b.role === 'main') - Number(a.role === 'main')), [project, sessions, snapshot])
  const shown = threads.some(item => item.id === sessionId) || row === undefined ? threads : [...threads, row]
  return <div className={css.chatPage}>
    <div className={css.chatHead}>
      {project === undefined
        ? <><span className={css.chatTitle}>{row === undefined || row.blank ? t('tab.newChat') : row.title}</span><Tag>{t('scope.all')}</Tag><span className={css.spacer} /><span className={css.faint}>{t('chat.standaloneHint')}</span></>
        : <>
          <Icon name="folder" size={14} /><span className={css.chatTitle}>{project.name}</span>
          {shown.map(item => <button key={item.id} type="button" className={cx(css.threadChip, item.id === sessionId && css.threadChipOn)} onClick={() => { api.replace(`chat:${item.id}`) }}>
            <Icon name={item.role === 'main' ? 'pin' : 'hash'} size={12} />{item.role === 'main' ? t('folder.mainRow') : item.blank ? t('tab.newChat') : item.title}
          </button>)}
          <button type="button" className={css.threadChip} onClick={() => { api.newTopic(project) }}><Icon name="plus" size={12} />{t('chat.newTopic')}</button>
          <span className={css.spacer} />
          <button type="button" className={css.btnGhost} onClick={(event) => { api.navigate(`project:${project.name}`, event) }}><Icon name="folderOpen" size={14} />{t('chat.folder')}</button>
        </>}
    </div>
    {api.chatStatus === 'missing'
      ? <div className={css.empty}><Icon name="chat" size={26} /><p>{t('chat.missing')}</p><button type="button" className={css.btn} onClick={() => { api.close(`chat:${sessionId}`) }}>{t('side.closeTab')}</button></div>
      : <div className={css.chatBody}>
        {api.chatStatus === 'error' && <div className={css.notice}>{t('workspaceError')}<button type="button" className={css.btnSm} onClick={api.retryChat}>{t('retry')}</button></div>}
        {api.chatStatus === 'loading' && <div className={css.chatLoading} aria-label={t('chat.preparing')}><span className={css.spinner} /></div>}
        <ChatSlot className={css.chatSlot} />
        <div className={css.chatFoot}><ComposerControls project={project?.name} /></div>
      </div>}
  </div>
}

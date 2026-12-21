/** Titles and icons of tabs, derived from Host data and the Session list. */
import type { SiminSnapshot } from './simin-api.ts'
import type { SiminSessionList, SiminTranslate } from './simin-model.ts'
import { chatRow, openProposalsFor, plainName } from './simin-model.ts'
import type { SiminIconName } from './SiminIcons.tsx'
import type { SiminFixedTab, SiminTabKey } from './tabs-state.ts'
import { parseTab } from './tabs-state.ts'

/** Display data of one tab. */
export interface SiminTabInfo {
  title: string
  /** `orb` draws the LZX orb instead of a stroke icon. */
  icon: SiminIconName | 'orb'
  /** Tile color of fixed pages. */
  color?: string
  sub?: string
}
const FIXED: Record<SiminFixedTab, { icon: SiminIconName | 'orb'; color: string }> = {
  home: { icon: 'orb', color: '#657edb' },
  inbox: { icon: 'inbox', color: '#657edb' },
  projects: { icon: 'folder', color: '#27282b' },
  memory: { icon: 'brain', color: '#8e4ec6' },
  meetings: { icon: 'calendar', color: '#3370ff' },
  radar: { icon: 'radar', color: '#e5484d' },
  weekly: { icon: 'report', color: '#30a46c' },
  methods: { icon: 'layers', color: '#d97706' },
  automations: { icon: 'bot', color: '#0b0d19' },
  settings: { icon: 'settings', color: '#60616e' },
  trash: { icon: 'trash', color: '#60616e' },
}
/**
 * Icon of a project file by kind.
 * @param kind - file family.
 * @returns stroke icon name.
 */
export function fileIcon(kind: string): SiminIconName {
  return kind === 'html' ? 'code' : kind === 'image' ? 'image' : 'doc'
}
/**
 * Describe a tab.
 * @param key - tab key.
 * @param snapshot - Host snapshot.
 * @param sessions - Session list.
 * @param t - workbench dictionary.
 * @param drafts - document tabs opened for a document LZX has not written yet.
 * @returns display data, or null when the referent does not exist and, for a document, is not being drafted.
 */
export function tabInfo(
  key: SiminTabKey, snapshot: SiminSnapshot, sessions: SiminSessionList, t: SiminTranslate, drafts?: ReadonlySet<SiminTabKey>,
): SiminTabInfo | null {
  const tab = parseTab(key)
  if (tab === null) return null
  switch (tab.kind) {
    case 'space':
      return snapshot.projects.some(item => item.name === tab.project)
        ? { title: t(`helm.${tab.section}`), sub: tab.project, icon: 'layers' } : null
    case 'project': {
      const project = snapshot.projects.find(item => item.name === tab.project)
      return project === undefined ? null : { title: project.name, icon: 'folder', sub: t('tab.projectSub') }
    }
    case 'doc': {
      const project = snapshot.projects.find(item => item.name === tab.project)
      if (project === undefined) return null
      const file = project.files.find(item => item.name === tab.file)
      if (file !== undefined) return { title: plainName(file.name), icon: fileIcon(file.kind), sub: project.name }
      // A document LZX is still drafting has no file until its first revision is accepted.
      const drafting = drafts?.has(key) === true || openProposalsFor(snapshot.proposals, project.name, tab.file).length > 0
      return drafting ? { title: plainName(tab.file), icon: 'doc', sub: project.name } : null
    }
    case 'chat': {
      const row = chatRow(sessions, snapshot, tab.sessionId)
      if (row === undefined) return { title: t('tab.chatSub'), icon: 'chat' }
      if (row.blank) return { title: t('tab.newChat'), icon: 'chat', ...row.project === undefined ? {} : { sub: row.project } }
      if (row.role === 'main' && row.project !== undefined) return { title: t('tab.mainThread', { project: row.project }), icon: 'pin' }
      if (row.project !== undefined) return { title: row.title, icon: 'hash', sub: t('tab.topicSub', { project: row.project }) }
      return { title: row.title, icon: 'chat', sub: t('tab.chatSub') }
    }
    default:
      return { title: t(`tab.${tab.kind}`), ...FIXED[tab.kind] }
  }
}

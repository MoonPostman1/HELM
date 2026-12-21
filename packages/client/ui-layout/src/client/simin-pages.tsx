/** Tab registry: the component that renders each tab kind. Parameterized kinds resolve their referent first. */
import type { ComponentType } from 'react'
import { siminExtensions } from './simin-extensions.tsx'
import type { SiminDocViewProps } from './simin-extensions.tsx'
import { ChatPage } from './pages/ChatPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { InboxPage } from './pages/InboxPage.tsx'
import { AutomationsPage } from './pages/AutomationsPage.tsx'
import { MeetingsPage } from './pages/MeetingsPage.tsx'
import { MethodsPage } from './pages/MethodsPage.tsx'
import { RadarPage } from './pages/RadarPage.tsx'
import { WeeklyPage } from './pages/WeeklyPage.tsx'
import { ProjectFolderPage } from './pages/ProjectFolderPage.tsx'
import { ProjectsPage } from './pages/ProjectsPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { TrashPage } from './pages/TrashPage.tsx'
import type { SiminFixedTab } from './tabs-state.ts'

function Memory() {
  const Page = siminExtensions.MemoryPage
  return <Page />
}
/** Pages without a parameter. */
export const siminPages: Record<SiminFixedTab, ComponentType> = {
  home: HomePage,
  inbox: InboxPage,
  projects: ProjectsPage,
  memory: Memory,
  meetings: MeetingsPage,
  radar: RadarPage,
  weekly: WeeklyPage,
  methods: MethodsPage,
  automations: AutomationsPage,
  settings: SettingsPage,
  trash: TrashPage,
}
function DocTab(props: SiminDocViewProps) {
  const View = siminExtensions.DocView
  return <View {...props} />
}
/** Pages of parameterized tabs. */
export const siminParamPages = { project: ProjectFolderPage, chat: ChatPage, doc: DocTab }

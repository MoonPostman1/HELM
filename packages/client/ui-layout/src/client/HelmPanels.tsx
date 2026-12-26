/** HELM uses the existing workspace, document and tool routes for every action. */
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useShell } from './shell-api.ts'
import type { HelmPanel, HelmShellApi } from './shell-api.ts'
import type { HelmProject } from './helm-api.ts'
import { Icon, Orb, cx } from './HelmIcons.tsx'
import type { HelmIconName } from './HelmIcons.tsx'
import { queueDocDraft } from './doc-sessions.ts'
import { stageCowriteDraft } from './pages/StageStrip.tsx'
import { docTab } from './tabs-state.ts'
import { isRequirementsDocument, projectUpdatedAt, stageDocKey, stageSlots } from './helm-model.ts'
import type { HelmKey } from './helm-locales.ts'
import css from './HelmShell.module.css'

/** Use the existing provider editor and connection test from both the palette and settings. */
export function openApiSettings(): void {
  window.dispatchEvent(new CustomEvent('aipm-open-settings', { detail: 'models' }))
}

const titles = {
  tools: 'helm.all', brand: 'helm.about', switch: 'helm.change', link: 'helm.link', account: 'helm.personal',
  write: 'helm.write', task: 'helm.task', verify: 'helm.verify',
} as const
const tools = [
  ['meetings', 'calendar', 'helm.meeting', 'helm.meetHint'], ['write', 'edit', 'helm.write', 'helm.writeHint'],
  ['automations', 'clock', 'tab.automations', 'helm.autoHint'], ['methods', 'layers', 'tab.methods', 'helm.methodsHint'],
  ['weekly', 'report', 'tab.weekly', 'helm.weekHint'], ['radar', 'radar', 'tab.radar', 'helm.radarHint'],
  ['task', 'code', 'helm.task', 'helm.taskHint'], ['verify', 'check', 'helm.verify', 'helm.verifyHint'],
] as const
const meaning = [
  ['Hub', 'helm.h', 'helm.hintH'], ['Execution', 'helm.e', 'helm.hintE'],
  ['Leadership', 'helm.l', 'helm.hintL'], ['Momentum', 'helm.m', 'helm.hintM'],
] as const

/** Open the current requirements document, or prepare one in the existing co-writing flow. */
export function openRequirements(api: HelmShellApi, project: HelmProject) {
  const pending = api.inbox.proposals.find(item => item.project === project.name && isRequirementsDocument(item.file))
  const prd = stageSlots(project)[4]
  if (prd?.state === 'choose') {
    api.open(`project:${project.name}`)
    api.notify(api.t('ship.ambig'))
    return
  }
  const current = prd?.file ?? pending?.file
  if (current) {
    api.open(docTab(project.name, current))
    return
  }
  const doc = api.t(stageDocKey(4))
  if (api.snapshot.settings.readOnly) { api.notify(api.t('folder.readOnlyCowrite', { doc })); return }
  const file = doc + '.md'
  if (!api.tabs.tabs.includes(docTab(project.name, file))) {
    queueDocDraft(project.path, file, stageCowriteDraft(4, file, api.t) + '\n' + api.t('helm.prdPrompt'))
  }
  api.openDraft(project.name, file)
}

function Brand() {
  const { t } = useShell()
  return <div className={css.brandStory}>
    <div className={css.lockup}><Orb size="lg" /><strong>{t('brand')}</strong></div>
    {meaning.map(([name, title, hint]) => <div className={css.meaning} key={name}>
      <b>{name[0]}</b><div><strong>{name} · {t(title)}</strong><p>{t(hint)}</p></div>
    </div>)}
  </div>
}

/** Keep catalog actions and preferences in a single dismissible dialog. */
export function HelmPanels({ panel }: { panel: HelmPanel }) {
  const api = useShell()
  const { t, open, snapshot } = api
  const close = () => { api.panel(null) }
  const item = (icon: HelmIconName, label: string, action: () => void, hint?: string) =>
    <button key={label} type="button" className={css.toolAction} onClick={() => { close(); action() }}>
      <span className={css.toolSymbol}><Icon name={icon} size={17} /></span>
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span><Icon name="chevR" size={12} />
    </button>
  const pick = (project: HelmProject) => {
    if (panel === 'link') api.linkProject(project)
    else if (panel === 'write') openRequirements(api, project)
    else if (panel === 'task' || panel === 'verify') open(`space:${panel}/${project.name}`)
    else open(`project:${project.name}`)
  }
  const hint: HelmKey = panel === 'link' ? 'helm.scope' : 'helm.use'
  return <Modal open onClose={close} title={t(titles[panel])} closeLabel={t('close')} className={cx(css.dialog, css.helmPanel)}>
    {panel === 'brand' ? <Brand /> : panel === 'tools' ? <>
      <div className={css.toolGrid}>
        {tools.map(([key, icon, label, sub]) => item(icon, t(label), () => {
          if (key === 'write' || key === 'task' || key === 'verify') api.panel(key)
          else open(key)
        }, t(sub)))}
      </div>
      <div className={css.toolLinks}>
        {(['home.suggest.today','home.suggest.review','home.suggest.weekly'] as const).map(key =>
          <button key={key} type="button" className={css.chip} onClick={() => { close(); api.homeDraft(t(key)) }}>{t(key)}</button>)}
        <button type="button" className={css.chip} onClick={() => { close(); open('memory') }}>{t('tab.memory')}</button>
        <button type="button" className={css.chip} onClick={() => { close(); open('trash') }}>{t('tab.trash')}</button>
      </div>
    </> : panel === 'account' ? <div className={css.toolList}>
      <div className={css.accountIntro}><span className={css.avatar}>{t('avatar')}</span><strong>{t('me')}</strong></div>
      {item('clock',t('menu.automations'),() => { open('automations') })}
      {item('settings',t('helm.preference'),() => { open('settings') }, t('settings.writeMode'))}
      {item('settings',t('api.setup'),openApiSettings,t('modelHint'))}
      {item('brain',t('menu.memory'),() => { open('memory') })}
      {item('trash',t('menu.trash'),() => { open('trash') })}
      {item('layers',t('helm.about'),() => { api.panel('brand') })}
    </div> : <div className={css.toolList}>
      <p className={css.pickerHint}>{t(hint)}</p>
      {panel === 'link' && item('chat',t('helm.noLink'),() => { api.linkProject() })}
      {panel === 'write' && item('chat',t('helm.unbound'),() => { api.homeDraft(t('helm.prdPrompt')) })}
      {[...snapshot.projects].sort((a,b) => projectUpdatedAt(b) - projectUpdatedAt(a)).map(project =>
        item(panel === 'link' && api.linkedProject === project ? 'check' : 'folder',project.name,() => { pick(project) },t('folder.count', { count: project.files.length })))}
      {item('plus',t('side.newProject'),() => { api.begin({ kind: 'create' }) })}
    </div>}
  </Modal>
}

/** Settings: display and input preferences, write mode, memory defaults, pins, data paths and shortcuts. */
import type { ReactNode } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SiminKey } from '../simin-locales.ts'
import { useShell } from '../shell-api.ts'
import { Icon, cx } from '../SiminIcons.tsx'
import { PageHead } from '../SiminWidgets.tsx'
import css from '../SiminShell.module.css'

function Row({ title, hint, children }: { title: string; hint?: string | undefined; children: ReactNode }) {
  return <div className={css.settingRow}>
    <span className={css.settingBody}><b>{title}</b>{hint !== undefined && <small>{hint}</small>}</span>
    {children}
  </div>
}
interface SegmentedProps<T extends string> {
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (next: T) => void
  label: string
}
function Segmented<T extends string>({ value, options, onChange, label }: SegmentedProps<T>) {
  return <div className={css.seg} role="radiogroup" aria-label={label}>{options.map(([key, text]) => <button key={key} type="button" role="radio" aria-checked={value === key} className={cx(value === key && css.segOn)} onClick={() => { onChange(key) }}>{text}</button>)}</div>
}
const SHORTCUTS: readonly (readonly [string, SiminKey])[] = [['⌘K', 'shortcut.palette'], ['⌘N', 'shortcut.new'], ['⌘T / ⌘W', 'shortcut.tabs'], ['⌘[ / ⌘]', 'shortcut.history'], ['⌘\\', 'shortcut.sidebar'], ['/ @', 'shortcut.composer'], ['Esc', 'shortcut.escape']]

/**
 * Render the settings tab.
 * @returns the settings page.
 */
export function SettingsPage() {
  const api = useShell()
  const { t, prefs, snapshot } = api
  const settings = snapshot.settings
  const toggle = (key: 'remember' | 'autoOpen' | 'reduced', label: SiminKey) => <Switch className={css.switch} label={t(label)} checked={prefs[key]} onChange={(checked) => { api.setPrefs({ ...prefs, [key]: checked }) }} />
  return <div className={css.page}>
    <PageHead title={t('tab.settings')} lead={t('settings.lead')} />
    <div className={css.settings}>
      <section className={css.settingCard}><h3>{t('settings.appearance')}</h3>
        <Row title={t('reduced')} hint={t('settings.reducedHint')}>{toggle('reduced', 'reduced')}</Row>
        <Row title={t('settings.collapse')} hint={t('settings.collapseHint')}><Switch className={css.switch} label={t('settings.collapse')} checked={api.sidebarCollapsed} onChange={api.toggleSidebar} /></Row>
      </section>
      <section className={css.settingCard}><h3>{t('settings.conversation')}</h3>
        <Row title={t('sendMode')} hint={t(prefs.sendMode === 'enter' ? 'sendEnter' : 'sendMod')}><Segmented label={t('sendMode')} value={prefs.sendMode} options={[['enter', 'Enter'], ['modEnter', '⌘ Enter']]} onChange={(sendMode) => { api.setPrefs({ ...prefs, sendMode }) }} /></Row>
        <Row title={t('settings.writeMode')} hint={t(settings.readOnly ? 'mode.readOnlyHint' : 'mode.confirmHint')}><Segmented label={t('settings.writeMode')} value={settings.readOnly ? 'readOnly' : 'confirm'} options={[['confirm', t('mode.confirm')], ['readOnly', t('mode.readOnly')]]} onChange={(mode) => { api.saveSettings({ readOnly: mode === 'readOnly' }) }} /></Row>
        <Row title={t('autoOpen')}>{toggle('autoOpen', 'autoOpen')}</Row>
        <Row title={t('modelSettings')} hint={t('modelHint')}><button type="button" className={css.btnSm} onClick={() => { window.dispatchEvent(new CustomEvent('aipm-open-settings', { detail: 'models' })) }}>{t('openSettings')}<Icon name="chevR" size={12} /></button></Row>
        <Row title={t('menu.automations')} hint={t('settings.automationsHint')}><button type="button" className={css.btnSm} onClick={(event) => { api.navigate('automations', event) }}>{t('settings.open')}</button></Row>
      </section>
      <section className={css.settingCard}><h3>{t('settings.memory')}</h3>
        <Row title={t('settings.memoryDefault')} hint={t('settings.memoryDefaultHint')}><Switch className={css.switch} label={t('settings.memoryDefault')} checked={!settings.memoryOff} onChange={(checked) => { api.saveSettings({ memoryOff: !checked }) }} /></Row>
        <Row title={t('settings.memorySuggest')} hint={t('settings.memorySuggestHint')}><Switch className={css.switch} label={t('settings.memorySuggest')} checked={settings.memorySuggest} onChange={(checked) => { api.saveSettings({ memorySuggest: checked }) }} /></Row>
        <Row title={t('menu.memory')}><button type="button" className={css.btnSm} onClick={(event) => { api.navigate('memory', event) }}>{t('settings.open')}</button></Row>
      </section>
      <section className={css.settingCard}><h3>{t('settings.pins')}</h3>
        <Row title={t('remember')}>{toggle('remember', 'remember')}</Row>
        <Row title={t('settings.pins')} hint={t('settings.pinsHint', { count: api.pins.length })}><button type="button" className={css.btnSm} onClick={api.resetPins}>{t('settings.resetPins')}</button></Row>
      </section>
      <section className={css.settingCard}><h3>{t('workspace')}</h3>
        <Row title={t('localHint')} hint={snapshot.root}><button type="button" className={css.btnSm} onClick={() => { api.copy(snapshot.root) }}><Icon name="copy" size={12} />{t('pathCopy')}</button></Row>
        <Row title={t('tab.trash')} hint={t('settings.trashHint')}><button type="button" className={css.btnSm} onClick={(event) => { api.navigate('trash', event) }}>{t('settings.open')}</button></Row>
      </section>
      <section className={css.settingCard}><h3>{t('settings.shortcuts')}</h3>
        {SHORTCUTS.map(([keys, label]) => <Row key={label} title={t(label)}><span className={css.kbd}>{keys}</span></Row>)}
      </section>
    </div>
  </div>
}

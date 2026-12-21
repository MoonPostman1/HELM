/**
 * Workbench keyboard commands. They register with the window's shortcut
 * service, so Desktop's native keyboard bridge, the native menu and Web DOM
 * input all reach them, and they run against the mounted LZX shell.
 */
import { closeTopModal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ShortcutBinding, ShortcutCommand, ShortcutCommandId, Shortcuts } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { zh } from './shortcut-locales.ts'

/** A workbench action a keyboard command asks the shell to perform. */
export type SiminCommand = 'palette' | 'newChat' | 'newTab' | 'closeTab' | 'back' | 'forward' | 'toggleSidebar'

const handlers = new Set<(command: SiminCommand) => void>()
/**
 * Receive keyboard commands while the shell is mounted.
 * @param handler - shell action dispatcher.
 * @returns disposer removing the handler.
 */
export function onSiminCommand(handler: (command: SiminCommand) => void): () => void {
  handlers.add(handler)
  return () => { handlers.delete(handler) }
}

type Modifiers = ShortcutBinding['modifiers']
interface Definition { id: string; command: SiminCommand; label: keyof typeof zh; code: string; web: Modifiers; modals: readonly string[] }
// Desktop uses Mod+<key>; Web follows the browser-safe Mod+Alt convention except Mod+\, which Web admits.
const DEFINITIONS: readonly Definition[] = [
  { id: 'LZX.palette', command: 'palette', label: 'palette', code: 'KeyK', web: ['primary', 'alt'], modals: ['other'] },
  { id: 'LZX.chat.new', command: 'newChat', label: 'newChat', code: 'KeyN', web: ['primary', 'alt'], modals: [] },
  { id: 'LZX.tab.new', command: 'newTab', label: 'newTab', code: 'KeyT', web: ['primary', 'alt'], modals: [] },
  { id: 'LZX.tab.close', command: 'closeTab', label: 'closeTab', code: 'KeyW', web: ['primary', 'alt'], modals: ['settings', 'shortcuts', 'other'] },
  { id: 'LZX.history.back', command: 'back', label: 'back', code: 'BracketLeft', web: ['primary', 'alt'], modals: [] },
  { id: 'LZX.history.forward', command: 'forward', label: 'forward', code: 'BracketRight', web: ['primary', 'alt'], modals: [] },
  // The layout's left-sidebar command toggles the LZX sidebar while the shell is mounted.
  { id: 'sidebar.left.toggle', command: 'toggleSidebar', label: 'toggle', code: 'Backslash', web: ['primary'], modals: [] },
]

/**
 * Register the workbench commands.
 * @param shortcuts - window-local command registry.
 * @param t - layout command labels.
 * @param fallback - runs a command while no shell is mounted; only the sidebar toggle has one.
 * @returns disposer removing every command.
 */
export function registerSiminShortcuts(shortcuts: Pick<Shortcuts, 'register'>, t: (key: keyof typeof zh) => string,
  fallback: Partial<Record<SiminCommand, () => void>> = {}): () => void {
  const disposers = DEFINITIONS.map((definition) => {
    const desktop: ShortcutBinding = { code: definition.code, modifiers: ['primary'] }
    const web: ShortcutBinding = { code: definition.code, modifiers: definition.web }
    const command: ShortcutCommand = {
      id: definition.id as ShortcutCommandId, label: () => t(definition.label), aliases: [definition.command],
      defaults: { 'desktop:macos': desktop, 'desktop:windows': desktop, 'desktop:linux': desktop, 'web:macos': web, 'web:windows': web },
      regions: ['page', 'editable', 'terminal'], modals: definition.modals,
      resolve: ({ modal }) => {
        // Mod+W closes the foreground dialog before any tab.
        if (definition.command === 'closeTab' && modal !== null) return { status: 'handled', run: () => { closeTopModal(document) } }
        if (handlers.size === 0) {
          const run = fallback[definition.command]
          return run === undefined ? { status: 'pass' } : { status: 'handled', run }
        }
        return { status: 'handled', run: () => { for (const handler of [...handlers]) handler(definition.command) } }
      },
    }
    return shortcuts.register(command)
  })
  return () => { for (const dispose of disposers.reverse()) dispose() }
}

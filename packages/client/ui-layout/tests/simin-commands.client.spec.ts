// @vitest-environment jsdom
/** Workbench commands registered with the window's shortcut service. */
import { createElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ShortcutCommandId, ShortcutGesture } from '@deepseek-ai/dsh-client-shortcuts/client'
import { ShortcutRegistry } from '../../shortcuts/src/client/registry.ts'
import { onSiminCommand, registerSiminShortcuts } from '../src/client/simin-commands.ts'
import type { SiminCommand } from '../src/client/simin-commands.ts'

const gesture = (code: string, rest: Partial<ShortcutGesture> = {}): ShortcutGesture => ({
  code, control: false, alt: false, shift: false, meta: true, repeat: false, composing: false, defaultPrevented: false, ...rest,
})
const page = { region: 'page', modal: null, target: null } as const
const releases: (() => void)[] = []
afterEach(() => { for (const release of releases.splice(0).reverse()) release(); cleanup() })

describe('LZX keyboard commands', () => {
  it('delivers the Desktop defaults to the mounted shell', () => {
    const registry = new ShortcutRegistry('desktop', 'macos')
    releases.push(registerSiminShortcuts({ register: command => registry.register(command) }, key => key))
    const seen: SiminCommand[] = []
    releases.push(onSiminCommand((command) => { seen.push(command) }))
    for (const code of ['KeyK', 'KeyN', 'KeyT', 'KeyW', 'BracketLeft', 'BracketRight', 'Backslash']) {
      expect(registry.dispatch(gesture(code), page, vi.fn()).status).toBe('handled')
    }
    expect(seen).toEqual(['palette', 'newChat', 'newTab', 'closeTab', 'back', 'forward', 'toggleSidebar'])
    expect(registry.catalog.getSnapshot().find(row => row.id === 'LZX.tab.close')?.keys).toEqual(['⌘', 'W'])
  })

  it('publishes browser-safe Web defaults', () => {
    const registry = new ShortcutRegistry('web', 'macos')
    releases.push(registerSiminShortcuts({ register: command => registry.register(command) }, key => key))
    expect(Object.fromEntries(registry.catalog.getSnapshot().map(row => [row.id, row.aria]))).toEqual({
      'LZX.palette': 'Alt+Meta+K', 'LZX.chat.new': 'Alt+Meta+N', 'LZX.tab.new': 'Alt+Meta+T', 'LZX.tab.close': 'Alt+Meta+W',
      'LZX.history.back': 'Alt+Meta+[', 'LZX.history.forward': 'Alt+Meta+]', 'sidebar.left.toggle': 'Meta+\\',
    })
  })

  it('passes keys through without a shell, except the sidebar toggle fallback', () => {
    const registry = new ShortcutRegistry('desktop', 'macos')
    const toggle = vi.fn()
    releases.push(registerSiminShortcuts({ register: command => registry.register(command) }, key => key, { toggleSidebar: toggle }))
    expect(registry.dispatch(gesture('KeyK'), page, vi.fn()).status).toBe('pass')
    expect(registry.dispatch(gesture('Backslash'), page, vi.fn()).status).toBe('handled')
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('closes the foreground dialog before the tab and removes every command on disposal', () => {
    const registry = new ShortcutRegistry('desktop', 'macos')
    const release = registerSiminShortcuts({ register: command => registry.register(command) }, key => key)
    const seen = vi.fn()
    releases.push(onSiminCommand(seen))
    const closeModal = vi.fn()
    render(createElement(Modal, { open: true, title: 'Settings', shortcutModal: 'settings', closeLabel: 'Close', onClose: closeModal }))
    registry.invoke('LZX.tab.close' as ShortcutCommandId, { ...page, modal: 'settings' })
    expect(closeModal).toHaveBeenCalledOnce()
    expect(seen).not.toHaveBeenCalled()
    release()
    expect(registry.catalog.getSnapshot()).toEqual([])
  })
})

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConnectionTest } from '../src/client/ConnectionTest.tsx'
import { zh } from '../src/client/locales.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('loads IDs without sending a prompt, then probes only the selected saved model', async () => {
  const http = vi.fn<(url: string, init: { body: string }) => Promise<Pick<Response, 'ok' | 'json'>>>()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ models: ['default', 'new'] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', elapsed: 52 }) })
  vi.stubGlobal('fetch', http)
  render(<ConnectionTest provider="local" t={key => zh[key]} />)
  expect(http).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('测试连接'))
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'new' } })
  expect(http).toHaveBeenCalledTimes(1)
  expect(JSON.parse(http.mock.calls[0]?.[1].body ?? 'null')).toEqual({ provider: 'local' })
  fireEvent.click(screen.getByText('发送测试'))
  expect(await screen.findByText('连接成功 · 52 ms')).toBeTruthy()
  expect(JSON.parse(http.mock.calls[1]?.[1].body ?? 'null')).toEqual({ provider: 'local', model: 'new' })
})

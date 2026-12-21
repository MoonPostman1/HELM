// @vitest-environment jsdom
/** LZX long-term memory rows: source reading, the Chat Definition match and the compact purple row. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { MessageId } from '@deepseek-ai/dsh-llm/brand'
import { SessionSeq } from '@deepseek-ai/dsh-session/types'
import type { ChatNode } from '../src/client/contract/chat-nodes.ts'
import { TURN_PROCESS_INDEPENDENT_KINDS } from '../src/client/contract/turn-process.ts'
import { SiminMemoryNodeView } from '../src/client/chat/SiminMemoryNodeView.tsx'
import { siminMemoryDefinition, siminMemorySnapshot } from '../src/client/conversation-nodes/simin-memory.ts'
import { zh } from '../src/client/locale.ts'

afterEach(cleanup)

const TEXT = '长期记忆（智能客服 Agent 8 条、关于你 9 条）……'

function memoryNode(counts: { me: number; project: number }, project?: string): ChatNode<'LZX-memory'> {
  return {
    key: 'LZX-memory:m', kind: 'LZX-memory', id: 'm', target: 'chat',
    anchorSeq: 5, location: { kind: 'unresolved' }, visibility: 'visible',
    data: { seq: 5, time: 1, text: TEXT, counts, ...project === undefined ? {} : { project } },
  }
}

describe('LZX memory snapshot rows', () => {
  it('reads counts and project from a simin-memory source and ignores other sources', () => {
    const source = { kind: 'simin-memory', form: 'snapshot', counts: { me: 9, project: 8 }, project: '智能客服 Agent', sections: [] }
    expect(siminMemorySnapshot(source, [{ type: 'text', text: TEXT }]))
      .toEqual({ text: TEXT, counts: { me: 9, project: 8 }, project: '智能客服 Agent' })
    expect(siminMemorySnapshot({ kind: 'simin-memory', counts: { me: -1 } }, [])).toEqual({ text: '', counts: { me: 0, project: 0 } })
    expect(siminMemorySnapshot({ kind: 'user' }, [])).toBeNull()
    expect(siminMemorySnapshot(null, [])).toBeNull()
  })

  it('matches only appended simin-memory user messages and stays outside the Turn process', () => {
    const event = (source: unknown) => ({
      type: 'user/message' as const, seq: SessionSeq(5), time: 1, surfaceOp: 'append' as const,
      data: { id: MessageId('m'), role: 'user' as const, source, content: [] },
    })
    type Event = Parameters<typeof siminMemoryDefinition.match>[0]
    const match = (source: unknown): unknown => siminMemoryDefinition.match(event(source) as Event)
    expect(match({ kind: 'simin-memory', counts: { me: 1, project: 0 } })).toEqual({ id: 'm', role: 'start' })
    expect(match({ kind: 'user' })).toBeNull()
    expect(TURN_PROCESS_INDEPENDENT_KINDS.has('LZX-memory')).toBe(true)
  })

  it('renders carried memory as one purple row that expands to the logged text', () => {
    const view = render(<SiminMemoryNodeView node={memoryNode({ me: 9, project: 8 }, '智能客服 Agent')} t={makeTranslate(zh)} />)
    const button = view.getByRole('button')
    expect(button.textContent).toBe('带上记忆 · 智能客服 Agent 8 条、关于你 9 条')
    expect(view.queryByText(TEXT)).toBeNull()
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(view.getByText(TEXT)).toBeTruthy()
  })

  it('names personal memory alone outside a project and a withdrawal as a muted line', () => {
    const personal = render(<SiminMemoryNodeView node={memoryNode({ me: 3, project: 0 })} t={makeTranslate(zh)} />)
    expect(personal.getByRole('button').textContent).toBe('带上记忆 · 关于你 3 条')
    personal.unmount()
    const off = render(<SiminMemoryNodeView node={memoryNode({ me: 0, project: 0 }, '客服')} t={makeTranslate(zh)} />)
    expect(off.getByRole('button').textContent).toBe('这个对话不带记忆')
  })
})

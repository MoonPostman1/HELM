/**
 * One mounted conversation for every tab. The `main` slot renders once into a
 * stable element whose wrapper holds nothing else; tabs that show the
 * conversation move that element into their own container, so switching tabs
 * moves DOM instead of remounting the conversation and its composer state.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MarkdownLayoutProvider, type MarkdownLayout } from '@deepseek-ai/dsh-client-ui-primitives'

interface ChatHostValue {
  host: HTMLDivElement | null
  park: HTMLDivElement | null
  setLayout: (layout: MarkdownLayout | null) => void
}
const ChatHostContext = createContext<ChatHostValue | null>(null)

/**
 * Own the conversation element and its parking place.
 * @param props - conversation node, host and parking classes, and the tree that places it.
 * @returns the provider with the parked conversation after its children.
 */
export function ChatHostProvider({ chat, className, parkClassName, children }: {
  chat: ReactNode
  className: string
  parkClassName: string
  children: ReactNode
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [park, setPark] = useState<HTMLDivElement | null>(null)
  const [layout, setLayout] = useState<MarkdownLayout | null>(null)
  const value = useMemo(() => ({ host, park, setLayout }), [host, park])
  return <ChatHostContext.Provider value={value}>
    {children}
    {/* The wrapper owns exactly one child, so React never inserts a sibling relative to a moved host. */}
    <div ref={setPark} className={parkClassName} data-simin-chat-park="">
      <div ref={setHost} className={className} data-simin-chat-host=""><MarkdownLayoutProvider value={layout}>{chat}</MarkdownLayoutProvider></div>
    </div>
  </ChatHostContext.Provider>
}

/**
 * Place the shared conversation inside this container while mounted.
 * @param props - Container class and optional Markdown controls for the mounted conversation.
 * @returns the container; the conversation returns to its parking place on unmount.
 */
export function ChatSlot({ className, layout = null }: { className?: string | undefined; layout?: MarkdownLayout | null }) {
  const owner = useContext(ChatHostContext)
  const ref = useRef<HTMLDivElement | null>(null)
  // DOM relocation keeps the original React ancestry. Publish controls separately
  // so changing a document action cannot move or remount the composer.
  useLayoutEffect(() => {
    if (!owner || !layout) return
    owner.setLayout(layout)
    return () => { owner.setLayout(null) }
  }, [owner, layout])
  useLayoutEffect(() => {
    if (!owner) return
    const { host, park } = owner
    const element = ref.current
    if (host === null || park === null || element === null) return
    element.appendChild(host)
    return () => {
      if (host.parentNode === element) park.appendChild(host)
    }
  }, [owner])
  return <div ref={ref} className={className} data-simin-chat-slot="" />
}

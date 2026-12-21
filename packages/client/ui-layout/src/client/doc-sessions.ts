/**
 * The topic conversation of each document tab, remembered in localStorage by
 * project workspace path and file name so later opens reuse it.
 */
const KEY = 'aipm.simin.docSessions.v1'

function load(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch (error: unknown) { void error /* unreadable storage starts over */; return {} }
}
const entryKey = (path: string, file: string): string => `${path}\n${file}`

/**
 * The remembered conversation of a document.
 * @param path - project workspace path.
 * @param file - document file name.
 * @returns the Session id, if one was remembered.
 */
export function rememberedDocSession(path: string, file: string): string | undefined {
  return load()[entryKey(path, file)]
}
/**
 * Remember a document's conversation. A Session belongs to one document: other documents remembering the same id forget it.
 * @param path - project workspace path.
 * @param file - document file name.
 * @param sessionId - the conversation's Session id.
 */
export function rememberDocSession(path: string, file: string, sessionId: string): void {
  const key = entryKey(path, file)
  const next = Object.fromEntries(Object.entries(load()).filter(([entry, id]) => entry === key || id !== sessionId))
  next[key] = sessionId
  try { localStorage.setItem(KEY, JSON.stringify(next)) }
  catch (error: unknown) { void error /* storage full or blocked: the next open starts a new conversation */ }
}

// Opening drafts queued for a document tab's next conversation request (stage co-writing).
const queued = new Map<string, string>()
/**
 * Queue the draft a document tab's conversation opens with; the tab then starts a new conversation.
 * @param path - project workspace path.
 * @param file - document file name.
 * @param draft - input text to prefill.
 */
export function queueDocDraft(path: string, file: string, draft: string): void { queued.set(entryKey(path, file), draft) }
/**
 * Take the queued opening draft of a document tab.
 * @param path - project workspace path.
 * @param file - document file name.
 * @returns the draft, removed from the queue, if one was queued.
 */
export function takeDocDraft(path: string, file: string): string | undefined {
  const key = entryKey(path, file)
  const draft = queued.get(key)
  queued.delete(key)
  return draft
}

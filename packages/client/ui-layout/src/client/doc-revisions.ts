/**
 * Inline revisions: a proposal's `before` and `after` texts split into
 * unchanged runs and changed hunks, per-hunk decisions merged back into a
 * document, and the `/aipm/decide` payload for a set of decisions.
 */

/** One run of a revision: unchanged lines, or a hunk replacing `removed` lines with `added` lines. */
export type SiminRevisionPart =
  | { kind: 'same'; lines: string[] }
  | { kind: 'change'; id: number; removed: string[]; added: string[] }
/** A changed hunk. */
export type SiminRevisionHunk = Extract<SiminRevisionPart, { kind: 'change' }>
/** The user's decision on one hunk. */
export type SiminHunkDecision = 'accept' | 'reject'
/** Decisions by hunk id; absent hunks are undecided. */
export type SiminHunkDecisions = Readonly<Record<number, SiminHunkDecision>>
/** Body of `POST /aipm/decide`. */
export interface SiminDecidePayload { id: string; allow: boolean; merged?: string }
/** One span of an inline word diff. */
export interface SiminInlineSpan { kind: 'same' | 'del' | 'ins'; text: string }

// Largest LCS table built before a changed region falls back to one hunk.
const LINE_CELLS = 4_000_000
const TOKEN_CELLS = 250_000

/**
 * Longest-common-subsequence alignment of two sequences.
 * @param a - old items.
 * @param b - new items.
 * @param limit - largest table size.
 * @returns matched index pairs in order, or null when the table would exceed `limit`.
 */
function align<T>(a: readonly T[], b: readonly T[], limit: number): [number, number][] | null {
  const n = a.length
  const m = b.length
  if (n === 0 || m === 0) return []
  if (n * m > limit) return null
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j]
        ? (table[(i + 1) * width + j + 1] ?? 0) + 1
        : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + j + 1] ?? 0)
    }
  }
  const pairs: [number, number][] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { pairs.push([i, j]); i++; j++ }
    else if ((table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0)) i++
    else j++
  }
  return pairs
}

/**
 * Split a proposal into unchanged runs and changed hunks by line.
 * @param before - current document text, or null for a new file.
 * @param after - proposed text.
 * @returns parts in document order; hunk ids count from 0. A new file is one hunk adding every line.
 */
export function siminRevisionParts(before: string | null, after: string): SiminRevisionPart[] {
  if (before === null) return [{ kind: 'change', id: 0, removed: [], added: after.split('\n') }]
  if (before === after) return [{ kind: 'same', lines: before.split('\n') }]
  const a = before.split('\n')
  const b = after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
  const parts: SiminRevisionPart[] = []
  let id = 0
  const same = (lines: string[]): void => {
    if (lines.length === 0) return
    const last = parts.at(-1)
    if (last?.kind === 'same') last.lines.push(...lines)
    else parts.push({ kind: 'same', lines })
  }
  const change = (removed: string[], added: string[]): void => {
    if (removed.length > 0 || added.length > 0) parts.push({ kind: 'change', id: id++, removed, added })
  }
  same(a.slice(0, start))
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const pairs = align(midA, midB, LINE_CELLS)
  if (pairs === null) change(midA, midB)
  else {
    let i = 0
    let j = 0
    for (const [pi, pj] of pairs) {
      change(midA.slice(i, pi), midB.slice(j, pj))
      same([midA[pi] ?? ''])
      i = pi + 1
      j = pj + 1
    }
    change(midA.slice(i), midB.slice(j))
  }
  same(a.slice(endA))
  return parts
}

/**
 * The changed hunks of a revision.
 * @param parts - revision parts.
 * @returns hunks in document order.
 */
export function siminRevisionHunks(parts: readonly SiminRevisionPart[]): SiminRevisionHunk[] {
  return parts.filter((part): part is SiminRevisionHunk => part.kind === 'change')
}

/**
 * Apply per-hunk decisions.
 * @param parts - revision parts.
 * @param decisions - decisions by hunk id; undecided hunks keep the original lines.
 * @returns the merged document text.
 */
export function siminMergeRevision(parts: readonly SiminRevisionPart[], decisions: SiminHunkDecisions): string {
  return parts.flatMap(part => part.kind === 'same' ? part.lines : decisions[part.id] === 'accept' ? part.added : part.removed).join('\n')
}

/**
 * The decide request for a fully decided revision.
 * @param id - proposal id.
 * @param parts - revision parts.
 * @param decisions - a decision for every hunk.
 * @returns `allow: true` when every hunk is accepted, `allow: false` when every hunk is rejected,
 * otherwise `allow: true` with the merged text.
 */
export function siminDecidePayload(id: string, parts: readonly SiminRevisionPart[], decisions: SiminHunkDecisions): SiminDecidePayload {
  const hunks = siminRevisionHunks(parts)
  if (hunks.every(hunk => decisions[hunk.id] === 'accept')) return { id, allow: true }
  if (hunks.every(hunk => decisions[hunk.id] !== 'accept')) return { id, allow: false }
  return { id, allow: true, merged: siminMergeRevision(parts, decisions) }
}

// CJK characters compare one by one; other text compares by word, space run or symbol.
const TOKEN = /[぀-ヿ㐀-鿿豈-﫿＀-￯]|[\p{L}\p{N}_]+|\s+|[^\s\p{L}\p{N}_]/gu

/**
 * Word-level diff of a hunk's removed and added text for display.
 * @param removed - removed text.
 * @param added - added text.
 * @returns spans in order, or null when the texts share too little to read as one edited passage.
 */
export function siminInlineDiff(removed: string, added: string): SiminInlineSpan[] | null {
  const a = removed.match(TOKEN) ?? []
  const b = added.match(TOKEN) ?? []
  const pairs = align(a, b, TOKEN_CELLS)
  if (pairs === null) return null
  const shared = pairs.reduce((sum, [i]) => sum + (a[i]?.length ?? 0), 0)
  if (shared < Math.min(removed.length, added.length) * 0.4) return null
  const spans: SiminInlineSpan[] = []
  const push = (kind: SiminInlineSpan['kind'], text: string): void => {
    if (text === '') return
    const last = spans.at(-1)
    if (last?.kind === kind) last.text += text
    else spans.push({ kind, text })
  }
  let i = 0
  let j = 0
  for (const [pi, pj] of pairs) {
    push('del', a.slice(i, pi).join(''))
    push('ins', b.slice(j, pj).join(''))
    push('same', a[pi] ?? '')
    i = pi + 1
    j = pj + 1
  }
  push('del', a.slice(i).join(''))
  push('ins', b.slice(j).join(''))
  return spans
}

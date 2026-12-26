/** Local, bounded source indexing. No code execution, file contents or absolute paths in the report. */
import type { HelmTranslate } from './helm-model.ts'

const categories = ['claim', 'entry', 'logic', 'guard', 'test'] as const
type Category = typeof categories[number]
interface Index { count: number; skipped: number; failed: boolean; hits: Record<Category, string[]> }
const skippedDir = /^(?:node_modules|coverage|vendor|build|target|deriveddata|out|dist|bin|tmp|cache|projects|private|data|logs?)$/iu
const privateDir = /^(?:customers|user-?data|__pycache__|fixtures?|tests?[-_]results|credentials?|backups?|secrets?|keys?)$/iu
const sensitive = /secret|credentials?|password|api[-_.]?key|private[-_.]?key|auth[-_.]?token|config\.local|\.min\.|^env\./iu
function ignored(name: string) {
  return name.split('/').some(s => s.startsWith('.')
    || /\.(?:app|framework)$/iu.test(s) || skippedDir.test(s) || privateDir.test(s) || sensitive.test(s))
}
const sourceFile = /\.(?:[cm]?[jt]sx?|py|swift|m|rs|go|java|kt|php|vue|svelte|html?|rb|tsx|cs|md)$/iu
const privateLine = /(?:password|api[-_]?key|secret|access[-_]?token|private[-_]?key|bearer\s|sk-[a-z0-9]|https?:\/\/)/iu
const testFile = /(^|\/)(?:__tests__|tests?|spec)\/|(?:^|[./_-])(?:test|spec|tests)(?:[._/-])|(?:Test|Tests)\.\w+$/iu
const interfaceCode = /\b(?:onClick|onSubmit|addEventListener|IBAction|Button|NavigationLink|handleSubmit)\b|<(?:form|button)\b|@click\b/u
const functionName = /(?:\b(?:function|def|func|fn|class)\s+|\b(?:const|let)\s+(?=[\w$]+\s*=\s*(?:async\s*)?\())([\w$]{2,60})/u
const router = /\b(?:router\.(?:get|post|put|delete)|app\.(?:get|post|route))\s*\(/iu
const operations = /\b(?:fetch|ipcMain\.handle|save|insert|update|execute|writeFile|submit|persist|send)\s*\(/iu
const guard = /\b(?:authorize|checkPermission|hasPermission|requireAuth|validate|checkAccess|isAuthorized|canWrite|canEdit)\s*\(/iu

function inspect(index: Index, path: string, content: string) {
  const seen = new Set<Category>()
  const doc = /\.md$/iu.test(path)
  const test = testFile.test(path)
  for (const [i, raw] of content.split(/\r?\n/u).entries()) {
    if (raw.length > 1000 || privateLine.test(raw)) continue
    const line = raw.trim()
    if (!line || /^(?:\/\/|\/\*|\*|<!--)/u.test(line)) continue
    const add = (key: Category, symbol = '') => {
      if (seen.has(key) || index.hits[key].length >= 8) return
      seen.add(key)
      index.hits[key].push(path + '#' + String(i + 1) + (symbol ? ' · ' + symbol : ''))
    }
    if (doc) { if (/^#{1,4}\s/u.test(line)) add('claim'); continue }
    if (line.startsWith('#')) continue
    if (test) {
      if (/\b(?:test|it|describe|expect|assert)\s*[(.]|def test_|@Test|func test/u.test(line)) add('test')
      continue
    }
    if (/^(?:['"]|(?:const|let|var)\s+\w+\s*=\s*['"])/u.test(line)) continue
    const code = line.replace(/(['"\x60])(?:\\.|(?!\1).)*\1/gu, '')
    if (interfaceCode.test(code)) add('entry')
    if (guard.test(code) || /\bauthenticate\s*\(/iu.test(code)) add('guard')
    const symbol = functionName.exec(code)?.[1]
    const verb = /load|save|read|submit|apply|process|create|handle|send|delete|export|update|write|query|search|run/iu
    const namedAction = symbol && verb.test(symbol)
    if (operations.test(code) || router.test(code) || namedAction) {
      add('logic', symbol)
    }
  }
}

/**
 * Inspect selected files locally for references without executing the source.
 * @param files - only files explicitly selected by the user.
 * @param signal - cancelling a scan discards the result.
 * @returns a bounded in-memory index of file and line references.
 */
export async function scanSource(files: readonly File[], signal: AbortSignal): Promise<Index> {
  const index: Index = { count: 0, skipped: files.length, failed: false, hits: { claim: [], entry: [], logic: [], guard: [], test: [] } }
  let bytes = 0
  for (const file of files) {
    signal.throwIfAborted()
    if (index.count >= 400) break
    const name = file.webkitRelativePath || file.name
    if (name.length > 240 || /[\\\r\n\x60<>[\]()@]|(?:^|\/)[\w-]{36,}(?:\.|\/|$)/u.test(name) || name.startsWith('/')
      || !sourceFile.test(name) || ignored(name) || privateLine.test(name)
      || file.size > 524288 || bytes + file.size > 12582912) continue
    bytes += file.size
    try {
      const source = await file.text()
      signal.throwIfAborted()
      if (source.includes('\0')) continue
      inspect(index, name, source)
      index.count++
      index.skipped--
    } catch { signal.throwIfAborted(); index.failed = true }
  }
  return index
}

/**
 * Prepare references for review without including file bodies or sending a message.
 * @param index - local observations, never execution results.
 * @param t - locale.
 * @returns a hypothesis and review priorities for a user-confirmed draft.
 */
export function sourceDraft(index: Index, t: HelmTranslate): string {
  const parts = ['# ' + t('ship.sourceDraft'), t('ship.sourceBound'), t('ship.sourceQuestion')]
  for (const key of categories) {
    parts.push('## ' + t(`ship.${key}`), index.hits[key].join('\n') || t('ship.unknown'))
  }
  parts.push(t('ship.sourceTemplate', { entry: index.hits.entry[0] ?? t('ship.unknown'), logic: index.hits.logic[0] ?? t('ship.unknown') }),
    t('ship.firstRisk'), t('ship.secondRisk'))
  return parts.join('\n\n')
}

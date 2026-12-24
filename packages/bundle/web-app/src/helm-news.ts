/** Public feeds are fixed HTTPS origins. A tracked GitHub project can supply only the two repository path components. */
import { XMLParser } from 'fast-xml-parser'
import { HelmFileError } from './helm-fs.ts'

/** Built-in news sources available to the workbench. */
export const HELM_FEEDS = {
  qbit: ['量子位', 'https://www.qbitai.com/feed'],
  huggingface: ['Hugging Face', 'https://huggingface.co/blog/feed.xml'],
  openai: ['OpenAI', 'https://openai.com/news/rss.xml'],
} as const
/** A headline linked to its source and publication time. */
export interface NewsItem { title: string; url: string; source: string; at: number }

function asString(value: unknown): string {
  return typeof value === 'string' ? value.replace(/<[^>]*>/gu, ' ').replace(/\s+/gu, ' ').trim() : ''
}
function safeLink(value: unknown): string {
  try {
    const url = new URL(asString(value))
    return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 750 ? url.href : ''
  } catch { return '' }
}
interface Entry { title?: unknown; link?: unknown; updated?: unknown; published?: unknown; pubDate?: unknown }

/**
 * Normalize RSS and Atom to short, plain-text citations. Never forward article HTML or XML entities.
 * @param xml - Syndication feed response.
 * @param source - Source label for each citation.
 * @returns Headlines with links and publication times.
 */
export function parseHelmFeed(xml: string, source: string): NewsItem[] {
  if (/<!DOCTYPE|<!ENTITY/iu.test(xml)) throw new Error('invalidXml')
  const root = new XMLParser({ ignoreAttributes: false, parseTagValue: false, processEntities: false,
    stopNodes: ['*.description', '*.content:encoded', '*.content', '*.summary'],
    isArray: name => name === 'item' || name === 'entry',
  }).parse(xml) as { rss?: { channel?: { item?: Entry[] } }; feed?: { entry?: Entry[] } }
  if (!root.rss?.channel && !root.feed) throw new Error('invalidFeed')
  const items = root.rss?.channel?.item ?? root.feed?.entry ?? []
  return items.slice(0, 24).flatMap((row) => {
    const link: unknown = Array.isArray(row.link) ? row.link[0] : row.link
    const url = safeLink(link && typeof link === 'object' && '@_href' in link ? link['@_href'] : link)
    const title = asString(row.title).replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").slice(0, 250)
    const at = Date.parse(asString(row.pubDate ?? row.published ?? row.updated))
    return title && url ? [{ source, title, url, at: Number.isFinite(at) ? at : 0 }] : []
  })
}

/**
 * Validate the supported source list, including short owner/repository identifiers.
 * @param raw - User-selected feed names or repositories.
 * @returns Validated source identifiers.
 */
export function helmSources(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) throw new HelmFileError('invalidData')
  return [...new Set(raw.map((name: unknown) => {
    if (typeof name !== 'string' || (!Object.hasOwn(HELM_FEEDS, name) &&
      !/^[A-Za-z0-9][\w-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/u.test(name))) throw new HelmFileError('invalidData')
    return name
  }))]
}
async function download(source: string, url: string): Promise<NewsItem[]> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12_000),
    headers: { accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml' } })
  if (!response.ok || !response.body) throw new Error('unavailable')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const result = await reader.read()
      if (result.done) break
      size += result.value.length
      if (size > 3_000_000) throw new Error('oversize')
      chunks.push(result.value)
    }
  } finally { await reader.cancel() }
  return parseHelmFeed(Buffer.concat(chunks).toString(), source)
}

/**
 * Treat source failures independently and sort the deduplicated headlines by publication time.
 * @param sources - Validated source identifiers.
 * @param read - Fetch and parse one feed.
 * @returns Headlines and sources that could not be read.
 */
export async function helmNews(sources: string[], read = download): Promise<{ news: NewsItem[]; failed: string[] }> {
  const feeds = helmSources(sources).map(key => Object.hasOwn(HELM_FEEDS, key) ? HELM_FEEDS[key as keyof typeof HELM_FEEDS]
    : [key, 'https://github.com/' + key + '/releases.atom'] as const)
  const results = await Promise.allSettled(feeds.map(([name, url]) => read(name, url)))
  const failed = feeds.flatMap(([name], index) => results[index]?.status === 'rejected' ? [name] : [])
  if (failed.length === feeds.length) throw new HelmFileError('sourcesDown')
  const entries = results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
  const news = [...new Map(entries.map(row => [row.url, row])).values()].sort((a, b) => b.at - a.at).slice(0, 120)
  return { news, failed }
}

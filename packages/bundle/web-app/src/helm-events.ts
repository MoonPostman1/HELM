/** `/aipm/events` Server-Sent Events: debounced change notifications from disk watching and host mutations. */
import { mkdirSync, watch, type FSWatcher } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { isAbsolute, relative, sep } from 'node:path'
import type { HelmChangeScope, HelmFiles } from './helm-files.ts'

/** Event timing; both values are protocol tunables owned by the client contract. */
export interface HelmEventTiming {
  /** Delay that coalesces bursts of changes into one event per scope. */
  debounceMs: number
  /** Interval of SSE comment lines that keep idle connections open. */
  heartbeatMs: number
}
const DEFAULT_TIMING: HelmEventTiming = { debounceMs: 150, heartbeatMs: 25_000 }

/**
 * Classify a changed path relative to the projects root.
 * @param path - watcher-reported relative path, or null when unknown.
 * @returns the scope to publish, or null for the standalone-chat workspace and temporary files.
 */
export function helmChangeScope(path: string | null): HelmChangeScope | null {
  if (path === null) return 'projects'
  const parts = path.split(sep).join('/').split('/').filter(Boolean)
  if (parts[0] === '.helm') {
    if (parts[1] === 'proposals') return 'proposals'
    if (parts[1] === 'settings.json') return 'settings'
    if (parts[1]?.startsWith('memory') === true) return 'memory'
    if (parts[1] === 'home') return null
    return 'projects'
  }
  if (parts[1] === '.helm') {
    if (parts[2] === 'records.json') return 'records'
    if (parts[2] === 'memory.md') return 'memory'
    return 'projects'
  }
  const name = parts.at(-1) ?? ''
  if (/^\.helm-.*\.tmp$/u.test(name)) return null
  return 'projects'
}

/** An additional directory watched non-recursively while clients are connected. */
export interface HelmWatchRoot {
  /** Absolute directory; created on demand. */
  path: string
  /** Scope published for any change inside it. */
  scope: HelmChangeScope
}

/**
 * Owns SSE clients and, while any client is connected, one recursive watcher on the projects root plus one
 * watcher per extra root outside it.
 */
export class HelmEvents {
  private readonly clients = new Set<ServerResponse>()
  private readonly pending = new Set<HelmChangeScope>()
  private watcher: FSWatcher | undefined
  private extraWatchers: FSWatcher[] = []
  private unsubscribe: (() => void) | undefined
  private debounce: ReturnType<typeof setTimeout> | undefined
  private heartbeat: ReturnType<typeof setInterval> | undefined
  private closed = false
  /**
   * Initialize the event owner; nothing is watched until a client connects.
   * @param files - project filesystem owner whose host-made changes are also published.
   * @param timing - debounce and heartbeat intervals.
   * @param extraRoots - directories outside the projects root whose changes are also published; roots inside it are
   * already covered by the recursive watcher.
   */
  constructor(
    private readonly files: HelmFiles,
    private readonly timing: HelmEventTiming = DEFAULT_TIMING,
    private readonly extraRoots: readonly HelmWatchRoot[] = [],
  ) {}
  /** Number of connected SSE clients. */
  get size(): number { return this.clients.size }
  /**
   * Queue one scope for the next debounced event.
   * @param scope - changed scope.
   */
  queue(scope: HelmChangeScope): void {
    if (this.closed || this.clients.size === 0) return
    this.pending.add(scope)
    this.debounce ??= setTimeout(() => { this.flush() }, this.timing.debounceMs)
  }
  private flush(): void {
    this.debounce = undefined
    const scopes = [...this.pending]
    this.pending.clear()
    for (const scope of scopes) this.broadcast(`event: change\ndata: ${JSON.stringify({ scope })}\n\n`)
  }
  private broadcast(chunk: string): void {
    for (const res of [...this.clients]) {
      if (res.destroyed || res.writableEnded) { this.drop(res); continue }
      try { res.write(chunk) } catch (error: unknown) { void error /* a broken socket closes and drops itself */ }
    }
  }
  private start(): void {
    this.unsubscribe = this.files.subscribe((scope) => { this.queue(scope) })
    this.heartbeat = setInterval(() => { this.broadcast(': heartbeat\n\n') }, this.timing.heartbeatMs)
    try {
      mkdirSync(this.files.root, { recursive: true })
      this.watcher = watch(this.files.root, { recursive: true }, (_event, filename) => {
        const scope = helmChangeScope(filename)
        if (scope !== null) this.queue(scope)
      })
      this.watcher.on('error', (error: unknown) => {
        console.warn('LZX projects watcher stopped; host changes still publish:', error)
        this.watcher?.close()
        this.watcher = undefined
      })
    } catch (error: unknown) { console.warn('LZX projects watcher unavailable; host changes still publish:', error) }
    for (const extra of this.extraRoots) {
      const inside = relative(this.files.root, extra.path)
      if (!inside.startsWith('..') && !isAbsolute(inside)) continue
      try {
        mkdirSync(extra.path, { recursive: true, mode: 0o700 })
        const watcher = watch(extra.path, (_event, filename) => {
          if (filename !== null && /^\.helm-.*\.tmp$/u.test(filename)) return
          this.queue(extra.scope)
        })
        watcher.on('error', (error: unknown) => {
          console.warn(`LZX ${extra.scope} watcher stopped; host changes still publish:`, error)
          watcher.close()
          this.extraWatchers = this.extraWatchers.filter(item => item !== watcher)
        })
        this.extraWatchers.push(watcher)
      } catch (error: unknown) { console.warn(`LZX ${extra.scope} watcher unavailable; host changes still publish:`, error) }
    }
  }
  private stop(): void {
    this.unsubscribe?.()
    this.unsubscribe = undefined
    this.watcher?.close()
    this.watcher = undefined
    for (const watcher of this.extraWatchers) watcher.close()
    this.extraWatchers = []
    if (this.heartbeat !== undefined) clearInterval(this.heartbeat)
    this.heartbeat = undefined
    if (this.debounce !== undefined) clearTimeout(this.debounce)
    this.debounce = undefined
    this.pending.clear()
  }
  private drop(res: ServerResponse): void {
    if (!this.clients.delete(res)) return
    if (this.clients.size === 0) this.stop()
  }
  /**
   * Hold one SSE response open until the client disconnects or the owner closes.
   * @param res - response that receives `event: change` lines; its close ends the subscription.
   */
  connect(res: ServerResponse): void {
    if (this.closed) {
      res.writeHead(503, { 'cache-control': 'no-store' })
      res.end()
      return
    }
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.write('retry: 3000\n\n')
    const first = this.clients.size === 0
    this.clients.add(res)
    if (first) this.start()
    res.once('close', () => { this.drop(res) })
  }
  /** Stop watching and end every connected response; later connections are refused. */
  close(): void {
    this.closed = true
    const clients = [...this.clients]
    this.clients.clear()
    this.stop()
    for (const res of clients) res.end()
  }
}

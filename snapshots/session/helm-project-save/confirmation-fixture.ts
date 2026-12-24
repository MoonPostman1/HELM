/** Deterministic user confirmation for a recorded HELM tool proposal. */
import type { Context } from '@deepseek-ai/cordis'
import { basename, dirname } from 'node:path'
import { HelmFiles } from '../../../packages/bundle/web-app/src/helm-files.ts'
import { HelmDocs } from '../../../packages/bundle/web-app/src/helm-meta.ts'
import { HelmProposals, installHelmProposals } from '../../../packages/bundle/web-app/src/helm-proposals.ts'

/**
 * Install deterministic user confirmation for this snapshot fixture.
 * @param ctx - shipped profile context; the fixture alone supplies the user's affirmative decision.
 */
export function apply(ctx: Context): void {
  const cwd = process.cwd()
  const files = new HelmFiles(dirname(cwd))
  const proposals = new HelmProposals(files)
  installHelmProposals(ctx, proposals, new HelmDocs(files))
  ctx.effect(() => {
    let running = false
    const timer = setInterval(() => {
      if (running) return
      running = true
      void proposals.list().then(async items => {
        const pending = items.find(item => item.project === basename(cwd) && item.status === 'pending')
        if (pending !== undefined) await proposals.decide(pending.id, true)
      }).catch((error: unknown) => { console.warn('HELM fixture confirmation:', error) }).finally(() => { running = false })
    }, 100)
    return () => { clearInterval(timer) }
  }, 'HELM fixture: deterministic confirmation')
}

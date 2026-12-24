/** Short, explicit model probes through the same adapters and credentials used by conversations. */
import type { LlmRuntime } from '@deepseek-ai/dsh-llm'
import { HelmFileError } from './helm-fs.ts'

type Routes = Pick<LlmRuntime, 'listModels' | 'listProviders' | 'stream'>

function classify(reason: unknown): string {
  const info = reason !== null && typeof reason === 'object' ? reason as { code?: unknown; status?: unknown; httpStatus?: unknown; message?: unknown } : {}
  const label = [info.code, info.status, info.httpStatus, info.message].join(' ')
  if (/401|403|auth|api.key|permission/iu.test(label)) return 'auth'
  if (/429|402|quota|rate.limit|balance/iu.test(label)) return 'quota'
  if (/timeout|timed.out/iu.test(label)) return 'timeout'
  return 'failed'
}

/**
 * Expose saved model IDs or probe exactly one known route. Never return provider errors or response bodies.
 * @param llm - Registered model routes, if configured.
 * @param data - List or test request.
 * @returns Route list or sanitized test result.
 */
export async function helmModelTest(llm: Routes | undefined, data: Record<string, unknown>): Promise<object> {
  const provider = data.provider
  if (!llm || typeof provider !== 'string' || !llm.listProviders().some(row => row.id === provider)) return { status: 'missing', models: [] }
  const signal = AbortSignal.timeout(25_000)
  try {
    const models = (await llm.listModels(provider)).map(row => row.id)
    const model = data.model
    if (model === undefined) return { models }
    if (typeof model !== 'string' || !models.includes(model)) throw new HelmFileError('invalidData')
    const start = Date.now()
    let text = false
    for await (const chunk of llm.stream({ provider, model, signal, maxTokens: 64,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK only.' }] }],
    })) {
      if (chunk.type === 'text-delta' && chunk.text.trim()) text = true
      if (chunk.type === 'block-end' && chunk.block.type === 'text' && chunk.block.text.trim()) text = true
      if (chunk.type === 'finish') {
        if (chunk.reason.kind === 'error' || chunk.reason.kind === 'aborted') return { status: signal.aborted ? 'timeout' : classify(chunk.reason.failure) }
        if (text) return { status: 'ok', elapsed: Date.now() - start }
      }
    }
    return { status: signal.aborted ? 'timeout' : 'failed' }
  } catch (error: unknown) {
    if (error instanceof HelmFileError) throw error
    return { status: signal.aborted ? 'timeout' : classify(error) }
  }
}

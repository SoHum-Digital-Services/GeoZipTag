// Helpers shared by the app (public) actions: rate limiting, the call context, and signing what an install is shown.
import type { Config, Ctx, Deps } from '../context.ts'
import type { Store } from '../store.ts'
import { fail } from '../util.ts'
import { notConfigured, resolveForInstall } from './common.ts'

const HOUR_MS = 3_600_000

/**
 * Counts this call against each bucket in its own committed transaction (a rejected call must still count, so this
 * cannot share the main transaction, which rolls back on an error). Throws 429 if any bucket is over its limit.
 */
export async function rateLimit(store: Store, now: Date, buckets: [string, number][]) {
  const windowStart = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS)
  const over = await store.tx(async (tx) => {
    if (Math.random() < 0.02) await tx.prune(new Date(now.getTime() - 2 * HOUR_MS))
    let exceeded = false
    for (const [bucket, max] of buckets) if ((await tx.bump(bucket, windowStart)) > max) exceeded = true
    return exceeded
  })
  if (over) throw fail(429, 'RATE_LIMITED', 'Too many requests. Try again later.')
}

export interface AppCall {
  deps: Deps
  now: Date
  body: Record<string, unknown>
  /** Raw source address, used only to key a rate-limit counter (as a keyed hash); never stored. */
  ip: string
  bearer: string | null
}

export async function signedOrNull(config: Config, ctx: Ctx, installId: string, accountId?: string) {
  const signable = await resolveForInstall(ctx, installId, accountId)
  if (!signable) return null
  if (!config.signer) throw notConfigured('The signing key')
  return await config.signer.sign(signable, ctx.now)
}

export const appCtx = (c: AppCall, tx: Ctx['tx']): Ctx => ({
  tx,
  now: c.now,
  actor: 'app',
  role: 'app',
  requestId: '-',
  config: c.deps.config,
})

// Paid Pro through Google Play (contract GEOZIPTAG_ENTITLEMENT_SHAPE 0.2, section 9): verify_store_purchase, the daily
// re-check of a purchase, and ending a place. The purchase token is a credential: it is encrypted before it is stored,
// is never put in a response, an error, an audit row or a log line, and is deleted when the last install holding a place ends.
import type { Ctx } from '../context.ts'
import { decryptToken, encryptToken, validPurchaseKey } from '../purchase_crypto.ts'
import { keyedHash } from '../signing.ts'
import type { EntitlementRow, PurchaseRow, StoreBlock, Tx } from '../store.ts'
import { DAY_MS, fail, iso } from '../util.ts'
import { notConfigured } from './common.ts'
import { type AppCall, appCtx, rateLimit, signedOrNull } from './support.ts'

/** One answer for an unknown token, a product that is not configured, another app's purchase, or a refunded one. */
const notValid = () => fail(422, 'PURCHASE_NOT_VALID', 'That purchase could not be verified.')
const unavailable = () => fail(503, 'STORE_UNAVAILABLE', 'Google Play could not be reached. Try again later.')

const endNow = (e: { starts_at: Date; ends_at: Date | null }, now: Date) =>
  e.ends_at === null || e.ends_at > now ? new Date(Math.max(now.getTime(), e.starts_at.getTime())) : null

/** When no install holds a place any more the token is no longer needed (the daily check has nothing to ask about). */
async function deleteTokenIfUnheld(tx: Tx, purchaseId: string, now: Date) {
  if ((await tx.heldPlaces(purchaseId)).length === 0) {
    await tx.updatePurchase(purchaseId, { token_enc: null, token_deleted_at: now })
  }
}

/** Refunded, charged back or cancelled: every install holding a place loses Pro now; the token is deleted. */
async function voidPurchase(tx: Tx, purchase: PurchaseRow, now: Date) {
  await tx.updatePurchase(purchase.id, {
    state: 'voided',
    voided_at: now,
    checked_at: now,
    token_enc: null,
    token_deleted_at: now,
  })
  for (const place of await tx.heldPlaces(purchase.id)) {
    await tx.releasePlace(place.id, now, 'voided')
    const e = await tx.getEntitlement(place.entitlement_id, true)
    if (!e) continue
    const end = endNow(e, now)
    if (end) await tx.updateEntitlement(e.id, { ends_at: end })
    if (e.store) {
      await tx.setEntitlementStore(e.id, {
        ...e.store,
        state: 'voided',
        voided_at: iso(now),
        checked_at: iso(now),
      })
    }
  }
}

/** Google says it is still purchased: remember when we last asked, on the purchase and on every held place's record. */
async function markChecked(tx: Tx, purchase: PurchaseRow, now: Date) {
  await tx.updatePurchase(purchase.id, { checked_at: now })
  for (const place of await tx.heldPlaces(purchase.id)) {
    const e = await tx.getEntitlement(place.entitlement_id, true)
    if (e?.store) await tx.setEntitlementStore(e.id, { ...e.store, checked_at: iso(now) })
  }
}

export async function verifyStorePurchase(c: AppCall) {
  const { config, store } = c.deps
  // Fail closed, before anything else: a missing secret or product list is a clear 503, never a guess.
  if (!config.pepper) throw notConfigured('The code pepper')
  if (!config.signer) throw notConfigured('The signing key')
  const play = config.play
  if (!play || play.productIds.length === 0) throw notConfigured('Google Play purchase checking')
  const purchaseKey = config.purchaseKey
  if (!purchaseKey || !validPurchaseKey(purchaseKey)) throw notConfigured('The purchase encryption key')

  const installId = (c.body.install_id as string).toLowerCase()
  const productId = c.body.product_id as string
  const token = c.body.purchase_token as string
  const deviceClass = c.body.device_class as 'phone' | 'tablet'
  const move = c.body.move === true
  await rateLimit(store, c.now, [
    [`verify:i:${await keyedHash(config.pepper, 'install', installId)}`, 10],
    [`verify:ip:${await keyedHash(config.pepper, 'ip', c.ip)}`, 60],
  ])
  if (!play.productIds.includes(productId)) throw notValid()
  const tokenHash = await keyedHash(config.pepper, 'purchase', token)

  // Already known? A voided purchase is never accepted again; an install that already holds a place gets the same entitlement.
  const early = await store.tx(async (tx) => {
    const known = await tx.getPurchaseByHash(tokenHash, false)
    if (!known) return null
    if (known.state === 'voided' || known.product_id !== productId) throw notValid()
    const mine = (await tx.heldPlaces(known.id)).find((p) => p.install_id === installId)
    return mine ? await signedOrNull(config, appCtx(c, tx), installId) : null
  })
  if (early) return early

  // Ask Google (outside any database transaction): purchased, and acknowledged, before anything is signed.
  let lookup
  try {
    lookup = await play.client.getProduct(productId, token)
  } catch {
    throw unavailable()
  }
  if (lookup.state === 'unknown' || lookup.state === 'voided') throw notValid()
  if (lookup.state === 'pending') throw fail(409, 'PURCHASE_PENDING', 'The purchase is not paid yet.')
  if (!lookup.acknowledged) {
    try {
      await play.client.acknowledge(productId, token)
    } catch {
      throw unavailable()
    }
  }
  const tokenEnc = await encryptToken(purchaseKey, token)

  return await store.tx(async (tx) => {
    const ctx = appCtx(c, tx)
    const now = c.now
    await tx.insertPurchase({
      id: crypto.randomUUID(),
      platform: 'google',
      product_id: productId,
      token_hash: tokenHash,
      purchase_ref: tokenHash.slice(0, 12),
      token_enc: tokenEnc,
      state: 'purchased',
      checked_at: now,
      voided_at: null,
      token_deleted_at: null,
      created_at: now,
    })
    const purchase = (await tx.getPurchaseByHash(tokenHash, true))!
    if (purchase.state === 'voided' || purchase.product_id !== productId) throw notValid()

    const held = await tx.heldPlaces(purchase.id)
    if (held.some((p) => p.install_id === installId)) return await signedOrNull(config, ctx, installId)

    const taken = held.find((p) => p.device_class === deviceClass)
    if (taken) {
      if (!move) throw fail(409, 'SLOT_TAKEN', 'This purchase is already on another device of this kind.')
      // The move: the old install's record ends now (history kept), and the place is free for this one.
      await tx.releasePlace(taken.id, now, 'moved')
      const old = await tx.getEntitlement(taken.entitlement_id, true)
      if (old) {
        const end = endNow(old, now)
        if (end) await tx.updateEntitlement(old.id, { ends_at: end })
        if (old.store) await tx.setEntitlementStore(old.id, { ...old.store, moved_at: iso(now) })
      }
    }

    // The token is stored again only if it was deleted earlier (every holder had ended); otherwise the stored copy stays.
    await tx.updatePurchase(purchase.id, {
      checked_at: now,
      ...(purchase.token_enc ? {} : { token_enc: tokenEnc, token_deleted_at: null }),
    })
    const block: StoreBlock = {
      platform: 'google',
      product_id: productId,
      purchase_ref: purchase.purchase_ref,
      device_class: deviceClass,
      state: 'purchased',
      checked_at: iso(now),
    }
    const entitlementId = crypto.randomUUID()
    await tx.insertEntitlement({
      id: entitlementId,
      subject_kind: 'install',
      subject_id: installId,
      plan: 'pro',
      source: 'store',
      starts_at: now,
      ends_at: null,
      enabled: true,
      redeemed_code_id: null,
      team_id: null,
      store: block,
      note: null,
      created_at: now,
      created_by: null,
    })
    await tx.insertPlace({
      id: crypto.randomUUID(),
      purchase_id: purchase.id,
      device_class: deviceClass,
      install_id: installId,
      entitlement_id: entitlementId,
      held_at: now,
      released_at: null,
      release_reason: null,
    })
    return await signedOrNull(config, ctx, installId)
  })
}

/**
 * Part of check_entitlement: for the purchases this install holds a place under, whose last validation is more than 24
 * hours old, ask Google again before anything is signed (at most once a day per purchase, whichever install asks first).
 * Refunded or cancelled: every holder's entitlement ends. Google unreachable, not configured, or an unclear answer: nothing
 * changes, so an outage never removes Pro. Anything that goes wrong here is swallowed: the check still signs what is stored.
 */
export async function revalidateStore(c: AppCall, installId: string): Promise<void> {
  const { config, store } = c.deps
  const play = config.play
  const key = config.purchaseKey
  if (!play || !key || !validPurchaseKey(key)) return
  try {
    const due = await store.tx(async (tx) => {
      const out: { id: string; productId: string; enc: string; checkedAt: Date }[] = []
      const seen = new Set<string>()
      for (const place of await tx.heldPlacesForInstall(installId)) {
        if (seen.has(place.purchase_id)) continue
        seen.add(place.purchase_id)
        const p = await tx.getPurchase(place.purchase_id, false)
        if (
          p && p.state === 'purchased' && p.token_enc && c.now.getTime() - p.checked_at.getTime() > DAY_MS
        ) {
          out.push({ id: p.id, productId: p.product_id, enc: p.token_enc, checkedAt: p.checked_at })
        }
      }
      return out
    })
    for (const d of due) {
      let state
      try {
        state = (await play.client.getProduct(d.productId, await decryptToken(key, d.enc))).state
      } catch {
        continue
      }
      if (state !== 'purchased' && state !== 'voided') continue
      await store.tx(async (tx) => {
        const p = await tx.getPurchase(d.id, true)
        // Someone else already asked inside this day, or it ended meanwhile: nothing to do.
        if (!p || p.state !== 'purchased' || p.checked_at.getTime() !== d.checkedAt.getTime()) return
        if (state === 'voided') await voidPurchase(tx, p, c.now)
        else await markChecked(tx, p, c.now)
      })
    }
  } catch {
    // never block the check and never remove Pro because of this step
  }
}

/** The console's revoke_entitlement on a store record frees that install's place; the purchase itself stays valid. */
export async function releaseStorePlace(ctx: Ctx, e: EntitlementRow) {
  if (e.source !== 'store') return
  const place = await ctx.tx.placeForEntitlement(e.id)
  if (!place || place.released_at !== null) return
  await ctx.tx.releasePlace(place.id, ctx.now, 'revoked')
  await deleteTokenIfUnheld(ctx.tx, place.purchase_id, ctx.now)
}

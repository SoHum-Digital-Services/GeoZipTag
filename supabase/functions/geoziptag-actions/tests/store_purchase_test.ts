// deno-lint-ignore-file no-explicit-any
// Paid Pro through Google Play (contract 0.2): verify_store_purchase, the two places, move, restore, the daily re-check,
// refunds, outages, secrets. Every Google answer here comes from a fake: no Google call, no live service.
import { assert, assertEquals, assertNotEquals } from '@std/assert'
import { decryptToken, encryptToken, validPurchaseKey } from '../purchase_crypto.ts'
import { makePlayClient, StoreUnavailable } from '../play.ts'
import { b64url, DAY_MS } from '../util.ts'
import { checkShape, type Env, makeEnv, openSigned, TOKENS, uuid } from './helpers.ts'
import { pgHarness, pgUrl } from './pg.ts'

const kinds: ('memory' | 'pg')[] = pgUrl ? ['memory', 'pg'] : ['memory']
const HOUR = 3_600_000

function suite(kind: 'memory' | 'pg', name: string, fn: (env: Env) => Promise<void>) {
  Deno.test(`[${kind}] ${name}`, async () => {
    const env = await makeEnv(kind, { pg: pgHarness })
    try {
      await fn(env)
    } finally {
      await env.close()
    }
  })
}

const body = (installId: string, token: string, over: Record<string, unknown> = {}) => ({
  install_id: installId,
  platform: 'google',
  product_id: 'remove_ads',
  purchase_token: token,
  device_class: 'phone',
  ...over,
})
const verify = (env: Env, b: Record<string, unknown>) => env.app('POST', 'verify_store_purchase', b)
const check = async (env: Env, installId: string) =>
  (await (await env.app('POST', 'check_entitlement', { install_id: installId })).json()).data
const advance = (env: Env, ms: number) => env.clock.now = new Date(env.clock.now.getTime() + ms)
const errorOf = async (res: Response) => (await res.json()).error as { code: string; message_en: string }

/** Buys, verifies on a phone, and returns what the app would hold. */
async function buy(env: Env, installId = uuid(), over: Record<string, unknown> = {}, token = env.play.buy()) {
  const res = await verify(env, body(installId, token, over))
  const j = await res.json()
  assertEquals(res.status, 200, JSON.stringify(j))
  return { installId, token, signed: j.data, payload: await openSigned(env, j.data) }
}

const listStore = (env: Env, p: Record<string, unknown> = {}) =>
  env.read('list_entitlements', { source: 'store', ...p })

for (const kind of kinds) {
  suite(
    kind,
    'ST1 a purchase gives the install Pro for good: signed, acknowledged, recorded',
    async (env) => {
      const { installId, token, payload } = await buy(env)
      assertEquals(payload.source, 'store')
      assertEquals(payload.plan, 'pro')
      assertEquals(payload.ends_at, null)
      assertEquals(payload.enabled, true)
      assertEquals(payload.subject, { kind: 'install', id: installId })
      // 7 days of offline grace from this check, as for every other source
      assertEquals(Date.parse(payload.grace_until) - Date.parse(payload.issued_at), 7 * DAY_MS)
      assertEquals(env.play.count('ack'), 1)
      assert(env.play.purchases.get(token)!.acknowledged)
      const list = await listStore(env)
      assertEquals(list.items.length, 1)
      const e = list.items[0]
      checkShape('entitlement', e)
      assertEquals(e.store.platform, 'google')
      assertEquals(e.store.product_id, 'remove_ads')
      assertEquals(e.store.device_class, 'phone')
      assertEquals(e.store.state, 'purchased')
      assert(/^[0-9a-f]{12}$/.test(e.store.purchase_ref))
      assertEquals(e.store.checked_at, '2026-12-01T09:30:00Z')
      assert(/^.{4}….{4}$/.test(e.subject.id), 'install id masked')
    },
  )

  suite(
    kind,
    'ST2 the same install sending the same token again gets the same entitlement, once',
    async (env) => {
      const first = await buy(env)
      const gets = env.play.count('get')
      const again = await verify(env, body(first.installId, first.token))
      assertEquals(again.status, 200)
      const p2 = await openSigned(env, (await again.json()).data)
      assertEquals(p2.source, 'store')
      assertEquals(p2.starts_at, first.payload.starts_at)
      assertEquals((await env.counts()).entitlements, 1)
      assertEquals((await env.counts()).places, 1)
      assertEquals(env.play.count('get'), gets, 'a repeat does not ask Google again')
      // sending the other class later does not give it a second place
      const other = await verify(env, body(first.installId, first.token, { device_class: 'tablet' }))
      assertEquals(other.status, 200)
      assertEquals((await env.counts()).places, 1)
      assertEquals(
        (await listStore(env)).items[0].store.device_class,
        'phone',
        'keeps the class it was bound with',
      )
    },
  )

  suite(
    kind,
    'ST3 a second phone without move: SLOT_TAKEN, nothing changes, the first keeps Pro',
    async (env) => {
      const a = await buy(env)
      const before = await env.counts()
      const res = await verify(env, body(uuid(), a.token))
      assertEquals(res.status, 409)
      assertEquals((await errorOf(res)).code, 'SLOT_TAKEN')
      assertEquals(await env.counts(), before)
      assertEquals((await check(env, a.installId)) !== null, true)
      const p = await openSigned(env, await check(env, a.installId))
      assertEquals(p.ends_at, null)
    },
  )

  suite(
    kind,
    'ST4 move: the old install ends now, the new one holds the place; restore never flips it back',
    async (env) => {
      const a = await buy(env)
      advance(env, 2 * HOUR)
      const b = uuid()
      const moved = await verify(env, body(b, a.token, { move: true }))
      assertEquals(moved.status, 200)
      const pb = await openSigned(env, (await moved.json()).data)
      assertEquals(pb.ends_at, null)
      const rows = (await listStore(env)).items
      assertEquals(rows.length, 2)
      const old = rows.find((r: any) => r.ends_at !== null)
      assertEquals(old.ends_at, '2026-12-01T11:30:00Z')
      assertEquals(old.store.moved_at, '2026-12-01T11:30:00Z')
      checkShape('entitlement', old)
      // the old install, at its next check, drops Pro (its record has ended)
      const pa = await openSigned(env, await check(env, a.installId))
      assertEquals(pa.ends_at, '2026-12-01T11:30:00Z')
      // a restore on the old install (no move) is refused: it does not take the place back
      const restore = await verify(env, body(a.installId, a.token))
      assertEquals((await errorOf(restore)).code, 'SLOT_TAKEN')
      assertEquals((await openSigned(env, await check(env, b))).ends_at, null)
      // a move on a free place is an ordinary bind
      const t = env.play.buy()
      assertEquals((await verify(env, body(uuid(), t, { move: true }))).status, 200)
    },
  )

  suite(
    kind,
    'ST5 one phone and one tablet together; a third device of either kind is refused',
    async (env) => {
      const phone = await buy(env)
      const tablet = uuid()
      assertEquals((await verify(env, body(tablet, phone.token, { device_class: 'tablet' }))).status, 200)
      const items = (await listStore(env)).items
      assertEquals(items.map((i: any) => i.store.device_class).sort(), ['phone', 'tablet'])
      assertEquals(new Set(items.map((i: any) => i.store.purchase_ref)).size, 1, 'one purchase_ref for both')
      assertEquals((await errorOf(await verify(env, body(uuid(), phone.token)))).code, 'SLOT_TAKEN')
      assertEquals(
        (await errorOf(await verify(env, body(uuid(), phone.token, { device_class: 'tablet' })))).code,
        'SLOT_TAKEN',
      )
      assertEquals((await env.counts()).places, 2)
    },
  )

  suite(kind, 'ST6 restore on a new install after the old place was ended by an operator', async (env) => {
    const a = await buy(env)
    const ent = (await listStore(env)).items[0]
    await env.write('revoke_entitlement', { entitlement_id: ent.id })
    // the place is free and, with no holder left, the stored token is deleted; the purchase is still valid
    if (env.mem) {
      assertEquals(env.mem.state.purchases[0].token_enc, null)
      assertNotEquals(env.mem.state.purchases[0].token_deleted_at, null)
    }
    const fresh = uuid()
    const res = await verify(env, body(fresh, a.token))
    assertEquals(res.status, 200)
    assertEquals((await openSigned(env, (await res.json()).data)).ends_at, null)
    if (env.mem) {
      assertNotEquals(env.mem.state.purchases[0].token_enc, null, 'stored again for the daily check')
    }
  })

  suite(
    kind,
    'ST7 refund: found at the first check after 24 hours, every holder ends, the token is deleted',
    async (env) => {
      const phone = await buy(env)
      const tabletId = uuid()
      await verify(env, body(tabletId, phone.token, { device_class: 'tablet' }))
      env.play.setState(phone.token, 'voided')
      // inside 24 hours Google is not asked again, so nothing changes
      advance(env, 23 * HOUR)
      const gets = env.play.count('get')
      assertEquals((await openSigned(env, await check(env, phone.installId))).ends_at, null)
      assertEquals(env.play.count('get'), gets)
      advance(env, 2 * HOUR)
      const p = await openSigned(env, await check(env, phone.installId))
      assertEquals(p.ends_at, '2026-12-02T10:30:00Z')
      assertEquals(p.grace_until, p.ends_at, 'grace never passes the end')
      assertEquals(env.play.count('get'), gets + 1)
      // the tablet is ended too, without asking Google again
      const pt = await openSigned(env, await check(env, tabletId))
      assertEquals(pt.ends_at, '2026-12-02T10:30:00Z')
      assertEquals(env.play.count('get'), gets + 1, 'once a day per purchase')
      const voided = (await listStore(env, { store_state: 'voided' })).items
      assertEquals(voided.length, 2)
      for (const v of voided) {
        checkShape('entitlement', v)
        assertEquals(v.store.voided_at, '2026-12-02T10:30:00Z')
      }
      assertEquals((await listStore(env, { store_state: 'purchased' })).items.length, 0)
      if (env.mem) {
        assertEquals(env.mem.state.purchases[0].token_enc, null)
        assertEquals(
          env.mem.state.places.every((x) => x.released_at !== null && x.release_reason === 'voided'),
          true,
        )
      }
      // no later token for this purchase is accepted, and Google is not asked
      const after = env.play.count('get')
      const res = await verify(env, body(uuid(), phone.token))
      assertEquals((await errorOf(res)).code, 'PURCHASE_NOT_VALID')
      assertEquals(env.play.count('get'), after)
    },
  )

  suite(kind, 'ST8 a store outage never removes Pro; the next check asks again', async (env) => {
    const a = await buy(env)
    env.play.setState(a.token, 'voided')
    advance(env, 30 * HOUR)
    env.play.down = true
    const p = await openSigned(env, await check(env, a.installId))
    assertEquals(p.ends_at, null, 'unchanged while Google is unreachable')
    assertEquals((await listStore(env)).items[0].store.state, 'purchased')
    assertEquals(
      (await listStore(env)).items[0].store.checked_at,
      '2026-12-01T09:30:00Z',
      'not marked as checked',
    )
    env.play.down = false
    assertEquals(
      (await openSigned(env, await check(env, a.installId))).ends_at !== null,
      true,
      'found at the next check',
    )
  })

  suite(
    kind,
    'ST9 an unclear Google answer, or no store configuration at check time, changes nothing',
    async (env) => {
      const a = await buy(env)
      advance(env, 30 * HOUR)
      env.play.setState(a.token, 'pending')
      assertEquals((await openSigned(env, await check(env, a.installId))).ends_at, null)
      env.play.setState(a.token, 'voided')
      const saved = env.config.play
      env.config.play = undefined
      assertEquals(
        (await openSigned(env, await check(env, a.installId))).ends_at,
        null,
        'not configured: Pro stays',
      )
      env.config.play = saved
      env.config.purchaseKey = undefined
      assertEquals((await openSigned(env, await check(env, a.installId))).ends_at, null)
    },
  )

  suite(
    kind,
    'ST10 pending, unknown, wrong product, refunded-before-verify and acknowledge failure give no Pro',
    async (env) => {
      const before = await env.counts()
      const pending = env.play.buy(undefined, 'remove_ads', 'pending')
      let res = await verify(env, body(uuid(), pending))
      assertEquals([res.status, (await errorOf(res)).code], [409, 'PURCHASE_PENDING'])
      assertEquals(env.play.count('ack'), 0)
      res = await verify(env, body(uuid(), 'tok-never-bought'))
      assertEquals([res.status, (await errorOf(res)).code], [422, 'PURCHASE_NOT_VALID'])
      const gets = env.play.count('get')
      res = await verify(
        env,
        body(uuid(), env.play.buy(undefined, 'other_product'), { product_id: 'other_product' }),
      )
      assertEquals([res.status, (await errorOf(res)).code], [422, 'PURCHASE_NOT_VALID'])
      assertEquals(env.play.count('get'), gets, 'a product that is not configured never reaches Google')
      res = await verify(env, body(uuid(), env.play.buy(undefined, 'remove_ads', 'voided')))
      assertEquals((await errorOf(res)).code, 'PURCHASE_NOT_VALID')
      env.play.ackFails = true
      res = await verify(env, body(uuid(), env.play.buy()))
      assertEquals([res.status, (await errorOf(res)).code], [503, 'STORE_UNAVAILABLE'])
      env.play.ackFails = false
      env.play.down = true
      res = await verify(env, body(uuid(), env.play.buy()))
      assertEquals([res.status, (await errorOf(res)).code], [503, 'STORE_UNAVAILABLE'])
      assertEquals(await env.counts(), before, 'nothing was recorded by any of these')
    },
  )

  suite(
    kind,
    'ST11 fails closed with a clear 503 when a secret or the product list is missing',
    async (env) => {
      const before = await env.counts()
      const token = env.play.buy()
      const attempt = async () => {
        const res = await verify(env, body(uuid(), token))
        return [res.status, (await errorOf(res)).code]
      }
      const play = env.config.play,
        key = env.config.purchaseKey,
        pepper = env.config.pepper,
        signer = env.config.signer
      env.config.play = undefined
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.play = { client: env.play, productIds: [] }
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.play = play
      env.config.purchaseKey = undefined
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.purchaseKey = btoa('too short')
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.purchaseKey = key
      env.config.pepper = undefined
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.pepper = pepper
      env.config.signer = undefined
      assertEquals(await attempt(), [503, 'NOT_CONFIGURED'])
      env.config.signer = signer
      assertEquals(env.play.calls.length, 0, 'Google was never asked while misconfigured')
      assertEquals(await env.counts(), before)
      assertEquals((await verify(env, body(uuid(), token))).status, 200, 'and it works once configured')
    },
  )

  suite(
    kind,
    'ST12 the request is validated against the contract: unknown fields, apple, missing class',
    async (env) => {
      const t = env.play.buy()
      for (
        const bad of [
          { ...body(uuid(), t), surprise: 1 },
          body(uuid(), t, { platform: 'apple' }),
          body(uuid(), t, { device_class: 'desktop' }),
          body('not-a-uuid', t),
          { install_id: uuid(), platform: 'google', product_id: 'remove_ads', purchase_token: t },
          body(uuid(), '', {}),
        ]
      ) {
        const res = await verify(env, bad)
        assertEquals(res.status, 422)
        assertEquals((await errorOf(res)).code, 'INVALID_PARAMS')
      }
      assertEquals(env.play.calls.length, 0)
      assertEquals((await env.app('GET', 'verify_store_purchase')).status, 405)
    },
  )

  suite(kind, 'ST13 rate limit per install', async (env) => {
    const id = uuid()
    let last = 0
    for (let i = 0; i < 11; i++) last = (await verify(env, body(id, 'tok-none-' + i))).status
    assertEquals(last, 429)
  })

  suite(kind, 'ST14 two installs racing for the last place: exactly one wins', async (env) => {
    const token = env.play.buy()
    const results = await Promise.all([verify(env, body(uuid(), token)), verify(env, body(uuid(), token))])
    assertEquals(results.map((r) => r.status).sort(), [200, 409])
    assertEquals((await env.counts()).places, 1)
  })

  suite(
    kind,
    'ST15 beside codes and team plans: the entitlement that ends latest is still the one shown',
    async (env) => {
      const a = await buy(env)
      // a 7-day trial redeemed by a Pro buyer changes nothing
      const code = await env.write('create_redeem_code', {
        label: 'T',
        kind: 'trial',
        days: 7,
        max_redemptions: 5,
      })
      assertEquals((await env.redeem(a.installId, code.code)).status, 200)
      assertEquals((await openSigned(env, await check(env, a.installId))).source, 'store')
      // after a refund, the code's trial (still running) is what remains
      env.play.setState(a.token, 'voided')
      advance(env, 25 * HOUR)
      const p = await openSigned(env, await check(env, a.installId))
      assertEquals(p.source, 'trial')
      assertEquals(p.ends_at !== null && Date.parse(p.ends_at) > env.clock.now.getTime(), true)
      // a team plan reaches a signed-in member the same way
      await env.addTeam('t1', 'Team One', 'AB12CD')
      const b = await buy(env)
      const account = uuid()
      TOKENS['acct-token-st15'] = account
      const bearer = { authorization: 'Bearer acct-token-st15' }
      assertEquals(
        (await env.app('POST', 'join_team', { install_id: b.installId, team_code: 'AB12CD' }, bearer)).status,
        200,
      )
      await env.write('change_team_plan', { team_id: 't1', plan: 'pro', ends_at: '2027-01-15T00:00:00Z' })
      const res = await env.app('POST', 'check_entitlement', { install_id: b.installId }, bearer)
      assertEquals(
        (await openSigned(env, (await res.json()).data)).source,
        'store',
        'no end beats a 30-day team plan',
      )
    },
  )

  suite(
    kind,
    'ST16 list_entitlements filters: store_state, purchase_ref, device_class; read-only, masked',
    async (env) => {
      const a = await buy(env)
      await verify(env, body(uuid(), a.token, { device_class: 'tablet' }))
      await buy(env) // a second purchase on its own
      const all = (await listStore(env)).items
      assertEquals(all.length, 3)
      const ref = all.find((x: any) => x.store.device_class === 'tablet').store.purchase_ref
      assertEquals((await listStore(env, { purchase_ref: ref })).items.length, 2)
      assertEquals((await listStore(env, { device_class: 'tablet' })).items.length, 1)
      assertEquals((await listStore(env, { device_class: 'phone', purchase_ref: ref })).items.length, 1)
      assertEquals((await listStore(env, { store_state: 'purchased' })).items.length, 3)
      assertEquals((await listStore(env, { store_state: 'voided' })).items.length, 0)
      const bad = await env.admin('GET', '/geoziptag-actions/list_entitlements?purchase_ref=XYZ')
      assertEquals(bad.status, 422)
      // get_entitlement returns the same store block
      const one = await env.read('get_entitlement', { entitlement_id: all[0].id })
      checkShape('entitlement', one)
      // grant_entitlement cannot create a store record
      const g = await env.admin('POST', '/geoziptag-actions/grant_entitlement/propose', {
        subject_kind: 'install',
        subject_id: uuid(),
        source: 'store',
        days: 30,
      })
      assertEquals(g.status, 422)
    },
  )

  suite(
    kind,
    'ST17 the purchase token is encrypted at rest and appears in no output, error, audit row or log',
    async (env) => {
      const logged: string[] = []
      const saved = {
        log: console.log,
        error: console.error,
        warn: console.warn,
        info: console.info,
        debug: console.debug,
      }
      for (const k of Object.keys(saved) as (keyof typeof saved)[]) {
        console[k] = (...a: unknown[]) => void logged.push(a.map(String).join(' '))
      }
      const seen: string[] = []
      const tokens: string[] = []
      try {
        const wrap = async (res: Response) => {
          seen.push(await res.clone().text())
          return res
        }
        const t1 = env.play.buy('SECRET-TOKEN-ONE-' + crypto.randomUUID())
        tokens.push(t1)
        const a = uuid()
        await wrap(await verify(env, body(a, t1)))
        await wrap(await verify(env, body(a, t1)))
        await wrap(await verify(env, body(uuid(), t1))) // SLOT_TAKEN
        await wrap(await verify(env, body(uuid(), t1, { move: true })))
        await wrap(await verify(env, body(uuid(), t1, { device_class: 'tablet' })))
        const t2 = env.play.buy('SECRET-TOKEN-TWO-' + crypto.randomUUID(), 'remove_ads', 'pending')
        tokens.push(t2)
        await wrap(await verify(env, body(uuid(), t2)))
        const t3 = 'SECRET-TOKEN-THREE-' + crypto.randomUUID()
        tokens.push(t3)
        await wrap(await verify(env, body(uuid(), t3)))
        env.play.down = true
        const t4 = env.play.buy('SECRET-TOKEN-FOUR-' + crypto.randomUUID())
        tokens.push(t4)
        await wrap(await verify(env, body(uuid(), t4)))
        env.play.down = false
        await wrap(await verify(env, body(uuid(), t4, { surprise: true })))
        advance(env, 30 * HOUR)
        env.play.setState(t1, 'voided')
        await wrap(await env.app('POST', 'check_entitlement', { install_id: a }))
        for (const n of ['list_entitlements', 'list_redemptions', 'list_redeem_codes', 'list_team_plans']) {
          seen.push(JSON.stringify(await env.read(n)))
        }
        for (const e of (await env.read('list_entitlements')).items) {
          seen.push(
            JSON.stringify(await env.read('get_entitlement', { entitlement_id: e.id })),
          )
        }
      } finally {
        Object.assign(console, saved)
      }
      const dump = await env.dump()
      for (const t of tokens) {
        for (const text of [...seen, ...logged, dump]) {
          assert(
            !text.includes(t),
            'a purchase token appeared in an output, log or stored row',
          )
        }
      }
      assert(!seen.join('').includes('token_enc') && !seen.join('').includes('token_hash'))
    },
  )

  suite(
    kind,
    'ST18 the stored token is AES-GCM ciphertext that decrypts with the function key, and only with it',
    async (env) => {
      if (!env.mem) return
      const a = await buy(env)
      const row = env.mem.state.purchases[0]
      assert(row.token_enc!.startsWith('v1.'))
      assert(!row.token_enc!.includes(a.token))
      assertEquals(await decryptToken(env.config.purchaseKey!, row.token_enc!), a.token)
      const other = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      let failed = false
      try {
        await decryptToken(other, row.token_enc!)
      } catch {
        failed = true
      }
      assert(failed, 'another key cannot decrypt it')
      assertEquals(row.purchase_ref, row.token_hash.slice(0, 12))
      assertNotEquals(row.token_hash, a.token)
    },
  )
}

Deno.test('crypto: encrypt and decrypt round trip, fresh IV each time, bad keys rejected', async () => {
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  const c1 = await encryptToken(key, 'abc')
  const c2 = await encryptToken(key, 'abc')
  assertNotEquals(c1, c2)
  assertEquals(await decryptToken(key, c1), 'abc')
  assert(validPurchaseKey(key))
  assert(
    !validPurchaseKey(undefined) && !validPurchaseKey('') && !validPurchaseKey(btoa('short')) &&
      !validPurchaseKey('!!!'),
  )
  let failed = false
  try {
    await decryptToken(
      key,
      (() => {
        const [v, iv, ct] = c1.split('.')
        return `${v}.${iv}.${(ct[0] === 'A' ? 'B' : 'A') + ct.slice(1)}`
      })(),
    )
  } catch {
    failed = true
  }
  assert(failed, 'a changed ciphertext is rejected')
})

Deno.test('play client: token exchange, URLs, states, and errors that never carry the token', async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  ) as CryptoKeyPair
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`
  const account = JSON.stringify({ client_email: 'svc@example.iam.gserviceaccount.com', private_key: pem })
  const TOKEN = 'a/b+c=TOKEN-should-not-leak'
  const log: { url: string; method: string; auth?: string; body?: string }[] = []
  let mode: 'ok' | 'gone' | 'server' | 'net' | 'voided' | 'pending' = 'ok'
  const fakeFetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = (init?.headers ?? {}) as Record<string, string>
    log.push({
      url,
      method: init?.method ?? 'GET',
      auth: headers.authorization,
      body: init?.body ? String(init.body) : undefined,
    })
    if (url === 'https://oauth2.googleapis.com/token') {
      return Promise.resolve(Response.json({ access_token: 'at-1', expires_in: 3600 }))
    }
    if (mode === 'net') return Promise.reject(new TypeError('network down: ' + url))
    if (mode === 'server') return Promise.resolve(new Response('boom', { status: 503 }))
    if (mode === 'gone') return Promise.resolve(new Response('{}', { status: 404 }))
    if (url.endsWith(':acknowledge')) return Promise.resolve(new Response('', { status: 200 }))
    return Promise.resolve(Response.json({
      purchaseState: mode === 'voided' ? 1 : mode === 'pending' ? 2 : 0,
      acknowledgementState: 0,
    }))
  }) as typeof fetch
  const client = makePlayClient({
    serviceAccountJson: account,
    packageName: 'cc.sohum.geoziptag',
    fetch: fakeFetch,
  })

  assertEquals(await client.getProduct('remove_ads', TOKEN), { state: 'purchased', acknowledged: false })
  const assertion = new URLSearchParams(log[0].body!).get('assertion')!
  const [h, c, s] = assertion.split('.')
  const claims = JSON.parse(atob(c.replace(/-/g, '+').replace(/_/g, '/')))
  assertEquals(claims.iss, 'svc@example.iam.gserviceaccount.com')
  assertEquals(claims.scope, 'https://www.googleapis.com/auth/androidpublisher')
  const sig = Uint8Array.from(
    atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)),
    (x) => x.charCodeAt(0),
  )
  assert(
    await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      pair.publicKey,
      sig,
      new TextEncoder().encode(`${h}.${c}`),
    ),
    'JWT signed with the key',
  )
  assertEquals(
    log[1].url,
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/cc.sohum.geoziptag/purchases/products/remove_ads/tokens/${
      encodeURIComponent(TOKEN)
    }`,
  )
  assertEquals(log[1].auth, 'Bearer at-1')
  await client.acknowledge('remove_ads', TOKEN)
  assertEquals([log[2].method, log[2].url.endsWith(':acknowledge')], ['POST', true])
  assertEquals(log.filter((l) => l.url.includes('oauth2')).length, 1, 'the access token is reused')
  mode = 'voided'
  assertEquals((await client.getProduct('remove_ads', TOKEN)).state, 'voided')
  mode = 'pending'
  assertEquals((await client.getProduct('remove_ads', TOKEN)).state, 'pending')
  mode = 'gone'
  assertEquals((await client.getProduct('remove_ads', TOKEN)).state, 'unknown')
  for (const m of ['server', 'net'] as const) {
    mode = m
    for (
      const call of [
        () => client.getProduct('remove_ads', TOKEN),
        () => client.acknowledge('remove_ads', TOKEN),
      ]
    ) {
      try {
        await call()
        assert(false, 'should have thrown')
      } catch (e) {
        assert(e instanceof StoreUnavailable)
        assert(!String(e.message).includes('TOKEN') && !String((e as Error).stack).includes(TOKEN))
      }
    }
  }
  for (const bad of ['not json', '{}', JSON.stringify({ client_email: 'x' })]) {
    let threw = false
    try {
      makePlayClient({ serviceAccountJson: bad, packageName: 'p' })
    } catch (e) {
      threw = true
      assert(!String((e as Error).message).includes(bad.length > 5 ? bad : 'zzzz'))
    }
    assert(threw)
  }
  void b64url
})

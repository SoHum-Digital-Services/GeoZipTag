// Google Play Developer API, behind a small interface so everything above it can be tested with a fake.
// Only two calls are used: purchases.products.get (what does Google say about this purchase?) and
// purchases.products.acknowledge. The service-account credential is read from the function secret
// GEOZIPTAG_PLAY_SERVICE_ACCOUNT (the JSON key, by NAME only; never in the repository). Nothing in this file logs, and
// no error carries the purchase token (it travels in the request path, so a failed request never reports its URL).
import { b64url, enc, fromB64 } from './util.ts'

export type PlayState = 'purchased' | 'pending' | 'voided' | 'unknown'

export interface PlayLookup {
  /** purchased: paid and kept. pending: not paid yet. voided: refunded, charged back or cancelled. unknown: Google does not know this token. */
  state: PlayState
  acknowledged: boolean
}

export interface PlayClient {
  getProduct(productId: string, purchaseToken: string): Promise<PlayLookup>
  acknowledge(productId: string, purchaseToken: string): Promise<void>
}

/** Google could not be reached or answered with something that is not an answer about the purchase. Message has no detail on purpose. */
export class StoreUnavailable extends Error {
  constructor() {
    super('The store could not be reached')
  }
}

export interface PlayClientOptions {
  /** The JSON key of the service account, as text. */
  serviceAccountJson: string
  /** The app's package (application id). */
  packageName: string
  fetch?: typeof fetch
  now?: () => number
}

const SCOPE = 'https://www.googleapis.com/auth/androidpublisher'
const TOKEN_URL = 'https://oauth2.googleapis.com/token' // fixed: the key file's own token_uri is not followed
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications'

/** Throws (with a plain message, no secret in it) when the credential is not a usable service-account key. */
export function makePlayClient(o: PlayClientOptions): PlayClient {
  const doFetch = o.fetch ?? fetch
  const nowMs = o.now ?? (() => Date.now())
  let account: { client_email: string; private_key: string }
  try {
    account = JSON.parse(o.serviceAccountJson)
  } catch {
    throw new Error('The Play service account is not valid JSON')
  }
  if (typeof account?.client_email !== 'string' || typeof account?.private_key !== 'string') {
    throw new Error('The Play service account has no client_email or private_key')
  }
  const pem = account.private_key
  let cryptoKey: Promise<CryptoKey> | undefined
  const signingKey = () =>
    cryptoKey ??= crypto.subtle.importKey(
      'pkcs8',
      fromB64(pem.replace(/-----(BEGIN|END) PRIVATE KEY-----|\s/g, '')),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign'],
    )

  let access: { value: string; expires: number } | undefined
  async function accessToken(): Promise<string> {
    if (access && access.expires > nowMs() + 60_000) return access.value
    const iat = Math.floor(nowMs() / 1000)
    const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))
    const claims = b64url(enc.encode(JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    })))
    const sig = new Uint8Array(
      await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(), enc.encode(`${head}.${claims}`)),
    )
    const res = await doFetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${head}.${claims}.${b64url(sig)}`,
      }),
    })
    if (!res.ok) throw new StoreUnavailable()
    const j = await res.json() as { access_token?: string; expires_in?: number }
    if (!j.access_token) throw new StoreUnavailable()
    access = { value: j.access_token, expires: nowMs() + (j.expires_in ?? 3600) * 1000 }
    return access.value
  }

  const url = (productId: string, token: string, suffix = '') =>
    `${API}/${encodeURIComponent(o.packageName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${
      encodeURIComponent(token)
    }${suffix}`

  async function call(method: 'GET' | 'POST', u: string): Promise<Response> {
    try {
      const res = await doFetch(u, {
        method,
        headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      })
      if (res.status === 401) access = undefined
      return res
    } catch {
      throw new StoreUnavailable() // never rethrow the original: it could carry the URL, and the URL carries the token
    }
  }

  return {
    async getProduct(productId, token) {
      const res = await call('GET', url(productId, token))
      // 400, 404 and 410: Google does not know this token for this product and app (or it is too old to look up).
      if (res.status === 400 || res.status === 404 || res.status === 410) {
        await res.body?.cancel()
        return { state: 'unknown', acknowledged: false }
      }
      if (!res.ok) {
        await res.body?.cancel()
        throw new StoreUnavailable()
      }
      const j = await res.json() as { purchaseState?: number; acknowledgementState?: number }
      const state: PlayState = j.purchaseState === 0
        ? 'purchased'
        : j.purchaseState === 1
        ? 'voided'
        : j.purchaseState === 2
        ? 'pending'
        : 'unknown'
      return { state, acknowledged: j.acknowledgementState === 1 }
    },
    async acknowledge(productId, token) {
      const res = await call('POST', url(productId, token, ':acknowledge'))
      await res.body?.cancel()
      if (!res.ok) throw new StoreUnavailable()
    },
  }
}

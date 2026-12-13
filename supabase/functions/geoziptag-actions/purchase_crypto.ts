// Encryption of the Google Play purchase token at rest (AES-256-GCM). The key is the function secret
// GEOZIPTAG_PURCHASE_KEY: 32 random bytes, standard base64. A token is a credential for Google's API, so it is
// only ever stored in this form, and only so the daily check can ask Google again.
import { b64url, dec, enc, fromB64, fromB64url } from './util.ts'

const AAD = enc.encode('geoziptag-purchase-token/v1')

function rawKey(keyB64: string | undefined): Uint8Array<ArrayBuffer> | null {
  if (!keyB64) return null
  try {
    const raw = fromB64(keyB64.trim())
    return raw.length === 32 ? raw : null
  } catch {
    return null
  }
}

/** True when the secret is present and is a 32-byte key. Used to fail closed with a clear error. */
export const validPurchaseKey = (keyB64: string | undefined): boolean => rawKey(keyB64) !== null

const importKey = (keyB64: string, usage: KeyUsage) =>
  crypto.subtle.importKey('raw', rawKey(keyB64)!, 'AES-GCM', false, [usage])

/** `v1.<iv>.<ciphertext>`, both base64url. A fresh random IV every time. */
export async function encryptToken(keyB64: string, token: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: AAD },
      await importKey(keyB64, 'encrypt'),
      enc.encode(token),
    ),
  )
  return `v1.${b64url(iv)}.${b64url(ct)}`
}

export async function decryptToken(keyB64: string, blob: string): Promise<string> {
  const [v, iv, ct] = blob.split('.')
  if (v !== 'v1' || !iv || !ct) throw new Error('bad token blob')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64url(iv), additionalData: AAD },
    await importKey(keyB64, 'decrypt'),
    fromB64url(ct),
  )
  return dec.decode(plain)
}

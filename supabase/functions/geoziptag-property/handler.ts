// Property links: all the photos of one property open from one link.
//
//   The app (whoever makes a link; there are no accounts):
//   POST { action: 'create', title, place, lat, lon, phone }   ->  { link, key, expires_at }
//   POST <JPEG bytes>, headers x-link, x-key, x-photo          ->  { position }     x-photo: "position,width,height,taken ms"
//   POST { action: 'publish', link, key, photos: 6 }           ->  { photos, expires_at }
//   POST { action: 'delete', link, key }                       ->  { deleted }
//   The page behind the link:
//   POST { action: 'view', link }  ->  { title, place, lat, lon, expires_at, photos: [{ url, width, height, taken_at }] }
//   On refusal: { error }, worded for the person using the app.
//
// `link` is 128 random bits, so it cannot be guessed; `key` stays on the phone that made the link and is the only thing
// that can add photos or delete it. The database keeps hashes of both. Neither is ever logged.
// The bucket is private: the page gets links to the photos that run out after an hour.

export interface Config {
  url?: string // the project's address
  key?: string // a server-only key
  fetch?: typeof fetch
}

export const BUCKET = 'geoziptag-properties'
export const LINK_SECONDS = 3600
export const MAX_BYTES = 1_572_864 // the bucket's own limit
const CLEAN_AT_ONCE = 5

const HEADERS = {
  'Access-Control-Allow-Origin': '*', // no cookies or sign-in here: the link and the key are the permission
  'Access-Control-Allow-Headers': 'content-type, x-link, x-key, x-photo',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
}
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'Content-Type': 'application/json' } })

const random = (bytes: number) =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const hex = (data: ArrayBuffer) =>
  [...new Uint8Array(data)].map((b) => b.toString(16).padStart(2, '0')).join('')
const bytesOf = (text: string) => new TextEncoder().encode(text)
const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', bytesOf(text)))
const isLink = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value)
const isKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
// One line of plain text, cut to length.
const words = (value: unknown, length: number) =>
  // deno-lint-ignore no-control-regex
  typeof value === 'string'
    ? [...value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim()].slice(0, length).join('')
    : ''
const GONE = 'This link no longer works. It may have been deleted or have run out.'

/** Reads the body, giving up as soon as it is larger than allowed. */
async function readUpTo(req: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (Number(req.headers.get('content-length') ?? 0) > limit) return undefined
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of req.body ?? []) {
    size += part.length
    if (size > limit) return undefined
    parts.push(part)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

export function createHandler(config: Config): (req: Request) => Promise<Response> {
  const call = config.fetch ?? fetch
  const ask = async (path: string, init: RequestInit & { headers?: Record<string, string> }) => {
    const response = await call(`${config.url}${path}`, {
      ...init,
      headers: { apikey: config.key!, Authorization: `Bearer ${config.key}`, ...init.headers },
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`${path.split('/').slice(0, 6).join('/')} answered ${response.status}`)
    }
    return await response.json()
  }
  const json = { 'Content-Type': 'application/json' }
  const rpc = (name: string, body: unknown) =>
    ask(`/rest/v1/rpc/geoziptag_property_${name}`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify(body),
    })

  // Keyed hash: counts what one phone or network makes in a day without keeping who it was.
  const counted = async (text: string) => {
    const key = await crypto.subtle.importKey(
      'raw',
      bytesOf(config.key!),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    return hex(await crypto.subtle.sign('HMAC', key, bytesOf(text)))
  }

  // Removes what is over: files first, then the rows. Left for the next call if the photo store is busy.
  const cleanUp = async () => {
    try {
      const over: { id: string; paths: string[] }[] = await rpc('over', { p_limit: CLEAN_AT_ONCE })
      if (!over.length) return
      const prefixes = over.flatMap((home) => home.paths)
      if (prefixes.length) {
        await ask(`/storage/v1/object/${BUCKET}`, {
          method: 'DELETE',
          headers: json,
          body: JSON.stringify({ prefixes }),
        })
      }
      await rpc('forget', { p_ids: over.map((home) => home.id) })
    } catch (error) {
      console.error('geoziptag-property clean-up:', error instanceof Error ? error.message : 'failed')
    }
  }

  async function create(body: Record<string, unknown>, req: Request) {
    const { lat, lon, phone } = body
    const place = typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180
    if (typeof phone !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(phone)) {
      return answer(400, { error: 'Update the app and try again.' })
    }
    await cleanUp() // makes room first
    const network = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? '').split(
      ',',
    )[0].trim()
    const link = random(16), key = random(32)
    const made = await rpc('create', {
      p_link: await sha256(link),
      p_owner: await sha256(key),
      p_title: words(body.title, 90),
      p_place: words(body.place, 240),
      p_lat: place ? lat : null,
      p_lon: place ? lon : null,
      p_phone: await counted(`phone|${phone}`),
      p_network: await counted(`network|${network}`),
    })
    return made.error
      ? answer(429, { error: made.error })
      : answer(200, { link, key, expires_at: made.expires_at })
  }

  async function addPhoto(req: Request) {
    const link = req.headers.get('x-link'), key = req.headers.get('x-key')
    const about = /^(\d{1,2}),(\d{1,4}),(\d{1,4}),(\d{0,14})$/.exec(req.headers.get('x-photo') ?? '')
    if (!isLink(link) || !isKey(key) || !about) return answer(400, { error: 'This photo could not be read.' })
    const photo = await readUpTo(req, MAX_BYTES)
    if (!photo) return answer(413, { error: 'This photo is too large.' })
    if (photo.length < 100 || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) {
      return answer(415, { error: 'Only JPEG photos can be added.' })
    }
    const [position, width, height, taken] = about.slice(1).map(Number)
    if (!width || !height) return answer(400, { error: 'This photo could not be read.' })
    const spot = await rpc('photo', {
      p_link: await sha256(link),
      p_owner: await sha256(key),
      p_position: position,
      p_bytes: photo.length,
      p_width: width,
      p_height: height,
      p_taken: taken ? new Date(Math.min(taken, 8.64e15)).toISOString() : null,
    })
    if (spot.error) return answer(409, { error: spot.error })
    await ask(`/storage/v1/object/${BUCKET}/${spot.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'Cache-Control': 'max-age=3600' },
      body: photo,
    })
    await rpc('stored', { p_photo: spot.photo })
    return answer(200, { position })
  }

  async function view(link: string) {
    const home = await rpc('view', { p_link: await sha256(link) })
    if (!home?.photos?.length) return answer(404, { error: GONE })
    const signed: { path?: string; signedURL?: string | null }[] = await ask(
      `/storage/v1/object/sign/${BUCKET}`,
      {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          expiresIn: LINK_SECONDS,
          paths: home.photos.map((photo: { path: string }) => photo.path),
        }),
      },
    )
    const urls = new Map(signed.map(({ path, signedURL }) => [path, signedURL]))
    const photos = home.photos.flatMap(({ path, ...photo }: { path: string }) => {
      const url = urls.get(path) // a photo that is missing from the bucket is left out
      return url ? [{ ...photo, url: `${config.url}/storage/v1${url}` }] : []
    })
    return photos.length ? answer(200, { ...home, photos }) : answer(404, { error: GONE })
  }

  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS })
    if (req.method !== 'POST') return answer(405, { error: 'Use POST' })
    if (!config.url || !config.key) return answer(503, { error: 'Property links are not set up.' })
    try {
      if (req.headers.get('content-type')?.startsWith('image/')) return await addPhoto(req)
      const raw = await readUpTo(req, 10_000)
      let body: Record<string, unknown> = {}
      try {
        body = JSON.parse(new TextDecoder().decode(raw)) ?? {}
      } catch { /* answered below */ }
      const { action, link, key } = body
      if (action === 'create') return await create(body, req)
      if (action === 'view') return isLink(link) ? await view(link) : answer(404, { error: GONE })
      if ((action === 'publish' || action === 'delete') && isLink(link) && isKey(key)) {
        const mine = { p_link: await sha256(link), p_owner: await sha256(key) }
        if (action === 'publish') {
          const opened = await rpc('publish', { ...mine, p_photos: Number(body.photos) || 0 })
          return opened.error ? answer(409, { error: opened.error }) : answer(200, opened)
        }
        const gone = await rpc('delete', mine)
        await cleanUp()
        return answer(200, gone)
      }
      return answer(400, { error: 'Update the app and try again.' })
    } catch (error) {
      console.error('geoziptag-property:', error instanceof Error ? error.message : 'failed') // never a link or a key
      return answer(502, { error: 'The photo service did not answer. Try again in a moment.' })
    }
  }
}

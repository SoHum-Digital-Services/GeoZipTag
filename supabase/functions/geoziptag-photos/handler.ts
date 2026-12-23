// Register photos for the team's managers: checks who is asking, then answers with short-lived signed links for the
// photos asked for. The bucket is private, so these links are the only way to see a photo.
//
//   POST { code, manager, pin, photos: ["<team id>/<ref>.jpg", ...] }  ->  { expires_in, links: { "<path>": "<url>" } }
//   `manager` is the manager ID; without it the PIN is the team owner's (app versions from before manager PINs).
//   On refusal: { error } with the same messages as the register (the app shows them as they are).
//
// The PIN is checked by the database (geoziptag_register_check, migration 0006), the same way as when the register is
// opened, so wrong PINs count towards the same limits. Apply 0006 before deploying this version.

export interface Config {
  url?: string // the project's address
  key?: string // a server-only key: signs links in the private bucket
  fetch?: typeof fetch
}

export const BUCKET = 'geoziptag-photos'
export const LINK_SECONDS = 600
export const MAX_PHOTOS = 5000 // the register's own row limit
const SIGN_AT_ONCE = 500 // photos per signing call

const HEADERS = {
  'Access-Control-Allow-Origin': '*', // no cookies or sign-in here: the PIN in the body is the permission
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'Content-Type': 'application/json' } })

export function createHandler(config: Config): (req: Request) => Promise<Response> {
  const call = config.fetch ?? fetch
  const post = async (path: string, body: unknown) => {
    const response = await call(`${config.url}${path}`, {
      method: 'POST',
      headers: {
        apikey: config.key!,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`${path} answered ${response.status}`)
    }
    return await response.json()
  }

  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS })
    if (req.method !== 'POST') return answer(405, { error: 'Use POST' })
    if (!config.url || !config.key) return answer(503, { error: 'The photo service is not set up.' })

    const body = await req.json().catch(() => null)
    const { code, manager = '', pin, photos } = body && typeof body === 'object'
      ? body
      : {} as Record<string, unknown>
    if (
      typeof code !== 'string' || typeof (manager ?? '') !== 'string' || typeof pin !== 'string' ||
      !Array.isArray(photos)
    ) {
      return answer(400, { error: 'Send a team code, a manager PIN and the photos.' })
    }
    if (photos.length > MAX_PHOTOS) {
      return answer(400, { error: `Ask for at most ${MAX_PHOTOS} photos at once.` })
    }

    try {
      const address = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]
      const who = await post('/rest/v1/rpc/geoziptag_register_check', {
        p_code: code,
        p_manager: manager,
        p_pin: pin,
        p_address: address ?? null,
      })
      if (who?.error) return answer(403, { error: who.error })
      if (!who?.team) throw new Error('geoziptag_register_check gave no team')

      // Only this team's own folder, whatever was asked for: "<team id>/<one file name>".
      const own = new RegExp(`^${who.team}/[A-Za-z0-9_-]{1,64}\\.jpg$`)
      const paths = [
        ...new Set(photos.filter((path): path is string => typeof path === 'string' && own.test(path))),
      ]

      const links: Record<string, string> = {}
      for (let from = 0; from < paths.length; from += SIGN_AT_ONCE) {
        const signed: { path?: string; signedURL?: string | null }[] = await post(
          `/storage/v1/object/sign/${BUCKET}`,
          { expiresIn: LINK_SECONDS, paths: paths.slice(from, from + SIGN_AT_ONCE) },
        )
        // A photo that no longer exists comes back without a link; it is left out.
        for (const { path, signedURL } of signed) {
          if (path && signedURL) links[path] = `${config.url}/storage/v1${signedURL}`
        }
      }
      return answer(200, { expires_in: LINK_SECONDS, links })
    } catch (error) {
      console.error('geoziptag-photos:', error instanceof Error ? error.message : 'failed') // never the PIN or the code
      return answer(502, { error: 'The photos could not be opened. Try again in a moment.' })
    }
  }
}

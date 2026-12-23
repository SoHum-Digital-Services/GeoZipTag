// Run: deno test tests/ (no permissions needed). the register and the photo store are stood in for here, nothing goes online.
import { assert, assertEquals } from '@std/assert'
import { BUCKET, createHandler, LINK_SECONDS } from '../handler.ts'

const TEAM = '00000000-0000-0000-0000-000000000001'
const OTHER = '00000000-0000-0000-0000-000000000002'
const URL_ = 'https://project.example'

function setup(options: { down?: boolean; missing?: string[] } = {}) {
  const calls: { path: string; body: Record<string, unknown>; key: string | null }[] = []
  const handler = createHandler({
    url: URL_,
    key: 'server-key',
    fetch: ((input: string, init: RequestInit) => {
      const path = input.slice(URL_.length), body = JSON.parse(init.body as string)
      calls.push({ path, body, key: new Headers(init.headers).get('apikey') })
      if (options.down) return Promise.resolve(new Response('busy', { status: 503 }))
      if (path === '/rest/v1/rpc/geoziptag_register_check') {
        if (body.p_code !== 'TEST-0001') return Promise.resolve(Response.json({ error: 'Unknown team code' }))
        if (body.p_pin !== (body.p_manager === 'M1' ? '222222' : '123456')) {
          return Promise.resolve(Response.json({ error: 'Wrong manager PIN' }))
        }
        return Promise.resolve(Response.json({ team: TEAM }))
      }
      if (path === `/storage/v1/object/sign/${BUCKET}`) {
        return Promise.resolve(
          Response.json((body.paths as string[]).map((photo) =>
            options.missing?.includes(photo)
              ? {
                path: photo,
                error: 'Either the object does not exist or you do not have access to it',
                signedURL: null,
              }
              : { path: photo, error: null, signedURL: `/object/sign/${BUCKET}/${photo}?token=t` }
          )),
        )
      }
      return Promise.resolve(new Response('?', { status: 404 }))
    }) as typeof fetch,
  })
  const ask = async (body: unknown) => {
    const response = await handler(
      new Request('https://f/geoziptag-photos', { method: 'POST', body: JSON.stringify(body) }),
    )
    return { status: response.status, body: await response.json(), headers: response.headers }
  }
  return { handler, calls, ask, signed: () => calls.filter((c) => c.path.includes('/sign/')) }
}

Deno.test('the right PIN gives links that run out', async () => {
  const t = setup()
  const r = await t.ask({
    code: 'TEST-0001',
    pin: '123456',
    photos: [`${TEAM}/a.jpg`, `${TEAM}/a.jpg`, `${TEAM}/b-1.jpg`],
  })
  assertEquals(r.status, 200)
  assertEquals(r.body.expires_in, LINK_SECONDS)
  assertEquals(Object.keys(r.body.links), [`${TEAM}/a.jpg`, `${TEAM}/b-1.jpg`])
  assertEquals(
    r.body.links[`${TEAM}/a.jpg`],
    `${URL_}/storage/v1/object/sign/${BUCKET}/${TEAM}/a.jpg?token=t`,
  )
  assertEquals(t.signed()[0].body.expiresIn, LINK_SECONDS)
  assertEquals(t.signed()[0].key, 'server-key')
  assertEquals(r.headers.get('cache-control'), 'no-store')
})

Deno.test('a wrong PIN or team code gives no links and nothing is signed', async () => {
  const t = setup()
  const wrong = await t.ask({ code: 'TEST-0001', pin: '000000', photos: [`${TEAM}/a.jpg`] })
  assertEquals([wrong.status, wrong.body], [403, { error: 'Wrong manager PIN' }])
  const unknown = await t.ask({ code: 'NOPE-0000', pin: '123456', photos: [`${TEAM}/a.jpg`] })
  assertEquals([unknown.status, unknown.body], [403, { error: 'Unknown team code' }])
  assertEquals(t.signed().length, 0)
})

Deno.test('a manager is checked with their own ID; without one it is the owner', async () => {
  const t = setup()
  const photos = [`${TEAM}/a.jpg`]
  assertEquals((await t.ask({ code: 'TEST-0001', manager: 'M1', pin: '222222', photos })).status, 200)
  assertEquals((await t.ask({ code: 'TEST-0001', manager: 'M1', pin: '123456', photos })).status, 403)
  assertEquals((await t.ask({ code: 'TEST-0001', pin: '222222', photos })).status, 403)
  assertEquals((await t.ask({ code: 'TEST-0001', manager: 5, pin: '222222', photos })).status, 400)
  assertEquals(t.calls[0].body.p_manager, 'M1')
})

Deno.test("another team's photos and odd paths are never signed", async () => {
  const t = setup()
  const r = await t.ask({
    code: 'TEST-0001',
    pin: '123456',
    photos: [
      `${OTHER}/a.jpg`,
      `${TEAM}/../${OTHER}/a.jpg`,
      `${TEAM}/x/a.jpg`,
      `${TEAM}/a.png`,
      `/${TEAM}/a.jpg`,
      5,
      null,
      `${TEAM}/ok.jpg`,
    ],
  })
  assertEquals(Object.keys(r.body.links), [`${TEAM}/ok.jpg`])
  assertEquals(t.signed()[0].body.paths, [`${TEAM}/ok.jpg`])
})

Deno.test('a photo that is gone is left out; no photos means nothing to sign', async () => {
  const t = setup({ missing: [`${TEAM}/gone.jpg`] })
  const r = await t.ask({ code: 'TEST-0001', pin: '123456', photos: [`${TEAM}/gone.jpg`, `${TEAM}/a.jpg`] })
  assertEquals(Object.keys(r.body.links), [`${TEAM}/a.jpg`])
  const none = setup()
  assertEquals((await none.ask({ code: 'TEST-0001', pin: '123456', photos: [] })).body.links, {})
  assertEquals(none.signed().length, 0)
})

Deno.test('many photos are signed in groups of 500', async () => {
  const t = setup()
  const photos = Array.from({ length: 1201 }, (_, i) => `${TEAM}/p${i}.jpg`)
  const r = await t.ask({ code: 'TEST-0001', pin: '123456', photos })
  assertEquals(Object.keys(r.body.links).length, 1201)
  assertEquals(t.signed().map((c) => (c.body.paths as string[]).length), [500, 500, 201])
})

Deno.test('bad requests, outages and a missing key are refused plainly', async () => {
  const t = setup()
  assertEquals((await t.ask({ code: 'TEST-0001', pin: 123456, photos: [] })).status, 400)
  assertEquals((await t.ask(null)).status, 400)
  assertEquals((await t.handler(new Request('https://f/', { method: 'GET' }))).status, 405)
  const preflight = await t.handler(new Request('https://f/', { method: 'OPTIONS' }))
  assertEquals(preflight.status, 204)
  assert(preflight.headers.get('access-control-allow-headers')?.includes('apikey'))
  const down = await setup({ down: true }).ask({ code: 'TEST-0001', pin: '123456', photos: [] })
  assertEquals(down.status, 502)
  const bare = await createHandler({})(new Request('https://f/', { method: 'POST', body: '{}' }))
  assertEquals(bare.status, 503)
})

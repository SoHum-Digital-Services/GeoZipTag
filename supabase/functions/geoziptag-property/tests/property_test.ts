// Run: GEOZIPTAG_TEST_DB_URL=postgres://...@localhost/empty deno test -A tests/   (a throwaway local database; nothing goes online)
import { assert, assertEquals, assertMatch } from '@std/assert'
import { createHandler, MAX_BYTES } from '../handler.ts'
import { down, local, pgUrl, up } from './local.ts'

type It = Awaited<ReturnType<typeof local>>
const jpeg = (size = 5000) => {
  const data = new Uint8Array(size)
  data.set([0xff, 0xd8, 0xff, 0xe0])
  return data
}
const PHONE = '11111111-2222-3333-4444-555555555555'
const post = async (it: Pick<It, 'handler'>, body: unknown, ip = '203.0.113.7') => {
  const r = await it.handler(
    new Request('https://f/geoziptag-property', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'cf-connecting-ip': ip },
    }),
  )
  return { status: r.status, body: await r.json() }
}
const send = async (
  it: It,
  link: string,
  key: string,
  position: number,
  data = jpeg(),
  type = 'image/jpeg',
) => {
  const r = await it.handler(
    new Request('https://f/geoziptag-property', {
      method: 'POST',
      body: data,
      headers: {
        'content-type': type,
        'x-link': link,
        'x-key': key,
        'x-photo': `${position},1200,1600,1798000000000`,
      },
    }),
  )
  return { status: r.status, body: await r.json() }
}
const create = (it: It, more = {}, ip?: string) =>
  post(it, {
    action: 'create',
    phone: PHONE,
    title: '2 BHK for rent',
    place: 'Narketpally, Telangana',
    lat: 17.2,
    lon: 79.2,
    ...more,
  }, ip)
async function property(it: It, photos = 6) {
  const { body: { link, key } } = await create(it)
  for (let n = 0; n < photos; n++) assertEquals((await send(it, link, key, n)).status, 200)
  assertEquals((await post(it, { action: 'publish', link, key, photos })).body.photos, photos)
  return { link, key }
}
const withDb = (name: string, fn: (it: It) => Promise<void>) =>
  Deno.test({
    name,
    ignore: !pgUrl,
    sanitizeResources: false,
    sanitizeOps: false,
    fn: async () => {
      const it = await local()
      try {
        await fn(it)
      } finally {
        await it.close()
      }
    },
  })

withDb('ten photos of one property open from one link, in order', async (it) => {
  const { link } = await property(it, 10)
  const { status, body } = await post(it, { action: 'view', link })
  assertEquals([status, body.title, body.place, body.lat, body.lon], [
    200,
    '2 BHK for rent',
    'Narketpally, Telangana',
    17.2,
    79.2,
  ])
  assertEquals(body.photos.length, 10)
  assert(
    body.photos.every((p: { url: string; path?: string }) =>
      p.url.includes('/object/sign/geoziptag-properties/') && !p.path
    ),
  )
  assertEquals(new Set(body.photos.map((p: { url: string }) => p.url)).size, 10)
  const days = (Date.parse(body.expires_at) - Date.now()) / 864e5
  assert(days > 89.9 && days < 90.1)
})

withDb('the link is long and random, and the database holds neither the link nor the key', async (it) => {
  const one = await property(it, 1), two = await property(it, 1)
  assertMatch(one.link, /^[A-Za-z0-9_-]{22}$/)
  assertMatch(one.key, /^[A-Za-z0-9_-]{43}$/)
  assert(one.link !== two.link && one.key !== two.key)
  const rows = JSON.stringify([
    await it.sql`select * from geoziptag.properties`,
    await it.sql`select * from geoziptag.property_photos`,
    await it.sql`select * from geoziptag.rate_counters`,
  ])
  for (const secret of [one.link, one.key, two.link, two.key, '203.0.113.7', PHONE]) {
    assert(!rows.includes(secret), secret)
  }
})

withDb('nothing shows until every photo has arrived', async (it) => {
  const { body: { link, key } } = await create(it)
  await send(it, link, key, 0)
  assertEquals((await post(it, { action: 'view', link })).status, 404)
  assertEquals((await post(it, { action: 'publish', link, key, photos: 2 })).status, 409)
  assertEquals((await post(it, { action: 'view', link })).status, 404)
  await send(it, link, key, 1)
  assertEquals((await post(it, { action: 'publish', link, key, photos: 2 })).status, 200)
  assertEquals((await send(it, link, key, 2)).status, 409) // closed for photos once it is open
  assertEquals((await post(it, { action: 'view', link })).body.photos.length, 2)
})

withDb('a photo sent again after a lost connection does not show twice', async (it) => {
  const { body: { link, key } } = await create(it)
  it.state.storeDown = true
  assertEquals((await send(it, link, key, 0)).status, 502)
  assertEquals((await post(it, { action: 'publish', link, key, photos: 1 })).status, 409)
  it.state.storeDown = false
  await send(it, link, key, 0)
  await send(it, link, key, 0)
  await post(it, { action: 'publish', link, key, photos: 1 })
  assertEquals((await post(it, { action: 'view', link })).body.photos.length, 1)
  assertEquals(it.store.size, 1)
})

withDb('only the phone that made the link can add photos, open it or delete it', async (it) => {
  const { link } = await property(it, 2)
  const { body: other } = await create(it)
  assertEquals((await send(it, link, other.key, 3)).status, 409)
  assertEquals((await post(it, { action: 'publish', link, key: other.key, photos: 2 })).status, 409)
  assertEquals((await post(it, { action: 'delete', link, key: other.key })).body.deleted, 0)
  assertEquals((await post(it, { action: 'view', link })).body.photos.length, 2)
})

withDb('delete stops the link and removes its photos, and no other property', async (it) => {
  const one = await property(it, 3), two = await property(it, 2)
  assertEquals((await post(it, { action: 'delete', ...one })).body.deleted, 1)
  assertEquals((await post(it, { action: 'view', link: one.link })).status, 404)
  assertEquals(it.store.size, 2)
  assertEquals((await it.sql`select count(*)::int as n from geoziptag.properties`)[0].n, 1)
  assertEquals((await post(it, { action: 'view', link: two.link })).body.photos.length, 2)
})

withDb(
  'photo store down during a delete: the link stops at once, the files go at the next clean-up',
  async (it) => {
    const one = await property(it, 3)
    it.state.storeDown = true
    assertEquals((await post(it, { action: 'delete', ...one })).status, 200)
    assertEquals([(await post(it, { action: 'view', link: one.link })).status, it.store.size], [404, 3])
    it.state.storeDown = false
    await create(it)
    assertEquals(it.store.size, 0)
  },
)

withDb('after 90 days, and for links never finished, the photos go', async (it) => {
  const old = await property(it, 2), kept = await property(it, 1)
  const { body: draft } = await create(it)
  await send(it, draft.link, draft.key, 0)
  await it
    .sql`update geoziptag.properties set expires_at = now() - interval '1 minute' where published_at is not null
    and (select count(*) from geoziptag.property_photos p where p.property_id = properties.id) = 2`
  assertEquals((await post(it, { action: 'view', link: old.link })).status, 404)
  await create(it)
  assertEquals(it.store.size, 2) // the unfinished one is still less than a day old
  await it
    .sql`update geoziptag.properties set created_at = now() - interval '2 days' where published_at is null`
  await create(it)
  assertEquals(it.store.size, 1)
  assertEquals((await post(it, { action: 'view', link: kept.link })).status, 200)
})

withDb(
  'limits: 12 photos a link, size, JPEG only, 20 links a day from a phone, 100 from a network, 500 MB in all',
  async (it) => {
    const { body: { link, key } } = await create(it)
    assertEquals((await send(it, link, key, 12)).status, 409)
    assertEquals((await send(it, link, key, 0, jpeg(MAX_BYTES + 1))).status, 413)
    assertEquals((await send(it, link, key, 0, new Uint8Array(5000))).status, 415)
    assertEquals((await send(it, link, key, 0, jpeg(), 'image/svg+xml')).status, 200) // stored as image/jpeg whatever it claims
    for (let n = 1; n < 20; n++) assertEquals((await create(it)).status, 200)
    assertEquals((await create(it)).status, 429)
    for (let n = 21; n < 100; n++) {
      assertEquals((await create(it, { phone: crypto.randomUUID() })).status, 200)
    }
    assertEquals((await create(it, { phone: crypto.randomUUID() })).status, 429)
    const { body: more } = await create(it, { phone: crypto.randomUUID() }, '203.0.113.8')
    const [{ id }] = await it.sql`select id from geoziptag.properties limit 1`
    await it.sql`alter table geoziptag.property_photos drop constraint property_photos_bytes_check`
    await it
      .sql`insert into geoziptag.property_photos (property_id, position, bytes, width, height) values (${id}, 11, ${
      500 * 1024 * 1024 - 100
    }, 1, 1)`
    const full = await send(it, more.link, more.key, 0)
    assertEquals(full.status, 409)
    assertMatch(full.body.error, /space is full/)
  },
)

withDb('the name is plain text, cut to length; a strange place is left out', async (it) => {
  const { body: { link, key } } = await create(it, {
    title: ' House\n\u0000 <b>x</b> ' + 'a'.repeat(200),
    lat: 200,
    lon: 'x',
    place: 5,
  })
  await send(it, link, key, 0)
  await post(it, { action: 'publish', link, key, photos: 1 })
  const { body } = await post(it, { action: 'view', link })
  assert(body.title.startsWith('House <b>x</b> aaa') && body.title.length === 90, body.title)
  assertEquals([body.lat, body.lon, body.place], [null, null, ''])
})

withDb("the app's public key cannot reach the tables or the functions", async (it) => {
  const [{ n }] = await it
    .sql`select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname like 'geoziptag_property_%'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`
  assertEquals(n, 0)
  const tables = await it
    .sql`select rowsecurity, has_table_privilege('anon', 'geoziptag.' || tablename, 'select') as open
    from pg_tables where schemaname = 'geoziptag' and tablename like 'propert%'`
  assertEquals(tables.map((t) => [t.rowsecurity, t.open]), [[true, false], [true, false]])
  assertEquals(
    (await it.sql`select public from storage.buckets where id = 'geoziptag-properties'`)[0].public,
    false,
  )
})

withDb('the undo file removes it all, and it can be applied again', async (it) => {
  await it.sql.unsafe(down())
  const left = await it.sql`select 1 from pg_proc where proname like 'geoziptag_property_%'
    union all select 1 from pg_tables where schemaname = 'geoziptag' and tablename like 'propert%'
    union all select 1 from storage.buckets`
  assertEquals(left.length, 0)
  await it.sql.unsafe(up())
})

Deno.test('wrong calls are refused, and failures never log a link or a key', async () => {
  const logged: string[] = [], real = console.error
  console.error = (...parts) => logged.push(parts.join(' '))
  try {
    const it = {
      handler: createHandler({
        url: 'https://p.example',
        key: 'k',
        fetch: () => Promise.resolve(new Response('busy', { status: 503 })),
      }),
    }
    const link = 'A'.repeat(22), key = 'B'.repeat(43)
    assertEquals((await post(it, { action: 'view', link: "' or 1=1 --" })).status, 404)
    assertEquals((await post(it, { action: 'nothing' })).status, 400)
    assertEquals((await post(it, null)).status, 400)
    assertEquals((await post(it, { action: 'delete', link, key: 'short' })).status, 400)
    assertEquals((await it.handler(new Request('https://f/', { method: 'GET' }))).status, 405)
    assertEquals((await it.handler(new Request('https://f/', { method: 'OPTIONS' }))).status, 204)
    assertEquals((await post(it, { action: 'view', link })).status, 502)
    assertEquals((await post(it, { action: 'publish', link, key, photos: 1 })).status, 502)
    assert(
      logged.length === 2 && !logged.some((line) => line.includes(link) || line.includes(key)),
      logged.join('\n'),
    )
    assertEquals((await post({ handler: createHandler({}) }, {})).status, 503)
  } finally {
    console.error = real
  }
})

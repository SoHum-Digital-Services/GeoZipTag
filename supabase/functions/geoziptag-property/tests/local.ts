// The property function with the real SQL (migration 0005) on a throwaway LOCAL Postgres, and a photo store kept in memory.
// Never a live project: the database address must be local.
import postgres from 'npm:postgres@3.4.5'
import { BUCKET, createHandler } from '../handler.ts'

export const pgUrl = Deno.env.get('GEOZIPTAG_TEST_DB_URL')
const file = (path: string) => Deno.readTextFileSync(new URL(`../../../${path}`, import.meta.url))
export const up = () => file('migrations/0005_geoziptag_property_links.sql')
export const down = () => file('rollbacks/0005_geoziptag_property_links.down.sql')

export async function local() {
  if (!['localhost', '127.0.0.1'].includes(new URL(pgUrl!).hostname)) throw new Error('Only a local database')
  const sql = postgres(pgUrl!, { max: 4, onnotice: () => {} })
  // What Supabase provides: roles, the storage tables; and the schema and counters from migration 0001.
  await sql.unsafe(`
    drop schema if exists geoziptag cascade; drop schema if exists storage cascade;
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; create role authenticated; create role service_role; end if;
    end $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`)
  await sql.unsafe(file('migrations/0001_geoziptag_entitlements.sql'))
  const functions =
    await sql`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'geoziptag_property_%'`
  for (const { f } of functions) await sql.unsafe(`drop function ${f}`)
  await sql.unsafe(up())

  const store = new Map<string, Uint8Array>()
  const state = { storeDown: false, base: 'https://project.example' }
  const calls: string[] = []
  const fakeFetch = (async (input: string, init: RequestInit) => {
    const url = new URL(input), path = url.pathname
    calls.push(`${init.method} ${path}`)
    if (new Headers(init.headers).get('apikey') !== 'server-key') return new Response('{}', { status: 401 })
    const rpc = /^\/rest\/v1\/rpc\/(geoziptag_property_[a-z]+)$/.exec(path)
    if (rpc) {
      const given = JSON.parse(init.body as string)
      // As PostgREST does it: named arguments, run as service_role.
      const names = Object.keys(given)
      const result = await sql.begin(async (t) => {
        await t`set local role service_role`
        const types: Record<string, string> = {
          p_ids: '::uuid[]',
          p_photo: '::uuid',
          p_taken: '::timestamptz',
        }
        return await t.unsafe(
          `select public.${rpc[1]}(${
            names.map((n, i) => `${n} => $${i + 1}${types[n] ?? ''}`).join(', ')
          }) as r`,
          names.map((n) => given[n]),
        )
      })
      return Response.json(result[0].r)
    }
    if (state.storeDown) return new Response('busy', { status: 503 })
    const body = init.body
    if (path === `/storage/v1/object/sign/${BUCKET}`) {
      const { paths } = JSON.parse(body as string)
      return Response.json(
        paths.map((p: string) =>
          store.has(p)
            ? { path: p, error: null, signedURL: `/object/sign/${BUCKET}/${p}?token=t` }
            : { path: p, error: 'not found', signedURL: null }
        ),
      )
    }
    if (path === `/storage/v1/object/${BUCKET}` && init.method === 'DELETE') {
      for (const p of JSON.parse(body as string).prefixes) store.delete(p)
      return Response.json([])
    }
    if (path.startsWith(`/storage/v1/object/${BUCKET}/`) && init.method === 'POST') {
      store.set(path.slice(`/storage/v1/object/${BUCKET}/`.length), body as Uint8Array)
      return Response.json({})
    }
    return new Response('?', { status: 404 })
  }) as typeof fetch
  const handler = createHandler({ url: state.base, key: 'server-key', fetch: fakeFetch })
  return { sql, store, state, calls, handler, close: () => sql.end() }
}

// `deno run -A tests/local.ts` serves it on port 8790 for tools/browser-tests/propertylink.js (PROPERTY_SERVICE).
if (import.meta.main) {
  const it = await local()
  Deno.serve({ port: 8790, hostname: '127.0.0.1' }, (req) => {
    const path = new URL(req.url).pathname, photo = `/storage/v1/object/sign/${BUCKET}/`
    if (path.startsWith(photo)) {
      const data = it.store.get(path.slice(photo.length))
      return data
        ? new Response(data as BodyInit, { headers: { 'Content-Type': 'image/jpeg' } })
        : new Response('', { status: 404 })
    }
    return it.handler(req)
  })
}

// A stand-in for the live project, on this computer only: a throwaway Postgres with the real migrations, answering the
// same addresses the app calls (rpc functions, the photo function with its real code, and a pretend photo store).
//   node server.mjs [port]      then point the app at it (see tools/browser-tests/managerpins.js)
// Needs Postgres 15 or later with pgcrypto. Never give it a live database: it makes and deletes its own.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHandler } from '../../functions/geoziptag-photos/handler.ts'

const here = path.dirname(fileURLToPath(import.meta.url)), supabase = path.join(here, '../..')
const bin = [process.env.PG_BIN, ...[18, 17, 16, 15].map(v => `/usr/lib/postgresql/${v}/bin`)].find(dir => dir && fs.existsSync(path.join(dir, 'initdb')))
const file = (name) => path.join(supabase, name)

export async function startServer({ port = 0, upTo = 7 } = {}) {
  if (!bin) throw new Error('Postgres was not found. Set PG_BIN to its bin folder.')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gzt-pg-'))
  const root = process.getuid?.() === 0   // Postgres refuses to run as root
  if (root) execFileSync('chown', ['postgres', dir])
  const as = (cmd, args) => root ? ['runuser', ['-u', 'postgres', '--', cmd, ...args]] : [cmd, args]
  const run = (cmd, args) => execFileSync(...as(path.join(bin, cmd), args), { stdio: ['ignore', 'ignore', 'inherit'] })
  run('initdb', ['-D', `${dir}/data`, '-U', 'supabase_admin', '-A', 'trust', '--no-sync', '-E', 'UTF8', '--locale=C.UTF-8'])
  run('pg_ctl', ['-D', `${dir}/data`, '-w', '-l', `${dir}/log`, '-o', `-k ${dir} -c listen_addresses= -c fsync=off`, 'start'])

  // Answers the one value the statement returns, as text. Values are quoted by psql, never pasted in.
  const psql = (sql, values = {}, user = 'supabase_admin') => new Promise((resolve, reject) => {
    const child = spawn(...as(path.join(bin, 'psql'), ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-U', user, '-d', 'postgres',
      ...Object.entries(values).flatMap(([name, value]) => ['-v', `${name}=${value}`]), '-f', '-']))
    let out = '', err = ''
    child.stdout.on('data', d => { out += d }); child.stderr.on('data', d => { err += d })
    child.on('close', code => code ? reject(new Error(err.match(/ERROR:\s+(.*)/)?.[1] || err)) : resolve(out.trim()))
    child.stdin.end(sql)
  })
  // As on Supabase, `postgres` owns everything here and is not a superuser.
  await psql('create role postgres login bypassrls createrole')
  await psql(fs.readFileSync(path.join(here, 'base.sql'), 'utf8'))
  const apply = (name) => psql(fs.readFileSync(file(name), 'utf8'), {}, 'postgres')
  await apply('migrations/0001_geoziptag_entitlements.sql')
  await apply('migrations/0002_geoziptag_team_sections.sql')
  if (upTo >= 6) await apply('migrations/0006_geoziptag_manager_pins.sql')
  if (upTo >= 7) await apply('migrations/0007_geoziptag_register_record.sql')

  // One rpc call, the way PostgREST makes it: as that role, with the request's headers readable by the function.
  const rpc = async (name, body = {}, { role = 'anon', address = '203.0.113.7' } = {}) => {
    if (!/^geoziptag_[a-z_]+$/.test(name)) throw new Error(`Not a function name: ${name}`)
    const given = Object.entries(body).filter(([key, value]) => /^p_[a-z_]+$/.test(key) && value !== undefined)
    const values = { h: JSON.stringify({ 'cf-connecting-ip': address }) }
    const args = given.map(([key, value], i) => {
      if (value === null) return `${key} => null`
      values[`v${i}`] = typeof value === 'object' ? JSON.stringify(value) : String(value)
      return `${key} => :'v${i}'`
    })
    const out = await psql(`begin; set local role ${role}; select set_config('request.headers', :'h', true) is null as x \\gset\nselect public.${name}(${args.join(', ')}); commit;`, values, 'postgres')
    return out ? JSON.parse(out) : null
  }

  const photos = new Map()
  const read = async (req) => { const parts = []; for await (const part of req) parts.push(part); return Buffer.concat(parts) }
  let handler
  const server = http.createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' })
      res.end(type === 'application/json' ? JSON.stringify(body) : body)
    }
    try {
      if (req.method === 'OPTIONS') return send(200, {})
      const url = new URL(req.url, 'http://local'), data = await read(req)
      const call = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1]
      const role = req.headers.apikey === 'server-key' ? 'service_role' : 'anon'
      if (call) {
        try { return send(200, await rpc(call, JSON.parse(data.toString() || '{}'), { role })) } catch (error) { return send(400, { message: error.message }) }
      }
      if (url.pathname === '/functions/v1/geoziptag-photos') {
        const answer = await handler(new Request('http://local/', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.7' }, body: data }))
        return send(answer.status, await answer.json())
      }
      if (url.pathname === '/storage/v1/object/sign/geoziptag-photos' && role === 'service_role') {
        const { paths } = JSON.parse(data.toString())
        return send(200, paths.map(path => ({ path, signedURL: photos.has(path) ? `/object/sign/geoziptag-photos/${path}?token=t` : null })))
      }
      const photo = /^\/storage\/v1\/object\/(sign\/)?geoziptag-photos\/(.+)$/.exec(url.pathname)
      if (photo && req.method === 'POST') { photos.set(photo[2], data); return send(200, {}) }
      if (photo?.[1] && url.searchParams.get('token') && photos.has(photo[2])) return send(200, photos.get(photo[2]), 'image/jpeg')
      send(404, { message: 'Not found' })
    } catch (error) { send(500, { message: error.message }) }
  })
  await new Promise(done => server.listen(port, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}`
  handler = createHandler({ url, key: 'server-key' })
  const stop = () => {
    server.close(); server.closeAllConnections()
    run('pg_ctl', ['-D', `${dir}/data`, '-m', 'immediate', 'stop'])
    fs.rmSync(dir, { recursive: true, force: true })
  }
  return { url, rpc, psql, apply, photos, stop }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer({ port: Number(process.argv[2]) || 8790 })
  console.log(`Pretend register at ${server.url}`)
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.stop(); process.exit(0) })
}

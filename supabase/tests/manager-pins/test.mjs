// Manager PINs, tried with the real SQL and the real photo function on a throwaway local database and made-up people.
//   node --experimental-strip-types supabase/tests/manager-pins/test.mjs
import { startServer } from './server.mjs'

let failed = 0
const ok = (label, good, extra) => { if (!good) failed++; console.log(`${good ? 'PASS' : 'FAIL'} ${label}${good || extra === undefined ? '' : ` | ${JSON.stringify(extra)}`}`) }
const same = (label, got, want) => ok(label, JSON.stringify(got) === JSON.stringify(want), { got, want })

const s = await startServer({ upTo: 5 })
try {
  let network = 1
  const elsewhere = () => `198.51.${Math.floor(network / 250)}.${network++ % 250 + 1}`   // each try from another connection
  const rpc = (name, body, options) => s.rpc(`geoziptag_${name}`, body, { address: elsewhere(), ...options })
  const photosFor = async (body) => {
    const r = await fetch(`${s.url}/functions/v1/geoziptag-photos`, { method: 'POST', body: JSON.stringify(body) })
    return { status: r.status, ...await r.json() }
  }
  const entry = (ref, id, photo) => ({ ref, id, name: 'Made-up Person', action: 'in', time: '2026-12-20T04:00:00Z', date: '20/12/2026', clock: '09:30:00', place: 'Demo Office', photo })
  const definitions = () => s.psql(`select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.proname)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('geoziptag_create_team','geoziptag_join','geoziptag_submit','geoziptag_list')`)
  const tables = () => s.psql(`select md5(string_agg(c.relname || a.attname || a.atttypid || a.attnotnull, '' order by c.relname, a.attnum)) from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 where c.relname in ('geoziptag_teams','geoziptag_attendance')`)

  // ---- teams from before, both called Main Office, both with the PIN 111111 ----
  const a = await rpc('create_team', { p_name: 'Main Office', p_pin: '111111' }), b = await rpc('create_team', { p_name: 'Main Office', p_pin: '111111' })
  const photoA = `${a.team}/one.jpg`, photoB = `${b.team}/two.jpg`
  await rpc('submit', { p_code: a.code, p_rows: [entry('one', 'A1', photoA)] })
  await rpc('submit', { p_code: b.code, p_rows: [entry('two', 'B1', photoB)] })
  s.photos.set(photoA, Buffer.from('a')); s.photos.set(photoB, Buffer.from('b'))
  const before = await rpc('list', { p_code: a.code, p_pin: '111111' }), code = [await definitions(), await tables()]

  await s.apply('migrations/0006_geoziptag_manager_pins.sql')
  same('0006 changes no function and no table the app uses today', [await definitions(), await tables()], code)
  same('an older app opens the register exactly as before', await rpc('list', { p_code: a.code, p_pin: '111111' }), before)
  await s.apply('migrations/0007_geoziptag_register_record.sql')
  same('and after 0007 too', await rpc('list', { p_code: a.code, p_pin: '111111' }), before)
  same('an older app joins as before', await rpc('join', { p_code: a.code.toLowerCase() }), a)

  // ---- same PIN, different teams ----
  const open = (team, manager, pin, more, options) => rpc('open_register', { p_code: team.code, p_manager: manager, p_pin: pin, ...more }, options)
  const openA = await open(a, '', '111111'), openB = await open(b, null, '111111')
  same('two teams with the same name and PIN each see only their own', [openA.rows.map(r => r.id), openB.rows.map(r => r.id)], [['A1'], ['B1']])
  ok('the owner of an existing team is asked to change the PIN, and has no organisation name yet', openA.owner && openA.change_pin && openA.organisation === null, openA)
  const owner = (team, pin, p_do, more) => rpc('owner', { p_code: team.code, p_pin: pin, p_do, ...more })

  // ---- organisation ----
  same('the owner names the organisation', (await owner(a, '111111', 'organisation', { p_name: ' Demo Temple ' })).organisation, 'Demo Temple')
  same('staff see it before they join', (await rpc('find_team', { p_code: a.code })).organisation, 'Demo Temple')
  same('the other Main Office has none', (await rpc('find_team', { p_code: b.code })).organisation, null)
  same('no such team', await rpc('find_team', { p_code: 'NOPE-0000' }), null)
  same('a name can be corrected', (await owner(a, '111111', 'organisation', { p_name: 'Demo Temple, Nalgonda' })).organisation, 'Demo Temple, Nalgonda')
  same('without leaving a second organisation behind', await s.psql('select count(*) from geoziptag.organisations'), '1')
  const c = await rpc('start_team', { p_organisation: 'Demo Works', p_name: 'Site 1', p_pin: '333333' })
  ok('a new team starts with its organisation, and its owner is not nagged', c.organisation === 'Demo Works' && (await open(c, '', '333333')).change_pin === false, c)
  ok('a new team needs an organisation', !!(await rpc('start_team', { p_organisation: ' ', p_name: 'Site 1', p_pin: '333333' })).error)
  ok('and leaves nothing behind when the team name is refused', await rpc('start_team', { p_organisation: 'Orphan', p_name: '', p_pin: '333333' }).catch(e => e.message) === 'Team name is too short' && await s.psql(`select count(*) from geoziptag.organisations where name = 'Orphan'`) === '0')

  // ---- managers ----
  let page = await owner(a, '111111', 'add', { p_id: 'm01', p_name: 'Demo Anita', p_new_pin: '222222' })
  await owner(a, '111111', 'add', { p_id: 'M02', p_name: 'Demo Ravi', p_new_pin: '222222' })
  await owner(b, '111111', 'add', { p_id: 'M01', p_name: 'Demo Meena', p_new_pin: '444444' })
  same('a manager is listed', page.managers.map(m => [m.id, m.name, m.own_pin, m.locked, m.opened]), [['M01', 'Demo Anita', false, false, null]])
  const anita = await open(a, ' m01 ', '222222')
  ok('a manager opens the register with their ID and PIN', anita.rows.length === 1 && anita.who === 'Demo Anita' && !anita.owner && anita.change_pin, anita)
  same('two managers with the same PIN are told apart', (await open(a, 'M02', '222222')).who, 'Demo Ravi')
  ok('the same manager ID in another team is another person', !!(await open(b, 'M01', '222222')).error && (await open(b, 'M01', '444444')).who === 'Demo Meena')
  const refused = async (label, body) => ok(`refused: ${label}`, !!(await owner(a, '111111', body.p_do, body)).error)
  await refused('an ID that is taken', { p_do: 'add', p_id: 'M01', p_name: 'Someone', p_new_pin: '555555' })
  await refused('an ID with odd letters', { p_do: 'add', p_id: "M'1", p_name: 'Someone', p_new_pin: '555555' })
  await refused('the ID "owner"', { p_do: 'add', p_id: 'owner', p_name: 'Someone', p_new_pin: '555555' })
  await refused('a manager with the owner’s own PIN', { p_do: 'add', p_id: 'M03', p_name: 'Someone', p_new_pin: '111111' })
  await refused('a short PIN', { p_do: 'add', p_id: 'M03', p_name: 'Someone', p_new_pin: '5555' })
  await refused('no name', { p_do: 'add', p_id: 'M03', p_name: '', p_new_pin: '555555' })
  await refused('a new PIN for nobody', { p_do: 'new_pin', p_id: 'M77', p_new_pin: '555555' })
  await refused('something this version does not know', { p_do: 'other' })

  // ---- a manager is not the owner ----
  for (const p_do of ['show', 'organisation', 'add', 'new_pin', 'remove']) {
    const answer = await owner(a, '222222', p_do, { p_id: 'M02', p_name: 'Taken over', p_new_pin: '666666' })
    ok(`a manager's PIN does not work for the owner's "${p_do}"`, /^Wrong PIN/.test(answer.error) && Object.keys(answer).length === 1, answer)
  }
  ok('nor for opening as the owner', !!(await open(a, '', '222222')).error)
  ok('nor on an older app', /update the app/.test((await rpc('list', { p_code: a.code, p_pin: '222222' })).error))
  ok('the owner’s PIN does not open a manager’s ID', !!(await open(a, 'M01', '111111')).error)
  same('nothing changed', (await owner(a, '111111', 'show')).managers.map(m => m.name), ['Demo Anita', 'Demo Ravi'])

  // ---- photos ----
  const both = [photoA, photoB]
  const links = async (body) => { const r = await photosFor({ photos: both, ...body }); return r.links ? Object.keys(r.links) : r.status }
  same('photos: a manager gets their own team’s only', await links({ code: a.code, manager: 'M01', pin: '222222' }), [photoA])
  same('photos: the owner, and an older app without a manager ID', [await links({ code: b.code, manager: '', pin: '111111' }), await links({ code: b.code, pin: '111111' })], [[photoB], [photoB]])
  same('photos: a manager of one team is refused at another', await links({ code: b.code, manager: 'M02', pin: '222222' }), 403)
  same('photos: a wrong PIN', await links({ code: a.code, manager: 'M01', pin: '000000' }), 403)

  // ---- changing PINs ----
  const change = (team, manager, pin, next) => rpc('change_pin', { p_code: team.code, p_manager: manager, p_pin: pin, p_new_pin: next })
  ok('a manager changes their own PIN', (await change(a, 'M01', '222222', '777777')).changed && !!(await open(a, 'M01', '222222')).error && (await open(a, 'M01', '777777')).change_pin === false)
  ok('the other manager’s stays', (await open(a, 'M02', '222222')).who === 'Demo Ravi')
  ok('a wrong PIN, a short one and the same one change nothing', !!(await change(a, 'M01', '222222', '888888')).error && !!(await change(a, 'M01', '777777', '88')).error && !!(await change(a, 'M01', '777777', '777777')).error && !(await open(a, 'M01', '777777')).error)
  ok('the owner cannot take a PIN a manager has', /Choose a different PIN/.test((await change(a, '', '111111', '777777')).error))
  ok('a manager who picks the owner’s PIN is not told that it is the owner’s', !(await change(a, 'M02', '222222', '111111')).error)
  await change(a, 'M02', '111111', '222222')
  ok('the owner changes theirs: the old one stops, also on older apps', (await change(a, '', '111111', '999999')).changed && !!(await open(a, '', '111111')).error
    && !!(await rpc('list', { p_code: a.code, p_pin: '111111' })).error && (await rpc('list', { p_code: a.code, p_pin: '999999' })).rows.length === 1 && (await open(a, '', '999999')).change_pin === false)
  await owner(a, '999999', 'new_pin', { p_id: 'M01', p_new_pin: '123123' })
  ok('the owner gives a manager a new PIN: the old one stops', !!(await open(a, 'M01', '777777')).error && (await open(a, 'M01', '123123')).change_pin === true)

  // ---- the lock ----
  for (let i = 0; i < 10; i++) await open(a, 'M01', '000000')
  ok('ten wrong tries lock that manager, even with the right PIN', /Too many wrong PINs\. Try/.test((await open(a, 'M01', '123123')).error))
  same('photos are locked with it', await links({ code: a.code, manager: 'M01', pin: '123123' }), 403)
  ok('everyone else carries on', (await open(a, 'M02', '222222')).who === 'Demo Ravi' && (await open(a, '', '999999')).owner && (await open(b, 'M01', '444444')).who === 'Demo Meena')
  page = await owner(a, '999999', 'show')
  same('the owner sees who is locked', page.managers.map(m => m.locked), [true, false])
  await owner(a, '999999', 'new_pin', { p_id: 'M01', p_new_pin: '321321' })
  ok('a new PIN from the owner ends the lock', (await open(a, 'M01', '321321')).who === 'Demo Anita')
  await Promise.all(Array.from({ length: 25 }, () => open(a, 'M02', '000000')))
  same('tries sent at the same moment are all counted', await s.psql(`select failed_pins from geoziptag.register_managers where manager_id = 'M02'`), '10')
  await s.psql(`update geoziptag.register_managers set failed_since = now() - interval '16 minutes' where manager_id = 'M02'`)
  ok('the lock ends by itself after 15 minutes', (await open(a, 'M02', '222222')).who === 'Demo Ravi')
  for (let i = 0; i < 10; i++) await rpc('list', { p_code: b.code, p_pin: '000000' })
  ok('the owner’s lock counts older and newer apps together, and leaves the managers alone', !!(await open(b, '', '111111')).error && !(await open(b, 'M01', '444444')).error)
  await s.psql('update public.geoziptag_teams set failed_pins = 0, failed_since = null')

  // ---- one connection trying one manager after another ----
  const home = { address: '192.0.2.44' }
  for (let i = 0; i < 30; i++) await open(a, `X${i}`, '000000', {}, home)
  ok('thirty wrong tries over many IDs stop that connection', /internet connection/.test((await open(a, 'M01', '321321', {}, home)).error) && /internet connection/.test((await rpc('owner', { p_code: b.code, p_pin: '111111' }, home)).error))
  ok('other connections carry on', !(await open(a, 'M01', '321321')).error)
  same('IPv6: one home is one connection', await s.psql(`select geoziptag.register_network('2001:db8:1:2::1') = geoziptag.register_network('2001:db8:1:2:ffff::9') and geoziptag.register_network('2001:db8:1:2::1') <> geoziptag.register_network('2001:db8:1:3::1')`), 't')
  same('an unknown or odd address is not counted as anyone', await s.psql(`select geoziptag.register_network('') is null and geoziptag.register_network(null) is null and geoziptag.register_network('x; drop') is null`), 't')
  same('no internet address is kept', await s.psql(`select count(*) from geoziptag.rate_counters where bucket like '%192.0.2%' or bucket like '%198.51%'`), '0')

  // ---- removing a manager ----
  page = await owner(a, '999999', 'remove', { p_id: 'M01' })
  same('a removed manager leaves the list', page.managers.map(m => m.id), ['M02'])
  ok('their PIN stops at once: register, photos, export and changing it', !!(await open(a, 'M01', '321321')).error && await links({ code: a.code, manager: 'M01', pin: '321321' }) === 403
    && !!(await rpc('note_export', { p_code: a.code, p_manager: 'M01', p_pin: '321321', p_entries: 1 })).error && !!(await change(a, 'M01', '321321', '121212')).error)
  ok('the ID can be given to someone else, who starts fresh', (await owner(a, '999999', 'add', { p_id: 'M01', p_name: 'Demo Karan', p_new_pin: '454545' })).managers.find(m => m.id === 'M01').opened === null
    && (await open(a, 'M01', '454545')).who === 'Demo Karan' && !!(await open(a, 'M01', '321321')).error)

  // ---- the record ----
  await rpc('note_export', { p_code: a.code, p_manager: 'M02', p_pin: '222222', p_entries: 12 })
  const { record } = await owner(a, '999999', 'show')
  ok('the record says who exported, and how much', record[0].action === 'export' && record[0].who === 'Demo Ravi' && record[0].id === 'M02' && record[0].entries === 12, record[0])
  ok('a removed manager stays in the record by name', record.some(r => r.action === 'open' && r.who === 'Demo Anita') && record.some(r => r.action === 'remove' && r.about === 'Demo Anita (M01)'))
  same('opening again within 10 minutes is one line', record.filter(r => r.action === 'open' && r.who === 'Demo Ravi').length, 1)
  ok('older apps are recorded as the owner', (await owner(b, '111111', 'show')).record.some(r => r.action === 'open' && r.who === 'Owner'))
  ok('one team never sees another’s record', !(await owner(b, '111111', 'show')).record.some(r => /Ravi|Anita|Karan/.test(r.who + r.about)))
  ok('no PIN is kept anywhere it can be read', !/\b(111111|222222|999999|321321|454545)\b/.test(JSON.stringify(record) + await s.psql(`select coalesce(string_agg(m::text, ''), '') || (select string_agg(t::text, '') from public.geoziptag_teams t) from geoziptag.register_managers m`)))

  await s.psql(`update geoziptag.register_record set at = at - interval '366 days'; update geoziptag.rate_counters set window_start = window_start - interval '2 days'`)
  await open(a, 'M02', '000000'); await open(b, 'M01', '444444')
  same('after a year the record is gone, and the wrong-try counts after a day', await s.psql(`select (select count(*) from geoziptag.register_record) || '/' || (select count(*) from geoziptag.rate_counters)`), '1/1')

  // ---- what an outsider can reach ----
  const denied = async (body, options) => /permission denied/.test(await body(options).then(() => 'worked', e => e.message))
  ok('the photo check is for the server only', await denied(() => rpc('register_check', { p_code: a.code, p_manager: '', p_pin: '999999', p_address: '1.2.3.4' })))
  ok('the tables and inside functions are closed', await denied(() => s.psql('set role anon; select * from geoziptag.register_managers')) && await denied(() => s.psql(`set role anon; select geoziptag.register_signin('x','','','')`)))
  same('every new table has row security and no policy', await s.psql(`select count(*) || '/' || count(*) filter (where relrowsecurity) || '/' || (select count(*) from pg_policies where schemaname = 'geoziptag') from pg_class where relnamespace = 'geoziptag'::regnamespace and relkind = 'r' and relname in ('organisations','register_teams','register_managers','register_record','register_key')`), '5/5/0')

  // ---- undoing it ----
  await s.apply('rollbacks/0007_geoziptag_register_record.down.sql')
  await s.apply('rollbacks/0006_geoziptag_manager_pins.down.sql')
  same('rolled back: the old functions and tables are exactly as they were', [await definitions(), await tables()], code)
  same('nothing new is left', await s.psql(`select (select count(*) from pg_class where relnamespace = 'geoziptag'::regnamespace and relname ~ '^(register_|organisations)') + (select count(*) from pg_proc where proname ~ 'geoziptag_(find|start|open|note|change|owner|register)|^register_') + (select count(*) from geoziptag.rate_counters)`), '0')
  const after = await rpc('list', { p_code: a.code, p_pin: '999999' })
  same('entries are all there, with the owner’s PIN as it stands', after, before)
  await s.apply('migrations/0006_geoziptag_manager_pins.sql')
  ok('and it can be applied again', (await open(a, '', '999999')).owner)
} catch (error) { failed++; console.log(`FAIL stopped: ${error.stack}`) } finally { s.stop() }
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)

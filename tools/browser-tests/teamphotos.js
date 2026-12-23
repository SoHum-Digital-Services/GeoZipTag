// Team register photos: shown only through links the server gives after checking the manager PIN.
const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const team = '00000000-0000-0000-0000-000000000001'
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('./mocks').prepare(ctx, dir)
  await ctx.addInitScript((team) => {
    localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'TEST-0001', name: 'Test', team }))
    window.__opened = []; window.open = (url) => { window.__opened.push(url) }
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, cameraStart() {} }
  }, team)
  const rows = [
    { id: 'EMP1', name: 'A', action: 'in', time: '2026-12-01T04:00:00Z', date: '01/12/2026', clock: '09:30:00', place: 'Nalgonda', photo: `${team}/one.jpg` },
    { id: 'EMP2', name: 'B', action: 'out', time: '2026-12-01T03:00:00Z', date: '01/12/2026', clock: '08:30:00', place: 'Nalgonda', photo: `${team}/two.jpg` },
    { id: 'EMP3', name: 'C', action: 'weekoff', time: '2026-12-01T02:00:00Z', date: '01/12/2026', clock: '07:30:00' } ]
  const asked = [], images = []
  let mode = 'ok', expires = 600
  await ctx.route('**/rest/v1/rpc/geoziptag_note_export', route => route.fulfill({ contentType: 'application/json', body: '{"noted":true}' }))
  await ctx.route('**/rest/v1/rpc/geoziptag_open_register', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ team: 'Test', code: 'TEST-0001', rows }) }))
  await ctx.route('**/functions/v1/geoziptag-photos', r => {
    const body = JSON.parse(r.request().postData()); asked.push(body)
    if (mode === 'down') return r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"The photos could not be opened. Try again in a moment."}' })
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ expires_in: expires, links: Object.fromEntries(body.photos.map(p => [p, `https://ziebgspujtdzkiwyybsa.supabase.co/storage/v1/object/sign/geoziptag-photos/${p}?token=t${asked.length}`])) }) })
  })
  await ctx.route('**/storage/v1/object/**', r => { images.push(r.request().url()); r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/tile.jpg') }) })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(2500)
  const open = async () => { await p.evaluate(() => { document.getElementById('managerPin').value = '123456'; document.getElementById('openTeamRegister').click() }); await sleep(1200) }
  const shown = () => p.evaluate(() => [...document.querySelectorAll('#teamRegisterList img.proof')].filter(i => i.src && i.naturalWidth > 0).length)
  await open()
  ok('asks once, with the team code, the PIN and only the photos listed', asked.length === 1 && asked[0].code === 'TEST-0001' && asked[0].pin === '123456' && asked[0].photos.join() === `${team}/one.jpg,${team}/two.jpg`, JSON.stringify(asked))
  ok('both photos show, three entries listed', await shown() === 2 && await p.evaluate(() => document.querySelectorAll('#teamRegisterList .register-row').length === 3))
  ok('no permanent link is ever used', images.length > 0 && images.every(u => u.includes('/object/sign/') && u.includes('token=')), images[0])
  await p.evaluate(() => document.querySelector('#teamRegisterList img.proof').click())
  ok('tapping a photo opens the signed link', await p.evaluate(() => window.__opened.length === 1 && window.__opened[0].includes('/object/sign/')))
  await p.evaluate(() => document.getElementById('exportTeamRegister').click()); await sleep(400)
  const csv = await p.evaluate(() => window.__csv || '')
  ok('the CSV says which entries have a photo, with no link', csv.includes('EMP1') && csv.includes(',Yes,') && !/supabase|https?:/.test(csv), csv.split('\n')[1])
  await p.evaluate(() => document.querySelector('[data-period="7"]').click()); await sleep(900)
  ok('another period asks again and still shows photos', asked.length === 2 && await shown() === 2)
  await p.evaluate(() => document.getElementById('teamRegisterSheet').close()); await sleep(200)
  // links that have run out are asked for again on tap, not opened
  expires = 30; await open(); const before = asked.length
  await p.evaluate(() => { window.__opened = []; document.querySelector('#teamRegisterList img.proof').click() }); await sleep(600)
  ok('an expired link is renewed instead of opened', asked.length === before + 1 && await p.evaluate(() => window.__opened.length === 0))
  await p.evaluate(() => document.getElementById('teamRegisterSheet').close()); await sleep(200)
  // the photo service is down: the register still opens
  expires = 600; mode = 'down'; await open()
  ok('photo service down: entries still show', await p.evaluate(() => document.getElementById('teamRegisterSheet').open && document.querySelectorAll('#teamRegisterList .register-row').length === 3) && await shown() === 0)
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

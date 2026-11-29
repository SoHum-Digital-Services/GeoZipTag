const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 }, deviceScaleFactor: 2 })
  await require('./mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(() => {
    const Real = Date
    class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(window.__now ?? Real.now()) } static now() { return window.__now ?? Real.now() } }
    window.Date = Fake; window.__Real = Real
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'weekoff', reviewAfter: false, teamSend: 'auto' }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Ann' }, { id: 'E2', name: 'Bob' }] }))
        const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'TEST-0001', name: 'Test', team: '00000000-0000-0000-0000-000000000001' }))
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const at = (y, mo, d, h, mi) => p.evaluate(([y, mo, d, h, mi]) => { window.__now = new window.__Real(y, mo, d, h, mi).getTime() }, [y, mo, d, h, mi])
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { [...document.querySelectorAll('#singleList .single-item')].find(b => b.querySelector('.sid')?.textContent === id)?.click() }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  const calls = []
  await ctx.route('**/rest/v1/rpc/geoziptag_submit', async route => { calls.push(JSON.parse(route.request().postData())); await route.fulfill({ status: 200, contentType: 'application/json', body: '1' }) })
  await ctx.route('**/storage/v1/object/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await at(2026, 10, 30, 10, 0)
  await p.click('#shutter'); await sleep(9000)
  const rows = calls.flatMap(c => c.p_rows)
  const row = rows.find(r => r.action === 'weekoff')
  ok('a Week Off row is uploaded to the team register', !!row, JSON.stringify(rows).slice(0, 300))
  ok('with no GPS fields and a WEEK OFF status', row && !row.lat && !row.lon && !row.place && !row.address && row.status === 'WEEK OFF' && row.source === 'live', JSON.stringify(row).slice(0, 300))
  ok('its photo path is team/ref.jpg', row && /^00000000-0000-0000-0000-000000000001\/.+\.jpg$/.test(row.photo || ''), row?.photo)
  ok('and the queue is empty afterwards', await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagTeamQueue') || '[]').length === 0))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

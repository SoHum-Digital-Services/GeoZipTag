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
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'DAY', list: [
      { id: 'DAY', name: 'Day Person', shift: { start: '09:00', end: '18:00' }, off: [0] },
      { id: 'NIGHT', name: 'Night Person', shift: { start: '22:00', end: '06:00' } },
      { id: 'NOSHIFT', name: 'Plain' }] }))
    const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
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
  // Monday 30 Nov 2026
  await select('DAY')
  await at(2026, 10, 30, 9, 25); let r = await shoot()
  ok('day shift, 09:25: Log in is LATE 25 MIN', r.action === 'in' && r.status === 'LATE 25 MIN', JSON.stringify([r.action, r.status]))
  await at(2026, 10, 30, 17, 30); r = await shoot()
  ok('then Log out at 17:30: EARLY 30 MIN', r.action === 'out' && r.status === 'EARLY 30 MIN', JSON.stringify([r.action, r.status]))
  await at(2026, 10, 30, 18, 5); await p.evaluate(() => { localStorage.setItem('geoziptagAttendance', '[]') }); await p.reload(); await sleep(7000)
  await at(2026, 10, 30, 9, 5); r = await shoot()
  ok('09:05 is within the 10-minute grace: ON TIME', r.status === 'ON TIME', r.status)
  await at(2026, 10, 30, 18, 5); r = await shoot()
  ok('Log out at 18:05: ON TIME', r.action === 'out' && r.status === 'ON TIME', JSON.stringify([r.action, r.status]))
  await at(2026, 10, 29, 10, 0); r = await shoot()
  ok('Sunday is DAY\'s week off: WEEK OFF', r.status === 'WEEK OFF', JSON.stringify([r.action, r.status]))
  ok('the register row remembers the shift', r.shift === '09:00-18:00', r.shift)
  // night shift crossing midnight
  await select('NIGHT')
  await at(2026, 10, 30, 22, 20); r = await shoot()
  ok('night shift, Mon 22:20: Log in, LATE 20 MIN', r.action === 'in' && r.status === 'LATE 20 MIN', JSON.stringify([r.action, r.status]))
  await at(2026, 11, 1, 5, 30); r = await shoot()
  ok('Tue 05:30 (next calendar day): the app suggests Log out, EARLY 30 MIN', r.action === 'out' && r.status === 'EARLY 30 MIN', JSON.stringify([r.action, r.status]))
  // no shift: old behaviour, no status
  await select('NOSHIFT')
  await at(2026, 10, 30, 12, 0); r = await shoot()
  ok('no shift and no week off: no status, as before', !r.status && r.action === 'in', JSON.stringify([r.action, r.status]))
  // CSV
  await p.evaluate(() => document.querySelector('[data-open=registerSheet]').click()); await sleep(700)
  await p.click('#exportRegister'); await sleep(400)
  const csv = await p.evaluate(() => window.__csv)
  const lines = csv.split('\r\n')
  ok('the CSV has Shift and Status columns', lines[0].includes('Log,Shift,Status,Place'), lines[0])
  console.log(JSON.stringify(csv.split('\r\n')[2]).slice(0,250)); ok('and fills them', csv.includes('10:00 PM – 6:00 AM') && csv.includes('LATE 20 MIN'), '')
  ok('the register page shows the status chip', await p.evaluate(() => [...document.querySelectorAll('#registerList .status-chip')].map(e => e.textContent).includes('LATE 20 MIN')))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

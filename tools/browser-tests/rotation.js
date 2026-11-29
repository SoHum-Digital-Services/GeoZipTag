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
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: '', list: [
      { id: 'WEEKLY', name: 'Weekly', roster: { every: 7, from: '2026-11-25', steps: [
          { name: 'Morning', start: '05:00', end: '13:00', days: [1,2,3,4,5,6] }, { name: 'Afternoon', start: '15:00', end: '20:00' }] } },
      { id: 'WEEKLY2', name: 'Other', roster: { every: 7, from: '2026-11-25', steps: [
          { name: 'Morning', start: '05:00', end: '13:00' }, { name: 'Afternoon', start: '13:00', end: '21:00' }] } },
      { id: 'MONTHLY', name: 'Monthly', roster: { every: 'month', from: '2026-11-01', steps: [
          { name: 'A', start: '06:00', end: '14:00' }, { name: 'B', start: '14:00', end: '22:00' }] } },
      { id: 'TEN', name: 'Ten', roster: { every: 10, from: '2026-11-30', steps: [
          { name: 'Day', start: '09:00', end: '17:00' }, { name: 'Night', start: '21:00', end: '05:00' }] } }] }))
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
  const T = async (id, [y, mo, d, h, mi], label, act, status) => { await select(id); await at(y, mo, d, h, mi); const r = await shoot(); ok(label, r.action === act && r.status === status, JSON.stringify([r.action, r.status])) }
  // Wed 25 Nov 2026 starts the first (Morning) turn; Wed 2 Dec the Afternoon turn; Wed 9 Dec Morning again
  await T('WEEKLY', [2026, 10, 30, 5, 20], 'week 1 (Mon 30 Nov): Morning 5am, in at 5:20', 'in', 'LATE 20 MIN')
  await T('WEEKLY', [2026, 11, 2, 15, 5], 'week 2 (Wed 2 Dec): Afternoon 3pm, in at 3:05', 'in', 'ON TIME')
  await T('WEEKLY', [2026, 11, 9, 5, 0], 'week 3 (Wed 9 Dec): back to Morning', 'in', 'ON TIME')
  await T('WEEKLY', [2026, 10, 29, 6, 0], 'Sunday of the Morning turn: the step\'s days exclude Sunday: WEEK OFF', 'out', 'WEEK OFF')
  await T('WEEKLY2', [2026, 11, 2, 13, 40], 'same turn, another person works 1pm-9pm: 1:40pm is LATE 40 MIN', 'in', 'LATE 40 MIN')
  await T('MONTHLY', [2026, 10, 20, 6, 0], 'monthly: November is step A', 'in', 'ON TIME')
  await T('MONTHLY', [2026, 11, 5, 14, 30], 'monthly: December is step B, 2:30pm is LATE 30 MIN', 'in', 'LATE 30 MIN')
  await T('MONTHLY', [2027, 0, 5, 6, 3], 'monthly: January is step A again', 'in', 'ON TIME')
  await T('TEN', [2026, 11, 10, 21, 5], 'custom 10 days: turn 1 (10-19 Dec) is Night, 9:05pm ON TIME', 'in', 'ON TIME')
  await T('TEN', [2026, 11, 11, 4, 0], 'night turn: next morning 4:00 suggests Log out, EARLY 1 H', 'out', 'EARLY 1 H')
  await T('TEN', [2026, 11, 21, 9, 0], 'turn 2 (20-29 Dec) is Day again', 'in', 'ON TIME')
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

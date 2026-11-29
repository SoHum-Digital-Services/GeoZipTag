const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function open(withId) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript((withId) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false }))
    if (withId) localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP20153', list: [{ id: 'ENDWEMP20153', name: 'Siddhartha' }] }))
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
  }, withId)
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  return { b, p, errors }
}
;(async () => {
  let { b, p, errors } = await open(true)
  const reg = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').map(r => r.action))
  const tap = await p.evaluate(() => { const r = document.getElementById('logTap').getBoundingClientRect(); return { hidden: document.getElementById('logTap').hidden, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } })
  ok('the card has a tap target in Attendance', !tap.hidden && tap.w > 60 && tap.h > 60, JSON.stringify(tap))
  await p.touchscreen.tap(tap.x, tap.y); await sleep(400)
  ok('tapping the tile opens Log in / Log out', await p.evaluate(() => !document.getElementById('logChoice').hidden))
  ok('the automatic choice (Log in) is highlighted', await p.evaluate(() => document.querySelector('#logChoice [data-choose=in]').getAttribute('aria-pressed') === 'true'))
  await p.screenshot({ path: dir + '/logtap.png', clip: { x: 0, y: 440, width: 390, height: 404 } })
  await p.click('#logChoice [data-choose=out]'); await sleep(1500)
  ok('choosing Log out closes the popover', await p.evaluate(() => document.getElementById('logChoice').hidden))
  await p.click('#shutter'); await sleep(3500)
  ok('the next photo is recorded as Log out', JSON.stringify(await reg()) === '["out"]', JSON.stringify(await reg()))
  await p.click('#shutter'); await sleep(3500)
  ok('the photo after that is automatic again (Log in)', JSON.stringify(await reg()) === '["out","in"]', JSON.stringify(await reg()))
  await p.touchscreen.tap(tap.x, tap.y); await sleep(300)
  await p.touchscreen.tap(200, 150); await sleep(300)
  ok('tapping elsewhere closes the popover', await p.evaluate(() => document.getElementById('logChoice').hidden))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

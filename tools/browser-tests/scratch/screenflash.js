const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 }, deviceScaleFactor: 2 })
  await require('../mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(() => {
    const Real = Date
    class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(window.__now ?? Real.now()) } static now() { return window.__now ?? Real.now() } }
    window.Date = Fake; window.__Real = Real
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'satellite', reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Ann' }, { id: 'E2', name: 'Bob' }] }))
        const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    window.__saved = []
    window.__bright = []; window.__litAtShot = []
    window.AndroidHost = { setScreenBrightness: (v) => __bright.push(v), hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => (window.__starts = (window.__starts || []).concat(String(f)), setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2, hasTorch: f !== 'user', screenFlash: f === 'user', flashModes: f !== 'user' ? ['off', 'auto', 'on'] : ['off'] }), 30)),
      cameraCapture: (id) => (window.__litAtShot.push(!document.getElementById('screenFlash').hidden), setTimeout(() => window.onNativePhoto(id, true), 30)) }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const at = (y, mo, d, h, mi) => p.evaluate(([y, mo, d, h, mi]) => { window.__now = new window.__Real(y, mo, d, h, mi).getTime() }, [y, mo, d, h, mi])
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { const w = document.getElementById('employeeWheel'); const i = [...w.children].findIndex(c => c.textContent.trim() === id); w.scrollTo({ top: i * 44 }) }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  const st = () => p.evaluate(() => { const b = document.getElementById('torchToggle'); return { hidden: b.hidden, unavailable: b.classList.contains('unavailable'), mode: b.dataset.flash } })
  let s0 = await st()
  ok('front camera with the display flash: the button is usable (starts Off)', !s0.hidden && !s0.unavailable && s0.mode === 'off', JSON.stringify(s0))
  await p.click('#shutter'); await sleep(2500)
  ok('flash Off: the screen does not light', await p.evaluate(() => __litAtShot.at(-1) === false && __bright.length === 0), JSON.stringify(await p.evaluate(() => [__litAtShot, __bright])))
  await p.click('#torchToggle'); await sleep(300)
  ok('tapping switches to On (Off/On only)', (await st()).mode === 'on')
  const t0 = Date.now()
  await p.click('#shutter'); await sleep(2800)
  ok('flash On: the white screen was up while the photo was taken', await p.evaluate(() => __litAtShot.at(-1) === true))
  ok('full brightness for the shot, then back to the phone\'s own level', await p.evaluate(() => JSON.stringify(__bright) === '[1,-1]'), JSON.stringify(await p.evaluate(() => __bright)))
  ok('and the screen is clear again afterwards', await p.evaluate(() => document.getElementById('screenFlash').hidden))
  ok('the photo was still stamped and saved', await p.evaluate(() => __saved.length) >= 2)
  await p.click('#switchCamera'); await sleep(2500)
  s0 = await st()
  ok('back camera keeps the real flash: Off -> Auto -> On', !s0.unavailable && s0.mode === 'off')
  await p.click('#torchToggle'); await sleep(300)
  ok('Auto exists on the back camera', (await st()).mode === 'auto')
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

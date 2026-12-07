// GPS wait rules: Satellite falls back to the phone's last known location after 5 s; every other mode needs a
// precise, recent live reading (within 100 m, under 30 s old) and never uses an old one.
const { chromium } = require('playwright')
const dir = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms))
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
async function open(b, template) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', permissions: ['geolocation', 'camera'] })
  await require('./mocks').prepare(ctx, dir)
  await ctx.addInitScript((template) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ template, reviewAfter: true }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'EMP001', list: [{ id: 'EMP001', name: 'Anita Rao' }, { id: 'EMP002', name: 'Ravi Kumar' }] }))
    window.__acc = null   // accuracy of live readings the watch delivers; null = the watch delivers nothing
    const live = () => ({ coords: { latitude: 17.49, longitude: 78.41, accuracy: window.__acc }, timestamp: Date.now() })
    const stale = () => ({ coords: { latitude: 17.2, longitude: 78.1, accuracy: 40 }, timestamp: Date.now() - 3600e3 })
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(good) { setInterval(() => { if (window.__acc != null) good(live()) }, 300); return 1 },
      getCurrentPosition(good, bad, options) { if (options && options.maximumAge === Infinity) setTimeout(() => good(stale()), 40) },
      clearWatch() {} } })
  }, template)
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(2500)
  return p
}
const reviewOpen = p => p.evaluate(() => !document.getElementById('review').hidden)
const boxOpen = p => p.evaluate(() => !document.getElementById('gpsChoice').hidden)
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  // 1. Satellite, no live reading: quiet for the first seconds, then the last known location is used
  let p = await open(b, 'satellite')
  await p.evaluate(() => document.getElementById('shutter').click()); await sleep(2500)
  ok('Satellite: still waiting at 2.5 s (no photo, no box)', !(await reviewOpen(p)) && !(await boxOpen(p)))
  await sleep(4500)
  ok('Satellite: photo taken from the last known location after 5 s', await reviewOpen(p))
  ok('Satellite: no "Finding GPS" box left open', !(await boxOpen(p)))
  // 2. Attendance, no live reading: never uses the old location; offers Timestamp only
  p = await open(b, 'attendance')
  await p.evaluate(() => document.getElementById('shutter').click()); await sleep(6500)
  ok('Attendance: no photo from an old location', !(await reviewOpen(p)))
  ok('Attendance: the box is shown after 5 s', await boxOpen(p))
  ok('Attendance: the box asks for a precise location', /precise/i.test(await p.textContent('#gpsHint')), await p.textContent('#gpsHint'))
  // 3. Attendance, only a rough live reading (500 m): keeps waiting
  p = await open(b, 'attendance')
  await p.evaluate(() => { window.__acc = 500 })
  await sleep(800)
  await p.evaluate(() => document.getElementById('shutter').click()); await sleep(6500)
  ok('Attendance: a 500 m reading does not take the photo', !(await reviewOpen(p)))
  // 4. ... and a precise one (20 m) arriving later takes it
  await p.evaluate(() => { window.__acc = 20 }); await sleep(1500)
  ok('Attendance: the photo is taken once a precise reading (20 m) arrives', await reviewOpen(p))
  // 5. Group and QR need a precise reading too
  for (const t of ['group', 'qr']) {
    p = await open(b, t)
    await p.evaluate(() => document.getElementById('shutter').click()); await sleep(6500)
    ok(t + ': no photo from an old location', !(await reviewOpen(p)))
  }
  await b.close()
})()

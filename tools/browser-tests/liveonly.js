// Photos must be taken live in every style; only a Week Off photo may come from a file.
const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms))
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
async function open(b, template, host) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.49, longitude: 78.41 } })
  await require('./mocks').prepare(ctx, dir)
  await ctx.addInitScript(([template, host]) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ template, reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'EMP001', list: [{ id: 'EMP001', name: 'Anita Rao' }, { id: 'EMP002', name: 'Ravi Kumar' }] }))
    const pos = () => ({ coords: { latitude: 17.49, longitude: 78.41, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    if (host) window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, deletePhoto() {}, exportText() {}, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, preparePhoneCamera() {}, cameraStart: () => {}, cameraCapture: () => {} }
  }, [template, host])
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(4000)
  return p
}
const rows = p => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]'))
;(async () => {
  const b = await chromium.launch(); const img = dir + '/native.jpg'
  // 1. web, Attendance: a file is refused
  let p = await open(b, 'attendance', false)
  await p.setInputFiles('#file', img); await sleep(2500)
  ok('web Attendance: file refused, no register row', (await rows(p)).length === 0, 'rows ' + (await rows(p)).length)
  ok('web Attendance: says photos must be live', /taken live/i.test(await p.textContent('#status')), await p.textContent('#status'))
  ok('web Attendance: no photo screen opened', await p.evaluate(() => document.getElementById('review').hidden))
  await p.evaluate(() => document.getElementById('fallback').click()); await sleep(400)
  ok('web Attendance: phone-camera button also says live only', /taken live/i.test(await p.textContent('#status')))
  // 1b. other style (Satellite) refused too
  p = await open(b, 'satellite', false)
  await p.setInputFiles('#file', img); await sleep(2500)
  ok('web Satellite: file refused too', await p.evaluate(() => document.getElementById('review').hidden))
  // 2. web, Week Off: a file is accepted and logs the week off
  p = await open(b, 'weekoff', false)
  await p.setInputFiles('#file', img); await sleep(4500)
  const w = await rows(p)
  ok('web Week Off: file accepted, one week-off row', w.length === 1 && w[0].action === 'weekoff' && w[0].id === 'EMP001', JSON.stringify(w.map(r => [r.id, r.action])))
  // 3. app (phone camera), Attendance: a photo the camera just took is accepted, an old one is not
  p = await open(b, 'attendance', true)
  for (const [label, age, expect] of [['just taken', 5000, 1], ['10 minutes old', 600000, 1]]) {
    const chooser = p.waitForEvent('filechooser')
    await p.evaluate(() => document.getElementById('fallback').click())
    const fc = await chooser
    await p.evaluate(a => window.setPhoneCameraMetadata({ camera: true, takenAt: Date.now() - a, lat: 17.49, lon: 78.41 }), age)
    await fc.setFiles(img); await sleep(4500)
    const r = await rows(p)
    ok(`app Attendance, photo ${label}: ${age < 120000 ? 'accepted' : 'refused'}`, r.length === expect, 'rows ' + r.length)
    if (age < 120000) await p.evaluate(() => document.getElementById('retake')?.click())
  }
  await b.close()
})()

const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function open(prefs, extra = '') {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, permissions: ['camera', 'microphone', 'geolocation'], geolocation: { latitude: 17.194661, longitude: 79.198545 }, timezoneId: 'Asia/Kolkata' })
  await require('./mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript((prefs) => {
    localStorage.setItem('geostampPreferences', JSON.stringify(prefs))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'EMP1001', list: [{ id: 'EMP1001', name: 'Asha' }] }))
    window.__calls = []; window.__video = { bytes: 0, begin: null, end: null }
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n) => __calls.push('export:' + n), deletePhoto: (n) => __calls.push('delete:' + n), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => { __calls.push('start:' + f); setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 150) },
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100),
      videoBegin: (id, name) => { __video.begin = name }, videoChunk: (id, d) => { __video.bytes += atob(d).length }, videoEnd: (id, a) => { __video.end = a; if (a === 'save') setTimeout(() => window.onVideoSaved(__video.begin, true), 50) } }
  }, prefs)
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  return { b, p, errors }
}
;(async () => {
  // 1. double tap
  let { b, p, errors } = await open({ template: 'satellite', reviewAfter: false })
  const before = await p.evaluate(() => __calls.filter(c => c.startsWith('start:')))
  await p.touchscreen.tap(190, 300); await sleep(1500)
  const single = await p.evaluate(() => __calls.filter(c => c.startsWith('start:')))
  ok('a single tap does not flip the camera', single.length === before.length, JSON.stringify([before, single]))
  await p.touchscreen.tap(190, 300); await sleep(120); await p.touchscreen.tap(192, 302); await sleep(1500)
  const after = await p.evaluate(() => __calls.filter(c => c.startsWith('start:')))
  ok('double-tap the picture flips to the other camera', after.length === single.length + 1 && after.at(-1) !== single.at(-1), JSON.stringify([single, after]))
  await b.close()
  // 2. browse photos
  ;({ b, p, errors } = await open({ template: 'satellite', reviewAfter: true }))
  const cdp = await p.context().newCDPSession(p)
  const swipe = async (x0, y0, x1, y1) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] }); for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 6, y: y0 + (y1 - y0) * i / 6 }] }); await sleep(16) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600) }
  const src = () => p.evaluate(() => document.querySelector('#result').src)
  const names = []
  for (let i = 0; i < 3; i++) {
    await p.click('#shutter'); await p.waitForFunction(() => !document.querySelector('#review').hidden, null, { timeout: 20000 }); await sleep(900)
    names.push(await src())
    await p.evaluate(() => document.querySelector('#retake, #retakeLabel')?.closest('button')?.click()); await sleep(1200)
  }
  await p.evaluate(() => document.querySelector('#lastPhotoButton').click()); await sleep(800)
  const newest = await src()
  ok('three different photos were taken', new Set(names).size === 3, String(new Set(names).size))
  ok('the thumbnail opens the newest', newest === names[2])
  await swipe(100, 400, 300, 400); const older = await src()
  ok('swipe right shows the older photo', older === names[1], older === names[1] ? 'ok' : 'different')
  await swipe(100, 400, 300, 400); ok('and the one before', (await src()) === names[0])
  await swipe(100, 400, 300, 400); ok('the oldest stays put', (await src()) === names[0])
  await swipe(300, 400, 100, 400); ok('swipe left comes back to the next one', (await src()) === names[1])
  await swipe(300, 400, 100, 400); await swipe(300, 400, 100, 400); ok('the newest stays put', (await src()) === names[2])
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
  // 3. undo
  ;({ b, p, errors } = await open({ template: 'attendance', reviewAfter: false }))
  await p.click('#shutter'); await sleep(3500)
  const reg = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').length)
  ok('an attendance photo is logged', (await reg()) === 1)
  ok('the toast says what was logged', /Logged in · \d\d:\d\d · EMP1001/.test(await p.textContent('#undoText')), await p.textContent('#undoText'))
  await p.click('#undoButton'); await sleep(900)
  ok('Undo removes the entry', (await reg()) === 0)
  ok('and the photo from the Gallery', (await p.evaluate(() => __calls)).some(c => c.startsWith('delete:')), JSON.stringify(await p.evaluate(() => __calls)))
  ok('the toast goes away', await p.evaluate(() => document.getElementById('undoToast').hidden))
  await p.click('#shutter'); await sleep(3500)
  ok('the next photo is Log in again (automatic restored)', /Logged in/.test(await p.textContent('#undoText')))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
  // 4. hold to record
  ;({ b, p, errors } = await open({ template: 'satellite', reviewAfter: false }))
  const sh = await p.evaluate(() => { const r = document.getElementById('shutter').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
  const cdp2 = await p.context().newCDPSession(p)
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sh[0], y: sh[1] }] })
  await sleep(4500)
  const mid = await p.evaluate(() => ({ video: document.body.classList.contains('video-mode'), recording: !document.getElementById('recordTime').hidden, holding: document.getElementById('shutter').classList.contains('holding') }))
  ok('holding the shutter switches to video and records', mid.video && mid.recording && mid.holding, JSON.stringify(mid))
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(5000)
  const end = await p.evaluate(() => ({ photo: document.querySelector('[data-mode=photo]').getAttribute('aria-pressed') === 'true', video: __video, recording: !document.getElementById('recordTime').hidden }))
  ok('letting go stops and saves the video', end.video.begin && end.video.bytes > 20000 && end.video.end === 'save' && !end.recording, JSON.stringify(end.video))
  ok('and the camera is back on Photo', end.photo)
  await p.click('#shutter'); await sleep(3500)
  ok('a normal tap afterwards takes a photo', (await p.evaluate(() => __calls)).some(c => c.startsWith('export:')))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

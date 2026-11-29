const { chromium } = require('playwright')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.addInitScript(() => {
    class MR { constructor() {} static isTypeSupported() { return true } }; window.MediaRecorder = window.MediaRecorder || MR
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.AndroidHost = { videoBegin() {}, videoChunk() {}, videoEnd() {}, hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {},
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(7000); await p.screenshot({ path: dir + '/slide-shot.png' })
  const cdp = await ctx.newCDPSession(p)
  const swipe = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] })
    for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 6, y: y0 + (y1 - y0) * i / 6 }] }); await sleep(16) }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(2000)
  }
  const mode = () => p.evaluate(() => document.querySelector('#modeTrack [aria-pressed=true]')?.dataset.mode)
  const box = await p.evaluate(() => { const r = document.getElementById('modeSwitch').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width } })
  ok('capsule is a comfortable target', box.h >= 36, `${Math.round(box.h)} pt high, ${Math.round(box.w)} pt wide`)
  ok('starts in photo', await mode() === 'photo')
  await swipe(300, 300, 240, 300); ok('picture: swipe left -> video', await mode() === 'video', await mode())
  await p.evaluate(() => { window.__ev = []; for (const t of ['pointerdown','pointerup','pointercancel']) document.addEventListener(t, e => __ev.push(t + ':' + (e.target.id || e.target.className || e.target.tagName) + ':' + Math.round(e.clientX)), true) })
  await swipe(240, 300, 310, 300); console.log(await p.evaluate(() => JSON.stringify(__ev) + ' top=' + (document.elementFromPoint(240, 300).id || document.elementFromPoint(240, 300).className))); ok('picture: swipe right -> photo', await mode() === 'photo', await mode())
  await swipe(box.x + 25, box.y, box.x - 25, box.y); ok('capsule: swipe left -> video', await mode() === 'video', await mode())
  await swipe(box.x - 25, box.y, box.x + 25, box.y); ok('capsule: swipe right -> photo', await mode() === 'photo', await mode())
  await swipe(box.x, box.y, box.x + 5, box.y - 60); ok('a vertical drag does not change the mode', await mode() === 'photo', await mode())
  await p.evaluate(() => document.querySelector('#modeTrack [data-mode=video]').click()); await sleep(400)
  ok('tapping Video still works', await mode() === 'video')
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

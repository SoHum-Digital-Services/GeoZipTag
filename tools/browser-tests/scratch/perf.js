const { chromium } = require('playwright');
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.addInitScript(() => {
    window.__layout = []; window.__draws = 0
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {},
      cameraLayout: (...a) => __layout.push(a.join(',')),
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
    // count live-stamp redraws
    const orig = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...a) { if (this.canvas.id === 'liveStamp') __draws++; return orig.apply(this, a) }
    // controllable visibility
    let hidden = false
    Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true })
    Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true })
    window.__setHidden = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')) }
  })
  const p = await ctx.newPage()
  const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html')
  await sleep(6000)
  const startup = await p.evaluate(() => __layout.slice())
  ok('camera area sent to the native preview', startup.length >= 1, startup.join(' ; '))
  ok('no repeated identical layout calls at startup', new Set(startup).size === startup.length, `${startup.length} calls`)
  // several resize events with the same size: no new calls
  const before = await p.evaluate(() => __layout.length)
  await p.evaluate(() => { for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('resize')) }); await sleep(500)
  ok('same-size resizes do not move the native preview again', (await p.evaluate(() => __layout.length)) === before)
  // a real size change still reaches the native preview
  await p.setViewportSize({ width: 412, height: 900 }); await sleep(800)
  const after = await p.evaluate(() => __layout.slice(-1)[0])
  ok('a real size change still reaches the native preview', after && after.includes('412'), after)
  // live stamp keeps drawing while visible
  const d0 = await p.evaluate(() => __draws); await sleep(3200); const d1 = await p.evaluate(() => __draws)
  ok('live stamp redraws every second while visible', d1 - d0 >= 2, `${d1 - d0} redraws in 3.2 s`)
  // hidden: no redraws
  await p.evaluate(() => __setHidden(true)); const h0 = await p.evaluate(() => __draws); await sleep(3200); const h1 = await p.evaluate(() => __draws)
  ok('no live-stamp redraws while the app is in the background', h1 === h0, `${h1 - h0} redraws`)
  // visible again: immediate redraw then continues
  await p.evaluate(() => __setHidden(false)); await sleep(300); const v1 = await p.evaluate(() => __draws)
  ok('redraws straight away when the app comes back', v1 > h1, `${v1 - h1}`)
  // photo still works
  const shot = await p.evaluate(async () => { document.querySelector('#shutter')?.click(); await new Promise(r => setTimeout(r, 2500)); return !document.querySelector('#review').hidden })
  ok('taking a photo still works', shot)
  ok('no page errors', errors.length === 0, errors.join(' | '))
  await b.close()
})()

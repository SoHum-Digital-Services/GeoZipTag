const { chromium } = require('playwright');
const dir = process.argv[2], rate = Number(process.argv[3] || 4)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function run(quality) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: require('fs').readFileSync(dir + '/big.jpg') }))
  await ctx.addInitScript((quality) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ quality, reviewAfter: true }))
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.__saveAt = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saveAt.push([performance.now(), d.length]), cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {},
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
  }, quality)
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate })
  await p.goto('http://localhost:8783/index.html'); await sleep(9000)
  const t = Date.now()
  await p.evaluate(() => { window.__t0 = performance.now(); document.querySelector('#shutter').click(); const o = new MutationObserver(() => { if (!window.__early && document.querySelector('#result').src.startsWith('data:image') && document.querySelector('.viewfinder').classList.contains('photo-review')) window.__early = Math.round(performance.now() - window.__t0) }); o.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['src', 'class'] }) })
  await p.waitForFunction(() => !document.querySelector('#review').hidden, null, { timeout: 60000 })
  const shown = Date.now() - t
  const early = await p.evaluate(() => window.__early)
  await sleep(2500)
  const line = await p.evaluate(() => document.getElementById('photoTimings')?.textContent)
  await b.close(); return { quality, firstSeenMs: early, reviewMs: shown, line }
}
;(async () => { for (const q of ['high', 'standard']) console.log(JSON.stringify(await run(q))) })()

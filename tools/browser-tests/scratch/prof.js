const { chromium } = require('playwright')
const dir = process.argv[2]
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: require('fs').readFileSync(dir + '/big.jpg') }))
  await ctx.addInitScript(() => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ quality: 'high', reviewAfter: true }))
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {},
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
  })
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 5 })
  await p.goto('http://localhost:8783/index.html'); await sleep(9000)
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start')
  await p.evaluate(() => document.querySelector('#shutter').click()); await sleep(2500)
  const { profile } = await cdp.send('Profiler.stop')
  const self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n]))
  const dt = profile.timeDeltas; profile.samples.forEach((id, i) => { const n = byId.get(id), k = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt[i]) })
  console.log([...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => `${(v / 1000).toFixed(0)} ms  ${k}`).join('\n'))
  await b.close()
})()

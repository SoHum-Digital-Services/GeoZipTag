const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true })
  await require('../mocks').prepare(ctx, process.argv[2], { mode: 'fast' })
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok, err) { setTimeout(() => err({ code: 1 }), 80); return 1 }, getCurrentPosition(ok, err) { setTimeout(() => err({ code: 1 }), 60) }, clearWatch() {} } })
    window.AndroidHost = { hasLocationAccess: () => true, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, openSettings() {},
      cameraStart: f => setTimeout(() => onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 200) }
  })
  const p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(1800)
  await p.screenshot({ path: process.argv[2] + '/recovery-panel.png' }); await b.close()
})()

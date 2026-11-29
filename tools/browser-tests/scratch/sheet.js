const { chromium } = require('playwright')
const dir = process.argv[2]
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  for (const [w, h] of [[393, 852], [430, 932], [360, 747]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
    await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
    await ctx.addInitScript(() => {
      localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'EMP1001', list: [{ id: 'EMP1001', name: 'Asha' }, { id: 'EMP1002', name: 'Ravi' }, { id: 'EMP1003', name: 'Meera' }, { id: 'EMP1004', name: 'Karan' }] }))
      const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
      window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {}, cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200), cameraCapture() {} }
    })
    const p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await sleep(7000)
    await p.evaluate(() => document.getElementById('employeesSheet').showModal()); await sleep(600)
    const m = await p.evaluate(() => { const d = document.getElementById('employeesSheet'), r = d.getBoundingClientRect(); let widest = [...d.querySelectorAll('*')].map(e => [e.id || e.className || e.tagName, Math.round(e.getBoundingClientRect().right)]).sort((a, b) => b[1] - a[1]).slice(0, 4)
      return { vw: innerWidth, dialog: [r.left, r.right, r.width].map(Math.round), scrollW: d.scrollWidth, clientW: d.clientWidth, widest } })
    console.log(`${w}x${h}`, JSON.stringify(m))
    if (w === 393) await p.screenshot({ path: dir + '/sheet-before.png' })
    await ctx.close()
  }
  await b.close()
})()

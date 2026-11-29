const { chromium } = require('playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  for (const [label, url] of [['PREVIEW', 'https://sohum-digital-services.github.io/GeoZipTag/preview/index.html'], ['LIVE', 'https://sohum-digital-services.github.io/GeoZipTag/index.html']]) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, permissions: ['geolocation'], geolocation: { latitude: 17.17, longitude: 79.21 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' })
    await ctx.addInitScript(() => { window.__calls = []; window.AndroidHost = new Proxy({ otaConfirm() { window.__calls.push('otaConfirm') }, launchReady() { window.__calls.push('launchReady') }, hasLocationAccess: () => true, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, haptic() {}, cameraStart(f) { setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 50) } }, { get: (t, k) => k in t ? t[k] : () => {} }) })
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
    try { await p.goto(url, { waitUntil: 'load', timeout: 45000 }) } catch (e) { console.log(label, 'could not load:', e.message.slice(0, 100)); await ctx.close(); continue }
    await sleep(7000)
    const info = await p.evaluate(() => ({ calls: window.__calls, flag: /ENTITLEMENTS_LIVE/.test(document.scripts.length ? '' : ''), hub: !!document.getElementById('attendanceHub'), sections: !!document.getElementById('hubSections') }))
    console.log(label, JSON.stringify(info), 'errors:', errors.length ? errors.slice(0, 4).join(' | ') : 'none')
    await ctx.close()
  }
  await b.close()
})()

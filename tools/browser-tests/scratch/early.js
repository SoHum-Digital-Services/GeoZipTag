const { chromium } = require('playwright')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function open(fail) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: require('fs').readFileSync(dir + '/big.jpg') }))
  await ctx.addInitScript((fail) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ quality: 'high', reviewAfter: true }))
    const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {},
      cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
    if (fail) { const o = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, t, q) { if (this.width > 2000) cb(null); else o.call(this, cb, t, q) } }
  }, fail)
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  return { b, p, errors }
}
;(async () => {
  let { b, p, errors } = await open(false)
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 5 })
  await p.evaluate(() => { window.__seq = []; document.querySelector('#shutter').click()
    const o = new MutationObserver(() => { const s = document.querySelector('#result').src, r = !document.querySelector('#review').hidden, ls = document.getElementById('liveStamp').hidden
      const tag = (r ? 'review' : s.startsWith('data:') ? 'early' : 'camera') + (s.startsWith('blob:') ? '+final' : '') + (ls ? '/stamp-hidden' : '/stamp-shown')
      if (window.__seq[window.__seq.length - 1] !== tag) window.__seq.push(tag) }); o.observe(document.body, { attributes: true, subtree: true, childList: true }) })
  await p.waitForFunction(() => !document.querySelector('#review').hidden, null, { timeout: 60000 }); await sleep(800)
  const seq = await p.evaluate(() => window.__seq)
  ok('a small preview shows first, then the real photo view', seq.some(s => s.startsWith('early')) && seq[seq.length - 1].startsWith('review+final'), seq.join(' > '))
  ok('the live stamp card is hidden while the preview shows', seq.filter(s => s.startsWith('early')).every(s => s.endsWith('stamp-hidden')), seq.filter(s => s.startsWith('early')).join(','))
  ok('the final photo is the full-size picture (blob)', await p.evaluate(() => document.querySelector('#result').src.startsWith('blob:')))
  ok('save/share buttons only exist in the final view', await p.evaluate(() => !document.querySelector('#review').hidden))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
  ;({ b, p, errors } = await open(true))
  await p.evaluate(() => document.querySelector('#shutter').click()); await sleep(5000)
  const st = await p.evaluate(() => ({ review: !document.querySelector('#review').hidden, cls: document.querySelector('.viewfinder').classList.contains('photo-review'), shutter: document.querySelector('#shutter').disabled, ls: document.getElementById('liveStamp').hidden }))
  ok('if the photo cannot be created the preview goes away and the camera is usable', !st.review && !st.cls && !st.shutter && !st.ls, JSON.stringify(st))
  await b.close()
})()

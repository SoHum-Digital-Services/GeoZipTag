const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const dir = process.argv[2]
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.194661, longitude: 79.198545 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/real.jpg') }));
  await ctx.addInitScript(() => {
    window.__saved = []; window.__ads = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(1), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      adShow: (x, y, w, h) => __ads.push({ show: [x, y, w, h] }), adHide: () => __ads.push({ hide: true }),
      deletePhoto() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 100) }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000)
  ok('camera screen: no ad', (await p.evaluate(() => __ads.filter(a => a.show).length)) === 0 && await p.isHidden('#adSlot'))
  await p.click('#shutter'); await p.waitForFunction(() => __saved.length > 0); await p.waitForTimeout(1500)
  await p.click('#lastPhotoButton'); await p.waitForTimeout(800)
  const last = await p.evaluate(() => __ads.at(-1))
  const geo = await p.evaluate(() => {
    const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, width: b.width } }
    return { slot: r('adSlot'), retake: r('retake'), share: r('share'), photo: document.getElementById('result').parentElement.getBoundingClientRect().bottom }
  })
  ok('photo view: banner shown in the slot', !!last?.show && Math.abs(last.show[1] - geo.slot.top) < 1 && last.show[3] === 50, JSON.stringify(last))
  ok('banner sits between the photo and the buttons', geo.slot.top >= geo.photo - 1 && geo.slot.bottom + 14 <= geo.retake.top && geo.slot.bottom + 14 <= geo.share.top && Math.abs((geo.share.top + geo.share.bottom) - (geo.retake.top + geo.retake.bottom)) < 2, JSON.stringify(geo))
  await p.screenshot({ path: dir + '/ad-review.png' })
  // a sheet over the photo view hides the banner
  await p.click('#deletePhoto'); await p.waitForTimeout(500)
  ok('delete sheet open: banner hidden', !!(await p.evaluate(() => __ads.at(-1)))?.hide)
  await p.keyboard.press('Escape'); await p.waitForTimeout(500)
  ok('sheet closed: banner back', !!(await p.evaluate(() => __ads.at(-1)))?.show)
  await p.click('#retake'); await p.waitForTimeout(600)
  ok('back to camera: banner hidden', !!(await p.evaluate(() => __ads.at(-1)))?.hide && await p.isHidden('#adSlot'))
  // web version (no app): no ad slot at all
  const w = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await w.goto('http://localhost:8783/index.html'); await w.waitForTimeout(1000)
  ok('browser version: no ad slot', await w.isHidden('#adSlot'))
  await b.close()
})();

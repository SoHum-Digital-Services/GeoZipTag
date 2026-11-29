const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    window.__calls = []
    window.AndroidHost = {
      hasLocationAccess: () => true, exportPhoto() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: facing === 'user' ? 1 : 0.5, zoomMax: 10, hasTorch: true, canFocus: true, cameras: 2 }), 30),
      cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet: (j) => __calls.push(JSON.parse(j).zoom),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30),
    }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  await p.tap('#switchCamera'); await p.waitForTimeout(600);   // back camera: has the ultra-wide
  const label = () => p.textContent('#zoomValue')
  await p.tap('#zoomIn'); await p.waitForTimeout(200); const a = await label()
  await p.tap('#zoomIn'); await p.waitForTimeout(200); const c = await label()
  await p.tap('#zoomOut'); await p.tap('#zoomOut'); await p.tap('#zoomOut'); await p.waitForTimeout(200); const d = await label()
  ok('zoom arrows step 1→2→3, back to .5', a === '2×' && c === '3×' && d === '.5×', [a, c, d].join(' '));
  ok('zoom-out disabled at the widest', await p.isDisabled('#zoomOut'));
  const cdp = await ctx.newCDPSession(p)
  const swipe = async (x, y0, y1, steps = 10) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] })
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / steps }] }); await p.waitForTimeout(16) }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400)
  }
  await p.tap('[data-open="settings"]'); await p.waitForTimeout(500)
  const top = await p.evaluate(() => settings.getBoundingClientRect().top)
  await swipe(200, top + 120, top + 160); ok('short pull springs back (stays open)', await p.isVisible('#settings'))
  await swipe(200, top + 120, top + 60); ok('dragging up keeps it open', await p.isVisible('#settings'))
  await p.evaluate(() => settings.scrollTop = 300); await p.waitForTimeout(100)
  await swipe(200, top + 300, top + 600); ok('scrolled content: pull scrolls instead of closing', await p.isVisible('#settings'))
  await swipe(200, top + 30, top + 330); ok('pulling the header down closes it', !(await p.isVisible('#settings')))
  await p.tap('[data-open="settings"]'); await p.waitForTimeout(500)
  ok('reopens clean', await p.evaluate(() => settings.style.transform === '' && settings.open))
  console.log(await p.evaluate((y) => [settings.scrollTop, settings.getBoundingClientRect().top, document.elementFromPoint(60, y)?.outerHTML.slice(0, 80)], top + 150))
  await swipe(60, top + 150, top + 450); ok('pull down from the top of the list closes it', !(await p.isVisible('#settings')))
  await p.tap('[data-open="reports"]'); await p.waitForTimeout(500)
  ok('Reports opens from the shutter tray', await p.isVisible('#reports'))
  await swipe(200, 420, 800); ok('Reports also closes by pulling down', !(await p.isVisible('#reports')))
  await b.close();
})();

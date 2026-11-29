const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.addInitScript(() => {
    window.__sets = []
    window.AndroidHost = {
      hasLocationAccess: () => true, exportPhoto() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera(facing === 'user'
        ? { ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, flashModes: ['off', 'auto', 'on'], exposureMin: -2, exposureMax: 2, canFocus: false, cameras: 2, lenses: [1] }
        : { ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 0.5, zoomMax: 15, flashModes: ['off', 'auto', 'on'], exposureMin: -2, exposureMax: 2, canFocus: true, cameras: 2, lenses: [0.5, 1, 2, 3] }), 30),
      cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraCapture() {},
      cameraSet: (j) => __sets.push(JSON.parse(j)),
    }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  // front camera (opens first)
  ok('front: one zoom button, no lens numbers', await p.isVisible('#zoomToggle') && !(await p.isVisible('#zoomLenses button')));
  await p.tap('#zoomToggle'); await p.waitForTimeout(300)
  ok('front button narrows to 1.3×', (await p.evaluate(() => __sets.at(-1).zoom)) === 1.3)
  await p.tap('#zoomToggle'); await p.waitForTimeout(300)
  ok('and back to wide 1×', (await p.evaluate(() => __sets.at(-1).zoom)) === 1)
  await p.tap('#switchCamera'); await p.waitForTimeout(700)
  const lenses = () => p.$$eval('#zoomLenses button', bs => bs.map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' '))
  ok('back: .5 1× 2 3 with 1× active', (await lenses()) === '.5 1×* 2 3', await lenses())
  const centred = () => p.evaluate(() => { const a = document.querySelector('#zoomLenses [aria-pressed=true]').getBoundingClientRect(); return Math.round(a.left + a.width / 2) })
  await p.waitForTimeout(400); const c1 = await centred()
  await p.tap('#zoomLenses button[data-zoom="3"]'); await p.waitForTimeout(500); const c3 = await centred()
  ok('active lens stays in the centre (195)', Math.abs(c1 - 195) <= 2 && Math.abs(c3 - 195) <= 2, `${c1} ${c3}`)
  ok('3 selected and applied', (await lenses()) === '.5 1 2 3×*' && (await p.evaluate(() => __sets.at(-1).zoom)) === 3, await lenses())
  await p.screenshot({ path: process.argv[2] + '/apple-zoom.png' })
  // flash
  const flash = () => p.evaluate(() => [torchToggle.dataset.flash, __sets.at(-1)?.flash].join('/'))
  await p.tap('#torchToggle'); await p.waitForTimeout(300); const f1 = await flash()
  await p.tap('#torchToggle'); await p.waitForTimeout(300); const f2 = await flash()
  await p.tap('#torchToggle'); await p.waitForTimeout(300); const f3 = await flash()
  ok('flash cycles auto → on → off', f1 === 'auto/auto' && f2 === 'on/on' && f3 === 'off/off', [f1, f2, f3].join(' '))
  // exposure slider
  await p.tap('#zoomLenses button[data-zoom="1"]'); await p.waitForTimeout(300)
  await p.mouse.click(150, 350); await p.waitForTimeout(300)
  ok('tap shows the sun slider', await p.isVisible('#exposureControl'))
  const knob = await p.$eval('#exposureKnob', k => { const r = k.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
  await p.mouse.move(knob[0], knob[1]); await p.mouse.down(); await p.mouse.move(knob[0], knob[1] - 45, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300)
  const ev = await p.evaluate(() => __sets.at(-1).exposure)
  ok('dragging the sun up brightens (about +1.5)', ev > 1 && ev <= 2, String(ev))
  await p.screenshot({ path: process.argv[2] + '/apple-exposure.png' })
  await p.waitForTimeout(3000)
  ok('slider hides after a moment', !(await p.isVisible('#exposureControl')))
  await p.mouse.click(250, 300); await p.waitForTimeout(300)
  ok('a new tap resets brightness to 0', (await p.evaluate(() => __sets.at(-1).exposure)) === 0)
  const dock = await p.$$eval('.capture-dock button', bs => bs.filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.width), getComputedStyle(b).borderRadius] }))
  const gaps = dock.slice(1).map((d, i) => d[0] - dock[i][0])
  ok('shutter tray evenly spaced', Math.max(...gaps) - Math.min(...gaps) <= 2, JSON.stringify(dock))
  await b.close();
})();

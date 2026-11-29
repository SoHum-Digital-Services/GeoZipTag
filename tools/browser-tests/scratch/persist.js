const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    window.__saved = []; window.__deleted = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n) => __saved.push(n), deletePhoto: (n) => __deleted.push(n), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  });
  let p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(4000);
  await p.click('#shutter'); await p.waitForTimeout(3000); await p.click('#shutter'); await p.waitForTimeout(3000);
  const names = await p.evaluate(() => __saved)
  await p.close()
  p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  ok('after reopening, the thumbnail shows the last photo', await p.evaluate(() => !lastPhotoImage.hidden && !lastPhotoButton.disabled))
  await p.click('#lastPhotoButton'); await p.waitForTimeout(500)
  const size = await p.evaluate(() => [result.naturalWidth, result.naturalHeight])
  ok('it opens full size', size[0] === 2268, JSON.stringify(size))
  await p.click('#deletePhoto'); await p.click('#confirmDelete'); await p.waitForTimeout(800)
  const deleted = await p.evaluate(() => __deleted)
  ok('Delete removes it from the gallery too', deleted[0] === names[1], JSON.stringify({ deleted, names }))
  ok('thumbnail falls back to the earlier photo', await p.evaluate(() => !lastPhotoImage.hidden))
  await p.close()
  p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400); await p.click('#deletePhoto'); await p.click('#confirmDelete'); await p.waitForTimeout(600); await p.close()
  p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  ok('deleted photos stay deleted after reopening', await p.evaluate(() => lastPhotoButton.disabled))
  await b.close();
})();

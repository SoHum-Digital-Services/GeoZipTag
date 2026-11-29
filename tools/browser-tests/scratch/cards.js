const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  for (const template of ['satellite', 'time', 'qr']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
    await require('../mocks').prepare(ctx, process.argv[2])
    await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
    await ctx.addInitScript((template) => {
      localStorage.setItem('geostampPreferences', JSON.stringify({ template }))
      window.__saved = []
      window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
        cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
        cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
    }, template);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
    await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(9000);
    await p.click('#shutter'); await p.waitForTimeout(3500);
    fs.writeFileSync(`${process.argv[2]}/card-${template}.jpg`, Buffer.from(await p.evaluate(() => __saved[0]), 'base64'));
    await ctx.close();
  }
  await b.close();
})();

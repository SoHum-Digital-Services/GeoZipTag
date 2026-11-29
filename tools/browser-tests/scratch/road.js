const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata', locale: 'en-IN', permissions: ['camera', 'geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361, accuracy: 5 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.addInitScript(() => { window.__saved = []; window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => window.__saved.push(d) } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(16000);
  await p.click('#shutter'); await p.waitForTimeout(2000);
  require('fs').writeFileSync(process.argv[2] + '/road.jpg', Buffer.from(await p.evaluate(() => window.__saved[0]), 'base64'));
  await b.close();
})();

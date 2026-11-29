const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream'] });
  for (const vp of [{ width: 390, height: 844 }, { width: 1200, height: 800 }]) {
    const ctx = await b.newContext({ viewport: vp, permissions: ['camera', 'geolocation'], geolocation: { latitude: 17.17, longitude: 79.21 } });
    await ctx.addInitScript(() => { window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {} } });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
    await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(5000);
    const r = await p.evaluate(() => { const b = video.getBoundingClientRect(); return { box: [b.left, b.top, b.width, b.height].map(Math.round), vw: video.videoWidth, vh: video.videoHeight, style: video.getAttribute('style') } });
    console.log(JSON.stringify(vp), JSON.stringify(r));
    await p.click('#shutter'); await p.waitForTimeout(1500); await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
    await p.evaluate(() => window.closeGeoStampDialog()); await p.waitForTimeout(400);
    const r2 = await p.evaluate(() => { const b = video.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round) });
    console.log(' after photo view:', JSON.stringify(r2));
    if (vp.width < 500) await p.screenshot({ path: process.argv[2] + '/cover.png' });
    await ctx.close();
  }
  await b.close();
})();

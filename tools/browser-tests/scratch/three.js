const { chromium } = require('playwright');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', permissions: ['camera', 'geolocation'], geolocation: { latitude: 17.174, longitude: 79.2114 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.addInitScript(() => {
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => window.__saved.push(d) }
    let zoom = 1
    MediaStreamTrack.prototype.getCapabilities = function () { return { zoom: { min: 0.5, max: 10, step: 0.1 } } }
    const orig = MediaStreamTrack.prototype.getSettings
    MediaStreamTrack.prototype.getSettings = function () { return { ...orig.call(this), zoom } }
    MediaStreamTrack.prototype.applyConstraints = async function (c) { const z = c?.advanced?.[0]?.zoom; if (z) zoom = z }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(5000);
  const labels = () => p.$$eval('#zoomControl button', bs => bs.map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' '));
  ok('zoom buttons .5 / 1 / 2, 1× selected', (await labels()) === '.5 1× 2', await labels());
  ok('slider hidden', !(await p.isVisible('#zoomSlider')));
  await p.click('#zoomControl button[data-zoom="2"]'); await p.waitForTimeout(300);
  ok('tap 2 → 2× selected and applied', (await labels()) === '.5 1 2×' && await p.evaluate(() => video.srcObject.getVideoTracks()[0].getSettings().zoom) === 2, await labels());
  await p.click('#zoomControl button[data-zoom="0.5"]'); await p.waitForTimeout(300);
  ok('tap .5 → .5× selected', (await labels()) === '.5× 1 2', await labels());
  await p.evaluate(() => { zoomSlider.value = 1.4; }); await p.evaluate(() => window.dispatchEvent(new Event('x')));
  await p.screenshot({ path: process.argv[2] + '/zoom.png' });
  // Date & time mode
  await p.click('label:has(input[name="template"][value="time"])').catch(async () => p.evaluate(() => { const r = document.querySelector('input[name="template"][value="time"]'); r.click() }));
  await p.waitForTimeout(800);
  ok('time mode: no Add location & map pill', !(await p.isVisible('#addLocationMap')));
  await p.screenshot({ path: process.argv[2] + '/time-mode.png' });
  await p.click('#shutter'); await p.waitForTimeout(1500);
  const data = await p.evaluate(() => window.__saved[0]);
  require('fs').writeFileSync(process.argv[2] + '/time-photo.jpg', Buffer.from(data, 'base64'));
  // satellite mode pill logic still works (has fix → hidden)
  await b.close();
})();

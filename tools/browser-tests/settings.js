const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
async function open(b, prefs, extra = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('./mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(([prefs, extra]) => {
    if (prefs) localStorage.setItem('geostampPreferences', JSON.stringify(prefs))
    window.__events = []
    window.AndroidHost = {
      hasLocationAccess: () => true,
      exportPhoto: (a, n, d) => window.__events.push({ a, n, d }),
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 0.5, zoomMax: 10, hasTorch: true, canFocus: true, cameras: 2 }), 30),
      cameraStop() {}, cameraSet() {}, cameraFocus: () => window.__events.push({ a: 'focus' }), cameraLayout() {},
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30),
    }
    if (extra.volume) window.AndroidHost.setVolumeShutter = (on) => window.__events.push({ a: 'volume', on })
  }, [prefs, extra]);
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(8000);
  return p
}
const size = (p, i = 0) => p.evaluate((i) => new Promise(r => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight]); im.src = 'data:image/jpeg;base64,' + window.__events.filter(e => e.a === 'save')[i].d }), i);
(async () => {
  const b = await chromium.launch();
  let p = await open(b, null, { volume: true });
  await p.click('[data-open="settings"]'); await p.waitForTimeout(500);
  await p.screenshot({ path: process.argv[2] + '/settings1.png' });
  await p.evaluate(() => document.querySelector('#settings').scrollTop = 2000); await p.waitForTimeout(200);
  await p.screenshot({ path: process.argv[2] + '/settings2.png' });
  ok('defaults: 16:9, High, Focus, volume on, share-after off', await p.evaluate(() => [photoShape.value, photoQuality.value, tapAction.value, volumeShutter.checked, shareAfter.checked].join()) === '16:9,high,focus,true,false');
  ok('volume row shown when the app supports it, and the app is told', await p.isVisible('#volumeShutterRow') && (await p.evaluate(() => __events)).some(e => e.a === 'volume' && e.on === true));
  await p.click('[data-open="helpSheet"]'); await p.waitForTimeout(300);
  ok('How to use opens', await p.isVisible('#helpSheet'));
  await p.screenshot({ path: process.argv[2] + '/help.png' });
  await p.keyboard.press('Escape'); await p.click('[data-open="settings"]'); await p.waitForTimeout(300);
  await p.click('[data-open="privacySheet"]'); await p.waitForTimeout(300);
  ok('Privacy policy opens', await p.isVisible('#privacySheet'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(() => window.onHardwareShutter()); await p.waitForTimeout(3500);
  ok('volume press takes a photo', (await p.evaluate(() => __events.filter(e => e.a === 'save').length)) === 1);
  ok('High quality 16:9 photo is 2268×4032', JSON.stringify(await size(p)) === '[2268,4032]', JSON.stringify(await size(p)));
  await p.context().close();

  p = await open(b, { quality: 'standard', tapAction: 'capture', shareAfter: true })
  ok('browser-only host: volume row hidden', !(await p.isVisible('#volumeShutterRow')));
  await p.mouse.click(195, 300); await p.waitForTimeout(3500);
  const ev = await p.evaluate(() => __events.map(e => e.a))
  ok('tap takes a photo (not focus)', ev.includes('save') && !ev.includes('focus'), JSON.stringify(ev));
  ok('share sheet opened after the photo', ev.includes('share'), JSON.stringify(ev));
  const s2 = await size(p)
  ok('Standard quality: 1440×2560', JSON.stringify(s2) === '[1440,2560]', JSON.stringify(s2));
  const d = await p.evaluate(() => __events.find(e => e.a === 'save').d)
  fs.writeFileSync(process.argv[2] + '/standard.jpg', Buffer.from(d, 'base64'));
  ok('Standard file is small', d.length * 0.75 < 1.5e6, Math.round(d.length * 0.75 / 1024) + ' KB');
  await p.context().close();
  await b.close();
})();

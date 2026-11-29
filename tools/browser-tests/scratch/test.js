const { chromium } = require('playwright');
const D = process.argv[2], base = process.argv[3] || 'http://localhost:8783/index.html';
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
async function page(b, mock) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false, timezoneId: 'Asia/Kolkata', permissions: ['camera', 'geolocation'], geolocation: { latitude: 17.17, longitude: 79.21, accuracy: 8 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.addInitScript((mock) => {
    window.__events = []; window.__deleted = []
    if (mock) { window.AndroidHost = { hasLocationAccess: () => true, preparePhoneCamera() {}, exportPhoto: (a, n) => window.__events.push(n) }
      if (mock === 'new') window.AndroidHost.deletePhoto = n => window.__deleted.push(n) }
  }, mock);
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message)); await p.goto(base); await p.waitForTimeout(5000); return p;
}
const st = p => p.evaluate(() => ({ review: !document.getElementById('review').hidden, del: !document.getElementById('deletePhoto').hidden, video: !video.hidden, thumb: !document.getElementById('lastPhotoImage').hidden, src: document.getElementById('lastPhotoImage').src.slice(-12) }));
const shot = async (p) => { await p.click('#shutter'); await p.waitForTimeout(1600) };
const swipe = async (p, dx, dy, steps = 12, delay = 16) => { await p.mouse.move(195, 300); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(195 + dx * i / steps, 300 + dy * i / steps); await p.waitForTimeout(delay) } await p.mouse.up(); await p.waitForTimeout(450) };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream'] });
  let p = await page(b, 'new');
  await shot(p); await shot(p);
  const names = await p.evaluate(() => window.__events); const thumb2 = (await st(p)).src;
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
  let s = await st(p); ok('photo view shows Delete button', s.review && s.del, JSON.stringify(s));
  await p.screenshot({ path: `${D}/delete-view.png` });
  await p.click('#deletePhoto'); await p.waitForTimeout(300);
  ok('confirm dialog opens', await p.isVisible('#deleteConfirm'), await p.textContent('#deleteText'));
  await p.screenshot({ path: `${D}/delete-confirm.png` });
  await p.click('#cancelDelete'); await p.waitForTimeout(200);
  s = await st(p); ok('cancel keeps the photo, nothing deleted', s.review && (await p.evaluate(() => window.__deleted)).length === 0);
  await p.click('#deletePhoto'); await p.click('#confirmDelete'); await p.waitForTimeout(600);
  s = await st(p); const del = await p.evaluate(() => window.__deleted);
  ok('delete: host asked to delete the newest photo file', del.length === 1 && del[0] === names[1], JSON.stringify({ del, names }));
  ok('delete: back on live camera, thumbnail falls back to previous photo', !s.review && s.video && s.thumb && s.src !== thumb2, JSON.stringify(s));
  await p.click('#lastPhotoButton'); await p.waitForTimeout(300); ok('older photo opens', (await st(p)).review);
  await p.click('#deletePhoto'); await p.click('#confirmDelete'); await p.waitForTimeout(600);
  s = await st(p); ok('delete last remaining: placeholder, button disabled', !s.thumb && await p.evaluate(() => document.getElementById('lastPhotoButton').disabled) && !s.review, JSON.stringify(s));
  // swipe tests
  await shot(p); await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
  await swipe(p, 0, 60); ok('short slow swipe (60px) springs back', (await st(p)).review);
  await swipe(p, 0, -200); ok('swipe up does nothing', (await st(p)).review);
  await swipe(p, 200, 60); ok('sideways does nothing', (await st(p)).review);
  await swipe(p, 0, 25, 5, 10); ok('tiny drag does nothing', (await st(p)).review);
  await swipe(p, 0, 240); s = await st(p); ok('long swipe down returns to live camera', !s.review && s.video && !s.del, JSON.stringify(s));
  ok('photo element reset after swipe', await p.evaluate(() => document.getElementById('result').style.transform === ''));
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
  await swipe(p, 0, 70, 3, 4); s = await st(p); ok('fast flick (70px) returns to camera', !s.review, JSON.stringify(s));
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('Escape closes photo view', !(await st(p)).review);
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
  await p.mouse.move(195, 300); await p.mouse.down(); await p.mouse.move(195, 420, { steps: 8 }); await p.screenshot({ path: `${D}/swipe-mid.png` }); await p.mouse.up(); await p.waitForTimeout(400);
  ok('swipe screenshot taken', true);
  await p.context().close();
  // old host: no deletePhoto
  p = await page(b, 'old'); await shot(p); await p.click('#lastPhotoButton'); await p.waitForTimeout(300); await p.click('#deletePhoto');
  const t = await p.textContent('#deleteText'); ok('old host: honest message about Gallery', /delete it there too/.test(t), t);
  await p.click('#confirmDelete'); await p.waitForTimeout(500); ok('old host: removed from app', !(await st(p)).review && !(await st(p)).thumb);
  await p.context().close();
  // plain web
  p = await page(b, null); await shot(p); await p.click('#lastPhotoButton'); await p.waitForTimeout(300); await p.click('#deletePhoto');
  const w = await p.textContent('#deleteText'); ok('web: session message', /gone for good/.test(w), w);
  await p.click('#confirmDelete'); await p.waitForTimeout(500); ok('web: deleted', !(await st(p)).review);
  await b.close();
})();

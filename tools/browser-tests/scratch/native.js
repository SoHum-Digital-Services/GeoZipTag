const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    window.__calls = []; window.__saved = []
    const reply = (fn) => setTimeout(fn, 30)
    window.AndroidHost = {
      hasLocationAccess: () => true,
      exportPhoto: (a, n, d) => window.__saved.push({ n, len: d.length }),
      cameraStart: (facing) => { __calls.push('start:' + facing); reply(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: facing === 'user' ? 1 : 0.6, zoomMax: 10, hasTorch: facing !== 'user', canFocus: facing !== 'user', cameras: 2 })) },
      cameraStop: () => __calls.push('stop'),
      cameraSet: (json) => __calls.push('set:' + json),
      cameraFocus: (x, y) => __calls.push(`focus:${Math.round(x)},${Math.round(y)}`),
      cameraCapture: (id) => { __calls.push('capture'); reply(() => window.onNativePhoto(id, true)) },
    }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  const st = () => p.evaluate(() => ({ native: document.documentElement.classList.contains('native-camera'), videoShown: !video.hidden, opacity: getComputedStyle(video).opacity, bodyBg: getComputedStyle(document.body).backgroundColor, vfBg: getComputedStyle(document.querySelector('.viewfinder')).backgroundColor, shutter: !document.getElementById('shutter').hidden, flip: !document.getElementById('switchCamera').hidden, calls: [...__calls] }));
  let s = await st();
  ok('opens the native front camera', s.calls[0] === 'start:user' && s.native && s.videoShown && s.shutter, JSON.stringify(s));
  ok('page is see-through over the preview', s.opacity === '0' && s.bodyBg === 'rgba(0, 0, 0, 0)' && s.vfBg === 'rgba(0, 0, 0, 0)', `${s.bodyBg} ${s.vfBg}`);
  ok('flip button shown (2 cameras)', s.flip);
  await p.evaluate(() => __calls.length = 0);
  await p.click('#switchCamera'); await p.waitForTimeout(400);
  s = await st();
  ok('flip switches without stopping the camera', JSON.stringify(s.calls) === '["start:environment"]' && s.native && s.videoShown, JSON.stringify(s.calls));
  const labels = await p.$$eval('#zoomControl button', bs => bs.map(b => b.textContent).join(' '));
  ok('back camera: .6 / 1 / 2 lens buttons', labels === '.6 1× 2', labels);
  await p.evaluate(() => __calls.length = 0);
  await p.click('#zoomControl button[data-zoom="2"]'); await p.waitForTimeout(300);
  await p.click('#torchToggle'); await p.waitForTimeout(300);
  s = await st();
  ok('zoom 2× and torch sent to the camera', s.calls.includes('set:{"zoom":2,"torch":false}') && s.calls.includes('set:{"zoom":2,"torch":true}'), JSON.stringify(s.calls));
  await p.evaluate(() => __calls.length = 0);
  await p.mouse.click(200, 400); await p.waitForTimeout(300);
  s = await st();
  ok('tap focuses at the tapped point', s.calls.includes('focus:200,400') && await p.isVisible('#focusPoint'), JSON.stringify(s.calls));
  await p.waitForTimeout(6000);
  await p.click('#shutter'); await p.waitForTimeout(3000);
  s = await st();
  const saved = await p.evaluate(() => __saved);
  ok('shutter takes a native photo and saves it', s.calls.includes('capture') && saved.length === 1, JSON.stringify(saved));
  const size = await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = document.getElementById('lastPhotoImage').src }));
  await p.click('#lastPhotoButton'); await p.waitForTimeout(400);
  const photo = await p.evaluate(() => [result.naturalWidth, result.naturalHeight]);
  ok('photo is full resolution (3024×4032)', photo[0] === 3024 && photo[1] === 4032, JSON.stringify(photo));
  s = await st();
  ok('photo view is opaque (camera hidden behind)', s.bodyBg !== 'rgba(0, 0, 0, 0)', s.bodyBg);
  await p.screenshot({ path: process.argv[2] + '/native-review.png' });
  await p.evaluate(() => window.closeGeoStampDialog()); await p.waitForTimeout(300);
  s = await st();
  ok('back to live: see-through again', s.bodyBg === 'rgba(0, 0, 0, 0)' && s.videoShown);
  await b.close();
})();

const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  for (const aspect of ['16:9', '4:3', '1:1']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
    await require('../mocks').prepare(ctx, process.argv[2])
    await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
    await ctx.addInitScript((aspect) => {
      localStorage.setItem('geostampPreferences', JSON.stringify({ aspect }))
      window.__calls = []; window.__saved = []
      window.AndroidHost = {
        hasLocationAccess: () => true,
        exportPhoto: (a, n, d) => window.__saved.push(d),
        cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 0.5, zoomMax: 10, hasTorch: true, canFocus: true, cameras: 2 }), 30),
        cameraStop() {}, cameraSet() {}, cameraFocus() {},
        cameraLayout: (x, y, w, h) => __calls.push([x, y, w, h]),
        cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30),
      }
    }, aspect);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
    await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(9000);
    const layout = await p.evaluate(() => { const r = document.querySelector('.viewfinder').getBoundingClientRect(); return { vf: [r.top, r.height].map(Math.round), last: __calls[__calls.length - 1] } });
    const expected = Math.round(390 * { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1 }[aspect])
    ok(`${aspect}: camera area ${expected}pt tall, native preview told the same`, layout.vf[1] === expected && layout.last[3] === expected && layout.last[1] === layout.vf[0], JSON.stringify(layout));
    await p.screenshot({ path: `${process.argv[2]}/shape-${aspect.replace(':', 'x')}.png` });
    await p.click('#shutter'); await p.waitForTimeout(3500);
    const data = await p.evaluate(() => window.__saved[0]);
    fs.writeFileSync(`${process.argv[2]}/shape-${aspect.replace(':', 'x')}.jpg`, Buffer.from(data, 'base64'));
    const size = await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = 'data:image/jpeg;base64,' + window.__saved[0] }));
    const want = { '16:9': [2268, 4032], '4:3': [3024, 4032], '1:1': [3024, 3024] }[aspect]
    ok(`${aspect}: photo is ${want.join('×')}`, size[0] === want[0] && size[1] === want[1], JSON.stringify(size));
    await ctx.close();
  }
  await b.close();
})();

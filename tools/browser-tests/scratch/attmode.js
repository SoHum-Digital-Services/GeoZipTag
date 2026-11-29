const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('geoziptagEmployees')) localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP20153', list: [{ id: 'ENDWEMP20153', name: 'Siddhartha' }] }))
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(8000);
  const reg = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').length)
  const shoot = async (file) => { await p.click('#shutter'); await p.waitForTimeout(3500); fs.writeFileSync(`${process.argv[2]}/${file}`, Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64')) }
  await shoot('mode-satellite.jpg')
  ok('Satellite is general: no register entry', (await reg()) === 0)
  await p.click('#employeeButton'); await p.waitForTimeout(700)
  ok('the ID button switches to Attendance', await p.evaluate(() => document.querySelector('input[name="template"][value="attendance"]').checked))
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  await shoot('mode-att-in.jpg')
  await shoot('mode-att-out.jpg')
  ok('Attendance photos are registered (in, then out)', (await reg()) === 2)
  await p.click('[data-open="templates"]'); await p.waitForTimeout(400)
  ok('template list: Satellite, Attendance, Week Off, QR', (await p.$$eval('input[name="template"]', i => i.map(x => x.value).join())) === 'satellite,attendance,weekoff,qr')
  await p.screenshot({ path: process.argv[2] + '/templates.png' })
  await b.close();
})();

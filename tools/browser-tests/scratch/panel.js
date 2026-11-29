const { chromium } = require('playwright');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.addInitScript(() => {
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, cameraCapture() {},
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 0.5, zoomMax: 15, flashModes: ['off', 'auto', 'on'], exposureMin: -2, exposureMax: 2, canFocus: true, cameras: 2, lenses: [0.5, 1, 2, 3] }), 30) }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000);
  const dock = await p.$$eval('.capture-dock button', bs => bs.filter(b => b.offsetParent).map(b => b.getAttribute('aria-label')))
  ok('shutter tray: Photos, Flash, Shutter, Camera settings, Flip', dock.slice(1).join('|') === 'Flash off|Take photo|Camera settings|Flip camera', dock.join('|'))
  const top = await p.$$eval('.camera-header nav > button', bs => bs.map(b => b.getAttribute('aria-label')))
  ok('top strip ends with Settings on the right', top.join('|') === 'Stamp style|Location|Reports|Settings', top.join('|'))
  await p.tap('#cameraPanelButton'); await p.waitForTimeout(300)
  ok('camera settings tray opens', await p.isVisible('#cameraPanel'))
  await p.screenshot({ path: process.argv[2] + '/panel.png' })
  await p.tap('#ratioTile'); await p.waitForTimeout(300)
  ok('Ratio cycles to 4:3 and the frame follows', (await p.textContent('#ratioValue')) === '4:3' && (await p.evaluate(() => Math.round(document.querySelector('.viewfinder').getBoundingClientRect().height))) === 520)
  await p.tap('#ratioTile'); await p.tap('#ratioTile'); await p.waitForTimeout(200)
  await p.tap('#gridToggle'); await p.waitForTimeout(200)
  ok('Grid toggles', (await p.getAttribute('#gridToggle', 'aria-pressed')) === 'true' && await p.isVisible('#cameraGrid'))
  await p.tap('#timerToggle'); await p.waitForTimeout(100)
  ok('Timer cycles to 3s', (await p.textContent('#timerLabel')) === '3s')
  await p.tap('#tapTile'); await p.waitForTimeout(100)
  ok('Focus tile switches to tap to shoot', (await p.textContent('#tapValue')) === 'Tap to shoot' && (await p.evaluate(() => tapAction.value)) === 'capture')
  await p.tap('#mirrorTile'); await p.waitForTimeout(200); console.log('panel', await p.isVisible('#cameraPanel'), await p.getAttribute('#mirrorTile', 'aria-pressed')); await p.tap('#levelTile'); await p.waitForTimeout(300); console.log(await p.getAttribute('#levelTile', 'aria-pressed'), await p.evaluate(() => [levelLine.hidden, getComputedStyle(levelLine).display, typeof DeviceMotionEvent?.requestPermission]))
  ok('Mirror and Level switch on', (await p.getAttribute('#mirrorTile', 'aria-pressed')) === 'true' && await p.isVisible('#levelLine'))
  await p.evaluate(() => window.dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x: -1.7, y: 9.6, z: 0 } })))
  ok('level line follows the tilt', (await p.evaluate(() => levelLine.style.transform)).startsWith('rotate(-10'), await p.evaluate(() => levelLine.style.transform))
  await p.tap('#noteTile'); await p.waitForTimeout(400)
  ok('Add text opens the note field', await p.isVisible('#stampNote') && !(await p.isVisible('#cameraPanel')))
  await b.close();
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.addInitScript(() => { window.AndroidHost = { hasLocationAccess: () => true, cameraStop() {}, cameraLayout() {}, cameraSet() {}, cameraFocus() {},
    updateInfo: () => JSON.stringify({ app: '1.17', web: '26.11.25-1630', platform: 'Android' }), checkForUpdates() {},
    cameraStart: (f) => setTimeout(() => onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30) } })
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(2000)
  await p.click('[data-open="settings"]'); await p.waitForTimeout(400)
  await p.$eval('.built-by', e => e.scrollIntoView({ block: 'end' })); await p.waitForTimeout(400)
  console.log(await p.$eval('.built-by a', a => a.href + ' | ' + a.textContent))
  const box = await p.$eval('#settings', d => { const r = d.getBoundingClientRect(); return { x: r.x, y: r.bottom - 260, width: r.width, height: 260 } })
  await p.screenshot({ path: process.argv[2] + '/builtby.png', clip: box })
  await b.close()
})();

const { chromium } = require('playwright');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.194661, longitude: 79.198545 } });
  await ctx.addInitScript(() => { window.__t = 0 })
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(1500)
  // the browser start screen has no live camera; show the controls as they appear over the camera
  await p.evaluate(() => { document.getElementById('shutter').hidden = false })
  await p.waitForTimeout(300)
  const geo = () => p.evaluate(() => {
    const pill = document.querySelector('#styleTrack [aria-pressed=true]').getBoundingClientRect(), sh = document.getElementById('shutter').getBoundingClientRect()
    const strip = document.getElementById('styleStrip').getBoundingClientRect()
    return { active: document.querySelector('#styleTrack [aria-pressed=true]').textContent, pillCentre: Math.round(pill.x + pill.width / 2), shutterCentre: Math.round(sh.x + sh.width / 2), pillH: Math.round(pill.height), stripBottom: Math.round(strip.bottom), shutterTop: Math.round(sh.top), template: JSON.parse(localStorage.getItem('geostampPreferences') || '{}').template }
  })
  let g = await geo()
  ok('five plain labels, in order', await p.evaluate(() => [...document.querySelectorAll('#styleTrack button')].map(x => x.textContent).join(',')) === 'Satellite,Attendance,Week Off,Group,QR Location' && g.pillH <= 30, JSON.stringify(g))
  ok('active pill (Satellite) is centred above the shutter button', Math.abs(g.pillCentre - g.shutterCentre) <= 3 && g.stripBottom <= g.shutterTop, `${g.pillCentre} vs ${g.shutterCentre}`)
  await p.click('#styleTrack [data-template=attendance]'); await p.waitForTimeout(700); g = await geo()
  ok('tap Attendance: it becomes active, centred over the shutter, and is saved', g.active === 'Attendance' && Math.abs(g.pillCentre - g.shutterCentre) <= 3 && g.template === 'attendance', JSON.stringify(g))
  // swipe: drag the track left so QR Location comes to the middle
  const box = await p.evaluate(() => { const r = document.getElementById('styleTrack').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width } })
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 250, y: box.y }] })
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 250 + (-60) * i / 8, y: box.y }] }); await p.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(900); g = await geo()
  ok('swipe left: Week Off becomes the style', g.active === 'Week Off' && g.template === 'weekoff' && Math.abs(g.pillCentre - g.shutterCentre) <= 3, JSON.stringify(g))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 40, y: box.y }] })
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 40 + (300) * i / 8, y: box.y }] }); await p.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(900); g = await geo()
  ok('swipe right: back to Satellite', g.active === 'Satellite' && g.template === 'satellite', JSON.stringify(g))
  await p.screenshot({ path: process.argv[2] + '/pills.png', clip: { x: 0, y: 600, width: 390, height: 244 } })
  await b.close()
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(1200)
  await p.evaluate(() => { document.getElementById('shutter').hidden = false }); await p.waitForTimeout(300)
  const st = () => p.evaluate(() => { const t = document.getElementById('styleTrack'); return { scrollLeft: Math.round(t.scrollLeft), max: t.scrollWidth - t.clientWidth, active: t.querySelector('[aria-pressed=true]').textContent } })
  console.log('start', JSON.stringify(await st()))
  // 1) a real touch drag with the mouse/touch emulation
  const box = await p.evaluate(() => { const r = document.getElementById('styleTrack').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width } })
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 250, y: box.y }] })
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 250 - i * 14, y: box.y }] }); await p.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(1000); console.log('after touch drag left 112px', JSON.stringify(await st()))
  // 2) programmatic scroll (what a swipe ends up doing) back to the first pill
  await p.evaluate(() => document.getElementById('styleTrack').scrollTo({ left: 0 })); await p.waitForTimeout(900); console.log('after scrollTo(0)', JSON.stringify(await st()))
  await b.close()
})()

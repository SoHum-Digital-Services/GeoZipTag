const { chromium } = require('playwright');
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))

// A simulated app: controllable GPS, camera permission, address/map services and (optionally) the iPhone hand-off.
async function open({ gps = 'fresh', cam = 'ok', lookups = 'fast', iphone = false } = {}) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'Asia/Kolkata' })
  const controls = await require('../mocks').prepare(ctx, dir, { mode: lookups })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: require('fs').readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(({ gps, cam, iphone }) => {
    window.__saved = []; window.__calls = []
    const pos = (ageMs = 0, accuracy = 8) => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy }, timestamp: Date.now() - ageMs })
    window.__gps = { mode: gps, ok: [], err: [],
      deliver(ageMs = 0, accuracy = 8) { this.ok.forEach(f => f(pos(ageMs, accuracy))) },
      deny() { this.err.forEach(f => f({ code: 1 })) },
      react() { if (this.mode === 'fresh') setTimeout(() => this.deliver(0), 80); else if (this.mode === 'stale') setTimeout(() => this.deliver(300000), 80); else if (this.mode === 'denied') setTimeout(() => this.deny(), 80) } }
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(ok, err) { __gps.ok.push(ok); __gps.err.push(err); __gps.react(); return __gps.ok.length },
      getCurrentPosition(ok, err) { if (__gps.mode === 'fresh') setTimeout(() => ok(pos(0)), 60); else if (__gps.mode === 'denied') setTimeout(() => err({ code: 1 }), 60) },
      clearWatch() {} } })
    window.__cam = { mode: cam }
    const host = { hasLocationAccess: () => true, exportPhoto: () => __saved.push(performance.now()), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => onNativeCamera(__cam.mode === 'denied' ? { ok: false, error: 'denied' } : { ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 200),
      cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100),
      openSettings: () => __calls.push('openSettings') }
    if (iphone) { host.launchReady = () => __calls.push('launchReady'); host.launchProblem = () => __calls.push('launchProblem') }
    window.AndroidHost = host
  }, { gps, cam, iphone })
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const t0 = Date.now()
  await p.goto('http://localhost:8783/index.html')
  const covered = () => p.evaluate(() => !!document.getElementById('launchCover'))
  const problem = () => p.evaluate(() => { const e = document.getElementById('launchProblem'); return !e || e.hidden ? '' : document.getElementById('launchProblemTitle').textContent })
  const goneWithin = async (ms) => { while (Date.now() - t0 < ms) { if (!(await covered())) return Date.now() - t0; await sleep(50) } return null }
  return { b, p, ctx, controls, t0, covered, problem, goneWithin }
}

(async () => {
  // 1. Everything instant: still never less than 3 s, and then nothing is left to prepare
  let g = await open()
  const t1 = await g.goneWithin(12000)
  ok('1. all ready at once: splash still stays at least 3 s', t1 !== null && t1 >= 2900 && t1 < 6000, t1 + ' ms')
  const before = await g.p.evaluate(() => __saved.length); const c0 = Date.now()
  await g.p.click('#shutter'); await g.p.waitForFunction(n => __saved.length > n, before, { timeout: 15000 })
  const photoMs = Date.now() - c0
  await g.p.waitForTimeout(500); await g.p.click('[data-open="settings"]'); await g.p.waitForTimeout(400)
  const timings = await g.p.textContent('#photoTimings')
  ok('   first photo straight after the splash: saved at once', photoMs < 2500, photoMs + ' ms | ' + timings)
  ok('   ...and it did not wait for the address (already prepared)', /address 0\.[0-9] s/.test(timings), timings)
  await g.b.close()

  // 2. Address and map delayed: held (well past 3 s and past the old 8 s cap), released when both arrive
  g = await open({ lookups: 'gate' })
  await sleep(9500)
  ok('2. address/map delayed 9.5 s: splash still up, no recovery panel yet', await g.covered() && (await g.problem()) === '')
  const r0 = Date.now(); g.controls.release()
  const t2 = await g.goneWithin(Date.now() - g.t0 + 8000)
  ok('   address and map arrive: splash lifts', t2 !== null, (Date.now() - r0) + ' ms after they arrived')
  await g.b.close()

  // 3. GPS delayed: no fix for a while, then a fresh fix
  g = await open({ gps: 'none' })
  await sleep(5000)
  ok('3. GPS silent for 5 s: splash held', await g.covered())
  await g.p.evaluate(() => __gps.deliver(0))
  const t3 = await g.goneWithin(Date.now() - g.t0 + 8000)
  ok('   fresh fix arrives: splash lifts', t3 !== null)
  await g.b.close()

  // 4. Stale cached location: a 5-minute-old reading is not accepted; after 15 s a recovery panel; a fresh one fixes it
  g = await open({ gps: 'stale' })
  await sleep(5000)
  ok('4. only a 5-minute-old location: splash held (a cached location alone is not enough)', await g.covered() && (await g.problem()) === '')
  await sleep(11500)
  ok('   after 15 s without progress: recovery panel, not a dismissal', await g.covered() && (await g.problem()) === 'Still looking for your location', await g.problem())
  await g.p.evaluate(() => __gps.deliver(0))
  const t4 = await g.goneWithin(Date.now() - g.t0 + 8000)
  ok('   a fresh fix arrives: panel goes, splash lifts', t4 !== null && (await g.problem()) === '')
  await g.b.close()

  // 5. Location permission denied, then granted after Retry
  g = await open({ gps: 'denied', iphone: true })
  await sleep(1500)
  ok('5. location denied: recovery panel with Open Settings', (await g.problem()) === 'Location access is off' && await g.p.isVisible('#launchSettings') && await g.covered(), await g.problem())
  ok('   the iPhone video is lifted so the buttons can be seen (once)', (await g.p.evaluate(() => __calls.filter(c => c === 'launchProblem').length)) === 1)
  await g.p.click('#launchSettings')
  ok('   Open Settings asks the app to open the phone settings', (await g.p.evaluate(() => __calls.includes('openSettings'))) === true)
  await g.p.evaluate(() => { __gps.mode = 'fresh' }); await g.p.click('#launchRetry')
  const t5 = await g.goneWithin(Date.now() - g.t0 + 10000)
  ok('   after Retry (permission now granted): splash lifts, panel gone', t5 !== null && (await g.problem()) === '')
  ok('   page cover faded normally (the native video was already lifted)', (await g.p.evaluate(() => __calls.filter(c => c === 'launchReady').length)) === 0)
  await g.b.close()

  // 6. Camera permission denied, then granted after Retry
  g = await open({ cam: 'denied' })
  await sleep(1800)
  ok('6. camera denied: recovery panel with Open Settings', (await g.problem()) === 'Camera access is off' && await g.p.isVisible('#launchSettings'), await g.problem())
  await g.p.evaluate(() => { __cam.mode = 'ok' }); await g.p.click('#launchRetry')
  const t6 = await g.goneWithin(Date.now() - g.t0 + 10000)
  ok('   after Retry (camera now allowed): splash lifts', t6 !== null && (await g.problem()) === '')
  await g.b.close()

  // 7. Address/map services fail, then work after Retry
  g = await open({ lookups: 'fail' })
  await sleep(4000)
  ok('7. address/map services fail: recovery panel (Try again), splash held', (await g.problem()) === 'Could not load the address and map' && await g.covered(), await g.problem())
  ok('   no Open Settings for a network problem', !(await g.p.isVisible('#launchSettings')))
  g.controls.mode = 'fast'; await g.p.click('#launchRetry')
  const t7 = await g.goneWithin(Date.now() - g.t0 + 10000)
  ok('   after Retry (services back): splash lifts', t7 !== null && (await g.problem()) === '')
  await g.b.close()

  // 8. iPhone hand-off when all is well: the page tells the app once, and the page cover goes at once
  g = await open({ iphone: true })
  const t8 = await g.goneWithin(12000)
  await g.p.waitForTimeout(300)
  const calls = await g.p.evaluate(() => __calls)
  ok('8. iPhone, all ready: the app is told once; no recovery call', t8 !== null && calls.join() === 'launchReady', calls.join())
  await g.b.close()

  // 9. Browser version: no splash at all
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await page.goto('http://localhost:8783/index.html'); await page.waitForTimeout(800)
  ok('9. browser version: no launch cover', await page.evaluate(() => !document.getElementById('launchCover')))
  await b.close()
})();

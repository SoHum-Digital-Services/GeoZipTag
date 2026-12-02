// Tour with demo people (Settings): it plays through every style with made-up people, writes nothing to the phone's storage,
// the gallery or a team register, and leaves the user's own data exactly as it was.
const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms))
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const mine = () => { const o = {}; for (const k of Object.keys(localStorage)) if (/^(geoziptag|geostamp)/.test(k) && k !== 'geoziptagLastPlace') o[k] = localStorage.getItem(k); return o }   // the remembered place is refreshed by every normal start
;(async () => {
  const b = await chromium.launch()
  for (const mode of ['full', 'skip', 'navigate']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.49, longitude: 78.41 } })
    await require('./mocks').prepare(ctx, dir)
    await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
    let teamCalls = 0
    await ctx.route(/supabase/, r => { teamCalls++; r.abort() })
    await ctx.addInitScript((speed) => {
      window.__tourSpeed = speed
      if (!localStorage.getItem('geoziptagEmployees')) {
        localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'satellite', reviewAfter: false }))
        localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'REAL01', list: [{ id: 'REAL01', name: 'Real Person' }] }))
        localStorage.setItem('geoziptagAttendance', JSON.stringify([{ id: 'REAL01', name: 'Real Person', action: 'in', time: new Date().toISOString(), date: '29/11/2026', clock: '09:00:00', place: 'Home', status: 'ON TIME' }]))
        localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'ABC123', name: 'Real Team', pin: '1234' }))
      }
      const pos = () => ({ coords: { latitude: 17.49, longitude: 78.41, accuracy: 8 }, timestamp: Date.now() })
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
      const bump = (k) => sessionStorage.setItem(k, String((+sessionStorage.getItem(k) || 0) + 1))
      window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: () => bump('exports'), deletePhoto() {}, exportText() {}, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
        cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
        cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
    }, mode === 'navigate' ? 1 : 0.06)
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
    await p.goto('http://localhost:8783/index.html'); await sleep(8000)
    const before = await p.evaluate(mine)
    ok(`[${mode}] starts with the user's own data`, before.geoziptagEmployees.includes('REAL01'))
    await p.evaluate(() => document.querySelector('[data-open="settings"]').click()); await sleep(500)
    ok(`[${mode}] Settings has the tour button`, await p.evaluate(() => !!document.getElementById('settingsTour')))
    const titles = new Set(); let hub = ''
    await p.evaluate(() => document.getElementById('settingsTour').click())
    const reloaded = p.waitForEvent('load', { timeout: 150000 })
    if (mode === 'skip') { await sleep(1500); await p.evaluate(() => document.querySelector('.tour-button.quiet')?.click()) }
    else if (mode === 'navigate') {
      const label = () => p.evaluate(() => document.querySelector('.tour-step')?.textContent)
      const click = (name) => p.evaluate((n) => document.querySelector(`.tour-button[aria-label="${n}"]`)?.click(), name)
      const waitFor = async (text) => { for (let i = 0; i < 80; i++) { if ((await label().catch(() => '')) === text) return true; await sleep(100) } return false }
      ok('[navigate] starts at chapter 1', await waitFor('Chapter 1 of 9 · Welcome'))
      await click('Next chapter'); ok('[navigate] Next goes to chapter 2', await waitFor('Chapter 2 of 9 · Satellite stamp'))
      await click('Previous chapter'); ok('[navigate] Back returns to chapter 1', await waitFor('Chapter 1 of 9 · Welcome'))
      await click('Next chapter'); await waitFor('Chapter 2 of 9 · Satellite stamp')
      // a swipe to the left (the finger moves 200 px) is Next
      await p.evaluate(() => { const shield = document.querySelector('.tour-shield'); const fire = (type, x) => shield.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 400, pointerId: 1, bubbles: true })); fire('pointerdown', 300); fire('pointerup', 100) })
      ok('[navigate] a swipe left goes to chapter 3', await waitFor('Chapter 3 of 9 · Photo attendance'))
      await p.evaluate(() => { const shield = document.querySelector('.tour-shield'); const fire = (type, x) => shield.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 400, pointerId: 1, bubbles: true })); fire('pointerdown', 100); fire('pointerup', 300) })
      ok('[navigate] a swipe right goes back to chapter 2', await waitFor('Chapter 2 of 9 · Satellite stamp'))
      // jump straight to the register: yesterday and today's rows are seeded, so it looks the same as after a full play
      for (let i = 0; i < 6; i++) { await click('Next chapter'); await sleep(250) }
      ok('[navigate] reaches The register', await waitFor('Chapter 8 of 9 · The register'))
      for (let i = 0; i < 80 && !/Demo · Divya Nair/.test(hub); i++) { hub = await p.evaluate(() => document.getElementById('attendanceHub')?.open ? document.getElementById('attendanceHub').textContent : '').catch(() => ''); await sleep(100) }
      ok('[navigate] the register after a jump shows the seeded rows', /Demo · Anita Rao/.test(hub) && /Demo · Karan Singh/.test(hub) && /WEEK OFF/i.test(hub), hub.length + ' chars')
      await click('Next chapter'); await waitFor('Chapter 9 of 9 · That is the tour')
      await p.evaluate(() => document.querySelector('.tour-button.quiet')?.click())
    }
    else {
      const poll = setInterval(async () => {
        try {
          const t = await p.evaluate(() => [document.querySelector('.tour-title')?.textContent, document.getElementById('attendanceHub')?.open ? document.getElementById('attendanceHub').textContent : '', document.querySelector('dialog[open]') ? 1 : 0])
          if (t[0]) titles.add(t[0]); if (t[1]) hub = t[1]
        } catch {}
      }, 40)
      await reloaded; clearInterval(poll)
      for (const t of ['Welcome', 'Satellite stamp', 'Anita logs in', 'LATE 24 MIN', 'Group of 4', 'Marked as week off', 'Every entry in one place', 'That is the tour']) ok(`[full] tour showed "${t}"`, titles.has(t))
      ok('[full] register showed the demo people and a week off', /Demo · Anita Rao/.test(hub) && /Demo · Karan Singh/.test(hub) && /WEEK OFF/i.test(hub), hub.length + ' chars')
    }
    if (mode !== 'full') await reloaded
    await sleep(8000)
    const after = await p.evaluate(mine)
    ok(`[${mode}] the user's own data is exactly as before`, JSON.stringify(after) === JSON.stringify(before), Object.keys(after).filter(k => after[k] !== before[k]).join(','))
    ok(`[${mode}] nothing saved to the gallery`, (await p.evaluate(() => sessionStorage.getItem('exports'))) === null)
    ok(`[${mode}] nothing sent to a team`, teamCalls === 0, 'calls ' + teamCalls)
    ok(`[${mode}] the tour is gone afterwards`, await p.evaluate(() => !document.querySelector('.tour-root') && !window.geoziptagDemo.on))
    ok(`[${mode}] no page errors`, errors.length === 0, errors.join(' | '))
    await ctx.close()
  }
  await b.close()
})()

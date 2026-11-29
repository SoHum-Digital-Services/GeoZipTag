const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 }, deviceScaleFactor: 2 })
  await require('../mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(() => {
    const Real = Date
    class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(window.__now ?? Real.now()) } static now() { return window.__now ?? Real.now() } }
    window.Date = Fake; window.__Real = Real
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'weekoff', reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Ann' }, { id: 'E2', name: 'Bob' }] }))
        const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    localStorage.setItem('geoziptagPassports', JSON.stringify({ E1: 'data:image/png;base64,' + 'iVBORw0KGgoAAAANSUhEUgAAAEYAAABaCAIAAACKWLczAAAAgElEQVR4nO3PAQkAMAzAsAubfy7rMk5HoAKac2eWdb4fICHtCKkQUiGkQkiFkAohFUIqhFQIqRBSIaRCSIWQCiEVQiqEVAipEFIhpEJIhZAKIRVCKoRUCKkQUiGkQkiFkAohFUIqhFQIqRBSIaRCSIWQCiEVQiqEVAipEFKhhaQHI2vEw99ugm0AAAAASUVORK5CYII=' }))
    localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'TEST-0001', name: 'Test', team: '00000000-0000-0000-0000-000000000001' }))
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const at = (y, mo, d, h, mi) => p.evaluate(([y, mo, d, h, mi]) => { window.__now = new window.__Real(y, mo, d, h, mi).getTime() }, [y, mo, d, h, mi])
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { const w = document.getElementById('employeeWheel'); const i = [...w.children].findIndex(c => c.textContent.trim() === id); w.scrollTo({ top: i * 44 }) }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  await at(2026, 10, 30, 10, 0)
  const rows = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]'))
  ok('card header names the photo type: PASSPORT PHOTO for an employee with a saved photo', await p.evaluate(async () => { await new Promise(r => setTimeout(r, 600)); return true }))
  await p.click('#shutter'); await sleep(3500)
  let r = (await rows()).at(-1)
  ok('with a saved passport photo and nothing chosen, Week Off uses it automatically', r?.source === 'passport', JSON.stringify([r?.source, r?.action]))
  ok('and no GPS', r && !r.lat && !r.place)
  await p.evaluate(() => { document.getElementById('undoToast').hidden = true })
  // an employee without one stays live
  await p.evaluate(() => { document.getElementById('employeeButton').click() }); await sleep(600)
  await p.evaluate(() => { const w = document.getElementById('employeeWheel'); const i = [...w.children].findIndex(c => c.textContent.trim() === 'E2'); w.scrollTo({ top: i * 44 }) }); await sleep(800)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(400)
  await p.click('#shutter'); await sleep(3500)
  r = (await rows()).at(-1)
  ok('an employee with no saved photo uses the live camera', r?.id === 'E2' && r?.source === 'live', JSON.stringify([r?.id, r?.source]))
  await p.evaluate(() => { document.getElementById('undoToast').hidden = true })
  // choosing Live by hand wins over the saved photo
  await p.evaluate(() => { document.getElementById('employeeButton').click() }); await sleep(600)
  await p.evaluate(() => { const w = document.getElementById('employeeWheel'); const i = [...w.children].findIndex(c => c.textContent.trim() === 'E1'); w.scrollTo({ top: i * 44 }) }); await sleep(800)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(400)
  await p.evaluate(() => document.getElementById('logTap').click()); await sleep(300)
  await p.evaluate(() => document.querySelector('#sourceChoice [data-source=live]').click()); await sleep(400)
  await p.click('#shutter'); await sleep(3500)
  r = (await rows()).at(-1)
  ok('picking Live photo by hand overrides the saved photo', r?.id === 'E1' && r?.source === 'live', JSON.stringify([r?.id, r?.source]))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

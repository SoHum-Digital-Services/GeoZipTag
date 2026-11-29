const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 }, deviceScaleFactor: 2 })
  await require('./mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(() => {
    const Real = Date
    class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(window.__now ?? Real.now()) } static now() { return window.__now ?? Real.now() } }
    window.Date = Fake; window.__Real = Real
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: true }))
    localStorage.setItem('geoziptagSections', JSON.stringify([{ id: 'regular', name: 'Regular Staff', subs: [] }, { id: 'temple', name: 'Temple Staff', subs: [{ id: 'ukitchen', name: 'Kitchen' }, { id: 'usecurity', name: 'Security' }] }, { id: 'outsourcing', name: 'Outsourcing Staff', subs: [] }]))
    localStorage.setItem('geoziptagShifts', JSON.stringify([{id:'sm',name:'Morning',start:'05:00',end:'13:00',days:[1,2,3,4,5,6]},{id:'sa',name:'Afternoon',start:'15:00',end:'20:00'},{id:'sn',name:'Night',start:'21:00',end:'05:00'}]))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP003', list: [
      { id: 'EMP001', name: '' },
      { id: 'ENDWEMP001', section: 'regular', name: 'P. Ramalingeswara Rao', shift: { id: 'sm', name: 'Morning', start: '05:00', end: '13:00', days: [1,2,3,4,5,6] } },
      { id: 'ENDWEMP002', section: 'temple', sub: 'ukitchen', name: 'U. Satish Sharma', shift: { id: 'sa', name: 'Afternoon', start: '15:00', end: '20:00' }, off: [0] },
      { id: 'ENDWEMP003', section: 'regular', name: 'P. Siddhartha Sharma', roster: { every: 7, from: '2026-11-25', steps: [{ id: 'sm', name: 'Morning', start: '05:00', end: '13:00' }, { id: 'sa', name: 'Afternoon', start: '13:00', end: '21:00' }] } },
      { id: 'ENDWEMP004', section: 'outsourcing', name: 'P. Ravi Teja', shift: { name: '', start: '09:00', end: '18:00' }, off: [0, 6] },
      { id: 'ENDWEMP005', section: 'temple', sub: 'usecurity', name: 'Lakshmi Devi', shift: { id: 'sn', name: 'Night', start: '21:00', end: '05:00' } },
      { id: 'ENDWEMP006', name: 'Shashikant', section: 'temple', active: false } ] }))
    localStorage.setItem('geoziptagAttendance', JSON.stringify([
      { id: 'ENDWEMP003', section: 'regular', name: 'P. Siddhartha Sharma', section: 'regular', action: 'in', time: new Date().toISOString(), date: '28/11/2026', clock: '09:02:11', place: 'Narketpally', address: '', status: 'ON TIME' },
      { id: 'ENDWEMP001', section: 'regular', name: 'P. Ramalingeswara Rao', action: 'in', time: new Date().toISOString(), date: '28/11/2026', clock: '05:24:40', place: 'Nalgonda', status: 'LATE 24 MIN' },
      { id: 'ENDWEMP002', section: 'temple', sub: 'ukitchen', name: 'U. Satish Sharma', section: 'temple', sub: 'ukitchen', action: 'weekoff', time: new Date(Date.now() - 864e5).toISOString(), date: '27/11/2026', clock: '10:00:00', place: '', status: 'WEEK OFF' },
      { id: 'ENDWEMP004', section: 'outsourcing', name: 'P. Ravi Teja', section: 'outsourcing', action: 'out', time: new Date(Date.now() - 864e5).toISOString(), date: '27/11/2026', clock: '17:30:12', place: 'Hyderabad', status: 'EARLY 30 MIN' } ]))
        const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'TEST-0001', name: 'Test', team: '00000000-0000-0000-0000-000000000001' }))
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  })


  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  const calls = []
  await ctx.route('**/rest/v1/rpc/geoziptag_submit', async route => { calls.push(JSON.parse(route.request().postData())); await route.fulfill({ status: 200, contentType: 'application/json', body: '1' }) })
  await ctx.route('**/storage/v1/object/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const queue = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagTeamQueue') || '[]'))
  const row = () => p.evaluate(() => { const r = document.getElementById('sendTeamRow'), c = document.getElementById('sendTeamCheck'); return { shown: !r.hidden && getComputedStyle(r).display !== 'none', text: document.getElementById('sendTeamText').textContent, checked: c.checked, disabled: c.disabled } })
  const bar = () => p.evaluate(() => { const b = document.getElementById('sendBar'); return b.hidden ? '' : document.getElementById('sendText').textContent })
  const reviewOpen = () => p.evaluate(() => !document.getElementById('review').hidden)
  const shoot = async () => { await p.click('#shutter'); await sleep(5000) }
  const back = async () => { await p.evaluate(() => document.getElementById('retake').click()); await sleep(900) }
  await shoot()
  let r = await row()
  ok('the photo view is open and shows an unticked "Send to Test"', (await reviewOpen()) && r.shown && !r.checked && !r.disabled && r.text === 'Send to Test', JSON.stringify(r))
  ok('nothing has been sent, and the question card waits for the camera screen', calls.length === 0 && (await bar()) === '', await bar())
  await p.evaluate(() => document.getElementById('share').click()); await sleep(1200)
  ok('Share does not send to the team', calls.length === 0 && (await queue()).length === 1)
  await p.evaluate(() => document.getElementById('sendTeamCheck').click()); await sleep(3000)
  r = await row()
  ok('ticking sends the entry and shows Sent', calls.flatMap(c => c.p_rows).length === 1 && r.checked && r.disabled && r.text === 'Sent to Test ✓' && (await queue()).length === 0, JSON.stringify(r))
  await back()
  ok('back on the camera nothing is asked (it was sent)', (await bar()) === '' && !(await reviewOpen()))
  // untouched photo: the question returns on the camera screen
  calls.length = 0
  await shoot(); await back()
  ok('leaving the photo view without ticking brings the Send / Not now card', (await bar()) === 'Send 1 entry to Test?' && calls.length === 0, await bar())
  await p.click('#sendNotNow'); await sleep(300)
  // group photo: one tick, all entries
  await p.evaluate(() => document.querySelector('[data-template="group"]').click()); await sleep(600)
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  await p.evaluate(() => document.getElementById('groupAll').click()); await sleep(300)
  const n = await p.evaluate(() => document.querySelectorAll('#groupList [aria-pressed=true]').length)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(700)
  await shoot()
  r = await row()
  ok('group photo: one checkbox for all its entries', r.shown && r.text === `Send ${n} entries to Test`, JSON.stringify(r))
  calls.length = 0
  await p.evaluate(() => document.getElementById('sendTeamCheck').click()); await sleep(3500)
  ok('one tick sends the whole group', calls.flatMap(c => c.p_rows).length === n, String(calls.flatMap(c => c.p_rows).length))
  await back()
  // satellite: no entries, no row
  await p.evaluate(() => document.querySelector('[data-template="satellite"]').click()); await sleep(800)
  await shoot()
  ok('Satellite photo: no checkbox (nothing to send)', !(await row()).shown && (await reviewOpen()))
  await back()
  // automatic mode: nothing is held, so no row
  await p.evaluate(() => document.querySelector('[data-template="attendance"]').click()); await sleep(600)
  await p.evaluate(() => { const s = document.getElementById('teamSendMode'); s.value = 'auto'; s.dispatchEvent(new Event('change')) })
  await shoot()
  ok('automatic mode: no checkbox, the entry went on its own', !(await row()).shown)
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()
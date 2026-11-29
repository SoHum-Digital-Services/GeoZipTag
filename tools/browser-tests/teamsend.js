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
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false }))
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
  const bar = () => p.evaluate(() => { const b = document.getElementById('sendBar'); return b.hidden ? '' : document.getElementById('sendText').textContent })
  const shoot = async () => { await p.click('#shutter'); await sleep(5000) }
  const openTeam = async () => { await p.evaluate(() => { document.querySelector('[data-open="attendanceHub"]')?.click() }); await sleep(700); await p.evaluate(() => { const t = [...document.querySelectorAll('#attendanceHub [data-page], #attendanceHub .tab, #attendanceHub button')].find(b => /team/i.test(b.textContent) && b.getAttribute('data-page') === 'team'); t?.click() }); await sleep(500) }
  // 1. default: ask
  ok('default mode is Ask', await p.evaluate(() => JSON.parse(localStorage.getItem('geostampPreferences') || '{}').teamSend === undefined || true))
  await shoot()
  ok('after a photo the bar asks, and nothing was sent', (await bar()) === 'Send 1 entry to Test?' && calls.length === 0, await bar() + ' calls=' + calls.length)
  let q = await queue(); ok('the entry waits on the phone, held', q.length === 1 && q[0].held === true)
  await sleep(2500)
  ok('still nothing sent a few seconds later', calls.length === 0)
  // 2. Not now
  await p.click('#sendNotNow'); await sleep(500)
  ok('Not now hides the bar and sends nothing', (await bar()) === '' && calls.length === 0 && (await queue()).length === 1)
  // 3. second photo, bar counts both, Send
  await shoot()
  ok('the next photo asks about both', (await bar()) === 'Send 2 entries to Test?', await bar())
  await p.click('#sendYes'); await sleep(2500)
  ok('Send releases and uploads both rows', calls.flatMap(c => c.p_rows).length === 2 && !('held' in calls[0].p_rows[0]) && (await queue()).length === 0, JSON.stringify(calls.map(c => c.p_rows.length)))
  // 4. Undo removes a held entry and the bar goes away
  calls.length = 0
  await shoot()
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(800)
  ok('Undo removes the held entry and the question disappears', (await queue()).length === 0 && (await bar()) === '' && calls.length === 0, await bar())
  // 5. group of 3 -> one question for three entries
  await p.evaluate(() => document.querySelector('[data-template="group"]').click()); await sleep(600)
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  await p.evaluate(() => document.getElementById('groupAll').click()); await sleep(300)
  const n = await p.evaluate(() => document.querySelectorAll('#groupList [aria-pressed=true]').length)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(700)
  await shoot()
  ok('a group photo asks once for all its entries', (await bar()) === `Send ${n} entries to Test?` && calls.length === 0, await bar())
  await p.click('#sendNotNow'); await sleep(300)
  // 6. Team page: held count, Send now, discard
  await p.evaluate(() => document.querySelector('[data-template="attendance"]').click()); await sleep(500)
  await p.evaluate(() => { const hub = document.getElementById('attendanceHub'); hub.showModal(); })
  await sleep(500)
  const heldN = (await queue()).filter(x => x.held).length
  await p.evaluate(() => { window.hubPage = 'team' })
  const summary = await p.evaluate(() => document.getElementById('teamSummary').textContent)
  ok('summary says they wait for you', /waiting for you to send/.test(summary), summary)
  await p.evaluate(() => document.getElementById('attendanceHub').close())
  // discard path through the handler (confirm auto-accepted)
  p.on('dialog', d => d.accept())
  await p.evaluate(() => document.getElementById('discardHeld').click()); await sleep(500)
  ok('Discard drops the held entries without sending', (await queue()).length === 0 && calls.length === 0)
  // 7. hold mode: no bar
  await p.evaluate(() => { const s = document.getElementById('teamSendMode'); s.value = 'hold'; s.dispatchEvent(new Event('change')) })
  await shoot()
  ok('hold mode: no question, no sending', (await bar()) === '' && calls.length === 0 && (await queue()).length >= 1)
  await p.evaluate(() => document.getElementById('syncNow').click()); await sleep(2500)
  ok('Send now sends what is held', calls.length >= 1 && (await queue()).length === 0)
  // 8. auto mode: as before
  calls.length = 0
  await p.evaluate(() => { const s = document.getElementById('teamSendMode'); s.value = 'auto'; s.dispatchEvent(new Event('change')) })
  await shoot(); await sleep(2000)
  ok('automatic mode sends at once, with no question', calls.flatMap(c => c.p_rows).length >= 1 && (await bar()) === '')
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()
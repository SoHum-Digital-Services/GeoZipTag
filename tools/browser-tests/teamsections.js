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
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false, teamSend: 'auto' }))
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
  let listRows = []
  await ctx.route('**/rest/v1/rpc/geoziptag_note_export', route => route.fulfill({ contentType: 'application/json', body: '{"noted":true}' }))
  await ctx.route('**/rest/v1/rpc/geoziptag_open_register', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ team: 'Test', code: 'TEST-0001', rows: listRows }) }))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  await p.click('#shutter'); await sleep(7000)
  let rows = calls.flatMap(c => c.p_rows)
  ok('one row uploaded for me', rows.length === 1, JSON.stringify(rows.map(r => r.id)))
  ok('it carries the section NAME, not the id', rows[0]?.section_name === 'Regular Staff' && rows[0]?.sub_name === undefined && !('section' in rows[0]) && !('sub' in rows[0]), JSON.stringify(rows[0]).slice(0, 400))
  // a group: me (regular), a Temple > Kitchen person and an unassigned one
  calls.length = 0
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  await p.evaluate(() => document.querySelector('[data-template="group"]').click()); await sleep(400)
  for (const id of ['ENDWEMP002', 'EMP001']) { await p.evaluate((id) => [...document.querySelectorAll('#groupList .group-item')].find(b => b.querySelector('.gid').textContent === id).click(), id); await sleep(250) }
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(900)
  await p.click('#shutter'); await sleep(9000)
  rows = calls.flatMap(c => c.p_rows)
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  ok('group: three rows uploaded', rows.length === 3, JSON.stringify(rows.map(r => r.id)))
  ok('each has its own section', by.ENDWEMP003?.section_name === 'Regular Staff' && by.ENDWEMP002?.section_name === 'Temple Staff' && by.ENDWEMP002?.sub_name === 'Kitchen' && by.EMP001?.section_name === undefined && by.EMP001?.sub_name === undefined, JSON.stringify(rows.map(r => [r.id, r.section_name, r.sub_name])))
  ok('no group field sent', rows.every(r => !('group' in r)))
  // Team register with sections coming back from the server
  listRows = [
    { id: 'ENDWEMP002', name: 'U. Satish Sharma', action: 'in', time: '2026-11-29T10:00:00Z', date: '29/11/2026', clock: '15:30:00', place: 'Narketpally', section: 'Temple Staff', sub: 'Kitchen', status: 'ON TIME' },
    { id: 'ENDWEMP003', name: 'P. Siddhartha', action: 'in', time: '2026-11-29T09:00:00Z', date: '29/11/2026', clock: '14:30:00', place: 'Narketpally', section: 'Regular Staff', status: 'ON TIME' },
    { id: 'EMP001', name: '', action: 'out', time: '2026-11-29T08:00:00Z', date: '29/11/2026', clock: '13:30:00', place: 'Nalgonda' } ]
  await p.evaluate(() => { document.getElementById('managerPin').value = '123456'; document.getElementById('openTeamRegister').click() }); await sleep(1500)
  ok('section filter shows with the sections', await p.evaluate(() => { const s = document.getElementById('teamSectionFilter'); return !s.hidden && [...s.options].map(o => o.text).join('|') === 'All sections|Regular Staff|Temple Staff|No section' }))
  ok('rows show section › sub', await p.evaluate(() => document.getElementById('teamRegisterList').innerText.includes('Temple Staff › Kitchen')))
  await p.evaluate(() => { const s = document.getElementById('teamSectionFilter'); s.value = 'Temple Staff'; s.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('filter keeps only Temple Staff', await p.evaluate(() => document.querySelectorAll('#teamRegisterList .register-row').length === 1 && document.getElementById('teamRegisterSummary').textContent.startsWith('1 entries')))
  await p.evaluate(() => document.getElementById('exportTeamRegister').click()); await sleep(500)
  const csv = await p.evaluate(() => window.__csv || '')
  ok('CSV has Section and Sub-section for the filtered rows', csv.includes('Employee ID,Name,Section,Sub-section,Log') && csv.includes('ENDWEMP002,U. Satish Sharma,Temple Staff,Kitchen,Log in') && !csv.includes('ENDWEMP003'), csv.split(String.fromCharCode(10)).slice(0, 2).join(' / ').slice(0, 300))
  await p.evaluate(() => { const s = document.getElementById('teamSectionFilter'); s.value = 'none'; s.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('"No section" shows the unassigned one', await p.evaluate(() => document.querySelectorAll('#teamRegisterList .register-row').length === 1 && document.getElementById('teamRegisterList').innerText.includes('EMP001')))
  // an older server: no sections at all -> no filter
  await p.evaluate(() => document.getElementById('teamRegisterSheet').close()); await sleep(300)
  listRows = listRows.map(({ section, sub, ...rest }) => rest)
  await p.evaluate(() => { document.getElementById('managerPin').value = '123456'; document.getElementById('openTeamRegister').click() }); await sleep(1500)
  ok('old server (no sections): filter hidden, rows still show', await p.evaluate(() => document.getElementById('teamSectionFilter').hidden && document.querySelectorAll('#teamRegisterList .register-row').length === 3))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()
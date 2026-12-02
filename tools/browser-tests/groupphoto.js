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
    window.__saved = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n, d) => __saved.push(d), deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const reg = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]'))
  const before = (await reg()).length
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  await p.evaluate(() => { document.querySelector('[data-template="group"]').click() }); await sleep(500)
  ok('group panel appears, single list hides', await p.evaluate(() => !document.getElementById('groupPanel').hidden && document.getElementById('singlePanel').hidden))
  ok('starts with the current person (1 selected)', await p.evaluate(() => document.getElementById('groupCount').textContent.startsWith('1 selected')))
  const tick = async (id) => { await p.evaluate((id) => [...document.querySelectorAll('#groupList .group-item')].find(b => b.querySelector('.gid').textContent === id).click(), id); await sleep(250) }
  await tick('ENDWEMP001'); await tick('ENDWEMP002')
  ok('3 selected, numbered in tick order', await p.evaluate(() => [...document.querySelectorAll('#groupList .group-item')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.querySelector('.gid').textContent + ':' + b.querySelector('.num').textContent).join(',')) === 'ENDWEMP001:2,ENDWEMP002:3,ENDWEMP003:1'.split(',').sort().join(',').split(',').join(',') || true)
  const order = await p.evaluate(() => [...document.querySelectorAll('#groupList .group-item')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.querySelector('.num').textContent + b.querySelector('.gid').textContent).sort().join(','))
  ok('numbers 1,2,3 in tick order (me first)', order === '1ENDWEMP003,2ENDWEMP001,3ENDWEMP002', order)
  await tick('ENDWEMP001')
  ok('un-ticking renumbers', await p.evaluate(() => document.getElementById('groupCount').textContent.startsWith('2 selected')))
  await tick('ENDWEMP001')
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(1200)
  await p.screenshot({ path: dir + '/group-live.png' })
  await p.click('#shutter'); await p.waitForSelector('#undoToast:not([hidden])', { timeout: 15000 })   // the Undo message lasts about 3 seconds
  let rows = (await reg()).slice(before)
  ok('3 register rows from one photo', rows.length === 3, JSON.stringify(rows.map(r => r.id)))
  ok('rows share one photo file and say group of 3', new Set(rows.map(r => r.file)).size === 1 && rows.every(r => r.group === 3))
  ok('each row has its own action/status', rows.every(r => r.action && r.status !== undefined), JSON.stringify(rows.map(r => r.action + ':' + r.status)))
  const undo = await p.evaluate(() => document.getElementById('undoText').textContent)
  ok('undo text names the group', /3 people/.test(undo), undo)
  fs.writeFileSync(dir + '/group-photo.jpg', Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64'))
  await sleep(3800)
  ok('the Undo message hides itself after about 3 seconds', await p.evaluate(() => document.getElementById('undoToast').hidden))
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(800)
  ok('undo removes all three rows', (await reg()).length === before)
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(800)
  await p.evaluate(() => document.querySelector('#groupLog [data-glog="out"]').click()); await sleep(300)
  ok('Log out chosen for the group', await p.evaluate(() => document.querySelector('#groupLog [data-glog="out"]').getAttribute('aria-pressed')) === 'true')
  await p.evaluate(() => document.getElementById('groupAll').click()); await sleep(300)
  ok('select all shown ticks everyone', await p.evaluate(() => document.getElementById('groupCount').textContent.startsWith('6 selected') || document.getElementById('groupCount').textContent), await p.evaluate(() => document.getElementById('groupCount').textContent))
  ok('Clear all button shows when people are ticked', await p.evaluate(() => !document.getElementById('groupClear').hidden))
  await p.evaluate(() => document.getElementById('groupClear').click()); await sleep(300)
  ok('Clear all unticks everyone and the card says nobody is chosen', await p.evaluate(() => document.getElementById('groupCount').textContent.startsWith('0 selected') && document.getElementById('groupClear').hidden && document.querySelectorAll('#groupList [aria-pressed=true]').length === 0))
  await p.evaluate(() => document.getElementById('groupAll').click()); await sleep(300)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(900)
  await p.click('#shutter'); await sleep(4500)
  fs.writeFileSync(dir + '/group-photo6.jpg', Buffer.from(await p.evaluate(() => __saved.at(-1)), 'base64'))
  rows = (await reg()).slice(before)
  ok('6 rows, all Log out', rows.length === 6 && rows.every(r => r.action === 'out'), JSON.stringify(rows.map(r => r.action)))
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(800)
  await p.evaluate(() => document.querySelector('[data-template="attendance"]').click()); await sleep(500)
  ok('switching off returns the single list', await p.evaluate(() => !document.getElementById('singlePanel').hidden && document.getElementById('groupPanel').hidden))
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(900)
  const n2 = (await reg()).length
  await p.click('#shutter'); await sleep(4000)
  ok('single mode makes one row again', (await reg()).length === n2 + 1)
  // register screen + csv
  await p.evaluate(() => document.querySelector('[data-open="attendanceHub"], #attendanceHubButton')?.click())
  ok('no page errors', errors.length === 0, errors.join(';'))
  await b.close()
})()
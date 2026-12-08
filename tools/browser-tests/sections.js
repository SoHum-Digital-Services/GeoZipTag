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
    localStorage.setItem('geoziptagSections', JSON.stringify([{ id: 'regular', name: 'Regular Staff', subs: [] }, { id: 'temple', name: 'Temple Staff', subs: [] }, { id: 'outsourcing', name: 'Outsourcing Staff', subs: [] }]))   // made by the user (a new install has none)
    localStorage.setItem('geoziptagShifts', JSON.stringify([{id:'sm',name:'Morning',start:'05:00',end:'13:00',days:[1,2,3,4,5,6]},{id:'sa',name:'Afternoon',start:'15:00',end:'20:00'},{id:'sn',name:'Night',start:'21:00',end:'05:00'}]))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP003', list: [
      { id: 'EMP001', name: '' },
      { id: 'ENDWEMP001', section: 'regular', name: 'P. Ramalingeswara Rao', shift: { id: 'sm', name: 'Morning', start: '05:00', end: '13:00', days: [1,2,3,4,5,6] } },
      { id: 'ENDWEMP002', section: 'temple', name: 'U. Satish Sharma', shift: { id: 'sa', name: 'Afternoon', start: '15:00', end: '20:00' }, off: [0] },
      { id: 'ENDWEMP003', section: 'regular', name: 'P. Siddhartha Sharma', roster: { every: 7, from: '2026-11-25', steps: [{ id: 'sm', name: 'Morning', start: '05:00', end: '13:00' }, { id: 'sa', name: 'Afternoon', start: '13:00', end: '21:00' }] } },
      { id: 'ENDWEMP004', section: 'outsourcing', name: 'P. Ravi Teja', shift: { name: '', start: '09:00', end: '18:00' }, off: [0, 6] },
      { id: 'ENDWEMP005', section: 'temple', name: 'Lakshmi Devi', shift: { id: 'sn', name: 'Night', start: '21:00', end: '05:00' } },
      { id: 'ENDWEMP006', name: 'Shashikant', active: false } ] }))
    localStorage.setItem('geoziptagAttendance', JSON.stringify([
      { id: 'ENDWEMP003', section: 'regular', name: 'P. Siddhartha Sharma', section: 'regular', action: 'in', time: new Date().toISOString(), date: '28/11/2026', clock: '09:02:11', place: 'Narketpally', address: '', status: 'ON TIME' },
      { id: 'ENDWEMP001', section: 'regular', name: 'P. Ramalingeswara Rao', action: 'in', time: new Date().toISOString(), date: '28/11/2026', clock: '05:24:40', place: 'Nalgonda', status: 'LATE 24 MIN' },
      { id: 'ENDWEMP002', section: 'temple', name: 'U. Satish Sharma', action: 'weekoff', time: new Date(Date.now() - 864e5).toISOString(), date: '27/11/2026', clock: '10:00:00', place: '', status: 'WEEK OFF' },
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
  const at = (y, mo, d, h, mi) => p.evaluate(([y, mo, d, h, mi]) => { window.__now = new window.__Real(y, mo, d, h, mi).getTime() }, [y, mo, d, h, mi])
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { [...document.querySelectorAll('#singleList .single-item')].find(b => b.querySelector('.sid')?.textContent === id)?.click() }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  const openHub = async () => { await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500); await p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(1000) }
  const emps = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list)
  const secs = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagSections')))
  const rowsText = () => p.evaluate(() => [...document.querySelectorAll('#hubEmpList .emp-id')].map(e => e.textContent))
  await openHub()
  let sc = await secs()
  ok('the three sections made by the user are listed', sc.map(x => x.name).join('|') === 'Regular Staff|Temple Staff|Outsourcing Staff', JSON.stringify(sc))
  ok('Employees are grouped under section headings', await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .hub-section span')].map(e => e.textContent).join('|')) === 'Regular Staff|Temple Staff|Outsourcing Staff|Unassigned')
  // filter by a section
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-chip')].find(b => b.textContent.startsWith('Temple')).click()); await sleep(400)
  ok('the Temple Staff chip shows only its people', (await rowsText()).join() === 'ENDWEMP002,ENDWEMP005', (await rowsText()).join())
  ok('and the summary counts that section', await p.evaluate(() => /^2/.test(document.querySelector('#hubStats .stat b').textContent)))
  // edit an employee's section
  await p.evaluate(() => document.querySelector('#hubEmpList .alarm-row').click()); await sleep(600)
  ok('the editor has a Section choice with the three sections + Unassigned', await p.evaluate(() => [...document.getElementById('eeSection').options].map(o => o.text).join('|')) === 'Unassigned|Regular Staff|Temple Staff|Outsourcing Staff')
  await p.selectOption('#eeSection', 'outsourcing'); await p.click('#eeSave'); await sleep(600)
  ok('saving moves the person to Outsourcing Staff', (await emps()).find(e => e.id === 'ENDWEMP002').section === 'outsourcing')
  // bulk move with undo (All chip, Edit mode)
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-chip')].find(b => b.textContent.startsWith('All')).click()); await sleep(300)
  await p.evaluate(() => document.getElementById('hubEdit').click()); await sleep(400)
  ok('Edit mode shows the selection bar', await p.evaluate(() => !document.getElementById('hubBulk').hidden))
  await p.evaluate(() => { const rows = [...document.querySelectorAll('#hubEmpList .alarm-row')]; rows.filter(r => ['EMP001', 'ENDWEMP005', 'ENDWEMP006'].includes(r.querySelector('.emp-id').textContent)).forEach(r => r.click()) }); await sleep(300)
  ok('three people are selected', await p.evaluate(() => /3 selected/.test(document.getElementById('hubBulkCount').textContent)))
  await p.selectOption('#hubBulkSection', 'regular'); await sleep(600)
  const moved = await emps()
  ok('they all moved to Regular Staff', ['EMP001', 'ENDWEMP005', 'ENDWEMP006'].every(id => moved.find(e => e.id === id).section === 'regular'), JSON.stringify(moved.map(e => [e.id, e.section])))
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(500)
  const undone = await emps()
  ok('Undo puts them back', !undone.find(e => e.id === 'EMP001').section && undone.find(e => e.id === 'ENDWEMP005').section === 'temple')
  // inline editing on the chip row
  ok('the row is horizontal with a small edit button at its other end', await p.evaluate(() => { const row = document.getElementById('hubSections'), sc = row.querySelector('.sec-scroll').getBoundingClientRect(), m = row.querySelector('.sec-manage').getBoundingClientRect(); return getComputedStyle(row).flexDirection === 'row' && m.left >= sc.right - 2 && m.width <= 42 && Math.abs(m.top - sc.top) < 20 }))
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(400)
  ok('Edit turns every section into an editable name with a delete icon, plus Add', await p.evaluate(() => document.querySelectorAll('#hubSections .sec-chip.editing').length === 3 && document.querySelectorAll('#hubSections .sec-x').length === 3 && !!document.querySelector('#hubSections .sec-chip.add')))
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-chip.editing input')[0]; i.value = 'Regular (GIA) Staff'; i.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('renaming is saved and keeps the people (same id)', (await secs())[0].name === 'Regular (GIA) Staff' && (await emps()).find(e => e.id === 'ENDWEMP001').section === 'regular')
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-chip.editing input')[1]; i.value = 'regular (gia) staff'; i.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('a name another section already has is refused', (await secs())[1].name === 'Temple Staff' && await p.evaluate(() => document.querySelectorAll('#hubSections .sec-chip.editing input')[1].value) === 'Temple Staff')
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-chip.editing input')[1]; i.value = '   '; i.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('an empty name is refused', (await secs())[1].name === 'Temple Staff')
  await p.evaluate(() => document.querySelector('#hubSections .sec-chip.add').click()); await sleep(400)
  sc = await secs()
  ok('Add creates a section and puts the cursor in its name', sc.length === 4 && sc[3].name === 'New section' && await p.evaluate(() => document.activeElement?.value === 'New section'))
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-chip.editing input')[3]; i.value = 'Contract Staff'; i.dispatchEvent(new Event('change')) }); await sleep(300)
  await p.evaluate(() => document.querySelectorAll('#hubSections .sec-x')[2].click()); await sleep(500)   // delete Outsourcing Staff
  sc = await secs()
  ok('the delete icon removes that section', sc.map(s => s.name).join('|') === 'Regular (GIA) Staff|Temple Staff|Contract Staff', JSON.stringify(sc.map(s => s.name)))
  ok('its people became Unassigned, nobody was deleted', !(await emps()).find(e => e.id === 'ENDWEMP004').section && (await emps()).length === 7)
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(500)
  ok('Undo brings the section and its people back', (await secs()).some(s => s.id === 'outsourcing') && (await emps()).find(e => e.id === 'ENDWEMP004').section === 'outsourcing')
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(400)
  ok('the check button leaves edit mode: normal chips again', await p.evaluate(() => document.querySelectorAll('#hubSections .sec-chip.editing').length === 0 && document.querySelectorAll('#hubSections .sec-chip[aria-pressed]').length >= 4))
  // register per section
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=register]').click()); await sleep(600)
  ok('the Register shows all entries', await p.evaluate(() => document.querySelectorAll('#registerList .register-row').length) === 4)
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-chip')].find(b => b.textContent.startsWith('Outsourcing')).click()); await sleep(500)
  ok('the Outsourcing register shows only its entries', await p.evaluate(() => [...document.querySelectorAll('#registerList .register-row strong')].map(e => e.textContent.split(' ')[0]).join()) === 'ENDWEMP004')
  await p.click('#exportRegister'); await sleep(500)
  const csv = await p.evaluate(() => window.__csv)
  ok('CSV has a Section column and only that section', /Name,Section,Log/.test(csv) && /Outsourcing Staff/.test(csv) && !/Regular Staff/.test(csv), csv.split('\r\n')[1])
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

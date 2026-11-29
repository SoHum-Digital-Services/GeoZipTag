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
  const at = (y, mo, d, h, mi) => p.evaluate(([y, mo, d, h, mi]) => { window.__now = new window.__Real(y, mo, d, h, mi).getTime() }, [y, mo, d, h, mi])
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { [...document.querySelectorAll('#singleList .single-item')].find(b => b.querySelector('.sid')?.textContent === id)?.click() }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  const emps = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list)
  const secs = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagSections')))
  const ids = () => p.evaluate(() => [...document.querySelectorAll('#hubEmpList .emp-id')].map(e => e.textContent))
  const top = (label) => p.evaluate((l) => [...document.querySelectorAll('#hubSections .sec-line:not(.sub) .sec-chip')].find(b => b.textContent.startsWith(l)).click(), label)
  const subRow = () => p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip')].map(b => b.textContent.replace(/\d+$/, '')))
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500)
  await p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(1000)
  ok('no second row until a section with sub-sections is chosen', (await subRow()).length === 0)
  await top('Temple'); await sleep(400)
  ok('choosing Temple Staff shows its sub-sections: All, Kitchen, Security', (await subRow()).join('|') === 'All Temple Staff|Kitchen|Security|No sub-section', (await subRow()).join('|'))
  ok('and the whole section is listed, grouped under Temple Staff headings', (await ids()).join() === 'ENDWEMP006,ENDWEMP002,ENDWEMP005' || (await ids()).sort().join() === 'ENDWEMP002,ENDWEMP005,ENDWEMP006', (await ids()).join())
  ok('headings name the sub-section', (await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .hub-section span')].map(e => e.textContent).join('|'))).includes('Temple Staff › Kitchen'))
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip')].find(b => b.textContent.startsWith('Kitchen')).click()); await sleep(400)
  ok('the Kitchen chip shows only Kitchen people', (await ids()).join() === 'ENDWEMP002', (await ids()).join())
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip')].find(b => b.textContent.startsWith('No sub-section')).click()); await sleep(400)
  ok('No sub-section shows people of the section without one', (await ids()).join() === 'ENDWEMP006', (await ids()).join())
  // employee editor
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip')].find(b => b.textContent.startsWith('All Temple')).click()); await sleep(300)
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.querySelector('.emp-id').textContent === 'ENDWEMP006').click()); await sleep(600)
  ok('the editor shows a Sub-section choice for a section that has them', await p.evaluate(() => !document.getElementById('eeSubRow').hidden && [...document.getElementById('eeSub').options].map(o => o.text).join('|') === 'None|Kitchen|Security'))
  await p.selectOption('#eeSub', 'usecurity'); await p.click('#eeSave'); await sleep(600)
  ok('saving keeps the person in Temple Staff and sets the sub-section', (await emps()).find(e => e.id === 'ENDWEMP006').sub === 'usecurity')
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.querySelector('.emp-id').textContent === 'ENDWEMP006').click()); await sleep(600)
  await p.selectOption('#eeSection', 'regular'); await sleep(200)
  ok('changing the section resets the sub-section (Regular Staff has none, so the row hides)', await p.evaluate(() => document.getElementById('eeSubRow').hidden))
  await p.click('#eeSave'); await sleep(600)
  ok('so the person has no sub-section any more', !(await emps()).find(e => e.id === 'ENDWEMP006').sub && (await emps()).find(e => e.id === 'ENDWEMP006').section === 'regular')
  // inline editing of sub-sections
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(400)
  ok('Edit mode shows the sub-sections of the current section for editing', await p.evaluate(() => document.querySelector('#hubSections .sec-caption')?.textContent) === 'Sub-sections of Temple Staff')
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip.editing input')[0]; i.value = 'Temple Kitchen'; i.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('renaming a sub-section is saved (same id, people keep it)', (await secs())[1].subs[0].name === 'Temple Kitchen' && (await emps()).find(e => e.id === 'ENDWEMP002').sub === 'ukitchen')
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip.editing input')[1]; i.value = 'temple kitchen'; i.dispatchEvent(new Event('change')) }); await sleep(300)
  ok('a duplicate sub-section name is refused', (await secs())[1].subs[1].name === 'Security')
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip.add')][0].click()); await sleep(400)
  ok('Add sub-section creates one with the cursor in its name', (await secs())[1].subs.length === 3 && await p.evaluate(() => document.activeElement?.value === 'New sub-section'))
  await p.evaluate(() => document.querySelectorAll('#hubSections .sec-sub-wrap .sec-x')[2].click()); await sleep(400)
  ok('delete removes it again', (await secs())[1].subs.length === 2)
  await p.evaluate(() => document.querySelectorAll('#hubSections .sec-sub-wrap .sec-x')[0].click()); await sleep(500)   // delete Temple Kitchen
  ok('deleting a sub-section keeps its people in the section, without the sub-section', (await secs())[1].subs.length === 1 && !(await emps()).find(e => e.id === 'ENDWEMP002').sub && (await emps()).find(e => e.id === 'ENDWEMP002').section === 'temple')
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(500)
  ok('Undo brings the sub-section back with its people', (await secs())[1].subs.length === 2 && (await emps()).find(e => e.id === 'ENDWEMP002').sub === 'ukitchen')
  // editing another section's name chip switches the sub-section row
  await p.evaluate(() => { const i = document.querySelectorAll('#hubSections .sec-line:not(.sub) .sec-chip.editing input')[2]; i.focus() }); await sleep(300)
  ok('tapping another section name shows that section\'s (empty) sub-sections to add to', await p.evaluate(() => document.querySelector('#hubSections .sec-caption')?.textContent) === 'Sub-sections of Outsourcing Staff')
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(300)
  // deleting a section with sub-sections, then undo
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(300)
  await p.evaluate(() => document.querySelectorAll('#hubSections .sec-line:not(.sub) .sec-x')[1].click()); await sleep(500)
  ok('deleting Temple Staff removes it with its sub-sections; people become Unassigned', (await secs()).length === 2 && !(await emps()).find(e => e.id === 'ENDWEMP002').section && !(await emps()).find(e => e.id === 'ENDWEMP002').sub)
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(500)
  ok('Undo restores the section, its sub-sections and everyone\'s place', (await secs())[1].subs.length === 2 && (await emps()).find(e => e.id === 'ENDWEMP002').sub === 'ukitchen' && (await emps()).find(e => e.id === 'ENDWEMP005').sub === 'usecurity')
  await p.evaluate(() => document.querySelector('#hubSections .sec-manage').click()); await sleep(300)
  // bulk move into a sub-section
  await top('All'); await sleep(300)
  await p.evaluate(() => document.getElementById('hubEdit').click()); await sleep(400)
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].filter(r => ['EMP001'].includes(r.querySelector('.emp-id').textContent)).forEach(r => r.click())); await sleep(300)
  const opts = await p.evaluate(() => [...document.getElementById('hubBulkSection').options].map(o => o.text))
  ok('options include "Temple Staff › Security"', opts.includes('Temple Staff › Security'), opts.join('|'))
  await p.selectOption('#hubBulkSection', 'temple|usecurity'); await sleep(600)
  const mv = (await emps()).find(e => e.id === 'EMP001')
  ok('bulk move put the person in Temple Staff › Security', mv.section === 'temple' && mv.sub === 'usecurity', JSON.stringify(mv))
  await p.evaluate(() => document.getElementById('undoButton').click()); await sleep(400)
  ok('Undo moves them back', !(await emps()).find(e => e.id === 'EMP001').section)
  // register
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=register]').click()); await sleep(600)
  await top('Temple'); await sleep(400)
  ok('Temple Staff register includes its sub-sections\' entries', await p.evaluate(() => [...document.querySelectorAll('#registerList .register-row strong')].map(e => e.textContent.split(' ')[0]).join()) === 'ENDWEMP002')
  ok('and the second row appears on the Register page too', (await subRow()).some(x => x.includes('Kitchen')))
  await p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-sub-wrap .sec-chip')].find(b => b.textContent.includes('Kitchen')).click()); await sleep(400)
  await p.click('#exportRegister'); await sleep(500)
  const csv = await p.evaluate(() => window.__csv)
  ok('CSV for the Kitchen sub-section has the Sub-section column and only its rows', /Name,Section,Sub-section,Log/.test(csv) && /Temple Staff,Temple Kitchen,Week off/.test(csv) && !/Outsourcing/.test(csv), csv.split('\r\n')[1])
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

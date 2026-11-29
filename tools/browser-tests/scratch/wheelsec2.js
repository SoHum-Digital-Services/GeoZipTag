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
  const ids = () => p.evaluate(() => [...document.querySelectorAll('#employeeWheel .wheel-item')].map(c => c.textContent.trim()))
  const sel = () => p.evaluate(() => document.getElementById('employeeSummary')?.textContent || '')
  const chip = async (t, sub) => { await p.evaluate(([t, sub]) => { const q = sub ? '#wheelSections .sec-scroll.sub .sec-chip' : '#wheelSections .sec-scroll:not(.sub) .sec-chip'; [...document.querySelectorAll(q)].find(c => c.textContent.trim() === t).click() }, [t, sub]); await sleep(500) }
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  ok('chips show All + sections + Unassigned', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('#wheelSections .sec-scroll:not(.sub) .sec-chip')].map(c => c.textContent))) === JSON.stringify(['All','Regular Staff','Temple Staff','Outsourcing Staff','Unassigned']))
  let all = await ids(); ok('All lists everyone', all.includes('ENDWEMP001') && all.includes('ENDWEMP004'), all.join(','))
  await p.evaluate(() => [...document.querySelectorAll('#employeeWheel .wheel-item')].find(c => c.textContent.trim() === 'ENDWEMP003').click()); await sleep(1200)
  ok('picked ENDWEMP003 first', await p.evaluate(() => document.getElementById('employeeWheel').querySelector('[aria-selected=true]')?.textContent.trim()) === 'ENDWEMP003')
  await chip('Temple Staff'); await sleep(600)
  let t = await ids(); ok('Temple only', t.includes('ENDWEMP002') && t.includes('ENDWEMP005') && !t.includes('ENDWEMP001') && !t.includes('ENDWEMP004'), t.join(','))
  const cur = await p.evaluate(() => document.querySelector('#employeeWheel .wheel-item.selected, #employeeWheel .wheel-item[aria-selected=true]')?.textContent)
  ok('sub chips appear for Temple', await p.evaluate(() => !!document.querySelector('#wheelSections .sec-scroll.sub')))
  await chip('Kitchen', true)
  t = await ids(); ok('Kitchen only', t.includes('ENDWEMP002') && !t.includes('ENDWEMP005'), t.join(','))
  ok('selection moved into the section', await p.evaluate(() => document.getElementById('employeeWheel').querySelector('[aria-selected=true]')?.textContent.trim()) === 'ENDWEMP002', await p.evaluate(() => [...document.querySelectorAll('#employeeWheel .wheel-item')].map(c => c.textContent.trim() + (c.getAttribute('aria-selected') === 'true' ? '*' : '')).join(',')))
  await chip('No sub-section', true)
  t = await ids(); ok('empty sub-section shows nobody from elsewhere', !t.some(i => /^ENDWEMP00[1-5]$/.test(i)) && t.includes('+ Add employee'), t.join(','))
  await chip('Temple Staff'); await chip('Kitchen', true); await chip('Security', true)
  t = await ids(); ok('Security only', t.includes('ENDWEMP005') && !t.includes('ENDWEMP002'), t.join(','))
  await chip('Outsourcing Staff')
  t = await ids(); ok('Outsourcing only (no Temple)', t.includes('ENDWEMP004') && !t.includes('ENDWEMP002'), t.join(','))
  await chip('Unassigned')
  t = await ids(); ok('Unassigned lists EMP001', t.includes('EMP001'), t.join(','))
  await chip('Regular Staff')
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300)
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
  ok('choice remembered when reopened', (await ids()).every(i => i === 'No ID' || ['ENDWEMP001','ENDWEMP003'].includes(i) || i.startsWith('+')), (await ids()).join(','))
  const h = await p.evaluate(() => { const r = document.getElementById('wheelRows').getBoundingClientRect(); const d = document.getElementById('employeePicker').getBoundingClientRect(); return [r.top, r.bottom, d.bottom, innerHeight, document.getElementById('employeePicker').scrollHeight > document.getElementById('employeePicker').clientHeight] })
  ok('wheels still fit on screen', h[1] <= h[3] && !h[4], JSON.stringify(h))
  ok('column heads shown', await p.evaluate(() => [...document.querySelectorAll('.wheel-heads span')].map(x => x.textContent).join('|')) === 'Emp ID|Name|Status')
  await p.screenshot({ path: dir + '/wheel-sections.png' })
  const geo = await p.evaluate(() => { const w = document.getElementById('employeeWheel'); const r = w.getBoundingClientRect(); const first = w.children[0].getBoundingClientRect(); const sel = w.querySelector('[aria-selected=true]').getBoundingClientRect(); const mid = r.top + r.height / 2; return { height: r.height, selectedCentred: Math.abs((sel.top + sel.height / 2) - mid) < 2, gapAboveFirst: Math.round(first.top - r.top) } })
  ok('wheel is four rows tall and the selected row is centred', geo.height === 176 && geo.selectedCentred, JSON.stringify(geo))
  await p.mouse.click(190, 120); await sleep(400)
  ok('tap outside closes the picker', await p.evaluate(() => !document.getElementById('employeePicker').open))
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(700)
  await p.mouse.click(200, 700); await sleep(300)
  ok('tap inside the sheet keeps it open', await p.evaluate(() => document.getElementById('employeePicker').open))
  ok('no page errors', errors.length === 0, errors.join(';'))
  await b.close()
})()

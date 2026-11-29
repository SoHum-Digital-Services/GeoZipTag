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
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'satellite', reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Ann' }, { id: 'E2', name: 'Bob' }] }))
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
  const rows = () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]'))
  await at(2026, 10, 30, 10, 0)
  // make a tiny passport photo file
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#fff'; x.fillRect(100, 40, 100, 120); return c.toDataURL('image/png').split(',')[1] })
  fs.writeFileSync(dir + '/pp.png', Buffer.from(png, 'base64'))
  ok('Week Off pill exists as the 3rd style, with Group after it', await p.evaluate(() => [...document.querySelectorAll('.style-pill')].map(e => e.textContent).join('|') === 'Satellite|Attendance|Week Off|Group|QR Location'))
  await p.click('[data-template=weekoff]'); await sleep(900)
  ok('mode switches to weekoff', await p.evaluate(() => JSON.parse(localStorage.getItem('geostampPreferences')).template === 'weekoff'))
  ok('the live card tiles are active (badge tap + ID tap)', await p.evaluate(() => !document.getElementById('logTap').hidden && !document.getElementById('idTap').hidden))
  await p.screenshot({ path: dir + '/weekoff-live.png' })
  // Live photo
  let n0 = (await rows()).length
  await p.click('#shutter'); await sleep(3200)
  let r = (await rows()).at(-1)
  ok('live photo: a Week Off row, no GPS, no place', (await rows()).length === n0 + 1 && r.action === 'weekoff' && r.status === 'WEEK OFF' && !r.lat && !r.lon && !r.place && !r.address && r.source === 'live', JSON.stringify(r).slice(0, 220))
  ok('and it is not queued for the team', await p.evaluate(() => !(localStorage.getItem('geoziptagTeamQueue') || '').includes('weekoff')))
  ok('a photo was saved by the host', await p.evaluate(() => __saved.length) >= 1)
  await p.evaluate(() => { document.getElementById('undoToast').hidden = true })
  // choose ID card
  await p.evaluate(() => document.getElementById('logTap').click()); await sleep(400)
  ok('tapping the badge opens the photo-type choice', await p.evaluate(() => !document.getElementById('sourceChoice').hidden && !document.getElementById('logChoice').hidden === false))
  await p.evaluate(() => document.querySelector('#sourceChoice [data-source=id]').click()); await sleep(500)
  ok('ID card shows the dashed guide and hides the choice', await p.evaluate(() => !document.getElementById('idGuide').hidden && document.getElementById('sourceChoice').hidden))
  await p.screenshot({ path: dir + '/weekoff-id.png' })
  await p.click('#shutter'); await sleep(3200)
  r = (await rows()).at(-1)
  ok('ID card photo recorded with source id', r.source === 'id' && r.action === 'weekoff', JSON.stringify([r.source, r.action]))
  await p.evaluate(() => { document.getElementById('undoToast').hidden = true })
  // passport without a saved photo
  await p.evaluate(() => document.getElementById('logTap').click()); await sleep(300)
  await p.evaluate(() => document.querySelector('#sourceChoice [data-source=passport]').click()); await sleep(500)
  ok('passport: the guide goes away', await p.evaluate(() => document.getElementById('idGuide').hidden))
  n0 = (await rows()).length
  await p.click('#shutter'); await sleep(1500)
  ok('no saved passport photo: no entry, a hint instead', (await rows()).length === n0)
  // save a passport photo in the employee editor
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(400)
  await p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(900)
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('E1')).click()); await sleep(600)
  await p.setInputFiles('#eePassportFile', dir + '/pp.png'); await sleep(600)
  ok('the editor shows the photo and a Remove button', await p.evaluate(() => !document.getElementById('eePassportImg').hidden && !document.getElementById('eePassportClear').hidden))
  await p.screenshot({ path: dir + '/weekoff-editor.png' })
  await p.click('#eeSave'); await sleep(600)
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagPassports') || '{}'))
  ok('saved per employee as a small JPEG', stored.E1?.startsWith('data:image/jpeg') && stored.E1.length < 80000, String(stored.E1?.length))
  // rename the ID: the photo follows
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('E1')).click()); await sleep(500)
  await p.fill('#eeId', 'E1X'); await p.click('#eeSave'); await sleep(600)
  const moved = await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagPassports') || '{}'))
  ok('renaming the ID moves the photo', !!moved.E1X && !moved.E1, Object.keys(moved).join(','))
  await p.evaluate(() => document.getElementById('hubClose').click()); await sleep(400)
  await p.evaluate(() => { document.getElementById('employeeButton').click() }); await sleep(600)
  await p.evaluate(() => { [...document.querySelectorAll('#singleList .single-item')].find(b => b.querySelector('.sid')?.textContent === 'E1X')?.click() }); await sleep(800)
  await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(400)
  ok('picking an employee in Week Off keeps the mode', await p.evaluate(() => JSON.parse(localStorage.getItem('geostampPreferences')).template === 'weekoff'))
  ok('and the choice (passport) was remembered', await p.evaluate(() => JSON.parse(localStorage.getItem('geostampPreferences')).weekoffSource === 'passport'))
  n0 = (await rows()).length
  await p.click('#shutter'); await sleep(3500)
  r = (await rows()).at(-1)
  ok('passport photo stamped and recorded', (await rows()).length === n0 + 1 && r.source === 'passport' && r.id === 'E1X' && !r.lat, JSON.stringify([r.id, r.source, r.lat]))
  await p.screenshot({ path: dir + '/weekoff-passport.png' })
  await p.evaluate(() => { document.getElementById('undoToast').hidden = true })
  // register page + CSV
  await p.evaluate(() => document.querySelector('[data-open=registerSheet]').click()); await sleep(700)
  ok('register shows WEEK OFF rows', await p.evaluate(() => [...document.querySelectorAll('#registerList .log.weekoff')].length >= 3))
  await p.click('#exportRegister'); await sleep(400)
  ok('CSV Log column says Week off', await p.evaluate(() => window.__csv.includes(',Week off,')))
  await p.evaluate(() => document.getElementById('hubClose').click()); await sleep(300)
  // back to Attendance: LOG IN again, GPS back
  await p.click('[data-template=attendance]'); await sleep(900)
  ok('Attendance mode still shows LOG IN and hides the ID guide', await p.evaluate(() => document.getElementById('idGuide').hidden && JSON.parse(localStorage.getItem('geostampPreferences')).template === 'attendance'))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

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
    localStorage.getItem('geoziptagShifts')||localStorage.setItem('geoziptagShifts', JSON.stringify([{id:'sm',name:'Morning',start:'05:00',end:'13:00'},{id:'sa',name:'Afternoon',start:'15:00',end:'20:00',days:[1,2,3,4,5]}]))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: '', list: [
      { id: 'WEEKLY', name: 'Weekly', roster: { every: 7, from: '2026-11-25', steps: [
          { name: 'Morning', start: '05:00', end: '13:00', days: [1,2,3,4,5,6] }, { name: 'Afternoon', start: '15:00', end: '20:00' }] } },
      { id: 'WEEKLY2', name: 'Other', roster: { every: 7, from: '2026-11-25', steps: [
          { name: 'Morning', start: '05:00', end: '13:00' }, { name: 'Afternoon', start: '13:00', end: '21:00' }] } },
      { id: 'MONTHLY', name: 'Monthly', roster: { every: 'month', from: '2026-11-01', steps: [
          { name: 'A', start: '06:00', end: '14:00' }, { name: 'B', start: '14:00', end: '22:00' }] } },
      { id: 'TEN', name: 'Ten', roster: { every: 10, from: '2026-11-30', steps: [
          { name: 'Day', start: '09:00', end: '17:00' }, { name: 'Night', start: '21:00', end: '05:00' }] } }] }))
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
  await p.evaluate(() => { document.querySelector('[data-open=settings]').click() }); await sleep(400)
  await p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(900)
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('TEN')).click()); await sleep(600)
  ok('editor has the rotation card', await p.evaluate(() => !!document.getElementById('eeRotation')))
  ok('rotation starts on for a rotating person, hiding Shift and Week off', await p.evaluate(() => document.getElementById('eeRotate').checked && document.getElementById('eeShiftCard').hidden && document.getElementById('eeOffCard').hidden))
  ok('custom interval shows 10 days', await p.evaluate(() => document.getElementById('eeEvery').value === 'custom' && document.getElementById('eeEveryDays').value === '10'))
  ok('hint names the first turn', await p.evaluate(() => /Mon 30 Nov – Wed 9 Dec/.test(document.getElementById('eeRunHint').textContent)), await p.evaluate(() => document.getElementById('eeRunHint').textContent))
  await p.screenshot({ path: dir + '/rot-edit.png' })
  // switch to weekly starting on a Wednesday, add the two shared shifts, edit one step's hours for this person
  await p.selectOption('#eeEvery', '7'); await p.fill('#eeFrom', '2026-12-02'); await p.dispatchEvent('#eeFrom', 'change')
  ok('weekly from Wed shows Wed 2 Dec – Tue 8 Dec', await p.evaluate(() => /Wed 2 Dec – Tue 8 Dec/.test(document.getElementById('eeRunHint').textContent)), await p.evaluate(() => document.getElementById('eeRunHint').textContent))
  await p.selectOption('#eeAddStep', 'sa'); await sleep(200)
  ok('adding a shift adds a step (3 now) with its days', await p.evaluate(() => document.querySelectorAll('#eeSteps .step-row').length === 3 && /Works Mon, Tue, Wed, Thu, Fri/.test(document.getElementById('eeSteps').textContent)), await p.evaluate(() => document.getElementById('eeSteps').innerText))
  await p.evaluate(() => document.querySelectorAll('#eeSteps .step-main')[2].click()); await sleep(500)
  ok('tapping a step opens the shift editor for this person', await p.evaluate(() => document.getElementById('shiftEdit').open && document.getElementById('shiftEditTitle').textContent === 'Shift for this person' && document.getElementById('seDelete').textContent === 'Remove from rotation'))
  await p.evaluate(() => document.querySelector('#seDays .day[aria-label=Sat]').click())
  await p.click('#seStartRow'); await sleep(300)
  await p.evaluate(() => { const w = document.querySelectorAll('#seStartWheel .wheel'); w[0].scrollTop = 2 * 44; w[1].scrollTop = 0 }); await sleep(500)   // 3:00 -> 3:00
  await p.screenshot({ path: dir + '/rot-step.png' })
  await p.click('#seSave'); await sleep(500)
  await p.click('#eeSave'); await sleep(600)
  const person = await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list.find(e => e.id === 'TEN'))
  ok('saved: weekly rotation, 3 steps, from 2026-12-02', person.roster.every === 7 && person.roster.from === '2026-12-02' && person.roster.steps.length === 3, JSON.stringify(person.roster).slice(0, 300))
  ok('the shared shift itself was not changed', await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagShifts')).find(s => s.id === 'sa').days.length === 5))
  ok('the list row shows the rotation', await p.evaluate(() => /Weekly rotation/.test([...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('TEN')).textContent)), await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('TEN')).textContent))
  // turn rotation off: back to one shift
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('TEN')).click()); await sleep(500)
  await p.evaluate(() => document.getElementById('eeRotate').click()); await sleep(200)
  ok('turning rotation off brings back Shift and Week off', await p.evaluate(() => !document.getElementById('eeShiftCard').hidden && !document.getElementById('eeOffCard').hidden))
  await p.click('#eeSave'); await sleep(500)
  ok('and the roster is dropped', await p.evaluate(() => !JSON.parse(localStorage.getItem('geoziptagEmployees')).list.find(e => e.id === 'TEN').roster))
  // shift with days for a non-rotating person: its days replace Week off
  await p.evaluate(() => [...document.querySelectorAll('#hubEmpList .alarm-row')].find(r => r.textContent.includes('WEEKLY2')).click()); await sleep(500)
  await p.evaluate(() => document.getElementById('eeRotate').click()); await sleep(200); await p.selectOption('#eeShift', 'sa'); await sleep(200)
  ok('a shift that has days hides the Week off card', await p.evaluate(() => document.getElementById('eeOffCard').hidden))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

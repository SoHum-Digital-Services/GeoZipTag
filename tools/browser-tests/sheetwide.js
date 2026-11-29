const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]; const W = Number(process.argv[3] || 390)
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: W, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 }, deviceScaleFactor: 2 })
  await require('./mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(() => {
    const Real = Date
    class Fake extends Real { constructor(...a) { if (a.length) super(...a); else super(window.__now ?? Real.now()) } static now() { return window.__now ?? Real.now() } }
    window.Date = Fake; window.__Real = Real
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false }))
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
  const select = async (id) => { await p.evaluate((id) => { document.getElementById('employeeButton').click() }, id); await sleep(700); await p.evaluate((id) => { const w = document.getElementById('employeeWheel'); const i = [...w.children].findIndex(c => c.textContent.trim() === id); w.scrollTo({ top: i * 44 }) }, id); await sleep(800); await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(300) }
  const shoot = async () => { await p.click('#shutter'); await sleep(3200); await p.evaluate(() => { const t = document.getElementById('undoToast'); t.hidden = true }) ; return p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').at(-1)) }
  const wide = (sel) => p.evaluate((sel) => { const d = document.querySelector(sel); if (!d) return null; const els = [d, ...d.querySelectorAll('*')]; const over = els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && getComputedStyle(e).position !== 'fixed' && !e.closest('.sec-scroll') && !e.closest('[hidden]') && e.offsetParent !== null }).slice(0, 4).map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().left) + '..' + Math.round(e.getBoundingClientRect().right)); return { open: d.open, sw: d.scrollWidth, cw: d.clientWidth, docSw: document.documentElement.scrollWidth, over } }, sel)
  const fontSizes = () => p.evaluate(() => [...document.querySelectorAll('dialog input:not([type=radio]):not([type=checkbox]):not([type=file]):not([type=range]), dialog select, dialog textarea')].filter(e => e.offsetParent !== null).map(e => ({ id: e.id || e.name, type: e.type, size: parseFloat(getComputedStyle(e).fontSize) })).filter(x => x.size < 16))
  const checks = []
  const check = async (label, sel) => { const r = await wide(sel); const small = await fontSizes(); const bad = !r || r.sw > r.cw + 1 || r.docSw > W + 1 || (r.over && r.over.length) || small.length; ok(`${label} fits ${W}px wide and its fields are 16px+`, !bad, JSON.stringify({ r, small })) }
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500)
  await check('Settings', '#settings')
  await p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(900)
  await check('Attendance: Employees', '#attendanceHub')
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=shifts]').click()); await sleep(500)
  await check('Attendance: Shifts', '#attendanceHub')
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=register]').click()); await sleep(500)
  await check('Attendance: Register', '#attendanceHub')
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=team]').click()); await sleep(500)
  await check('Attendance: Team', '#attendanceHub')
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=employees]').click()); await sleep(500)
  await p.evaluate(() => document.getElementById('hubAdd').click()); await sleep(700)
  await p.evaluate(() => { document.getElementById('eeRotate').click() }); await sleep(300)
  await p.selectOption('#eeEvery', 'custom'); await sleep(200)
  await check('Employee editor (rotation, date and number fields open)', '#empEdit')
  await p.evaluate(() => document.getElementById('eeCancel').click()); await sleep(400)
  await p.evaluate(() => document.querySelector('.hub-tabs [data-tab=shifts]').click()); await sleep(400)
  await p.evaluate(() => document.getElementById('hubAdd').click()); await sleep(700)
  await check('Shift editor', '#shiftEdit')
  await p.evaluate(() => document.getElementById('seCancel').click()); await sleep(300)
  await p.evaluate(() => document.getElementById('hubClose').click()); await sleep(400)
  await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(800)
  await check('Employee wheels', '#employeePicker')
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

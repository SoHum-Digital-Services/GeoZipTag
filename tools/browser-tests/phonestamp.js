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
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: false, teamSend: 'auto', mirrorFront: true }))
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
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true, 3024, 4032), 30),
      composePhoto: window.__noPhone ? undefined : (id, options, overlay) => { (window.__composed = window.__composed || []).push({ id, options, overlay }); setTimeout(() => window.onStampedPhoto(id, !window.__phoneFails), 60) } }
  })



  const mode = process.argv[3] || 'ok'
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await ctx.route('**/rest/v1/rpc/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '1' }))
  await ctx.route('**/storage/v1/object/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await ctx.route('**/stamped-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/stamped.jpg') }))
  if (mode === 'fails') await p.addInitScript(() => { window.__phoneFails = true })
  if (mode === 'keep') await p.addInitScript(() => { const o = JSON.parse(localStorage.getItem('geostampPreferences')); o.keepOriginal = true; localStorage.setItem('geostampPreferences', JSON.stringify(o)) })
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  if (mode === 'nophone') await p.evaluate(() => { delete window.AndroidHost.composePhoto })
  const info = (b64) => { const buf = Buffer.from(b64, 'base64'); for (let i = 2; i < buf.length - 9;) { if (buf[i] !== 0xFF) { i++; continue } const m = buf[i + 1]; if (m >= 0xC0 && m <= 0xC2) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + buf.readUInt16BE(i + 2) } return [0, 0] }
  const shoot = async () => { await p.click('#shutter'); await sleep(7000) }
  await shoot()
  const composed = await p.evaluate(() => window.__composed || [])
  const timings = await p.evaluate(() => document.getElementById('photoTimings')?.textContent || '')
  const saved = await p.evaluate(() => __saved.at(-1))
  const rows = await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagAttendance') || '[]').length)
  if (mode === 'ok') {
    ok('the page asked the phone to stamp, once', composed.length === 1, String(composed.length))
    const o = JSON.parse(composed[0].options), strip = Buffer.from(composed[0].overlay, 'base64')
    ok('the crop is inside the 3024 x 4032 photo and keeps the 16:9 shape', o.cx >= 0 && o.cy >= 0 && o.cx + o.cw <= 3024 && o.cy + o.ch <= 4032 && Math.abs(o.cw / o.ch - 9 / 16) < 0.01, JSON.stringify(o))
    ok('the strip sits at the bottom and is as wide as the output', o.bandW === o.outW && o.bandY + o.bandH === o.outH && o.bandH < o.outH * 0.4, `${o.bandW}x${o.bandH} at ${o.bandY} of ${o.outW}x${o.outH}`)
    ok('the strip holds exactly width x height RGBA pixels', strip.length === o.bandW * o.bandH * 4, strip.length + ' vs ' + o.bandW * o.bandH * 4)
    let opaque = 0; for (let i = 3; i < strip.length; i += 4) if (strip[i] > 200) opaque++
    const share = opaque / (strip.length / 4)
    ok('it carries the stamp (some pixels solid, most of the strip clear above the card)', share > 0.03 && share < 0.9 && strip[3] === 0, share.toFixed(3))
    ok('the front camera is mirrored as in Settings', o.mirror === true)
    ok('the stamped photo from the phone is what gets saved', info(saved).join('x') === '1440x2560', info(saved).join('x'))
    ok('the register entry was recorded (4 rows were there already)', rows === 5, String(rows))
    ok('the timing line shows the phone doing the stamp', /stamp sent/.test(timings) && /stamped on phone/.test(timings), timings)
    // a group: the strip grows with the people box
    await p.evaluate(() => { document.querySelector('[data-template="group"]').click() }); await sleep(600)
    await p.evaluate(() => document.getElementById('employeeButton').click()); await sleep(900)
    await p.evaluate(() => document.getElementById('groupAll').click()); await sleep(300)
    await p.evaluate(() => document.getElementById('employeePicker').close()); await sleep(700)
    await shoot()
    const c2 = await p.evaluate(() => window.__composed)
    const o2 = JSON.parse(c2.at(-1).options)
    ok('a group photo sends a taller strip (the people box)', c2.length === 2 && o2.bandH > o.bandH * 1.3, `${o.bandH} -> ${o2.bandH}`)
  } else if (mode === 'fails') {
    ok('the phone failed, the page still made the stamped photo itself', composed.length === 1 && saved && /fallback/.test(timings), timings)
    ok('at the right size', info(saved).join('x') === '2268x4032' || info(saved)[0] > 1000, info(saved).join('x'))
    ok('and the register entry was recorded', rows === 5, String(rows))
  } else if (mode === 'keep') {
    ok('Keep original: the phone is not used (it would lose the unstamped copy)', composed.length === 0 && saved, String(composed.length))
  } else if (mode === 'nophone') {
    ok('an older Android app (no composePhoto): the page works as before', composed.length === 0 && saved && !/stamped on phone/.test(timings), timings)
  }
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()
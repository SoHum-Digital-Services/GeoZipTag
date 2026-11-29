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



  const slow = process.argv[3] === 'slow'
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await ctx.route('**/rest/v1/rpc/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '1' }))
  await ctx.route('**/storage/v1/object/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  if (slow) await p.addInitScript(() => {   // a phone that needs 0.8 s per megapixel for a JPEG
    const real = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (cb, type, q) { const mp = this.width * this.height / 1e6; real.call(this, blob => setTimeout(() => cb(blob), mp * 800), type, q) }
  })
  await p.goto('http://localhost:8783/index.html'); await sleep(8000)
  const size = (b64) => { const buf = Buffer.from(b64, 'base64'); for (let i = 2; i < buf.length - 9;) { if (buf[i] !== 0xFF) { i++; continue } const m = buf[i + 1]; if (m >= 0xC0 && m <= 0xC2) return buf.readUInt16BE(i + 7) * buf.readUInt16BE(i + 5); i += 2 + buf.readUInt16BE(i + 2) } return 0 }
  const shoot = async (wait) => { await p.click('#shutter'); await sleep(wait); const b64 = await p.evaluate(() => __saved.at(-1)); const t = await p.evaluate(() => document.getElementById('photoTimings')?.textContent || ''); return { mp: size(b64) / 1e6, t } }
  const enc = (t) => { const a = /stamped ([0-9.]+) s/.exec(t), b = /encoded ([0-9.]+) s/.exec(t); return a && b ? Number(b[1]) - Number(a[1]) : NaN }
  const r1 = await shoot(slow ? 16000 : 5000)
  const r2 = await shoot(slow ? 9000 : 5000)
  const r3 = await shoot(slow ? 9000 : 5000)
  console.log(`${slow ? 'slow' : 'fast'} phone: photo sizes ${r1.mp.toFixed(1)} / ${r2.mp.toFixed(1)} / ${r3.mp.toFixed(1)} MP, encode ${enc(r1.t).toFixed(1)} / ${enc(r2.t).toFixed(1)} / ${enc(r3.t).toFixed(1)} s`)
  if (slow) {
    ok('first photo is full size (nothing learned yet)', r1.mp > 8)
    ok('the next photo is fitted to this phone (about 3 MP)', r2.mp < 3.6 && r2.mp > 1.4, r2.mp.toFixed(2))
    ok('and its encode takes about 2.5 s instead of 7', enc(r2.t) < 3.6 && enc(r3.t) < 3.6, enc(r2.t).toFixed(1) + ' ' + enc(r3.t).toFixed(1))
    await p.evaluate(() => document.querySelector('[data-open="settings"]')?.click()); await sleep(700)
    ok('Settings explains the limit', await p.evaluate(() => { const h = document.getElementById('qualityHint'); return !h.hidden && /fitted to about/.test(h.textContent) }), await p.evaluate(() => document.getElementById('qualityHint').textContent))
    await p.evaluate(() => { const s = document.getElementById('photoQuality'); s.value = 'full'; s.dispatchEvent(new Event('change', { bubbles: true })) }); await sleep(400)
    ok('Full size removes the note', await p.evaluate(() => document.getElementById('qualityHint').hidden))
    await p.evaluate(() => document.getElementById('settings').close()); await sleep(500)
    const r4 = await shoot(16000)
    ok('Full size brings back the full picture', r4.mp > 8, r4.mp.toFixed(1))
  } else {
    ok('fast phone: every photo stays full size', r1.mp > 8 && r2.mp > 8 && r3.mp > 8)
  }
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()
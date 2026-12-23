// Sharing a photo or video sends a Google Maps link to its place: with the photo where the phone can (Android browser,
// Android app 1.34+), otherwise copied for pasting (iPhone, older app). No link for photos without a place.
const { chromium } = require('playwright'); const fs = require('fs')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const words = 'Location: https://www.google.com/maps/search/?api=1&query=17.176139%2C79.214361'
const name = 'GeoZipTag-2026-12-23T05-00-00-000Z'
const jpeg = fs.readFileSync(dir + '/native.jpg').toString('base64')

// host: undefined (browser), 'old' (app before 1.34) or 'new' (app with setShareText)
async function open(b, { ua, host, canText = true, copy = true, legacy = false, template = 'satellite', refuse = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'Asia/Kolkata', ...(ua ? { userAgent: ua } : {}) })
  await require('./mocks').prepare(ctx, dir)
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/native.jpg') }))
  await ctx.addInitScript(({ host, canText, copy, legacy, template, refuse }) => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ template, reviewAfter: false }))
    localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Ann' }] }))
    const pos = () => ({ coords: { latitude: 17.176139, longitude: 79.214361, accuracy: 8 }, timestamp: Date.now() })
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setInterval(() => ok(pos()), 400); setTimeout(() => ok(pos()), 50); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 40) }, clearWatch() {} } })
    window.__shared = []; window.__copied = []; window.__host = []
    Object.defineProperty(navigator, 'canShare', { value: d => !!d.files && (canText || !d.text) })
    Object.defineProperty(navigator, 'share', { value: async d => { if (refuse) throw new DOMException('no', 'NotAllowedError'); __shared.push({ keys: Object.keys(d).sort().join(), text: d.text, files: d.files?.map(f => f.name) }) } })
    Object.defineProperty(navigator, 'clipboard', { value: copy ? { writeText: async t => { __copied.push(t) } } : undefined })
    document.execCommand = c => { if (legacy && c === 'copy') __copied.push(document.activeElement.value); return legacy }
    if (!host) return
    const log = (...a) => { __host.push(a) }
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n) => log('photo', a, n), deletePhoto() {}, exportText() {}, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      videoBegin: (id, n) => log('videoBegin', n), videoChunk() {}, videoEnd: (id, a) => log('videoEnd', a),
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30) }
    if (host === 'new') window.AndroidHost.setShareText = (n, t) => log('text', n, t)
  }, { host, canText, copy, legacy, template, refuse })
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(1200)
  return p
}
// A photo kept from an earlier session, then the page opened again and that photo shown.
async function keep(p, record) {
  await p.evaluate(({ record, jpeg }) => new Promise((resolve, reject) => {
    const bytes = Uint8Array.from(atob(jpeg), c => c.charCodeAt(0))
    const open = indexedDB.open('geoziptag', 2)
    open.onsuccess = () => {
      const t = open.result.transaction('photos', 'readwrite'), blob = new Blob([bytes], { type: record.kind === 'video' ? 'video/mp4' : 'image/jpeg' })
      t.objectStore('photos').put({ date: Date.now(), jpeg: blob, thumbBlob: new Blob([bytes], { type: 'image/jpeg' }), kind: 'photo', saved: false, ...record })
      t.oncomplete = resolve; t.onerror = () => reject(t.error)
    }
    open.onerror = () => reject(open.error)
  }), { record, jpeg })
  await p.reload(); await sleep(2500)
}
async function share(p) {
  await p.evaluate(() => { document.getElementById('lastPhotoButton').click() }); await sleep(400)
  await p.evaluate(() => { __shared.length = __copied.length = __host.length = 0; document.getElementById('share').click() }); await sleep(900)
  return p.evaluate(() => ({ shared: __shared, copied: __copied, host: __host, status: document.getElementById('status').hidden ? '' : document.getElementById('status').textContent }))
}
const place = { lat: 17.176139, lon: 79.214361 }
;(async () => {
  const b = await chromium.launch()
  const errors = []
  const run = async (options, record) => { const p = await open(b, options); await keep(p, record); const r = await share(p); errors.push(...p.errors); await p.close(); return r }
  const photo = { name: `${name}.jpg`, snapshot: place }, video = { name: `${name}.mp4`, kind: 'video', snapshot: place }

  let r = await run({}, photo)
  ok('Android browser: photo and link go together', r.shared.length === 1 && r.shared[0].text === words && r.shared[0].files[0] === photo.name, JSON.stringify(r.shared))
  ok('Android browser: nothing is copied', !r.copied.length)
  r = await run({}, video)
  ok('Android browser: a video takes the link too', r.shared[0]?.text === words && r.shared[0].files[0] === video.name)
  r = await run({ canText: false }, photo)
  ok('a browser that cannot send both: photo alone, link copied', r.shared[0]?.keys === 'files' && r.copied[0] === words, JSON.stringify(r))

  r = await run({ ua: iPhone }, photo)
  ok('iPhone: the photo goes alone', r.shared.length === 1 && r.shared[0].keys === 'files', JSON.stringify(r.shared))
  ok('iPhone: the link is copied, and the app says so', r.copied.length === 1 && r.copied[0] === words && /Maps link copied/.test(r.status), r.status)
  r = await run({ ua: iPhone, copy: false }, photo)
  ok('iPhone, copying not possible: photo still shared, no false message', r.shared.length === 1 && !/copied/.test(r.status), r.status)

  for (const [label, record] of [['no place', { name: `${name}.jpg` }], ['a broken place', { name: `${name}.jpg`, snapshot: { lat: NaN, lon: 79 } }], ['an impossible place', { name: `${name}.jpg`, snapshot: { lat: 170, lon: 79 } }]]) {
    r = await run({}, record)
    const i = await run({ ua: iPhone }, record), a = await run({ host: 'new' }, record)
    ok(`photo with ${label}: shared with no link anywhere`, r.shared[0]?.keys === 'files' && !r.copied.length && i.shared[0]?.keys === 'files' && !i.copied.length && a.host.some(h => h[1] === 'share') && !a.host.some(h => h[0] === 'text') && !a.copied.length, JSON.stringify([r, i, a]).slice(0, 200))
  }

  r = await run({ host: 'new' }, photo)
  ok('app 1.34: link handed over before the photo, for that photo', r.host[0]?.join() === ['text', photo.name, words].join() && r.host[1]?.join() === ['photo', 'share', photo.name].join() && !r.copied.length, JSON.stringify(r.host))
  r = await run({ host: 'new' }, video)
  ok('app 1.34: the same for a video', r.host[0]?.join() === ['text', video.name, words].join() && r.host.at(-1).join() === 'videoEnd,share', JSON.stringify(r.host))
  r = await run({ host: 'old' }, photo)
  ok('older app: photo shared as before, link copied', r.host.length === 1 && r.host[0].join() === ['photo', 'share', photo.name].join() && r.copied[0] === words && /Maps link copied/.test(r.status), JSON.stringify(r))
  r = await run({ host: 'old', copy: false, legacy: true }, photo)
  ok('older app whose web view refuses the first way of copying: copied the older way', r.copied.length === 1 && r.copied[0] === words && /Maps link copied/.test(r.status), JSON.stringify(r))
  r = await run({ refuse: true }, photo)
  ok('sharing refused: the usual message', /Sharing is unavailable/.test(r.status), r.status)

  // Real captures: Satellite and Attendance stamps carry the place, a Week Off stamp does not.
  for (const template of ['satellite', 'attendance', 'weekoff']) {
    const p = await open(b, { host: 'new', template }); await sleep(5000)
    await p.click('#shutter'); await sleep(3500)
    r = await share(p)
    const text = r.host.find(h => h[0] === 'text')
    ok(`taken as ${template}: ${template === 'weekoff' ? 'no link' : 'link to where it was taken'}`, r.host.some(h => h[0] === 'photo' && h[1] === 'share') && (template === 'weekoff' ? !text : text?.[2] === words), JSON.stringify(r.host))
    errors.push(...p.errors); await p.close()
  }
  // Week Off from a file, straight after a GPS reading: the stamp hides the place, so no link either.
  {
    const p = await open(b, { template: 'weekoff' }); await sleep(3000)
    await p.setInputFiles('#file', dir + '/native.jpg'); await sleep(4500)
    r = await share(p)
    ok('Week Off photo from a file: no link', r.shared[0]?.keys === 'files' && !r.copied.length, JSON.stringify(r))
    errors.push(...p.errors); await p.close()
  }
  // The live map tap still opens the same address.
  {
    const p = await open(b, { host: 'new', template: 'satellite' }); await sleep(5000)
    await p.evaluate(() => { window.__opened = []; window.open = u => { __opened.push(u) }; document.getElementById('mapTap').click() }); await sleep(300)
    ok('live map tap opens the same Maps address', await p.evaluate(() => __opened[0]) === words.slice(10), await p.evaluate(() => __opened[0]))
    errors.push(...p.errors); await p.close()
  }
  ok('no page errors', !errors.length, errors.join('|').slice(0, 200))
  await b.close()
})()

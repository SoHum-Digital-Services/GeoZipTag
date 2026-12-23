// Property links without a browser: the real camera.js, index.html and p/view.js run in jsdom (a page simulated in Node, no
// drawing on a screen), talking to the real function and SQL served by supabase/functions/geoziptag-property/tests/local.ts.
// It checks what the pages do, not how they look. Needs: npm i jsdom fake-indexeddb @napi-rs/canvas, and local.ts running.
//   node propertylink-dom.js
const fs = require('fs'), path = require('path')
const { JSDOM } = require('jsdom'), { IDBFactory } = require('fake-indexeddb')
const { createCanvas, loadImage } = require('@napi-rs/canvas')
const web = path.join(__dirname, '../../../web'), SERVICE = 'http://127.0.0.1:8790', LIVE = 'https://ziebgspujtdzkiwyybsa.supabase.co'
const read = (file) => fs.readFileSync(path.join(web, file), 'utf8')
let failed = 0
const ok = (l, c, x = '') => { if (!c) failed++; console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : '')) }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const until = async (check, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await check()) return true; return false }

// ---- One simulated page ----
async function page(html, script, url, { stored = {}, photos = [], net, preview = false } = {}) {
  const errors = [], asked = []
  const dom = new JSDOM(html.replace(/<script[^>]*src=[^>]*><\/script>/g, ''), { url, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  w.addEventListener('error', e => errors.push(e.message))
  for (const [key, value] of Object.entries(stored)) w.localStorage.setItem(key, JSON.stringify(value))
  w.indexedDB = new IDBFactory()
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} })
  w.ResizeObserver = w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} }
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')) }
  for (const name of ['showPopover', 'hidePopover', 'scrollIntoView', 'scrollTo', 'animate']) w.Element.prototype[name] = function () {}
  w.HTMLMediaElement.prototype.pause = w.HTMLMediaElement.prototype.load = function () {}
  w.HTMLMediaElement.prototype.play = async function () {}
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}
  w.structuredClone = structuredClone; w.Blob = Blob; w.File = File; w.TextEncoder = TextEncoder
  w.confirm = () => true; w.scrollTo = () => {}
  // Real JPEG work for the copies that are sent.
  w.HTMLCanvasElement.prototype.getContext = function () { this.__c = createCanvas(this.width || 1, this.height || 1); return this.__c.getContext('2d') }
  w.HTMLCanvasElement.prototype.toBlob = function (done, type, quality) { this.__c.encode('jpeg', Math.round((quality ?? .8) * 100)).then(data => done(new Blob([data], { type: 'image/jpeg' }))) }
  w.createImageBitmap = async (blob) => loadImage(Buffer.from(await blob.arrayBuffer()))
  w.fetch = async (input, init = {}) => {
    const address = String(input)
    if (!address.startsWith(`${LIVE}/functions/v1/geoziptag-property`)) throw new TypeError('offline')
    const call = { headers: init.headers || {}, size: init.body?.size, json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined }
    asked.push(call)
    const refused = net?.(call, asked)
    if (refused === 'offline') throw new TypeError('offline')
    if (refused) return new Response(JSON.stringify(refused.body), { status: refused.status })
    return fetch(SERVICE, init)
  }
  if (preview) w.AndroidHost = { updateInfo: () => '{"channel":"preview"}', exportPhoto() {} }
  if (photos.length) await new Promise((resolve, reject) => {   // the photos the phone kept
    const request = w.indexedDB.open('geoziptag', 2)
    request.onupgradeneeded = () => { request.result.createObjectStore('photos', { keyPath: 'name' }); request.result.createObjectStore('uploads') }
    request.onsuccess = () => { const t = request.result.transaction('photos', 'readwrite'); photos.forEach(p => t.objectStore('photos').put(p)); t.oncomplete = () => { request.result.close(); resolve() } }
    request.onerror = reject
  })
  w.eval(script)
  const $ = id => w.document.getElementById(id)
  return { w, $, asked, errors, click: el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })) }
}
const app = `(() => { const qrcode = () => ({ addData() {}, make() {}, getModuleCount: () => 1, isDark: () => false }); window.tzlookup = () => 'Asia/Kolkata';\n${read('camera.js').replace(/^import .*$/m, '')}
  window.__test = { photoHistory, propertyPhotos, chosen: () => propertyChosen, view: entry => { setCurrentPhoto(entry); showReview() }, demo: v => { demoOn = v } } })()`
const viewer = `(() => { ${read('p/view.js')} })()`

const jpeg = async (width, height, color) => { const c = createCanvas(width, height), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, width, height); return new Blob([await c.encode('jpeg', 90)], { type: 'image/jpeg' }) }
const home = { lat: 17.194661, lon: 79.198545 }, far = { lat: 17.24, lon: 79.25 }
const address = { street: 'Medarametla Road', city: 'Narketpally', state: 'Telangana', postcode: '508254', country: 'India' }
const photo = async (n, more = {}) => ({ name: `GeoZipTag-${n}.jpg`, date: Date.UTC(2026, 11, 23, 5, n), kind: 'photo', style: 'satellite', snapshot: { ...home, lat: home.lat + n * 1e-5 }, address, saved: true, jpeg: await jpeg(1836, 3264, `hsl(${n * 30} 60% 50%)`), ...more })

;(async () => {
  const six = await Promise.all([1, 2, 3, 4, 5, 6].map(n => photo(n)))
  const others = [await photo(7, { snapshot: far }), await photo(8, { style: 'attendance' }), await photo(9, { style: undefined }), await photo(10, { style: undefined }), await photo(11, { kind: 'video' }), await photo(12, { style: 'group' })]
  const stored = { geoziptagAttendance: [{ id: 'E1', action: 'in', time: '2026-12-23T05:10:00Z', file: 'GeoZipTag-10.jpg' }] }
  const it = await page(read('index.html'), app, 'https://app.geoziptag.com/', { stored, photos: [...six, ...others] })
  const { w, $, asked, click } = it
  ok('the kept photos load', await until(() => w.__test.photoHistory.length === 12), String(w.__test.photoHistory.length))
  const names = () => w.__test.propertyPhotos().map(p => +p.name.match(/-(\d+)\./)[1])
  ok('staff photos and videos are never offered', names().join() === '1,2,3,4,5,6,7,9', names().join())
  const at = n => w.__test.photoHistory.find(p => p.name === `GeoZipTag-${n}.jpg`)
  w.__test.view(at(8)); ok('no property button on a staff photo', $('propertyLink').hidden)
  w.__test.view(at(3)); ok('the button shows on a property photo', !$('propertyLink').hidden)
  click($('propertyLink'))
  const ticked = () => [...$('propertyGrid').children].filter(t => t.getAttribute('aria-pressed') === 'true').length
  ok('the six photos of the same place are ticked; the far one and the older unknown one are not', $('propertySheet').open && ticked() === 6 && $('propertyGrid').children.length === 8, String(ticked()))
  ok('nothing has been sent yet', asked.length === 0)
  ok('the button says what it does', $('propertySend').textContent === 'Put 6 photos online and make the link', $('propertySend').textContent)
  click($('propertyGrid').children[6]); ok('a far photo gives a warning', !$('propertySpread').hidden && /km apart/.test($('propertySpread').textContent), $('propertySpread').textContent)
  click($('propertyGrid').children[6]); ok('and it goes when unticked', $('propertySpread').hidden)
  $('propertyTitle').value = '2 BHK <img src=x> house for rent'
  const submit = () => $('propertyForm').dispatchEvent(new w.Event('submit', { cancelable: true }))
  submit(); submit()   // a double tap
  ok('the link is made', await until(() => /ready/.test($('propertyDone').textContent)), $('propertyStatus').textContent)
  ok('one link, six photos, one publish', asked.filter(a => a.json?.action === 'create').length === 1 && asked.filter(a => a.size).length === 6 && asked.filter(a => a.json?.action === 'publish').length === 1)
  ok('copies are smaller', asked.filter(a => a.size).every(a => a.headers['x-photo'].split(',')[2] === '1600' && a.size < 1.5e6), asked.filter(a => a.size)[0].headers['x-photo'])
  const url = w.document.querySelector('.property-url').href, whatsapp = new URL(w.document.querySelector('.property-actions .primary').href)
  ok('the link is on the app address, secret after the #', /^https:\/\/app\.geoziptag\.com\/p\/#[A-Za-z0-9_-]{22}$/.test(url), url.replace(/#.*/, '#…'))
  ok('WhatsApp gets the name and the link', whatsapp.host === 'wa.me' && whatsapp.searchParams.get('text') === `2 BHK <img src=x> house for rent\n${url}`)
  ok('the name is shown as text, not as a page part', !w.document.querySelector('.property-card img'))

  const see = async (address, more) => { const v = await page(read('p/index.html'), viewer, address, more); await until(() => !v.$('status').textContent.startsWith('Opening')); return v }
  let v = await see(url)
  ok('the page shows all six photos, the name, the address and the map button', v.$('photos').querySelectorAll('img').length === 6 && v.$('title').textContent === '2 BHK <img src=x> house for rent' && /Narketpally/.test(v.$('place').textContent) && !v.$('maps').hidden, v.$('place').textContent + ' ' + v.$('status').textContent)
  ok('the map button opens this place', new URL(v.$('maps').href).searchParams.get('query') === '17.194671,79.198545', v.$('maps').href)
  ok('it says how many and when', v.$('count').textContent === '6 photos · taken 23 December 2026', v.$('count').textContent)
  const first = v.$('photos').querySelector('img')
  const file = await fetch(first.src.replace('https://project.example', SERVICE)); const seen = await loadImage(Buffer.from(await file.arrayBuffer()))
  ok('the photo behind it is the real one, whole', seen.width === 900 && seen.height === 1600, `${seen.width}x${seen.height}`)
  v.click(v.$('photos').children[2]); ok('a tap opens the photos full screen', v.$('viewer').open && v.$('strip').children.length === 6)
  v.click(v.$('report')); ok('Report this page names the page', decodeURIComponent(v.$('report').href).includes(url))
  ok('no page errors', !v.errors.length && !it.errors.length, [...v.errors, ...it.errors].join('|'))
  v = await see('https://app.geoziptag.com/p/#' + 'A'.repeat(22)); ok('a wrong link says so and shows nothing', /no longer works/.test(v.$('status').textContent) && v.$('head').hidden && v.$('again').hidden)
  v = await see('https://app.geoziptag.com/p/'); ok('a cut-off link says so', /not complete/.test(v.$('status').textContent))
  v = await see(url, { net: () => 'offline' }); ok('no internet: says so and offers Try again', /Check the internet/.test(v.$('status').textContent) && !v.$('again').hidden)

  // Reopened from Settings, then deleted.
  $('propertySheet').close(); click($('propertyRow'))
  ok('Settings lists the link, form tucked away', w.document.querySelectorAll('.property-card').length === 1 && $('propertyForm').hidden && !$('propertyNew').hidden && $('propertySummary').textContent === '1 link')
  click(w.document.querySelector('.property-delete'))
  ok('delete removes it from the list', await until(() => !w.document.querySelector('.property-card')))
  v = await see(url); ok('and the link stops working', /no longer works/.test(v.$('status').textContent))

  // A connection that drops once is retried; one that stays down leaves no half link.
  let drops = 1
  const shaky = await page(read('index.html'), app, 'https://app.geoziptag.com/', { photos: six.slice(0, 2), net: call => call.size && drops-- > 0 ? 'offline' : undefined })
  await until(() => shaky.w.__test.photoHistory.length === 2); shaky.w.__test.view(shaky.w.__test.photoHistory[0]); shaky.click(shaky.$('propertyLink'))
  shaky.$('propertyForm').dispatchEvent(new shaky.w.Event('submit', { cancelable: true }))
  ok('a dropped photo is sent again by itself', await until(() => /ready/.test(shaky.$('propertyDone').textContent)), shaky.$('propertyStatus').textContent)
  const full = await page(read('index.html'), app, 'https://app.geoziptag.com/', { photos: six.slice(0, 2), preview: true, net: call => call.size ? { status: 409, body: { error: 'The online photo space is full right now. Please try again another day.' } } : undefined })
  await until(() => full.w.__test.photoHistory.length === 2); full.w.__test.view(full.w.__test.photoHistory[0]); full.click(full.$('propertyLink'))
  full.$('propertyForm').dispatchEvent(new full.w.Event('submit', { cancelable: true }))
  ok('a refusal is shown and nothing is listed', await until(() => /space is full.*No link was made/.test(full.$('propertyStatus').textContent)) && !full.w.document.querySelector('.property-card'), full.$('propertyStatus').textContent)
  ok('what was started is removed', await until(() => full.asked.at(-1).json?.action === 'delete'))
  full.w.__test.demo(true); full.w.__test.view(full.w.__test.photoHistory[0]); ok('hidden during the tour with demo people', full.$('propertyLink').hidden)
  const kept = [{ link: 'A'.repeat(22), key: 'k', title: 'Old', photos: 2, until: '2026-01-01T00:00:00Z' }, { link: 'B'.repeat(22), key: 'k', title: 'New', photos: 1, until: '2099-01-01T00:00:00Z' }]
  const pre = await page(read('index.html'), app, 'https://app.geoziptag.com/', { preview: true, stored: { geoziptagPropertyLinks: kept } })
  ok('links that have run out leave the list; a preview phone uses the preview page', pre.w.document.querySelectorAll('.property-card').length === 1 && pre.w.document.querySelector('.property-url').href.startsWith('https://app.geoziptag.com/preview/p/#'))
  console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0)
})().catch(error => { console.log('FAIL stopped:', error.stack); process.exit(1) })

// Pro by purchase (Settings > Pro): hidden without the billing bridge, price from the bridge, buy / restore / move,
// every server error, and no purchase token anywhere on the page, in storage or in the console. The server and the Play
// bridge are fakes; nothing here talks to Google or to a live SoHum service. The page is served with ENTITLEMENTS_LIVE
// switched on and the test's own public key swapped in (in the response only; the file on disk is not touched).
const { chromium } = require('playwright')
const { webcrypto } = require('crypto')
const fs = require('fs'), path = require('path')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const TOKEN = 'SECRET-PURCHASE-TOKEN-' + Math.random().toString(36).slice(2)
const KEY_ID = 'key-2026-11'
const b64url = (b) => Buffer.from(b).toString('base64url')
let keys
async function envelope(installId, over = {}) {
  const now = Date.now(), iso = (t) => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z')
  const payload = { schema: 'sohum.geoziptag.entitlement.payload/1', subject: { kind: 'install', id: installId }, plan: 'pro', source: 'store',
    starts_at: iso(now - 1000), ends_at: null, enabled: true, issued_at: iso(now), check_after: iso(now + 86400e3), grace_until: iso(now + 7 * 86400e3), key_id: KEY_ID, ...over }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, bytes))
  return { schema: 'sohum.geoziptag.entitlement.signed/1', alg: 'ES256', key_id: KEY_ID, payload_b64: b64url(bytes), signature_b64: b64url(sig) }
}
const web = path.join(__dirname, '..', '..', 'web')
// replies: a function (action, body) => { status, body } the test sets per scenario
async function open(b, { bridge = 'full', device = 'phone', price = '₹149.00', queryFails = false, replies } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await require('./mocks').prepare(ctx, dir, { mode: 'fast' })
  const spki = Buffer.from(await webcrypto.subtle.exportKey('spki', keys.publicKey)).toString('base64')
  let source = fs.readFileSync(path.join(web, 'camera.js'), 'utf8')
  source = source.replace('const ENTITLEMENTS_LIVE = false', 'const ENTITLEMENTS_LIVE = true').replace(/public_key_b64: '[^']+'/, `public_key_b64: '${spki}'`)
  await ctx.route('**/camera.js', r => r.fulfill({ contentType: 'text/javascript', body: source }))
  const seen = []
  await ctx.route('https://ziebgspujtdzkiwyybsa.supabase.co/**', async route => {
    const action = route.request().url().split('/').pop(), body = JSON.parse(route.request().postData() || '{}')
    seen.push({ action, body })
    const r = await replies(action, body, seen)
    if (r === 'abort') return route.abort()
    route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) })
  })
  await ctx.addInitScript(({ bridge, device, price, TOKEN, queryFails }) => {
    window.__ads = []; window.__bill = { query: queryFails ? { ok: false, error: 'UNAVAILABLE' } : { ok: true, product_id: 'remove_ads', price, device_class: device }, buy: { ok: true, product_id: 'remove_ads', purchase_token: TOKEN },
      restore: { ok: true, purchases: [{ product_id: 'remove_ads', purchase_token: TOKEN }] }, calls: [] }
    const answer = (name) => (id) => { __bill.calls.push(name); setTimeout(() => window.onBillingResult(id, JSON.stringify(__bill[name.replace('billing', '').toLowerCase()])), 5) }
    const host = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {}, cameraStart() {}, checkForUpdates() {}, applyUpdate() {}, otaConfirm() {},
      adShow() { __ads.push('show') }, adHide() { __ads.push('hide') },
      updateInfo: () => JSON.stringify({ app: '1.31', updates: true, web: '26.12.13-0000', pending: false, pendingLabel: '', channel: 'live' }) }
    if (bridge === 'full') Object.assign(host, { billingQuery: answer('billingQuery'), billingBuy: answer('billingBuy'), billingRestore: answer('billingRestore') })
    if (bridge === 'partial') host.billingQuery = answer('billingQuery')
    if (bridge !== 'none') window.AndroidHost = host
    else window.AndroidHost = undefined
    window.__logs = []
    for (const k of ['log', 'info', 'warn', 'error', 'debug']) { const o = console[k]; console[k] = (...a) => { __logs.push(a.map(String).join(' ')); o.apply(console, a) } }
  }, { bridge, device, price, TOKEN, queryFails })
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.seen = seen
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(1500)
  return p
}
const hid = (p, id) => p.evaluate(i => document.getElementById(i).hidden, id)
const text = (p, id) => p.evaluate(i => document.getElementById(i).textContent, id)
const click = async (p, id) => { await p.evaluate(i => document.getElementById(i).click(), id); await p.waitForTimeout(400) }
const everything = (p) => p.evaluate(() => document.documentElement.outerHTML + JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + __logs.join('\n'))
const good = async (_a, body) => ({ status: 200, body: { success: true, data: await envelope(body.install_id) } })
const fail = (status, code) => async () => ({ status, body: { success: false, error: { code, message_en: 'x' } } })
;(async () => {
  keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const b = await chromium.launch()
  const allPages = []
  const rows = ['buyRow', 'restoreRow', 'moveRow']

  // 1. hidden without the bridge
  for (const bridge of ['none', 'partial']) {
    const p = await open(b, { bridge, replies: good }); allPages.push(p)
    ok(`${bridge === 'none' ? 'no bridge (older build, browser, iPhone)' : 'only some bridge functions'}: buy, restore and move rows hidden`, (await Promise.all(rows.map(r => hid(p, r)))).every(Boolean))
    ok(`${bridge}: the Pro group and Redeem code are still there`, !(await hid(p, 'proGroup')))
    ok(`${bridge}: no billing call, no server call`, p.seen.length === 0)
  }

  // 2. with the bridge: price from the bridge, nothing hard-coded
  let p = await open(b, { replies: good }); allPages.push(p)
  ok('bridge: Remove ads and Restore rows shown, Move hidden', !(await hid(p, 'buyRow')) && !(await hid(p, 'restoreRow')) && (await hid(p, 'moveRow')))
  ok('price is the one the bridge returned', (await text(p, 'buySummary')).includes('₹149.00') && !(await text(p, 'buySummary')).includes('99'), await text(p, 'buySummary'))
  ok('free status in plain words', /free version/i.test(await text(p, 'proStatus')), await text(p, 'proStatus'))
  ok('nothing was sent to the server just by opening the app', p.seen.length === 0)

  // 3. buy
  await click(p, 'buyRow')
  const v = p.seen.find(s => s.action === 'verify_store_purchase')
  ok('buy sends verify_store_purchase once', p.seen.filter(s => s.action === 'verify_store_purchase').length === 1)
  ok('with install_id, platform, product_id, token, device_class and no move', !!v && v.body.platform === 'google' && v.body.product_id === 'remove_ads' && v.body.purchase_token === TOKEN && v.body.device_class === 'phone' && /^[0-9a-f-]{36}$/.test(v.body.install_id) && !('move' in v.body), JSON.stringify(Object.keys(v?.body || {})))
  ok('Pro from Play is shown, with what "ends" means', /Google Play purchase/.test(await text(p, 'proStatus')) && /no end date/.test(await text(p, 'proStatus')) && /refunds or cancels/.test(await text(p, 'proStatus')), await text(p, 'proStatus'))
  ok('buy row is gone once Pro is on, and the thank-you shows', (await hid(p, 'buyRow')) && /Ads are off/.test(await text(p, 'billingStatus')))
  ok('Pro hides the banner', await p.evaluate(() => document.getElementById('adSlot').hidden))
  ok('the stored entitlement is the signed envelope (no token)', await p.evaluate(() => /payload_b64/.test(localStorage.getItem('geoziptagEntitlement'))))
  ok('no token in the page, storage or console', !(await everything(p)).includes(TOKEN))
  ok('a daily re-check after reload still shows Pro (stored, verified again)', await (async () => { await p.reload(); await p.waitForTimeout(1500); return /Google Play purchase/.test(await text(p, 'proStatus')) })())

  // 4. SLOT_TAKEN then move
  let moved = 0
  p = await open(b, { replies: async (a, body) => a === 'verify_store_purchase' ? (body.move === true ? (moved++, good(a, body)) : fail(409, 'SLOT_TAKEN')()) : good(a, body) }); allPages.push(p)
  await click(p, 'restoreRow')
  ok('restore sends no move', p.seen.length === 1 && !('move' in p.seen[0].body))
  ok('SLOT_TAKEN: the Move row appears, with a plain explanation, and Pro is not on', !(await hid(p, 'moveRow')) && /another phone/.test(await text(p, 'billingStatus')) && /free version/.test(await text(p, 'proStatus')), await text(p, 'billingStatus'))
  ok('nothing is moved by itself', moved === 0 && p.seen.length === 1)
  await click(p, 'restoreRow')
  ok('restoring again still does not send move', p.seen.length === 2 && !('move' in p.seen[1].body) && moved === 0)
  await p.evaluate(() => { const m = document.getElementById('moveRow'); m.click(); m.click() }); await p.waitForTimeout(500)
  ok('one tap on Move sends move: true, once (a double tap sends one request)', moved === 1 && p.seen.filter(s => s.body.move === true).length === 1)
  ok('then Pro is on and the Move row is gone', /Google Play purchase/.test(await text(p, 'proStatus')) && (await hid(p, 'moveRow')))
  ok('no token in the page, storage or console', !(await everything(p)).includes(TOKEN))

  // 4b. tablet
  p = await open(b, { device: 'tablet', replies: fail(409, 'SLOT_TAKEN') }); allPages.push(p)
  await click(p, 'restoreRow')
  ok('tablet: device_class tablet is sent and the wording says tablet', p.seen[0].body.device_class === 'tablet' && /tablet/.test(await text(p, 'moveTitle')) && /another tablet/.test(await text(p, 'billingStatus')))
  await click(p, 'moveRow')
  ok('a failed move does not leave the Move row to be tapped again', await hid(p, 'moveRow'))

  // 5. every error
  const cases = [
    ['PURCHASE_NOT_VALID', fail(422, 'PURCHASE_NOT_VALID'), /doesn't show a valid purchase/],
    ['PURCHASE_PENDING', fail(409, 'PURCHASE_PENDING'), /still pending/],
    ['STORE_UNAVAILABLE', fail(503, 'STORE_UNAVAILABLE'), /Google Play couldn't be reached/],
    ['429', fail(429, 'RATE_LIMITED'), /Too many tries/],
    ['network error', async () => 'abort', /Couldn't reach SoHum/],
    ['garbage reply', async () => ({ status: 200, body: { success: true, data: { schema: 'nope' } } }), /Couldn't reach SoHum/],
    ['reply signed for another install', async () => ({ status: 200, body: { success: true, data: await envelope('11111111-1111-4111-8111-111111111111') } }), /Couldn't reach SoHum/]
  ]
  for (const [name, replies, re] of cases) {
    p = await open(b, { replies }); allPages.push(p)
    await click(p, 'buyRow')
    const say = await text(p, 'billingStatus')
    ok(`${name}: plain message, still free, rows stay`, re.test(say) && /free version/.test(await text(p, 'proStatus')) && !(await hid(p, 'restoreRow')), say)
    ok(`${name}: no token shown or logged`, !(await everything(p)).includes(TOKEN))
  }
  p = await open(b, { replies: fail(503, 'NOT_CONFIGURED') }); allPages.push(p)
  await click(p, 'buyRow')
  ok('NOT_CONFIGURED: "not available yet", and the buy, restore and move rows hide', /isn't available yet/.test(await text(p, 'billingStatus')) && (await Promise.all(rows.map(r => hid(p, r)))).every(Boolean), await text(p, 'billingStatus'))

  // 6. bridge-side failures never call the server
  for (const [name, buy, re] of [['USER_CANCELED', { ok: false, error: 'USER_CANCELED' }, /No purchase was made/], ['ITEM_ALREADY_OWNED', { ok: false, error: 'ITEM_ALREADY_OWNED' }, /Restore purchase/], ['unknown code', { ok: false, error: 'WHATEVER' }, /Something went wrong/]]) {
    p = await open(b, { replies: good }); allPages.push(p)
    await p.evaluate(x => { __bill.buy = x }, buy)
    await click(p, 'buyRow')
    ok(`bridge ${name}: message, no server call`, re.test(await text(p, 'billingStatus')) && p.seen.length === 0, await text(p, 'billingStatus'))
  }
  p = await open(b, { replies: good }); allPages.push(p)
  await p.evaluate(() => { __bill.restore = { ok: true, purchases: [] } })
  await click(p, 'restoreRow')
  ok('restore with nothing to restore: says so, no server call', /No purchase was found/.test(await text(p, 'billingStatus')) && p.seen.length === 0)
  p = await open(b, { replies: good, queryFails: true }); allPages.push(p)
  ok('Play not usable (query fails): buy row stays hidden, restore row explains on tap', (await hid(p, 'buyRow')))
  await click(p, 'restoreRow')
  ok('and nothing is sent to the server', p.seen.length === 0 && /isn't available/.test(await text(p, 'billingStatus')))

  // 7. status from codes
  const codeEnds = new Date(Date.now() + 5 * 86400e3).toISOString().replace(/\.\d+Z$/, 'Z')
  p = await open(b, { bridge: 'none', replies: async (a, body) => ({ status: 200, body: { success: true, data: await envelope(body.install_id, { source: 'coupon', ends_at: codeEnds, grace_until: codeEnds }) } }) }); allPages.push(p)
  await p.evaluate(() => { document.getElementById('redeemCode').value = 'HQ7K-M2WD'; document.getElementById('redeemForm').requestSubmit() }); await p.waitForTimeout(600)
  ok('Pro from a code: says so and when it ends', /Pro from a code\. It ends on/.test(await text(p, 'proStatus')), await text(p, 'proStatus'))
  ok('code path unchanged: banner hidden, billing rows still hidden without the bridge', await p.evaluate(() => document.getElementById('adSlot').hidden) && (await Promise.all(rows.map(r => hid(p, r)))).every(Boolean))
  // bridge + code Pro: no buy row
  p = await open(b, { replies: async (a, body) => ({ status: 200, body: { success: true, data: await envelope(body.install_id, { source: 'trial', ends_at: codeEnds, grace_until: codeEnds }) } }) }); allPages.push(p)
  await p.evaluate(() => { document.getElementById('redeemCode').value = 'HQ7K-M2WD'; document.getElementById('redeemForm').requestSubmit() }); await p.waitForTimeout(600)
  ok('Pro from a trial code: says so; no Remove ads row to nag with', /Pro from a trial code/.test(await text(p, 'proStatus')) && (await hid(p, 'buyRow')))

  // 8. refund seen at the daily check: the server says no entitlement
  let calls = 0
  p = await open(b, { replies: async (a, body) => a === 'check_entitlement' ? { status: 200, body: { success: true, data: null } } : good(a, body) }); allPages.push(p)
  await click(p, 'buyRow')
  ok('bought: Pro on', /Google Play purchase/.test(await text(p, 'proStatus')))
  await p.reload(); await p.waitForTimeout(2000)
  ok('after a refund the next open (check says none) goes back to free, and the buy row returns', /free version/.test(await text(p, 'proStatus')) && !(await hid(p, 'buyRow')))

  // 9. Support ID in the Redeem code sheet: shown on open, copy puts it on the clipboard, nothing is sent
  p = await open(b, { bridge: 'none', replies: good }); allPages.push(p)
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8783' })
  ok('Support ID hidden until the sheet is opened', await hid(p, 'supportIdBox'))
  await click(p, 'proRow')
  const sid = await text(p, 'supportId'), stored = await p.evaluate(() => localStorage.getItem('geoziptagInstallId'))
  ok('Redeem sheet shows the install ID', !(await hid(p, 'supportIdBox')) && sid.length > 8 && sid === stored, sid)
  await click(p, 'supportIdCopy')
  ok('Copy puts exactly the ID on the clipboard', (await p.evaluate(() => navigator.clipboard.readText())) === sid && /Copied/.test(await text(p, 'supportIdStatus')))
  ok('showing and copying sent nothing to the server', p.seen.length === 0)
  ok('the copy button reports a failure plainly', await p.evaluate(async () => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); document.getElementById('supportIdCopy').click(); await new Promise(r => setTimeout(r, 200)); return /Could not copy/.test(document.getElementById('supportIdStatus').textContent) }))

  let leaked = false
  for (const pg of allPages) { try { if ((await everything(pg)).includes(TOKEN)) leaked = true } catch {} }
  ok('the token appeared nowhere in any scenario', !leaked)
  ok('no page errors', allPages.every(pg => !pg.errors.length), allPages.flatMap(pg => pg.errors).join('|'))
  await b.close()
})()

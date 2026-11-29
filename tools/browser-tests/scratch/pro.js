const { chromium } = require('playwright'); const fs = require('fs'); const crypto = require('crypto')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const INSTALL = '7b0f1d52-3c1e-4c0a-9f2e-5a6d8e1b2c34'
;(async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const spki = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  const signEnv = (payload) => { const bytes = Buffer.from(JSON.stringify(payload)); const sig = crypto.sign('sha256', bytes, { key: privateKey, dsaEncoding: 'ieee-p1363' }); return { schema: 'sohum.geoziptag.entitlement.signed/1', alg: 'ES256', key_id: 'k1', payload_b64: bytes.toString('base64url'), signature_b64: sig.toString('base64url') } }
  const live = process.argv[3] === 'live'
  let src = fs.readFileSync('/home/user/GeoZipTag/web/camera.js', 'utf8')
  if (live) {
    src = src.replace('const ENTITLEMENTS_LIVE = false', 'const ENTITLEMENTS_LIVE = true')
    src = src.replace(/const ENTITLEMENT_KEYS = \[[\s\S]*?\n\]/, `const ENTITLEMENT_KEYS = [{ key_id: 'k1', alg: 'ES256', public_key_b64: '${spki}' }]`)
  }
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, permissions: ['geolocation'], geolocation: { latitude: 17.17, longitude: 79.21 } })
  await require('../mocks').prepare(ctx, dir)
  await ctx.route('**/camera.js*', r => r.fulfill({ contentType: 'text/javascript', body: src }))
  const calls = []; let mode = 'invalid'; let checkMode = 'offline', lastGood = null
  await ctx.route('**/functions/v1/geoziptag-actions/**', async r => {
    const url = r.request().url(), body = r.request().postData(); calls.push([url.split('/').pop(), body])
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' } })
    const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' }
    if (url.endsWith('check_entitlement')) {
      if (checkMode === 'offline') return r.abort()
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ success: true, data: checkMode === 'revoked' ? null : lastGood, meta: {} }) })
    }
    if (mode === 'invalid') return r.fulfill({ status: 422, headers: h, body: JSON.stringify({ error: { code: 'INVALID_CODE', message_en: 'SECRET SERVER TEXT' } }) })
    if (mode === 'limited') return r.fulfill({ status: 429, headers: h, body: JSON.stringify({ error: { code: 'RATE_LIMITED', message_en: 'SECRET SERVER TEXT' } }) })
    if (mode === 'offline') return r.abort()
    const now = Date.now(), iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z')
    const payload = { schema: 'sohum.geoziptag.entitlement.payload/1', subject: { kind: 'install', id: INSTALL }, plan: 'pro', source: 'coupon', starts_at: iso(now - 1000), ends_at: iso(now + 7 * 864e5), enabled: true, issued_at: iso(now), check_after: iso(now + 864e5), grace_until: iso(now + 7 * 864e5), key_id: 'k1' }
    lastGood = signEnv(payload)
    return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ success: true, data: lastGood, meta: {} }) })
  })
  await ctx.addInitScript((id) => { localStorage.setItem('geoziptagInstallId', id)
    window.__ad = []
    window.AndroidHost = { hasLocationAccess: () => true, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, adShow: (...a) => __ad.push('show'), adHide: () => __ad.push('hide'),
      cameraStart: (f) => setTimeout(() => window.onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30) } }, INSTALL)
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(7000)
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500)
  const groupVisible = await p.evaluate(() => { const g = document.getElementById('proGroup'); return !g.hidden && g.offsetParent !== null })
  if (!live) {
    ok('flag off (as committed): no Redeem row in Settings', !groupVisible)
    ok('and no call to the service', calls.length === 0, JSON.stringify(calls))
    ok('no page errors', !errors.length, errors.join('|')); await b.close(); return
  }
  ok('flag on: the Redeem row shows in Settings', groupVisible)
  await p.screenshot({ path: dir + '/pro-settings.png' })
  await p.evaluate(() => document.getElementById('proRow').click()); await sleep(500)
  const type = async (code) => { await p.fill('#redeemCode', code); await p.click('#redeemButton'); await sleep(900); return p.evaluate(() => document.getElementById('redeemStatus').textContent) }
  mode = 'invalid'; let t = await type('BAD-CODE-1')
  ok('422 shows the generic message, never the server text', t === "This code can't be used.", t)
  mode = 'limited'; t = await type('BAD-CODE-1')
  ok('429 shows the rate-limit message', /Too many tries/.test(t), t)
  mode = 'offline'; t = await type('BAD-CODE-1')
  ok('network failure shows the offline message', t === "Couldn't reach SoHum. Try again.", t)
  ok('server text is never on the page', await p.evaluate(() => !document.body.innerText.includes('SECRET SERVER TEXT')))
  const sent = calls.filter(c => c[0] === 'redeem_code').map(c => JSON.parse(c[1]))
  ok('only install id and code are sent', sent.length === 3 && sent.every(s => Object.keys(s).sort().join() === 'code,install_id' && s.install_id === INSTALL), JSON.stringify(sent[0]))
  mode = 'good'; t = await type('HQ7K-M2WD')
  ok('a good code: "Ads are off until <date>"', /^Ads are off until /.test(t), t)
  await p.screenshot({ path: dir + '/pro-redeemed.png' })
  ok('the verified entitlement is stored', await p.evaluate(() => !!localStorage.getItem('geoziptagEntitlement') && localStorage.getItem('geoziptagRedeemed') === '1'))
  ok('and the Settings row says so', await p.evaluate(() => /^Ads are off until /.test(document.getElementById('proSummary').textContent)))
  const openApp = async () => { await p.reload(); await sleep(6000); await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500); return p.evaluate(() => document.getElementById('proSummary').textContent) }
  const checksBefore = calls.filter(c => c[0] === 'check_entitlement').length
  checkMode = 'offline'
  let t2 = await openApp()
  ok('opening the app checks even though the daily time is far off (the service was asked)', calls.filter(c => c[0] === 'check_entitlement').length > checksBefore)
  ok('offline at open: still Pro (re-verified from storage, grace applies)', /^Ads are off until /.test(t2), t2)
  checkMode = 'still'
  t2 = await openApp()
  ok('online and still valid: still Pro', /^Ads are off until /.test(t2), t2)
  checkMode = 'revoked'
  t2 = await openApp()
  ok('revoked on the server: Pro ends at the next open', t2 === 'Enter a code to turn ads off', t2)
  ok('and the stored entitlement is gone', await p.evaluate(() => localStorage.getItem('geoziptagEntitlement') === null))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

// Tries property links on the published PREVIEW with the REAL photo store: a pretend camera takes photos of a test picture,
// makes one link, opens it as an iPhone and as a computer would, then deletes it. Leaves nothing behind. Never prints the link.
const { chromium, webkit, devices } = require('playwright')
const shots = process.argv[2], APP = 'https://app.geoziptag.com/preview/', STORE = 'https://ziebgspujtdzkiwyybsa.supabase.co/storage/v1/object/public'
let failed = 0
const ok = (l, c, x = '') => { if (!c) failed++; console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : '')) }
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['camera', 'microphone', 'geolocation'], geolocation: { latitude: 17.385044, longitude: 78.486671, accuracy: 8 }, timezoneId: 'Asia/Kolkata' })
  const p = await ctx.newPage(), errors = []
  p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept())
  const shot = (page, name) => page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 45, scale: 'css' })
  let url
  try {
    await p.goto(APP); await sleep(3000)
    if (await p.locator('#startCamera').isVisible()) await p.click('#startCamera')
    await p.click('[data-template="satellite"]').catch(() => {}); await sleep(5000)
    for (let n = 0; n < 5; n++) {
      await p.click('#shutter'); await p.waitForFunction(() => !document.querySelector('#review').hidden, null, { timeout: 30000 }); await sleep(1200)
      if (n < 4) { await p.click('#retake'); await sleep(1500) }
    }
    await shot(p, '1-photo-view')
    await p.click('#propertyLink'); await sleep(800); await p.fill('#propertyTitle', 'Test house, please ignore'); await shot(p, '2-choose')
    ok('five photos of one place are ticked', await p.locator('.property-tile[aria-pressed=true]').count() === 5, String(await p.locator('.property-tile[aria-pressed=true]').count()))
    const started = Date.now(); await p.click('#propertySend')
    await p.waitForFunction(() => /ready/.test(document.querySelector('#propertyDone').textContent) || /No link/.test(document.querySelector('#propertyStatus').textContent), null, { timeout: 90000 })
    ok('the link is made with the real store', /ready/.test(await p.textContent('#propertyDone')), `${await p.textContent('#propertyStatus')} ${Date.now() - started} ms`)
    url = await p.getAttribute('.property-url', 'href')
    ok('it is a preview link', url.startsWith(APP + 'p/#'))
    await p.evaluate(() => { document.querySelector('.property-url').textContent = 'https://app.geoziptag.com/preview/p/#(hidden)' }); await shot(p, '3-link-ready')

    for (const [name, engine, options] of [['iphone', webkit, devices['iPhone 15 Pro']], ['computer', chromium, { viewport: { width: 1280, height: 850 } }]]) {
      const v = await engine.launch(), page = await (await v.newContext({ ...options, locale: 'en-IN', timezoneId: 'Asia/Kolkata' })).newPage(), bad = []
      page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/cloudflareinsights|stylesheet because its hash/.test(m.text())) bad.push(m.text().replace(/#\S+/g, '#…').slice(0, 200)) })
      let bytes = 0; page.on('response', async r => { if (r.url().includes('/object/sign/')) bytes += (await r.body().catch(() => [])).length })
      await page.goto(url)
      const loaded = await page.waitForFunction(() => { const all = [...document.querySelectorAll('#photos img')]; return all.length === 5 && all.every(i => i.complete && i.naturalWidth > 0) }, null, { timeout: 30000 }).then(() => true, () => false)
      ok(`${name}: all five photos load`, loaded, `${await page.textContent('#status')} ${Math.round(bytes / 1024)} KB in all`)
      await shot(page, `4-page-${name}`)
      ok(`${name}: title, place, map`, await page.textContent('#title') === 'Test house, please ignore' && (await page.getAttribute('#maps', 'href')).includes('17.385044'), await page.textContent('#place') + ' | ' + await page.textContent('#count'))
      await page.locator('#photos button').nth(1).click(); await sleep(900); await shot(page, `5-full-${name}`)
      ok(`${name}: full screen opens on the tapped photo`, await page.textContent('#counter') === '2 / 5', await page.textContent('#counter'))
      ok(`${name}: nothing wider than the screen, no errors`, !bad.length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), bad.join(' | '))
      await v.close()
    }
    for (const bucket of ['geoziptag-properties', 'geoziptag-photos']) { const r = await ctx.request.get(`${STORE}/${bucket}/any.jpg`); ok(`${bucket}: no public access`, !r.ok() && /bucket not found/i.test(await r.text()), String(r.status())) }
  } catch (error) { ok('stopped', false, error.message.replace(/#[\w-]{22}/g, '#…').slice(0, 500)); await shot(p, 'stopped').catch(() => {}) }
  if (url) {
    await p.click('.property-delete'); await p.waitForFunction(() => !document.querySelector('.property-card'), null, { timeout: 30000 }).catch(() => {})
    const v = await b.newPage(); await v.goto(url); await sleep(2500)
    ok('deleted: the link no longer works', /no longer works/.test(await v.textContent('#status')), await v.textContent('#status')); await shot(v, '6-deleted')
  }
  ok('no page errors in the app', !errors.length, errors.join(' | '))
  await b.close(); process.exit(failed ? 1 : 0)
})()

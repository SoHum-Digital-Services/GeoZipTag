const { chromium } = require('playwright');
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.194661, longitude: 79.198545 } })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast', reviewAfter: true })
  await ctx.route('**/native-photo/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: require('fs').readFileSync(dir + '/real.jpg') }))
  await ctx.addInitScript(() => {
    window.__saved = []; window.__deleted = []
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: (a, n) => __saved.push(n), deletePhoto: n => __deleted.push(n), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {},
      adShow() {}, adHide() {},
      cameraStart: f => setTimeout(() => onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 200),
      cameraCapture: id => setTimeout(() => onNativePhoto(id, true), 100) }
  })
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:8783/index.html')
  await p.waitForFunction(() => !document.getElementById('launchCover'), null, { timeout: 20000 })
  const state = () => p.evaluate(() => ({ review: !document.getElementById('review').hidden, controls: !document.getElementById('controls').hidden, photo: !document.getElementById('result').hidden && !!document.getElementById('result').getAttribute('src') }))
  ok('before shooting: camera screen', (await state()).controls && !(await state()).review)
  await p.click('#shutter'); await p.waitForFunction(() => __saved.length > 0, null, { timeout: 15000 }); await p.waitForTimeout(800)
  let s = await state()
  ok('right after capture the photo is on screen (photo view open)', s.review && s.photo && !s.controls, JSON.stringify(s))
  await sleep(4000); s = await state()
  ok('...and it stays (nothing closes it by itself)', s.review && s.photo, JSON.stringify(s))
  // layout: Delete beside Share, same row, to its right
  const geo = await p.evaluate(() => { const r = id => { const e = document.getElementById(id); const b = e.getBoundingClientRect(); return { hidden: e.hidden, x: Math.round(b.x), right: Math.round(b.right), top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) } }; return { retake: r('retake'), share: r('share'), del: r('deletePhoto'), screenW: innerWidth } })
  ok('Delete is a button in the action row, to the right of Share, on the same line', !geo.del.hidden && geo.del.x >= geo.share.right && Math.abs((geo.del.top + geo.del.bottom) - (geo.share.top + geo.share.bottom)) <= 4 && geo.del.right <= geo.screenW, JSON.stringify(geo))
  ok('   Delete is big enough to tap (at least 44 px)', geo.del.w >= 44 && geo.del.h >= 44)
  await p.screenshot({ path: dir + '/review-layout.png', clip: { x: 0, y: 560, width: 390, height: 284 } })
  // swipe down: back to the camera for the next photo
  const photoBox = await p.evaluate(() => { const r = document.getElementById('result').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 150 } })
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: photoBox.x, y: photoBox.y }] })
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: photoBox.x, y: photoBox.y + i * 30 }] }); await sleep(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(900); s = await state()
  ok('swipe down: the live camera is back for a new photo', !s.review && s.controls, JSON.stringify(s))
  // a second photo, then Delete from its new place
  await p.click('#shutter'); await p.waitForFunction(() => __saved.length > 1, null, { timeout: 15000 }); await p.waitForTimeout(800)
  ok('second photo is also kept on screen', (await state()).review)
  await p.click('#deletePhoto'); await p.waitForTimeout(500)
  ok('Delete asks first (confirmation sheet)', await p.evaluate(() => !!document.querySelector('dialog[open]')))
  const confirm = await p.$('dialog[open] button.danger'); if (confirm) await confirm.click(); await p.waitForTimeout(900)
  ok('confirmed: the photo is deleted and the camera returns', (await p.evaluate(() => __deleted.length)) === 1 && !(await state()).review, JSON.stringify(await state()) + ' deleted=' + await p.evaluate(() => __deleted.length))
  // the switch in Settings: off = the old behaviour (photo goes to the thumbnail only)
  await p.click('[data-open="settings"]'); await p.waitForTimeout(400)
  await p.evaluate(() => { const i = document.getElementById('reviewAfter'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })) }); await p.waitForTimeout(200)
  await p.keyboard.press('Escape'); await p.waitForTimeout(400)
  const before = await p.evaluate(() => __saved.length)
  await p.click('#shutter'); await p.waitForFunction(n => __saved.length > n, before, { timeout: 15000 }); await p.waitForTimeout(800)
  ok('with "Keep photo on screen" switched off, the camera stays (old behaviour)', !(await state()).review && (await state()).controls)
  ok('   and the choice is saved', JSON.parse(await p.evaluate(() => localStorage.getItem('geostampPreferences'))).reviewAfter === false)
  await b.close()
})();

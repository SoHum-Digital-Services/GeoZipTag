// Full video, in the order of a working day: open, set up, morning, team, day, exceptions, evening, register: drives the real GeoZiptag web app in demo mode, as the Android app shows it.
const { chromium } = require('playwright'); const fs = require('fs')
const out = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation', 'camera'], geolocation: { latitude: 17.05, longitude: 79.27 } })
  await ctx.addInitScript(() => {
    localStorage.setItem('geostampPreferences', JSON.stringify({ template: 'attendance', reviewAfter: true, preferShare: true }))
    // As on Android: the app saves every photo itself, so the photo view offers Share. The phone's share sheet is a plain generic one.
    navigator.canShare = () => true
    navigator.share = (data) => new Promise(resolve => {
      const file = data.files?.[0]; window.__shared = file
      const isCsv = file && /csv/.test(file.type)
      const sheet = document.createElement('div'); sheet.id = 'fakeShare'
      sheet.innerHTML = `<style>
        #undoToast,#sendBar{visibility:hidden !important}
        #fakeShare{position:fixed;inset:0;width:auto;height:auto;max-width:none;max-height:none;margin:0;border:0;padding:0;z-index:99999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;font-family:Roboto,'DejaVu Sans',sans-serif}
        #fakeShare .s{width:100%;background:#202124;color:#e8eaed;border-radius:24px 24px 0 0;padding:14px 18px 26px}
        #fakeShare .h{width:36px;height:4px;border-radius:2px;background:#5f6368;margin:0 auto 14px}
        #fakeShare .p{display:flex;gap:12px;align-items:center;margin-bottom:18px}
        #fakeShare .p .f{width:54px;height:54px;border-radius:10px;background:#1e8e3e;display:grid;place-items:center;font:700 13px sans-serif;color:#fff}
        #fakeShare .p b{display:block;font-size:15px}#fakeShare .p small{color:#9aa0a6;font-size:12px}
        #fakeShare .g{display:grid;grid-template-columns:repeat(4,1fr);gap:16px 6px;text-align:center;font-size:12px}
        #fakeShare .g button{all:unset;display:flex;flex-direction:column;align-items:center;gap:7px;color:#e8eaed}
        #fakeShare .g i{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:22px;color:#fff}
      </style><div class="s"><div class="h"></div>
        <div class="p">${isCsv ? '<div class="f">CSV</div>' : `<img src="${document.getElementById('result')?.src || ''}" style="width:54px;height:54px;object-fit:cover;border-radius:10px">`}<div><b>${isCsv ? file.name : 'Sharing 1 photo'}</b><small>GeoZiptag</small></div></div>
        <div class="g">
          <button data-app="whatsapp"><i style="background:#25d366">✆</i>WhatsApp</button>
          <button data-app="email"><i style="background:#ea4335">@</i>Email</button>
          <button data-app="drive"><i style="background:#5f6368">⇪</i>Drive</button>
          <button data-app="sheets"><i style="background:#188038">▦</i>Sheets</button>
          <button><i style="background:#3c4043">⌁</i>Nearby</button>
          <button><i style="background:#3c4043">⎘</i>Copy</button>
          <button><i style="background:#3c4043">ᛒ</i>Bluetooth</button>
          <button><i style="background:#3c4043">⋯</i>More</button>
        </div></div>`
      for (const btn of sheet.querySelectorAll('[data-app]')) btn.addEventListener('click', () => { sheet.remove(); resolve() })
      sheet.setAttribute('popover', 'manual'); document.body.append(sheet); sheet.showPopover()
    })
  })
  await ctx.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#save{display:none !important}'; document.head.append(s) }) })
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto((process.env.APP_URL || 'http://localhost:8791') + '/index.html'); await sleep(5000)

  await p.evaluate(() => {
    const start = new Date(); start.setHours(8, 50, 0, 0)
    window.__start = start
    // A fresh install: no sections, shifts, people or register rows.
    window.geoziptagDemo.begin({ start, sections: [], shifts: [], employees: { me: '', list: [] }, register: [] })
    const scene = document.createElement('img'); scene.className = 'tour-scene'; scene.alt = ''; scene.src = 'assets/demo-anita.jpg'
    document.getElementById('video').after(scene)
  })
  await sleep(1500)
  const at = (h, m) => p.evaluate(([h, m]) => { const d = new Date(window.__start); d.setHours(h, m, 0, 0); window.geoziptagDemo.setClock(d); return d.getTime() }, [h, m])
  const photo = (t, who) => p.evaluate(async ([t, who]) => { await window.geoziptagDemo.photo(new URL(`assets/demo-${who}.jpg`, document.baseURI).href, new Date(t)) }, [t, who])
  const scene = (who) => p.evaluate((who) => { document.querySelector('.tour-scene').src = `assets/demo-${who}.jpg` }, who)
  const box = async (sel) => (typeof sel === 'string' ? p.locator(sel).first() : sel).boundingBox()
  const center = async (sel) => { const r = await box(sel); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }
  const steps = []
  const shot = async (name, gesture, wait = 800) => {
    await sleep(wait)
    const file = `${out}/${String(steps.length).padStart(2, '0')}-${name}.png`
    await p.screenshot({ path: file })
    steps.push({ name, file, ...gesture }); console.log(name, JSON.stringify(gesture))
  }
  const tapG = async (sel) => ({ tap: await center(sel) })
  const swipeG = async (sel, dir, len = 70) => { const c = await center(sel); const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]; return { swipe: { from: c, to: { x: c.x + d[0] * len, y: c.y + d[1] * len } } } }
  const cdp = await ctx.newCDPSession(p)
  const doSwipe = async ({ from, to }) => {
    const pt = (x, y) => [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x, from.y) })
    for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from.x + (to.x - from.x) * k / 10, from.y + (to.y - from.y) * k / 10) }); await sleep(16) }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const tab = (name) => p.locator(`.hub-tabs [data-tab="${name}"]`)
  let g, t = await at(8, 50)

  // ---- 2. Set up once: sections, a shift, the people ----
  g = await tapG('[data-open="settings"]'); await shot('fresh', g, 1200); await p.click('[data-open="settings"]')
  g = await tapG('[data-open="registerSheet"]'); await shot('settings', g, 900); await p.click('[data-open="registerSheet"]'); await sleep(1100)
  g = await tapG(tab('employees')); await shot('hub-first', g, 300); await tab('employees').click()
  g = await tapG('#hubSections .sec-manage'); await shot('emp-empty', g, 900); await p.click('#hubSections .sec-manage')
  const addChip = () => p.locator('#hubSections .sec-line:not(.sub) .sec-chip.add')
  g = await tapG(addChip()); await shot('sec-edit', g, 700); await addChip().click(); await sleep(500)
  const lastInput = () => p.locator('#hubSections .sec-line:not(.sub) .sec-chip.editing input').last()
  await shot('sec-new', null, 400)
  await lastInput().fill('Demo · Office Staff'); await lastInput().press('Enter'); await sleep(400)
  g = await tapG(addChip()); await shot('sec-office', g, 500); await addChip().click(); await sleep(500)
  await lastInput().fill('Demo · Field Team'); await lastInput().press('Enter'); await sleep(400)
  g = await tapG('#hubSections .sec-manage'); await shot('sec-field', g, 500); await p.click('#hubSections .sec-manage')
  g = await tapG(tab('shifts')); await shot('sec-done', g, 900); await tab('shifts').click()
  g = await tapG('#hubAdd'); await shot('shifts-empty', g, 900); await p.click('#hubAdd')
  g = await tapG('#seName'); await shot('shift-new', g, 900)
  await p.fill('#seName', 'Demo · General'); await p.evaluate(() => document.activeElement.blur())
  g = await tapG('#seSave'); await shot('shift-named', g, 500); await p.click('#seSave')
  g = await tapG(tab('employees')); await shot('shift-saved', g, 900); await tab('employees').click()
  g = await tapG('#hubAdd'); await shot('emp-none', g, 900); await p.click('#hubAdd')
  g = await tapG('#eeId'); await shot('ee-blank', g, 900)
  await p.fill('#eeId', 'DEMO001'); await p.fill('#eeName', 'Demo · Anita Rao'); await p.evaluate(() => document.activeElement.blur())
  g = await tapG('#eeSection'); await shot('ee-typed', g, 500); await p.selectOption('#eeSection', { label: 'Demo · Office Staff' })
  g = await tapG('#eeShift'); await shot('ee-section', g, 500); await p.selectOption('#eeShift', { index: 1 })
  g = await tapG('#eeSave'); await shot('ee-shift', g, 500); await p.click('#eeSave')
  g = await tapG('#hubAdd'); await shot('emp-one', g, 900); await p.click('#hubAdd')
  g = await tapG('#eeName'); await shot('ee-next-id', g, 900)
  await p.fill('#eeName', 'Demo · Ravi Kumar'); await p.selectOption('#eeSection', { label: 'Demo · Office Staff' }); await p.selectOption('#eeShift', { index: 1 }); await p.evaluate(() => document.activeElement.blur())
  g = await tapG('#eeSave'); await shot('ee-ravi', g, 500); await p.click('#eeSave'); await sleep(600)
  for (const [name, section] of [['Meena Iyer', 'Demo · Field Team'], ['Karan Singh', 'Demo · Field Team'], ['Lakshmi Devi', 'Demo · Field Team']]) {   // the rest, not filmed
    await p.click('#hubAdd'); await sleep(600)
    await p.fill('#eeName', 'Demo · ' + name); await p.selectOption('#eeSection', { label: section }); await p.selectOption('#eeShift', { index: 1 })
    await p.click('#eeSave'); await sleep(600)
  }
  g = await tapG('#hubClose'); await shot('emp-all', g, 900); await p.click('#hubClose'); await sleep(400)
  if (await p.locator('#settings[open]').count()) await p.evaluate(() => document.getElementById('settings').close())
  await sleep(900)

  // ---- 3. Morning: pick the person on the card, take the photo ----
  t = await at(8, 56)
  g = await tapG('#idTap'); await shot('cam-856', g, 600); await p.click('#idTap'); await sleep(1100)
  const anita = p.locator('#singleList > button', { hasText: 'DEMO001' })
  g = await tapG(anita); await shot('picker', g, 300); await anita.click(); await sleep(300)
  g = await tapG('#wheelClose'); await shot('picked', g, 500); await p.click('#wheelClose'); await sleep(900)
  g = await tapG('#shutter'); await shot('anita-in', g)
  await photo(t, 'anita')
  g = await tapG('#share'); await shot('anita-in-photo', g, 1600); await p.click('#share')
  const wa = p.locator('#fakeShare [data-app="whatsapp"]')
  g = await tapG(wa); await shot('share-sheet', g, 900); await wa.click(); await sleep(600)
  g = await tapG('#retake'); await shot('anita-shared', g, 2200); await p.click('#retake'); await sleep(1500)

  // ---- 4. The field team arrives together: group photo ----
  t = await at(8, 59); await scene('team'); await sleep(900)
  g = await swipeG('#idTap', 'left', 90); await shot('cam-859', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await swipeG('#idTap', 'left', 90); await shot('weekoff-pass', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await tapG('#idTap'); await shot('group', g); await p.click('#idTap'); await sleep(1200)
  for (const id of ['DEMO003', 'DEMO004', 'DEMO001']) {   // Anita is ticked already (she is on the card): untick her
    const row = p.locator('#groupList > button', { hasText: id })
    g = await tapG(row); await shot('group-pick-' + id, g, 500); await row.click()
  }
  g = await tapG('#wheelClose'); await shot('group-picked', g, 700); await p.click('#wheelClose'); await sleep(900)
  g = await tapG('#shutter'); await shot('group-card', g)
  await photo(t, 'team')
  g = await tapG('#retake'); await shot('group-photo', g, 2200); await p.click('#retake'); await sleep(1500)

  // ---- Ravi comes late ----
  t = await at(9, 24); await scene('ravi'); await sleep(600)
  g = await swipeG('#idTap', 'right', 90); await shot('cam-924', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await swipeG('#idTap', 'right', 90); await shot('weekoff-back', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await swipeG('#idTap', 'up'); await shot('attendance-back', g, 300); await doSwipe(g.swipe); await sleep(600)
  g = await tapG('#shutter'); await shot('ravi-late', g)
  await photo(t, 'ravi')
  g = await tapG('#retake'); await shot('ravi-late-photo', g, 2200); await p.click('#retake'); await sleep(1500)

  // ---- Lakshmi's week off ----
  t = await at(10, 2); await scene('anita'); await sleep(600)
  g = await swipeG('#idTap', 'left', 90); await shot('cam-1002', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await tapG('#idTap'); await shot('weekoff', g); await p.click('#idTap'); await sleep(1100)
  const lak = p.locator('#singleList > button', { hasText: 'DEMO005' })
  g = await tapG(lak); await shot('weekoff-picker', g, 300); await lak.click(); await sleep(300)
  g = await tapG('#wheelClose'); await shot('weekoff-picked', g, 500); await p.click('#wheelClose'); await sleep(900)
  g = await tapG('#logTap'); await shot('weekoff-card', g); await p.click('#logTap')
  const live = p.locator('#sourceChoice [data-source="live"]')
  g = await tapG(live); await shot('source-choice', g, 600); await live.click()
  g = await tapG('#shutter'); await shot('weekoff-live', g)
  await photo(t, 'anita')
  g = await tapG('#retake'); await shot('weekoff-photo', g, 2200); await p.click('#retake'); await sleep(1500)

  // ---- 5. During the day: a site visit (Satellite) and a video ----
  t = await at(12, 30); await scene('team'); await sleep(600)
  g = await swipeG('#idTap', 'right', 90); await shot('cam-1230', g, 300); await doSwipe(g.swipe); await sleep(1000)
  const zone = async () => (await p.locator('#idTap').isVisible()) ? '#idTap' : '#noteTap'
  g = await swipeG(await zone(), 'right', 90); await shot('attendance-pass', g, 900); await doSwipe(g.swipe); await sleep(1200)
  await p.evaluate(() => { window.open = () => null })
  g = await tapG('#noteTap'); await shot('satellite', g, 1200); await p.click('#noteTap')
  g = await tapG('#stampNote'); await shot('note-dialog', g, 900)
  await p.fill('#stampNote', 'Site visit · Block A'); await p.evaluate(() => document.activeElement.blur())
  g = await tapG('#locationTools .sheet-done'); await shot('note-typed', g, 500); await p.click('#locationTools .sheet-done')
  g = await tapG('#mapTap'); await shot('satellite-note', g, 1200); await p.click('#mapTap')
  g = await tapG('#shutter'); await shot('satellite-maps', g, 600)
  await photo(t, 'team')
  g = await tapG('#retake'); await shot('satellite-photo', g, 2200); await p.click('#retake'); await sleep(1800)
  const videoTab = p.locator('#modeTrack [data-mode="video"]'), photoTab = p.locator('#modeTrack [data-mode="photo"]')
  g = await tapG(videoTab); await shot('photo-mode', g, 300); await videoTab.click(); await sleep(2500)
  g = await tapG('#shutter'); await shot('video-mode', g, 300); await p.click('#shutter')
  g = await tapG('#shutter'); await shot('recording', g, 3200); await p.click('#shutter')
  await p.addStyleTag({ content: '#lastPhotoImage{content:url(assets/demo-team.jpg);object-fit:cover}' })
  await shot('video-done', null, 2500)
  if (await p.locator('#retake').isVisible()) { await p.click('#retake'); await sleep(2000) }
  g = await tapG(photoTab); await shot('video-mode-again', g, 600); await photoTab.click(); await sleep(2500)
  const sh = await center('#shutter')
  g = { hold: { at: sh, ms: 3000 } }; await shot('photo-mode-again', g, 300)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sh.x, y: sh.y, id: 1 }] })
  await shot('holding', null, 3000)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await shot('hold-done', null, 3000)
  if (await p.locator('#retake').isVisible()) { await p.click('#retake'); await sleep(2000) }

  // ---- 6. Fix it by hand: the LOG tile ----
  t = await at(14, 10); await scene('anita'); await sleep(600)
  g = await swipeG(await zone(), 'left', 90); await shot('cam-1410', g, 300); await doSwipe(g.swipe); await sleep(1200)
  await p.click('#idTap'); await sleep(1100); await p.locator('#singleList > button', { hasText: 'DEMO001' }).click(); await sleep(300); await p.click('#wheelClose'); await sleep(900)
  g = await swipeG('#logTap', 'up'); await shot('anita-back', g, 600); await doSwipe(g.swipe)
  g = await swipeG('#logTap', 'down'); await shot('flip-1', g); await doSwipe(g.swipe)
  g = await tapG('#logTap'); await shot('flip-2', g); await p.click('#logTap')
  const choose = p.locator('#logChoice [data-choose="out"]')
  g = await tapG(choose); await shot('choice', g, 600); await choose.click(); await sleep(600)

  // ---- 7. Evening: log out ----
  t = await at(17, 40); await scene('ravi'); await sleep(600)
  g = await swipeG('#idTap', 'up'); await shot('cam-1740', g, 300); await doSwipe(g.swipe); await sleep(600)
  g = await tapG('#shutter'); await shot('ravi-early', g)
  await photo(t, 'ravi')
  g = await tapG('#retake'); await shot('ravi-early-photo', g, 2200); await p.click('#retake'); await sleep(1500)
  t = await at(18, 5); await scene('anita'); await sleep(900)
  g = await swipeG('#idTap', 'down'); await shot('cam-1805', g, 300); await doSwipe(g.swipe); await sleep(600)
  g = await tapG('#shutter'); await shot('anita-out', g)
  await photo(t, 'anita')
  g = await tapG('#retake'); await shot('anita-out-photo', g, 2200); await p.click('#retake'); await sleep(1500)
  t = await at(18, 8); await scene('team'); await sleep(600)
  g = await swipeG('#idTap', 'left', 90); await shot('cam-1808', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await swipeG('#idTap', 'left', 90); await shot('weekoff-pass-2', g, 300); await doSwipe(g.swipe); await sleep(1200)
  g = await tapG('#shutter'); await shot('group-out', g)
  await photo(t, 'team')
  g = await tapG('[data-open="settings"]'); await shot('group-out-photo', g, 2400)
  if (await p.locator('#retake').isVisible()) { await p.click('#retake'); await sleep(1500) }
  await p.click('[data-open="settings"]')

  // ---- 8. The register, then Excel ----
  g = await tapG('[data-open="registerSheet"]'); await shot('settings-2', g, 900); await p.click('[data-open="registerSheet"]'); await sleep(1100)
  if (await tab('register').isVisible()) { await tab('register').click(); await sleep(700) }
  const field = p.locator('#hubSections button', { hasText: 'Field Team' }).first()
  g = await tapG(field); await shot('register', g, 600); await field.click()
  const all = p.locator('#hubSections button', { hasText: 'All' }).first()
  g = await tapG(all); await shot('register-field', g, 900); await all.click()
  await p.locator('#exportRegister').scrollIntoViewIfNeeded()
  g = await tapG('#exportRegister'); await shot('register-all', g, 900); await p.click('#exportRegister')
  const sheets = p.locator('#fakeShare [data-app="sheets"]')
  g = await tapG(sheets); await shot('csv-share', g, 900)
  const csv = await p.evaluate(async () => ({ name: window.__shared.name, text: await window.__shared.text() }))
  fs.writeFileSync(`${out}/export.csv`, csv.text); fs.writeFileSync(`${out}/export-name.txt`, csv.name)
  fs.writeFileSync(`${out}/steps-capture.json`, JSON.stringify(steps, null, 1))
  await b.close()
})()

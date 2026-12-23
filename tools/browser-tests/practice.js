// Preview branch only: the practice team. Nothing may reach the live project or the phone's storage, and a real team must go
// on working with the calls that are live today.
const { chromium, webkit } = require('playwright')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (c || !x ? '' : ' | ' + x))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (engine, name) => {
  const b = await engine.launch()
  try {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', deviceScaleFactor: 2 })
    await require('./mocks').prepare(ctx, dir)
    const calls = [], errors = []
    await ctx.route('https://ziebgspujtdzkiwyybsa.supabase.co/**', route => {
      const r = route.request(), call = r.url().split('/').pop(); calls.push([call, r.postData()])
      const answers = { geoziptag_join: { code: 'REAL-0001', name: 'Real Office', team: 'real' }, geoziptag_list: { team: 'Real Office', code: 'REAL-0001', rows: [] } }
      route.fulfill({ status: answers[call] ? 200 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(answers[call] || { message: 'not live' }) })
    })
    await ctx.addInitScript(() => {
      if (localStorage.getItem('geoziptagTeam') === null) {
        localStorage.setItem('geoziptagTeam', JSON.stringify({ code: 'REAL-0001', name: 'Real Office', team: 'real' }))
        localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'E1', list: [{ id: 'E1', name: 'Real Person' }] }))
      }
      window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, cameraStart() {} }
    })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept())
    await p.goto('http://localhost:8783/index.html'); await sleep(2500)
    const text = (id) => p.locator(`#${id}`).innerText(), shot = (n) => p.screenshot({ path: `${dir}/practice-${name}-${n}.png` })
    const stored = () => p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^geoziptag(Team|Employees|Attendance|Manager)/.test(k)).sort()))
    const team = async () => { await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelector('[data-open="teamSheet"]').click() }); await sleep(900) }
    const open = async (id, pin) => { await team(); await p.fill('#managerId', id); await p.fill('#managerPin', pin); await p.click('#openTeamRegister'); await sleep(1000); return p.locator('#teamRegisterSheet').isVisible() }
    const say = (l) => `${name}: ${l}`

    // The real team, on the live calls.
    ok(say('the real team opens with its one PIN, through the live call'), await open('', '123456') && calls.some(([c, d]) => c === 'geoziptag_list' && !/p_manager/.test(d)), JSON.stringify(calls))
    ok(say('without buttons that cannot work yet'), !(await p.locator('#openManagers').isVisible()) && !(await p.locator('#changeMyPin').isVisible()))
    ok(say('a manager ID is explained'), !(await open('M01', '123456')) && /practice team/.test(await text('managerStatus')))
    ok(say('no call is made that is not live'), calls.every(([c]) => /^geoziptag_(join|list)$/.test(c)), JSON.stringify(calls))
    await p.fill('#managerId', ''); const before = await stored(); await p.evaluate(() => { document.getElementById('hubScroll').scrollTop = 0 }); await shot('1-card'); calls.length = 0

    // The practice team.
    await p.click('#startPractice'); await sleep(1200); await shot('2-start')
    ok(say('practice starts at "Start a team"'), await p.locator('#teamNotJoined').isVisible() && await p.inputValue('#newOrganisation') === 'Demo Temple')
    await p.fill('#newTeamPin', '111111'); await p.click('#createTeam'); await sleep(700)
    ok(say('the practice team is made'), await text('teamOrganisation') === 'Demo Temple'); await p.locator('#openTeamRegister').scrollIntoViewIfNeeded(); await shot('3-team')
    ok(say('the button to open the register is not under the bar'), await p.evaluate(() => { const r = document.getElementById('openTeamRegister').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id === 'openTeamRegister' }))
    ok(say('the owner opens it: three made-up entries, two photos'), await open('', '111111') && await p.evaluate(() => document.querySelectorAll('#teamRegisterList .register-row').length === 3 && [...document.querySelectorAll('#teamRegisterList img.proof')].filter(i => i.naturalWidth > 0).length === 2)); await shot('4-register')
    await p.click('#openManagers'); await sleep(600)
    await p.fill('#addManagerName', 'Demo Lakshmi'); await p.fill('#addManagerId', 'M01'); await p.fill('#addManagerPin', '222222'); await p.click('#addManagerForm button'); await sleep(700)
    ok(say('a manager is added'), /Demo Lakshmi/.test(await text('managersList'))); await shot('5-managers')
    ok(say('the manager opens it'), await open('M01', '222222') && /opened by Demo Lakshmi \(M01\)/.test(await text('registerWho')))
    await p.click('#changeMyPin'); await sleep(300); await p.fill('#pinNow', '222222'); await p.fill('#pinNew', '333333'); await p.fill('#pinAgain', '333333'); await p.click('#pinForm button.primary'); await sleep(700)
    ok(say('and changes the PIN'), !(await open('M01', '222222')) && await open('M01', '333333'))
    for (let i = 0; i < 9; i++) { await team(); await p.fill('#managerId', 'M01'); await p.fill('#managerPin', '000000'); await p.click('#openTeamRegister'); await sleep(350) }
    await open('M01', '000000')
    ok(say('ten wrong tries lock only the manager'), !(await open('M01', '333333')) && /15 minutes/.test(await text('managerStatus')) && await open('', '111111'))
    await p.click('#openManagers'); await sleep(600); await p.click('[aria-label="Remove Demo Lakshmi"]'); await sleep(700)
    ok(say('and the owner removes them, with a record'), /removed Demo Lakshmi \(M01\)/.test(await text('registerRecord')) && !/Lakshmi/.test(await text('managersList')))
    ok(say('nothing reached the live project'), calls.length === 0, JSON.stringify(calls))
    ok(say('nothing was saved on the phone'), await stored() === before)
    await p.click('.practice-bar button'); await sleep(2500)
    ok(say('ending it brings the real team back'), await stored() === before && await p.evaluate(() => !document.querySelector('.practice-bar')))
    await team(); ok(say('on its page too'), /REAL-0001/.test(await text('teamCode')))
    ok(say('no page errors'), !errors.length, errors.join('|'))
  } catch (error) { console.log(`FAIL ${name} stopped: ${error.message}`) } finally { await b.close() }
}
;(async () => { await run(chromium, 'chrome'); if (process.env.WEBKIT) await run(webkit, 'safari') })()

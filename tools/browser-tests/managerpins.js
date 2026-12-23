// Organisation names and a PIN for each manager, on the app's real screens against the real SQL and photo function:
// supabase/tests/manager-pins/server.mjs stands in for the live project (a throwaway local Postgres, made-up people).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (c || !x ? '' : ' | ' + x))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const port = 8791, live = 'https://ziebgspujtdzkiwyybsa.supabase.co'
;(async () => {
  const server = spawn(process.execPath, ['--experimental-strip-types', path.join(__dirname, '../../supabase/tests/manager-pins/server.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] })
  const started = await Promise.race([new Promise(r => server.stdout.once('data', () => r(true))), new Promise(r => server.once('exit', () => r(false))), sleep(40000)])
  if (!started) { console.log('FAIL the local register did not start (Postgres needed)'); server.kill(); process.exit(1) }
  const b = await chromium.launch()
  try {
    const errors = []
    const phone = async (storage = {}) => {
      const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', deviceScaleFactor: 2 })
      await require('./mocks').prepare(ctx, dir)
      await ctx.route(`${live}/**`, async route => {
        const r = route.request(), answer = await fetch(r.url().replace(live, `http://127.0.0.1:${port}`), { method: r.method(), headers: { apikey: 'app' }, body: r.method() === 'GET' ? undefined : r.postDataBuffer() })
        route.fulfill({ status: answer.status, contentType: answer.headers.get('content-type'), headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(await answer.arrayBuffer()) })
      })
      await ctx.addInitScript((storage) => {
        for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)
        window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, deletePhoto() {}, exportText: (a, n, t) => { window.__csv = t }, cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, cameraStart() {} }
      }, storage)
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
      p.asked = []; p.on('dialog', d => { p.asked.push(d.message()); d.accept() })
      await p.goto('http://localhost:8783/index.html'); await sleep(2000)
      p.team = async () => { await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelector('[data-open="teamSheet"]').click() }); await sleep(900) }
      p.text = (id) => p.locator(`#${id}`).innerText()
      p.open = async (id, pin) => { await p.team(); await p.fill('#managerId', id); await p.fill('#managerPin', pin); await p.click('#openTeamRegister'); await sleep(900); return p.locator('#teamRegisterSheet').isVisible() }
      p.shot = (name) => p.screenshot({ path: `${dir}/pins-${name}.png` })
      return p
    }
    // The owner starts a team.
    const owner = await phone(); await owner.team(); await owner.shot('1-start')
    await owner.fill('#newTeamName', 'Main Office'); await owner.fill('#newTeamPin', '111111'); await owner.click('#createTeam'); await sleep(300)
    ok('a team needs an organisation', /organisation/.test(await owner.text('teamStatus')))
    await owner.fill('#newOrganisation', 'Demo Works'); await owner.click('#createTeam'); await sleep(900)
    ok('the organisation shows above the team name', await owner.text('teamOrganisation') === 'Demo Works' && /Main Office/i.test(await owner.text('teamName')))
    const code = await owner.text('teamCode'); await owner.shot('2-team')

    // Staff see it before they join.
    const staff = await phone(); await staff.team()
    await staff.fill('#joinCode', code.toLowerCase()); await staff.click('#joinTeam'); await sleep(900)
    ok('joining asks with the organisation and the team', staff.asked[0]?.startsWith('Join Demo Works, Main Office?') && await staff.locator('#teamJoined').isVisible(), staff.asked[0])
    const team = await staff.evaluate(() => JSON.parse(localStorage.getItem('geoziptagTeam')))
    const photo = `${team.team}/one.jpg`
    await fetch(`http://127.0.0.1:${port}/storage/v1/object/geoziptag-photos/${photo}`, { method: 'POST', body: fs.readFileSync(dir + '/tile.jpg') })
    await fetch(`http://127.0.0.1:${port}/rest/v1/rpc/geoziptag_submit`, { method: 'POST', body: JSON.stringify({ p_code: code, p_rows: [{ ref: 'one', id: 'EMP1', name: 'Demo Person', action: 'in', time: new Date().toISOString(), date: '23/12/2026', clock: '09:30:00', place: 'Demo Office', photo }] }) })

    // The owner adds a manager.
    ok('the owner opens the register with an empty ID', await owner.open('', '111111') && /Demo Works, Main Office · opened by the owner/.test(await owner.text('registerWho')), await owner.text('registerWho'))
    ok('a new owner is not told to change the PIN', !(await owner.locator('#registerPinHint').isVisible()))
    ok('the owner sees Managers', await owner.locator('#openManagers').isVisible())
    await owner.shot('3-register-owner')
    await owner.click('#openManagers'); await sleep(900)
    await owner.fill('#addManagerName', 'Demo Anita'); await owner.fill('#addManagerId', 'm01'); await owner.fill('#addManagerPin', '111111')
    await owner.click('#addManagerForm button'); await sleep(700)
    ok('the owner’s own PIN is refused for a manager, and the form keeps what was typed', /this one is yours/.test(await owner.text('managersStatus')) && await owner.inputValue('#addManagerName') === 'Demo Anita')
    await owner.fill('#addManagerPin', '222222'); await owner.click('#addManagerForm button'); await sleep(700)
    ok('the owner is told what to pass on', (await owner.text('managersStatus')).includes(code) && /M01/.test(await owner.text('managersStatus')), await owner.text('managersStatus'))
    ok('the manager is listed, the form is empty', /Demo Anita\s*M01 · not opened yet/.test(await owner.text('managersList')) && await owner.inputValue('#addManagerPin') === '', await owner.text('managersList'))
    await owner.shot('4-managers')

    // The manager opens it on another phone, and changes the PIN.
    ok('a wrong manager PIN is refused', !(await staff.open('M01', '999999')) && /Wrong manager ID or PIN/.test(await staff.text('managerStatus')))
    ok('the manager opens the register', await staff.open('m01', '222222') && /opened by Demo Anita \(M01\)/.test(await staff.text('registerWho')))
    ok('the entry and its photo show', await staff.evaluate(() => { const i = document.querySelector('#teamRegisterList img.proof'); return !!i && i.naturalWidth > 0 }))
    ok('a manager has no Managers button, and is asked to change the PIN', !(await staff.locator('#openManagers').isVisible()) && /The owner chose this PIN/.test(await staff.text('registerPinHint')))
    await staff.shot('5-register-manager')
    await staff.click('#changeMyPin'); await sleep(400); await staff.shot('6-change-pin')
    await staff.fill('#pinNow', '222222'); await staff.fill('#pinNew', '333333'); await staff.fill('#pinAgain', '333334'); await staff.click('#pinForm button.primary'); await sleep(400)
    ok('two different new PINs are caught', /not the same/.test(await staff.text('pinSheetStatus')))
    await staff.fill('#pinAgain', '333333'); await staff.click('#pinForm button.primary'); await sleep(900)
    ok('the PIN is changed and the sheet closes', !(await staff.locator('#pinSheet').isVisible()) && /Your PIN is changed/.test(await staff.text('registerPinHint')))
    await staff.click('[data-period="7"]'); await sleep(900)
    ok('the open register goes on with the new PIN', /1 entries/.test(await staff.text('teamRegisterSummary')), await staff.text('teamRegisterSummary'))
    await staff.click('#exportTeamRegister'); await sleep(900)
    ok('the export works', /EMP1/.test(await staff.evaluate(() => window.__csv || '')))
    ok('only the manager ID stays on the phone, never the PIN', await staff.evaluate(() => localStorage.getItem('geoziptagManagerId') === 'M01' && !/222222|333333/.test(JSON.stringify(localStorage))))

    // The owner sees the record, gives a new PIN and removes the manager.
    await owner.click('#managersSheet .sheet-done'); await owner.click('#openManagers'); await sleep(900)
    const record = await owner.text('registerRecord')
    ok('the record names the manager who opened and exported', /Demo Anita \(M01\) exported 1 entry/.test(record) && /Demo Anita \(M01\) opened the register/.test(record) && /Demo Anita \(M01\) changed their own PIN/.test(record), record)
    await owner.locator('#registerRecord').scrollIntoViewIfNeeded(); await owner.shot('7-record')
    await owner.click('[aria-label="New PIN for Demo Anita"]'); await sleep(300); await owner.shot('8-new-pin'); await owner.fill('#pinNew', '444444'); await owner.click('#pinForm button.primary'); await sleep(900)
    ok('the owner gives a new PIN', /has a new PIN/.test(await owner.text('managersStatus')))
    await staff.click('[data-period="31"]'); await sleep(900)
    ok('an open register goes blank when its PIN stops', /Wrong manager ID or PIN/.test(await staff.text('teamRegisterSummary')) && await staff.evaluate(() => !document.querySelector('#teamRegisterList').children.length))
    ok('the new PIN opens it, with the ID filled in already', await staff.evaluate(() => document.getElementById('managerId').value === 'M01') && await staff.open('M01', '444444'))
    await owner.click('[aria-label="Remove Demo Anita"]'); await sleep(900)
    ok('removing asks first', /Remove Demo Anita \(M01\)\?/.test(owner.asked.at(-1)) && !/Demo Anita/.test(await owner.text('managersList')))
    await staff.evaluate(() => { window.__csv = '' }); await staff.click('#exportTeamRegister'); await sleep(900)
    ok('a removed manager with the register still open cannot export', /Not exported/.test(await staff.text('teamRegisterSummary')) && await staff.evaluate(() => window.__csv === ''))
    ok('nor open it again', !(await staff.open('M01', '444444')))

    // A team from before: no organisation, and its phones pick up the name later.
    const old = await (await fetch(`http://127.0.0.1:${port}/rest/v1/rpc/geoziptag_create_team`, { method: 'POST', body: JSON.stringify({ p_name: 'Old Office', p_pin: '555555' }) })).json()
    const saved = { geoziptagTeam: JSON.stringify(old) }
    const boss = await phone(saved), worker = await phone(saved)
    ok('an existing team opens with the PIN it has, and shows its name alone', await boss.open('', '555555') && /^Old Office · opened by the owner/.test(await boss.text('registerWho')))
    ok('its owner is told to change the PIN first', /Other people may know this PIN/.test(await boss.text('registerPinHint'))); await boss.shot('9-existing-team')
    await boss.click('#openManagers'); await sleep(700); await boss.fill('#organisationName', 'Demo Temple'); await boss.click('#organisationForm button'); await sleep(700)
    await worker.team()
    ok('phones that joined before pick up the organisation name', await worker.text('teamOrganisation') === 'Demo Temple')
    await boss.evaluate(() => document.getElementById('teamRegisterSheet').close()); await sleep(200)
    ok('closing the register closes the pages over it and forgets the PIN', !(await boss.locator('#managersSheet').isVisible()) && await boss.evaluate(() => document.getElementById('managerPin').value === ''))
    ok('no page errors', !errors.length, errors.join('|'))
  } catch (error) { console.log('FAIL stopped: ' + error.message) } finally { await b.close(); server.kill('SIGTERM'); await sleep(1500) }
})()

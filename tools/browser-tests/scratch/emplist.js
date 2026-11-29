const { chromium } = require('playwright')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('geoziptagEmployees')) localStorage.setItem('geoziptagEmployees', JSON.stringify({ me: 'ENDWEMP20153', list: [{ id: 'ENDWEMP20153', name: 'Siddhartha' }, { id: 'ENDWEMP20161', name: 'Lakshmi' }, { id: 'TMPLEMP009', name: 'Temp Nine' }] }))
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {}, cameraStart() {}, cameraCapture() {} }
  })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(4000)
  await p.evaluate(() => document.getElementById('employeesSheet').showModal()); await p.evaluate(() => document.querySelector('[data-open=employeesSheet]')?.click()); await sleep(500)
  const text = () => p.evaluate(() => [...document.querySelectorAll('#empList .emp-group')].map(g => g.querySelector('h4')?.textContent + ':' + [...g.querySelectorAll('.emp-text strong')].map(e => e.textContent).join(',') + '|' + g.querySelector('.emp-add')?.textContent.trim()).join(' ; '))
  const t0 = await text()
  ok('grouped by ID format, each with its own "+ Add next"', t0.includes('ENDWEMP:ENDWEMP20153,ENDWEMP20161|Add ENDWEMP20162') && t0.includes('TMPLEMP:TMPLEMP009|Add TMPLEMP010'), t0)
  await p.screenshot({ path: dir + '/emplist.png', clip: { x: 0, y: 160, width: 393, height: 692 } })
  await p.click('.emp-group:nth-of-type(2) .emp-add'); await sleep(300)   // TMPLEMP group
  ok('+ adds the next ID with the same padding and opens it for naming', await p.evaluate(() => [...document.querySelectorAll('.emp-row.editing input')].some(i => i.value === 'TMPLEMP010')), await text())
  await p.fill('.emp-row.editing input[placeholder="Add name"]', 'Temp Ten'); await p.press('.emp-row.editing input[placeholder="Add name"]', 'Enter'); await sleep(300)
  ok('the new ID is saved with its name', await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list.some(e => e.id === 'TMPLEMP010' && e.name === 'Temp Ten')))
  ok('the next "+" now offers TMPLEMP011', (await text()).includes('Add TMPLEMP011'), await text())
  // another ID format
  await p.click('#empNewSeries'); await sleep(300)
  await p.fill('.emp-row.draft input:first-child', 'outemp001'); await p.press('.emp-row.draft input:first-child', 'Enter'); await sleep(300)
  ok('a new format starts a new group (ID upper-cased)', (await text()).includes('OUTEMP:OUTEMP001|Add OUTEMP002'), await text())
  // edit
  await p.click('button[aria-label="Edit ENDWEMP20161"]'); await sleep(200)
  await p.fill('.emp-row.editing input:first-child', 'ENDWEMP20170'); await p.fill('.emp-row.editing input[placeholder="Add name"]', 'Lakshmi Devi'); await p.click('.emp-row.editing .emp-btn.ok'); await sleep(300)
  ok('editing changes the ID and the name in place', await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).list.some(e => e.id === 'ENDWEMP20170' && e.name === 'Lakshmi Devi')) && !(await text()).includes('ENDWEMP20161'), await text())
  ok('the series continues after the highest number', (await text()).includes('Add ENDWEMP20171'), await text())
  await p.click('button[aria-label="Edit ENDWEMP20170"]'); await sleep(200)
  await p.fill('.emp-row.editing input:first-child', 'ENDWEMP20153'); await p.press('.emp-row.editing input:first-child', 'Enter'); await sleep(200)
  ok('a duplicate ID is refused', /already in the list/.test(await p.textContent('#employeeStatus')))
  await p.click('.emp-row.editing .emp-btn.ok'); await sleep(100); await p.fill('.emp-row.editing input:first-child', 'ENDWEMP20170'); await p.click('.emp-row.editing .emp-btn.ok'); await sleep(200)
  // my ID: renaming mine keeps it mine
  await p.click('button[aria-label="Edit ENDWEMP20153"]'); await sleep(200)
  await p.fill('.emp-row.editing input:first-child', 'ENDWEMP20199'); await p.press('.emp-row.editing input:first-child', 'Enter'); await sleep(300)
  ok('renaming my own ID keeps it as mine', await p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagEmployees')).me) === 'ENDWEMP20199')
  // search
  await p.fill('#empSearch', 'temp t'); await sleep(300)
  ok('search finds by name (and hides the + buttons)', (await text()).includes('TMPLEMP010') && !(await text()).includes('ENDWEMP') && !(await p.$('.emp-add')), await text())
  await p.fill('#empSearch', 'zzz'); await sleep(200)
  ok('search with no match says so', /No ID or name matches/.test(await p.textContent('#empList')))
  ok('no page errors', !errors.length, errors.join('|')); await b.close()
})()

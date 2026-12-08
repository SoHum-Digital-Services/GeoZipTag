// No built-in sections: a new install starts with none, and the three sample sections older versions added are
// dropped when they are still untouched and unused (kept when renamed, given sub-sections, or used).
const { chromium } = require('playwright')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const open = async (seed) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
    await require('./mocks').prepare(ctx, dir)
    if (seed) await ctx.addInitScript((seed) => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('seeded', '1') } }, seed)
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
    await p.goto('http://localhost:8783/index.html'); await sleep(5000)
    return { p, ctx, errors, secs: () => p.evaluate(() => JSON.parse(localStorage.getItem('geoziptagSections'))) }
  }

  // 1. A new install
  let s = await open()
  ok('a new install has no sections', JSON.stringify(await s.secs()) === '[]', JSON.stringify(await s.secs()))
  await s.p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(500)
  await s.p.evaluate(() => document.querySelector('[data-open=employeesSheet]').click()); await sleep(900)
  const chips = await s.p.evaluate(() => [...document.querySelectorAll('#hubSections .sec-chip')].map(c => c.textContent.trim()))
  ok('no Regular / Temple / Outsourcing chips in the Employees page', !chips.some(t => /Regular|Temple|Outsourcing/.test(t)), chips.join('|'))
  ok('the section bar is still there, so sections can be added', await s.p.evaluate(() => !document.getElementById('hubSections').hidden))
  const html = await s.p.content()
  ok('no sample section names anywhere on the page', !/Temple Staff|Outsourcing Staff|Regular Staff/.test(html))
  ok('no page errors (new install)', !s.errors.length, s.errors.join('|'))
  await s.ctx.close()

  // 2. An older install with the three samples, untouched and unused
  const samples = [{ id: 'regular', name: 'Regular Staff' }, { id: 'temple', name: 'Temple Staff' }, { id: 'outsourcing', name: 'Outsourcing Staff' }]
  s = await open({ geoziptagSections: samples, geoziptagEmployees: { me: '', list: [{ id: 'E1', name: 'A' }] } })
  ok('untouched, unused samples are removed', JSON.stringify(await s.secs()) === '[]', JSON.stringify(await s.secs()))
  ok('no page errors (old samples)', !s.errors.length, s.errors.join('|'))
  await s.ctx.close()

  // 3. Samples that were used, renamed or given sub-sections stay, and so do the user's own
  s = await open({
    geoziptagSections: [{ id: 'regular', name: 'Regular Staff' }, { id: 'temple', name: 'Temple Staff' }, { id: 'outsourcing', name: 'Contract Staff' },
      { id: 'kitchen-x', name: 'Kitchen' }],
    geoziptagEmployees: { me: '', list: [{ id: 'E1', name: 'A', section: 'temple' }] },
    geoziptagAttendance: [{ id: 'E2', name: 'B', section: 'regular', action: 'in', time: new Date().toISOString(), date: '01/12/2026', clock: '09:00:00', status: 'ON TIME' }]
  })
  const kept = (await s.secs()).map(x => x.name).join('|')
  ok('used, renamed and the user\'s own sections are kept', kept === 'Regular Staff|Temple Staff|Contract Staff|Kitchen', kept)
  await s.ctx.close()
  s = await open({ geoziptagSections: [{ id: 'temple', name: 'Temple Staff', subs: [{ id: 'k', name: 'Kitchen' }] }, { id: 'regular', name: 'Regular Staff' }] })
  const kept2 = (await s.secs()).map(x => x.name).join('|')
  ok('a sample with sub-sections is kept; the untouched one goes', kept2 === 'Temple Staff', kept2)
  ok('no page errors (kept sections)', !s.errors.length, s.errors.join('|'))
  await b.close()
})()

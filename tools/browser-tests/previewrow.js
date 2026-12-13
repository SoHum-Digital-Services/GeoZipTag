// Settings > App updates > Preview versions: hidden for ordinary users, shown after 7 quick taps on the version line,
// always shown on a phone already on the preview, and the switch still asks the app for the other version.
const { chromium } = require('playwright');
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
async function open(b, { channel = 'live', withCall = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await require('./mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.addInitScript(({ channel, withCall }) => {
    window.__calls = []
    const host = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {}, cameraStart() {}, checkForUpdates() {}, applyUpdate() {}, otaConfirm() {},
      updateInfo: () => JSON.stringify({ app: '1.31', updates: true, web: channel === 'preview' ? '26.12.13-0100-preview' : '26.12.13-0000', pending: false, pendingLabel: '', channel }) }
    if (withCall) host.setUpdateChannel = (c) => __calls.push(c)
    window.AndroidHost = host
  }, { channel, withCall })
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(1500)
  return p
}
const rowHidden = (p) => p.evaluate(() => document.getElementById('previewRow').hidden)
const tap = (p, n, gap = 50) => p.evaluate(async ([n, gap]) => { for (let i = 0; i < n; i++) { document.getElementById('appVersion').click(); await new Promise(r => setTimeout(r, gap)) } }, [n, gap])
;(async () => {
  const b = await chromium.launch()
  let p = await open(b)
  ok('live phone: row hidden by default', await rowHidden(p))
  await tap(p, 6)
  ok('6 taps are not enough', await rowHidden(p))
  await tap(p, 1)
  ok('the 7th tap shows the row', !(await rowHidden(p)))
  ok('and says so in plain words', /now shown/i.test(await p.evaluate(() => document.getElementById('updateStatus').textContent)))
  await p.evaluate(() => document.getElementById('previewChannel').click())
  ok('switch still asks the app for "preview"', JSON.stringify(await p.evaluate(() => __calls.slice())) === '["preview"]')
  ok('no page errors', !p.errors.length, p.errors.join('|'))

  p = await open(b)
  await tap(p, 4); await p.waitForTimeout(2200); await tap(p, 3)
  ok('taps more than 2 seconds apart start again (4 + pause + 3 does not count)', await rowHidden(p))
  await tap(p, 7)
  ok('a clean run of 7 afterwards works', !(await rowHidden(p)))

  p = await open(b, { channel: 'preview' })
  ok('preview phone: row shown without any tapping (the way back)', !(await rowHidden(p)))
  ok('preview phone: switch is on and version says (preview)', await p.evaluate(() => document.getElementById('previewChannel').checked && document.getElementById('appVersion').textContent.includes('(preview)')))
  await p.evaluate(() => document.getElementById('previewChannel').click())
  ok('turning it off asks the app for "live"', JSON.stringify(await p.evaluate(() => __calls.slice())) === '["live"]')

  p = await open(b, { withCall: false })
  await tap(p, 7)
  ok('older app without the call: row stays hidden even after 7 taps', await rowHidden(p))
  await b.close()
})()

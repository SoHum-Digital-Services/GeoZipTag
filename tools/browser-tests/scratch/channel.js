const { chromium } = require('playwright');
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function run(withCall, channel) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
  await ctx.addInitScript(({ withCall, channel }) => {
    window.__calls = []
    const host = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {}, cameraLayout() {}, cameraStart() {}, checkForUpdates() {}, applyUpdate() {}, otaConfirm() {},
      updateInfo: () => JSON.stringify({ app: '1.23', updates: true, web: channel === 'preview' ? '26.11.28-0100-preview' : '26.11.27-1650', pending: false, pendingLabel: '', channel }) }
    if (withCall) host.setUpdateChannel = (c) => __calls.push(c)
    window.AndroidHost = host
  }, { withCall, channel })
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://localhost:8783/index.html'); await sleep(1500)
  const r = await p.evaluate(() => ({ rowHidden: document.getElementById('previewRow').hidden, checked: document.getElementById('previewChannel').checked, version: document.getElementById('appVersion').textContent }))
  const out = { r, errors }
  if (withCall) { await p.evaluate(() => document.getElementById('previewChannel').click()); out.calls = await p.evaluate(() => __calls.slice()); out.status = await p.evaluate(() => document.getElementById('updateStatus').textContent) }
  await b.close(); return out
}
;(async () => {
  let o = await run(true, 'live')
  ok('row visible when the app supports channels', o.r.rowHidden === false)
  ok('live: switch off, version text has no (preview)', o.r.checked === false && !o.r.version.includes('preview'), o.r.version)
  ok('turning the switch on asks the app for "preview"', JSON.stringify(o.calls) === '["preview"]', JSON.stringify(o.calls))
  ok('status tells what is happening', /preview/i.test(o.status), o.status)
  o = await run(true, 'preview')
  ok('preview: switch on and version text says (preview)', o.r.checked === true && o.r.version.includes('(preview)'), o.r.version)
  o = await run(false, 'live')
  ok('older app without the call: row stays hidden', o.r.rowHidden === true)
  ok('no page errors', !o.errors.length, o.errors.join('|'))
})()

// Create report > "Save as PDF" (Android app only): shown only when the bridge has saveReportPdf, hands a real PDF
// (A4 pages, JPEG pictures) to the bridge with a safe file name, keeps Print working, and is absent without the bridge.
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const dir = process.argv[2]
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const web = 'http://localhost:8783/index.html'
async function open(b, bridge) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await ctx.addInitScript((bridge) => {
    if (bridge) window.AndroidHost = { saveReportPdf(name, data) { window.__pdf = { name, data } }, printReport() { window.__printed = true } }
  }, bridge)
  const page = await ctx.newPage()
  await page.goto(web)
  await page.waitForTimeout(600)
  await page.evaluate(() => document.getElementById('reports').showModal())
  return page
}
;(async () => {
  const b = await chromium.launch()
  let page = await open(b, false)
  ok('no bridge: Save as PDF hidden, print label unchanged', await page.locator('#saveReportPdf').isHidden() && /save as PDF/.test(await page.locator('#printReport').textContent()))
  await page.close()

  page = await open(b, true)
  ok('bridge: Save as PDF shown, print button says Print', await page.locator('#saveReportPdf').isVisible() && (await page.locator('#printReport').textContent()) === 'Print')
  await page.setInputFiles('#reportPhoto', path.join(dir, 'native.jpg'))
  await page.evaluate(() => { document.querySelector('.report-details').open = true })
  await page.fill('#reportCompany', 'Sharma Infra')
  await page.fill('#reportProject', 'Tower B / 4th floor: slab #2')
  await page.fill('#reportNote', 'Slab shuttering finished, ready for concrete.\nSecond line.')
  await page.click('#saveReportPdf')
  page.on('console', m => console.log('CON', m.text())); page.on('pageerror', e => console.log('ERR', e.message))
  await page.waitForFunction(() => window.__pdf || /could not/.test(document.getElementById('reportStatus').textContent), null, { timeout: 30000 })
  console.log('status:', await page.locator('#reportStatus').textContent())
  const { name, data } = await page.evaluate(() => window.__pdf)
  const pdf = Buffer.from(data, 'base64')
  ok('file name is safe', /^[A-Za-z0-9_-]{1,100}\.pdf$/.test(name), name)
  ok('starts with %PDF and ends with %%EOF', pdf.slice(0, 5).toString() === '%PDF-' && pdf.slice(-6).toString().includes('%%EOF'), pdf.length + ' bytes')
  const text = pdf.toString('latin1')
  ok('one page, A4', (text.match(/\/Type \/Page /g) || []).length === 1 && text.includes('/MediaBox [0 0 595.28 841.89]'))
  const xref = Number(/startxref\n(\d+)/.exec(text)[1])
  ok('xref offset points at the xref table', text.slice(xref, xref + 4) === 'xref')
  const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]))
  ok('every object offset points at its "n 0 obj"', offsets.every((o, i) => text.startsWith(`${i + 1} 0 obj`, o)))
  ok('status says ready, button enabled again', (await page.locator('#reportStatus').textContent()) === 'The PDF is ready.' && !(await page.locator('#saveReportPdf').isDisabled()))
  fs.writeFileSync(path.join(dir, 'report.pdf'), pdf)
  console.log('PDF written to ' + path.join(dir, 'report.pdf'))
  await page.evaluate(() => { window.__pdf = undefined })
  await page.click('#printReport')
  await page.waitForFunction(() => window.__printed, null, { timeout: 30000 })
  ok('Print still goes to the print bridge, not the PDF one', await page.evaluate(() => !window.__pdf))
  await b.close()
})()

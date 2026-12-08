// A plain spreadsheet view of the CSV the app exported (no real app's branding), in two scroll positions.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const parse = (text) => { const rows = []; let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) { const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = '' } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' } else cell += c }
  if (cell || row.length) { row.push(cell); rows.push(row) } return rows }
const rows = parse(fs.readFileSync('shots/export.csv', 'utf8')), name = fs.readFileSync('shots/export-name.txt', 'utf8').trim()
const widths = [86, 76, 92, 140, 128, 86, 64, 132, 104, 100, 300, 84, 84, 60, 110]
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const letters = 'ABCDEFGHIJKLMNO'
const html = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:390px;height:844px;overflow:hidden;background:#fff;font-family:Roboto,'DejaVu Sans',sans-serif}
.bar{height:56px;background:#1e7e45;color:#fff;display:flex;align-items:center;gap:10px;padding:0 14px;margin-top:28px}
.bar b{font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.status{position:absolute;top:0;left:0;right:0;height:28px;background:#196b3a;color:#fff;font-size:12px;display:flex;justify-content:space-between;align-items:center;padding:0 16px}
.wrap{position:absolute;top:84px;left:0;right:0;bottom:0;overflow:hidden}
table{border-collapse:collapse;font-size:12px;table-layout:fixed}
td,th{border:1px solid #e0e0e0;height:30px;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#202124}
th{background:#f1f3f4;color:#5f6368;font-weight:500;text-align:center}
td.n{background:#f1f3f4;color:#5f6368;text-align:center;width:34px;padding:0}
tr.h td:not(.n){font-weight:700}
</style><div class="status"><span>6:07</span><span>▲ ◢ ▮</span></div>
<div class="bar"><span style="font-size:20px">▦</span><b>${esc(name)}</b></div>
<div class="wrap" id="w"><table style="width:${34 + widths.reduce((a, b) => a + b, 0)}px"><colgroup><col style="width:34px">${widths.map(w => `<col style="width:${w}px">`).join('')}</colgroup>
<tr><th></th>${widths.map((_, i) => `<th>${letters[i]}</th>`).join('')}</tr>
${rows.slice(0, 22).map((r, i) => `<tr class="${i === 0 ? 'h' : ''}"><td class="n">${i + 1}</td>${widths.map((_, k) => `<td>${esc(r[k] || '')}</td>`).join('')}</tr>`).join('')}
</table></div>`
fs.writeFileSync('sheet.html', html)
;(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage()
  await p.goto('file://' + path.join(__dirname, 'sheet.html'))
  await p.screenshot({ path: 'shots/z1-sheet-a.png' })
  await p.evaluate(() => { document.getElementById('w').scrollLeft = 34 + 86 + 76 + 92 + 140 + 128 + 86 })
  await p.screenshot({ path: 'shots/z2-sheet-b.png' })
  await b.close() })()

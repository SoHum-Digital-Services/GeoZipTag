// Renders scene.html frame by frame. node render.js test | node render.js all
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const mode = process.argv[2] || 'test'; const dir = __dirname; const lang = process.env.LANG_HASH || ''
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage()
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  await p.goto('file://' + path.join(dir, 'scene.html') + (lang ? '#' + lang : ''))
  await p.evaluate(() => document.fonts.ready)
  const steps = JSON.parse(fs.readFileSync(path.join(dir, 'shots/steps.json')))
  const total = await p.evaluate((s) => window.setup(s), steps)
  console.log('total seconds', total.toFixed(2))
  if (mode === 'test') {
    const seg = await p.evaluate(() => JSON.stringify(window.__segs || null))
    const times = (process.argv[3] || '1,4.5,6.4,9,12,16').split(',').map(Number)
    fs.mkdirSync(path.join(dir, 'test'), { recursive: true })
    for (const t of times) { await p.evaluate((t) => window.render(t), t); await p.screenshot({ path: path.join(dir, `test/t${t}.jpg`), type: 'jpeg', quality: 80 }) }
  } else {
    const out = path.join(dir, lang ? 'frames-' + lang : 'frames'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out)
    const n = Math.ceil(total * 30)
    for (let f = 0; f < n; f++) {
      await p.evaluate((t) => window.render(t), f / 30)
      await p.screenshot({ path: path.join(out, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 })
      if (f % 300 === 0) console.log('frame', f, 'of', n)
    }
  }
  await b.close()
})()

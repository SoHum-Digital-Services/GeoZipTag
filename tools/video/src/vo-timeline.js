// node vo-timeline.js <dir>: writes <dir>/te-timeline.json, the Telugu caption or card text of each segment, with its times
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const dir = path.resolve(process.argv[2])
;(async () => { const b = await chromium.launch(); const p = await b.newPage()
  await p.goto('file://' + path.join(dir, 'scene.html') + '#te')
  await p.evaluate(s => window.setup(s), JSON.parse(fs.readFileSync(path.join(dir, 'shots/steps.json'))))
  const r = await p.evaluate(() => segs.map(s => s.kind === 'card'
    ? { kind: 'card', from: s.from, to: s.to, a: s.title, b: (s.text || '').replace(/\n/g, ' ') }
    : { kind: 'screen', from: s.from, to: s.to, name: steps[s.i].name, a: (captionsTe[s.i] || [''])[0], b: (captionsTe[s.i] || ['', ''])[1] }))
  fs.writeFileSync(path.join(dir, 'te-timeline.json'), JSON.stringify(r, null, 1))
  console.log(r.map(x => `${x.from.toFixed(1)}-${x.to.toFixed(1)} ${x.kind} ${x.name || ''} | ${x.a} | ${x.b}`).join('\n')); await b.close() })()

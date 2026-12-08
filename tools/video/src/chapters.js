// Prints the YouTube chapter list for the video: node chapters.js
// A chapter starts at the time card in front of the step named in YT (see caps.js), or at the step itself.
// YouTube needs the first chapter at 0:00, at least three chapters, and each one at least 10 seconds long.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
;(async () => { const b = await chromium.launch(); const p = await b.newPage()
  await p.goto('file://' + path.join(__dirname, 'scene.html'))
  await p.evaluate(s => window.setup(s), JSON.parse(fs.readFileSync(path.join(__dirname, 'shots/steps.json'))))
  const { list, total } = await p.evaluate(() => {
    const list = []
    segs.forEach((s, k) => {
      if (s.kind !== 'screen') return
      const title = YT[steps[s.i].name]; if (!title) return
      const prev = segs[k - 1]
      list.push({ at: prev && prev.kind === 'card' ? prev.from : s.from, title })
    })
    return { list, total }
  })
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
  const problems = []
  if (!list.length || list[0].at !== 0) problems.push('the first chapter must start at 0:00')
  if (list.length < 3) problems.push('YouTube needs at least 3 chapters')
  list.forEach((c, i) => { const len = (list[i + 1] ? list[i + 1].at : total) - c.at; if (len < 10) problems.push(`"${c.title}" is only ${len.toFixed(1)} s (minimum 10 s)`) })
  console.log(list.map(c => `${mmss(c.at)} ${c.title}`).join('\n'))
  console.log(`\n# total ${mmss(total)}` + (problems.length ? '\n# PROBLEMS:\n# ' + problems.join('\n# ') : '\n# chapter rules satisfied'))
  await b.close() })()

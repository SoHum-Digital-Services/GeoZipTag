// Joins the pieces into shots/steps.json, the list render.js plays: the phone home screen and the real splash first,
// then the steps captured from the app (capture-day.js), then the two spreadsheet views of the exported CSV (sheet.js).
// Run after: node snap.js, bash extract-splash.sh, node capture-day.js shots, node sheet.js
const fs = require('fs')
const captured = JSON.parse(fs.readFileSync('shots/steps-capture.json'))
const homeTap = fs.existsSync('home-tap.json') ? JSON.parse(fs.readFileSync('home-tap.json')) : { x: 341.25, y: 574 }
const pre = [
  { name: 'home', file: 'shots/a0-home.png', tap: homeTap },
  { name: 'splash-icon', file: 'shots/a1-splash-icon.png' },
  { name: 'splash', file: '', seq: { dir: 'splash', count: 105, fps: 30 } }
]
const post = [
  { name: 'sheet-a', file: 'shots/z1-sheet-a.png', swipe: { from: { x: 260, y: 480 }, to: { x: 170, y: 480 } } },
  { name: 'sheet-b', file: 'shots/z2-sheet-b.png' }
]
const steps = pre.concat(captured, post)
fs.writeFileSync('shots/steps.json', JSON.stringify(steps, null, 1))
console.log('steps.json:', steps.length, 'steps')

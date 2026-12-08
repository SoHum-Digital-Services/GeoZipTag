// Cuts the full render into Reels: [title card] + a part of the timeline + the end card, each with its own music.
// node clips.js <lang: en|te>
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process')
const lang = process.argv[2] || 'en'; const dir = __dirname; const FPS = 30, TITLE = 1.8
const frames = path.join(dir, lang === 'te' ? 'frames-te' : 'frames')
const { segs, total } = JSON.parse(fs.readFileSync(path.join(dir, 'segs.json')))
const at = (name) => segs.find(s => s.name === name).from
const outro = segs.find(s => s.name === 'outro')
const clips = [
  { n: 1, from: 0, to: at('card-cam-856') },
  { n: 2, from: at('card-cam-856'), to: at('card-cam-1002'), en: ['Morning', 'Log in, share, a group photo, LATE'], te: ['ఉదయం', 'లాగిన్, షేర్, గ్రూప్ ఫోటో, LATE'] },
  { n: 3, from: at('card-cam-1002'), to: at('card-cam-1410'), en: ['Week Off, a site visit, video', 'Satellite with a note, Maps, hold to record'], te: ['వీక్ ఆఫ్, సైట్ విజిట్, వీడియో', 'నోట్‌తో Satellite, Maps, నొక్కి పట్టుకుని రికార్డ్'] },
  { n: 4, from: at('card-cam-1410'), to: at('card-settings-2'), en: ['Fix it by hand, then log out', 'EARLY, ON TIME, and the team together'], te: ['చేతితో సరిచేయండి, తర్వాత లాగౌట్', 'EARLY, ON TIME, టీమ్ అంతా కలిసి'] },
  { n: 5, from: at('card-settings-2'), to: outro.from, en: ['The register, then Excel', 'Filter, export CSV, open in Sheets'], te: ['రిజిస్టర్, తర్వాత Excel', 'ఫిల్టర్, CSV ఎక్స్‌పోర్ట్, Sheets లో తెరవండి'] }
]
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage()
  await p.goto('file://' + path.join(dir, 'scene.html') + (lang === 'te' ? '#te' : ''))
  await p.evaluate(() => document.fonts.ready)
  await p.evaluate(s => window.setup(s), JSON.parse(fs.readFileSync(path.join(dir, 'shots/steps.json'))))
  for (const c of clips) {
    const out = path.join(dir, `clip${c.n}-${lang}`); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out)
    let k = 0
    const put = (src) => fs.copyFileSync(src, path.join(out, String(k++).padStart(5, '0') + '.jpg'))
    const title = c[lang]
    if (title) {   // a title card over the clip's first picture
      for (let f = 0; f < TITLE * FPS; f++) {
        await p.evaluate(([t, title, u]) => {
          window.render(t)
          const card = document.getElementById('card'); card.style.opacity = u
          document.getElementById('cardT').textContent = title[0]; document.getElementById('cardP').innerText = title[1]
          document.getElementById('cardTag').textContent = 'GeoZiptag'; document.getElementById('cardTag').style.display = ''
          document.getElementById('cardSmall').textContent = ''
          document.getElementById('cap').style.opacity = 0
        }, [c.from, title, Math.min(1, f / 8, (TITLE * FPS - f) / 8)])
        await p.screenshot({ path: path.join(out, String(k++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 })
      }
    }
    const lead = title ? TITLE : 0
    for (let f = Math.round(c.from * FPS); f < Math.round(c.to * FPS); f++) put(path.join(frames, String(f).padStart(5, '0') + '.jpg'))
    for (let f = Math.round(outro.from * FPS); f < Math.round(total * FPS); f++) put(path.join(frames, String(f).padStart(5, '0') + '.jpg'))
    const dur = k / FPS
    // music made for this clip's length, with the taps and shutter sounds where they fall in it
    const inClip = segs.filter(s => s.press !== null && s.press >= c.from && s.press < c.to)
    const shift = (x) => (x - c.from + lead).toFixed(3)
    const presses = inClip.map(s => shift(s.press)).join(',') || '0.01'
    const shutters = inClip.filter(s => s.shutter).map(s => shift(s.press)).join(',') || String((dur + 5).toFixed(2))
    const wav = path.join(out, 'music.wav')
    execFileSync('python3', [path.join(dir, 'music.py'), presses, shutters, wav, dur.toFixed(3)])
    const mp4 = path.join(dir, `geoziptag-day-reel${c.n}${lang === 'te' ? '-telugu' : ''}.mp4`)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(out, '%05d.jpg'), '-i', wav, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', mp4])
    console.log(path.basename(mp4), dur.toFixed(1) + ' s')
  }
  await b.close()
})()

const { chromium } = require('playwright');
const dir = process.argv[2], shotName = process.argv[3] || 'frame-new.png'
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''))
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  for (const [w, h] of [[360, 747], [390, 844], [412, 915]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' })
    await require('../mocks').prepare(ctx, dir, { mode: 'fast' })
    await ctx.addInitScript(() => {
      window.__layout = []
      const pos = () => ({ coords: { latitude: 17.194661, longitude: 79.198545, accuracy: 8 }, timestamp: Date.now() })
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok) { setTimeout(() => ok(pos()), 80); return 1 }, getCurrentPosition(ok) { setTimeout(() => ok(pos()), 60) }, clearWatch() {} } })
      window.AndroidHost = { hasLocationAccess: () => true, exportPhoto() {}, cameraStop() {}, cameraFocus() {}, cameraSet() {},
        cameraLayout: (...a) => __layout.push(a.map(Math.round)),
        cameraStart: (f) => setTimeout(() => { onNativeCamera({ ok: true, facing: f, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }); setTimeout(() => window.onNativeCameraFrame?.(), 50) }, 200),
        cameraCapture: (id) => setTimeout(() => onNativePhoto(id, true), 100) }
    })
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message))
    await p.goto('http://localhost:8783/index.html'); await sleep(6500)
    const m = await p.evaluate(() => {
      const r = (el) => el.getBoundingClientRect()
      const vf = r(document.querySelector('.viewfinder')), tray = r(document.getElementById('controls'))
      const ls = document.getElementById('liveStamp'), lsr = r(ls)
      const active = document.querySelector('#modeTrack [aria-pressed=true]'), shutter = r(document.getElementById('shutter'))
      const ar = r(active)
      return { vf: [vf.left, vf.top, vf.width, vf.height, vf.bottom].map(Math.round), trayTop: Math.round(tray.top),
        stamp: [lsr.left, lsr.top, lsr.width, lsr.height].map(Math.round), canvasW: ls.width,
        layout: __layout.slice(-1)[0], modeOff: Math.round((ar.left + ar.width / 2) - (shutter.left + shutter.width / 2)),
        clearance: getComputedStyle(document.documentElement).getPropertyValue('--stamp-clearance'),
        trayBg: Math.round(r(document.querySelector('.shutter-tray') || document.getElementById('controls')).top),
        pills: [r(document.getElementById('styleStrip')).top, r(document.getElementById('styleStrip')).bottom].map(Math.round),
        pillOff: (() => { const a = r(document.querySelector('.style-pill[aria-pressed=true]')); return Math.round(a.left + a.width / 2 - (shutter.left + shutter.width / 2)) })(),
        cardBottom: (() => { const c = ls.getContext('2d'), d = c.getImageData(0, 0, ls.width, ls.height).data; for (let y = ls.height - 1; y >= 0; y--) { for (let x = 0; x < ls.width; x += 4) if (d[(y * ls.width + x) * 4 + 3] > 40) return Math.round(lsr.top + y / (ls.width / lsr.width)) } return -1 })() }
    })
    const tag = `${w}x${h}`
    ok(`${tag}: photo frame ends at or above the tray (stamp fully visible)`, m.vf[4] <= m.trayTop + 1, `frame bottom ${m.vf[4]}, tray top ${m.trayTop}, frame ${m.vf}`)
    ok(`${tag}: frame keeps the 16:9 shape`, Math.abs(m.vf[3] / m.vf[2] - 16 / 9) < 0.02, (m.vf[3] / m.vf[2]).toFixed(3))
    ok(`${tag}: live stamp sits exactly on the frame`, m.stamp.join() === m.vf.slice(0, 4).join(), `stamp ${m.stamp}`)
    ok(`${tag}: native preview gets the same frame`, m.layout && m.layout.join() === m.vf.slice(0, 4).join(), `${m.layout}`)
    ok(`${tag}: chosen mode (PHOTO) centred under the shutter`, Math.abs(m.modeOff) <= 1, `${m.modeOff}px off`)
    ok(`${tag}: stamp card ends above the pills`, m.cardBottom > 0 && m.cardBottom <= m.pills[0], `card bottom ${m.cardBottom}, pills ${m.pills}`)
    ok(`${tag}: pills sit above the dark tray, not inside it`, m.pills[1] <= m.trayBg + 1, `pills end ${m.pills[1]}, tray starts ${m.trayBg}`)
    ok(`${tag}: active pill centred over the shutter`, Math.abs(m.pillOff) <= 1, `${m.pillOff}px off`)
    console.log(`   gaps: card->pills ${m.pills[0] - m.cardBottom}px, pills->tray ${m.trayBg - m.pills[1]}px (pill strip ${m.pills[1]-m.pills[0]}px)`)
    ok(`${tag}: no page errors`, !errors.length, errors.join(' | '))
    if (w === 360) await p.screenshot({ path: dir + '/' + shotName })
    await ctx.close()
  }
  await b.close()
})()

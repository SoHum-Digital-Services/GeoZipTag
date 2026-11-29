const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const dir = process.argv[2]
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: 'Asia/Kolkata', permissions: ['geolocation'], geolocation: { latitude: 17.194661, longitude: 79.198545 } });
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(dir + '/real.jpg') }));
  await ctx.addInitScript(() => {
    window.__saved = []
    // Stand-in for the native banner: drawn where the app would place Google's 320x50 test ad.
    const draw = (x, y, w, h) => {
      let slot = document.getElementById('__ad')
      if (!slot) {
        slot = document.createElement('div'); slot.id = '__ad'
        slot.innerHTML = `<div style="position:relative;width:320px;height:50px;background:#fff;border:1px solid #d6d6d6;display:flex;align-items:center;justify-content:center;font:13px Roboto,Arial,sans-serif;color:#333">
          <span style="position:absolute;left:0;top:0;background:#f9ab00;color:#000;font-size:9px;font-weight:700;padding:1px 4px">Test Ad</span>
          Nice job! This is a 320x50 test ad.</div>`
        document.body.appendChild(slot)
      }
      Object.assign(slot.style, { position: 'fixed', left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 })
    }
    window.AndroidHost = { hasLocationAccess: () => true, exportPhoto: () => __saved.push(1), cameraStop() {}, cameraFocus() {}, cameraLayout() {}, cameraSet() {}, deletePhoto() {},
      adShow: draw, adHide: () => { const s = document.getElementById('__ad'); if (s) s.style.display = 'none' },
      cameraStart: (facing) => setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30),
      cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 100) }
  });
  const p = await ctx.newPage()
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000)
  await p.screenshot({ path: dir + '/mock-camera.png' })
  await p.click('#shutter'); await p.waitForFunction(() => __saved.length > 0); await p.waitForTimeout(1500)
  await p.click('#lastPhotoButton'); await p.waitForTimeout(1000)
  await p.screenshot({ path: dir + '/mock-photo-ad.png' })
  await b.close()
})();

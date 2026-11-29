const { chromium } = require('playwright');
const fs = require('fs');
const ok = (l, c, x = '') => console.log((c ? 'PASS' : 'FAIL') + ' ' + l + (x ? ' | ' + x : ''));
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera', 'microphone', 'geolocation'], geolocation: { latitude: 17.176139, longitude: 79.214361 } });
  await require('../mocks').prepare(ctx, process.argv[2])
  await ctx.route('**/native-photo/*.jpg', route => route.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(process.argv[2] + '/native.jpg') }));
  await ctx.addInitScript(() => {
    window.__calls = []; window.__video = { bytes: 0, begin: null, end: null }
    window.AndroidHost = {
      hasLocationAccess: () => true, exportPhoto: (a, n) => __calls.push('export:' + a + ':' + n), deletePhoto: (n) => __calls.push('delete:' + n),
      cameraStop: () => __calls.push('stop'), cameraFocus() {}, cameraLayout() {}, cameraSet() {}, cameraCapture: (id) => setTimeout(() => window.onNativePhoto(id, true), 30),
      cameraStart: (facing) => { __calls.push('nativeStart'); setTimeout(() => window.onNativeCamera({ ok: true, facing, width: 3024, height: 4032, zoom: 1, zoomMin: 1, zoomMax: 10, cameras: 2 }), 30) },
      videoBegin: (id, name) => { __video.begin = name },
      videoChunk: (id, data) => { __video.bytes += atob(data).length },
      videoEnd: (id, action) => { __video.end = action; if (action === 'save') setTimeout(() => window.onVideoSaved(__video.begin, true), 50) },
    }
  });
  let p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(4000);
  ok('Photo is the starting mode, on the phone camera', await p.evaluate(() => document.documentElement.classList.contains('native-camera') && document.querySelector('[data-mode=photo]').getAttribute('aria-pressed') === 'true'))
  await p.mouse.move(300, 400); await p.mouse.down(); await p.mouse.move(120, 410, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(3000)
  const state = await p.evaluate(() => ({ video: document.body.classList.contains('video-mode'), native: document.documentElement.classList.contains('native-camera'), audio: video.srcObject?.getAudioTracks().length, label: shutter.getAttribute('aria-label') }))
  ok('swiping left switches to Video (browser camera with sound)', state.video && !state.native && state.audio === 1 && state.label === 'Record video', JSON.stringify(state))
  const centre = await p.evaluate(() => { const r = document.querySelector('[data-mode=video]').getBoundingClientRect(); return Math.round(r.left + r.width / 2) })
  ok('VIDEO label slides to the centre', Math.abs(centre - 195) <= 3, String(centre))
  await p.click('#shutter'); await p.waitForTimeout(500)
  ok('recording: red timer shown, controls locked', await p.isVisible('#recordTime') && await p.isDisabled('#switchCamera') && (await p.getAttribute('#shutter', 'aria-label')) === 'Stop recording')
  await p.screenshot({ path: process.argv[2] + '/recording.png' })
  await p.waitForTimeout(3200)
  ok('timer counts', (await p.textContent('#recordClock')) === '00:03', await p.textContent('#recordClock'))
  await p.click('#shutter'); await p.waitForTimeout(2500)
  const v = await p.evaluate(() => __video)
  ok('video sent to the app and saved', v.begin && /\.(mp4|webm)$/.test(v.begin) && v.bytes > 50000 && v.end === 'save', JSON.stringify(v))
  ok('thumbnail shows the video', await p.evaluate(() => lastPhotoButton.classList.contains('is-video') && !lastPhotoImage.hidden))
  await p.click('#lastPhotoButton'); await p.waitForTimeout(1500)
  const r = await p.evaluate(() => ({ shown: !resultVideo.hidden, img: !result.hidden, duration: resultVideo.duration, w: resultVideo.videoWidth, h: resultVideo.videoHeight }))
  ok('opens as a playable video', r.shown && !r.img && (r.duration > 2 || r.duration === Infinity), JSON.stringify(r))
  await p.screenshot({ path: process.argv[2] + '/video-review.png' })
  await p.click('#share'); await p.waitForTimeout(1500)
  ok('Share sends the video to the share sheet', (await p.evaluate(() => __video.end)) === 'share')
  await p.evaluate(() => window.closeGeoStampDialog?.())
  await p.waitForTimeout(500)
  await p.click('[data-mode=photo]'); await p.waitForTimeout(2500)
  ok('Photo mode returns to the phone camera', await p.evaluate(() => document.documentElement.classList.contains('native-camera') && __calls.filter(c => c === 'nativeStart').length === 2))
  await p.close()
  p = await ctx.newPage(); await p.goto('http://localhost:8783/index.html'); await p.waitForTimeout(3000)
  ok('after reopening, the video is still the last item', await p.evaluate(() => lastPhotoButton.classList.contains('is-video')))
  await p.click('#lastPhotoButton'); await p.waitForTimeout(800); await p.click('#deletePhoto'); await p.click('#confirmDelete'); await p.waitForTimeout(800)
  ok('Delete removes the video from the gallery', (await p.evaluate(() => __calls.find(c => c.startsWith('delete:')))) === 'delete:' + v.begin)
  await b.close();
})();

// Shared helpers for the app-simulation tests: working address/map services and a first camera frame.
const fs = require('fs')
const photon = JSON.stringify({ features: [{ properties: { name: 'Narketpally', city: 'Narketpally', state: 'Telangana', country: 'India', postcode: '508254', street: 'Medarametla Road', type: 'street' } }] })
const osm = JSON.stringify({ address: { road: 'Medarametla Road', town: 'Narketpally', state_district: 'Nalgonda', state: 'Telangana', postcode: '508254', country: 'India' } })
exports.photon = photon
exports.osm = osm
// controls: { mode: 'fast' | 'gate' (waits for release()) | 'fail' | 'hang' }
exports.prepare = async function (ctx, dir, controls = { mode: 'fast' }) {
  let release
  const gate = new Promise(r => { release = r })
  controls.release = () => release()
  const wait = async () => {
    if (controls.mode === 'hang') await new Promise(() => {})
    if (controls.mode === 'gate') await gate
  }
  const answer = (body, type) => async route => {
    await wait()
    if (controls.mode === 'fail') return route.abort()
    route.fulfill({ contentType: type, body })
  }
  await ctx.route('https://photon.komoot.io/**', answer(photon, 'application/json'))
  await ctx.route('https://nominatim.openstreetmap.org/**', answer(osm, 'application/json'))
  await ctx.route(/arcgis/i, answer(fs.readFileSync(dir + '/tile.jpg'), 'image/jpeg'))
  // The app tells the page when the first preview frame has arrived; the simulated camera does the same.
  await ctx.addInitScript(() => {
    let real
    Object.defineProperty(window, 'onNativeCamera', { configurable: true, set: v => { real = v },
      get: () => real && ((state) => { real(state); if (state && state.ok) setTimeout(() => window.onNativeCameraFrame && window.onNativeCameraFrame(), 60) }) })
  })
  // Older tests assume the camera screen after a photo: they run with "Keep photo on screen" off, unless the
  // test asks for the new behaviour with controls.reviewAfter = true.
  if (!controls.reviewAfter) await ctx.addInitScript(() => {
    if (localStorage.getItem('geostampPreferences') === null) localStorage.setItem('geostampPreferences', '{"reviewAfter":false}')
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'geostampPreferences') { try { const o = JSON.parse(value); if (o.reviewAfter === undefined) { o.reviewAfter = false; value = JSON.stringify(o) } } catch {} }
      return set.call(this, key, value)
    }
  })
  return controls
}

import qrcode from './vendor/qrcode.mjs'

const $ = (id) => document.getElementById(id)
const video = $('video')
const file = $('file')
const status = $('status')
const styleTrack = $('styleTrack')   // the stamp style pills above the shutter
const android = window.AndroidHost
// Apps keep the launch cover (in the page) up until startup is done; the browser version has none.
const launchCover = android ? $('launchCover') : null
if (!launchCover) $('launchCover')?.remove()
const hasPhoneCamera = typeof android?.preparePhoneCamera === 'function'
let phoneRequest, phoneMetadata, lastPhoneMode
let placeLabel = ''
let stampNote = ''
let stream, photoUrl, watchId, fix
// Startup state read by the launch gate (see "Startup readiness gate" below).
let cameraProblem, locationDenied = false, nativeFrameSeen = false
let facing = 'user'   // GeoZiptag always opens on the front camera
let cameraRequest = 0
let busy = false
// A light tick when a swipe or wheel clicks into place: the app's own haptics where it has them (iPhone, Android),
// otherwise the browser's vibration where that exists.
function haptic() {
  try {
    if (typeof android !== 'undefined' && android && typeof android.haptic === 'function') android.haptic()
    else if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) navigator.vibrate?.(8)
  } catch {}
}
let fromPicker = false
let pickerFix, pendingCapture
let timestampOnly = false
let manualFix, originalUrl, lastPhoto
let cameraHardware, countdownTimer, focusTimer
let gridEnabled = false
let captureMode = 'photo'   // photo | video
let timerSeconds = 0
const preferences = { template: 'satellite', position: 'bottom', keepOriginal: false, preferShare: false, aspect: '16:9',
  quality: 'high', tapAction: 'focus', volumeShutter: true, shareAfter: false, reviewAfter: true,
  mirrorFront: false, showLevel: false, weekoffSource: 'live', weekoffChosen: false,
  teamSend: 'ask' }   // what happens to an attendance entry for the shared team register: 'ask' after each photo, 'auto' send, or 'hold' until Send now
// Week Off stamps carry no GPS, like the old time-only stamp.
const noGps = () => preferences.template === 'time' || preferences.template === 'weekoff'
const usesEmployee = () => preferences.template === 'attendance' || preferences.template === 'weekoff' || preferences.template === 'group'
try {
  const saved = JSON.parse(localStorage.getItem('geostampPreferences') || '{}')
  // Date & time was replaced by Attendance.
  if (['satellite', 'attendance', 'qr', 'weekoff', 'group'].includes(saved.template)) preferences.template = saved.template
  else if (saved.template === 'time') preferences.template = 'attendance'
  if (['live', 'id', 'passport'].includes(saved.weekoffSource)) preferences.weekoffSource = saved.weekoffSource
  preferences.weekoffChosen = saved.weekoffChosen === true   // picked by hand; otherwise a saved passport photo is used automatically
  if (saved.position === 'top') preferences.position = 'top'
  preferences.keepOriginal = saved.keepOriginal === true
  preferences.preferShare = saved.preferShare === true
  if (['16:9', '4:3', '1:1'].includes(saved.aspect)) preferences.aspect = saved.aspect
  if (saved.quality === 'standard' || saved.quality === 'full') preferences.quality = saved.quality
  if (saved.tapAction === 'capture') preferences.tapAction = 'capture'
  preferences.volumeShutter = saved.volumeShutter !== false
  preferences.shareAfter = saved.shareAfter === true
  preferences.reviewAfter = saved.reviewAfter !== false   // on by default
  preferences.mirrorFront = saved.mirrorFront === true
  preferences.showLevel = saved.showLevel === true
  if (saved.sharePhotos === false) preferences.sharePhotos = false
  if (['ask', 'auto', 'hold'].includes(saved.teamSend)) preferences.teamSend = saved.teamSend
} catch {}

// Dates and times are shown in the time zone of the photo's location (GPS or manual pin),
// looked up offline with tz-lookup; without a location they use the device's zone.
const timeFormats = new Map()
function formatsFor(timeZone) {
  const key = timeZone || ''
  if (!timeFormats.has(key)) {
    const zone = timeZone ? { timeZone } : {}
    timeFormats.set(key, {
      full: new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'longOffset', ...zone }),
      // Stamps always read "Monday, 23/11/2026 · 2:33 AM GMT+05:30" (day/month/year), whatever the phone's language.
      date: new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', ...zone }),
      time: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'longOffset', ...zone }),
      clock: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', ...zone }),
      longDate: new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', ...zone }),
      zoneName: new Intl.DateTimeFormat(undefined, { timeZoneName: 'long', ...zone }),
      offset: new Intl.DateTimeFormat(undefined, { timeZoneName: 'longOffset', ...zone }),
      calendar: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', weekday: 'long', ...zone }),
      csvDate: new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', ...zone }),
      csvTime: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, ...zone }),
      hm: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, ...zone }),
      dayMonth: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...zone })
    })
  }
  return timeFormats.get(key)
}

function placeTimeZone(snapshot) {
  if (!snapshot || typeof window.tzlookup !== 'function') return undefined
  try {
    const zone = window.tzlookup(snapshot.lat, snapshot.lon)
    new Intl.DateTimeFormat(undefined, { timeZone: zone })   // throws if the browser lacks this zone
    return zone
  } catch {
    return undefined
  }
}

const timeAt = (snapshot) => formatsFor(placeTimeZone(snapshot))

// "India Standard Time · GMT+05:30"
function zoneLabel(formats, date) {
  const part = (format) => format.formatToParts(date).find(item => item.type === 'timeZoneName')?.value || ''
  const name = part(formats.zoneName), offset = part(formats.offset)
  return [...new Set([name, offset].filter(Boolean))].join(' · ')
}

function expireLocationFix() {
  if (manualFix || !fix || currentFix()) return
  fix = undefined
  setLocationStatus('Waiting for a fresh fix…')
}
setInterval(expireLocationFix, 1000)

const hostSaves = typeof android !== 'undefined' && !!android   // the Android app saves every photo itself
// Tour with demo people (Settings): made-up people and photos in memory only. While it runs nothing is written to the phone's
// storage, the gallery or a team register, and the clock is the tour's; when it ends the page reloads with the real data untouched.
let demoOn = false, demoAt, demoCapturing = false
const appNow = () => demoOn && demoAt ? new Date(demoAt) : new Date()
const demoFix = { lat: 17.49, lon: 78.41, accuracy: 5, name: 'Demo Office', timestamp: Date.now() }
let messageTimer
function message(value, hideAfter = 0) {
  clearTimeout(messageTimer)
  status.textContent = value
  status.hidden = !value
  if (value && hideAfter) messageTimer = setTimeout(() => { status.hidden = true }, hideAfter)
}
status.addEventListener('click', () => { clearTimeout(messageTimer); status.hidden = true })

// Address and satellite map are fetched in the background whenever GPS updates, so the
// shutter can stamp instantly. Refetched after moving about 30 m or after 10 minutes.
let placeCache
const lastPlaceKey = 'geoziptagLastPlace'
let rememberedPlace
try {
  const saved = JSON.parse(localStorage.getItem(lastPlaceKey))
  if (saved?.address && saved.map && Number.isFinite(saved.lat)) {
    loadImage(saved.map).then((map) => { rememberedPlace = { ...saved, map }; setTimeout(renderLiveStamp) }, () => {})
  }
} catch {}
function rememberPlace(snapshot, result) {
  if (!result.address || !result.map) return
  rememberedPlace = { lat: snapshot.lat, lon: snapshot.lon, at: Date.now(), address: result.address, map: result.map }
  try {
    let canvas = result.map
    if (!canvas.toDataURL) {   // a single map tile (an image): copied to a canvas to save it
      canvas = document.createElement('canvas')
      canvas.width = result.map.naturalWidth || result.map.width
      canvas.height = result.map.naturalHeight || result.map.height
      canvas.getContext('2d').drawImage(result.map, 0, 0)
    }
    const map = canvas.toDataURL('image/jpeg', 0.85)
    if (map) localStorage.setItem(lastPlaceKey, JSON.stringify({ lat: snapshot.lat, lon: snapshot.lon, at: Date.now(), address: result.address, map }))
  } catch {}
}
// The last complete address and map, when the phone is within `metres` of where they were looked up.
function rememberedNear(snapshot, metres) {
  const place = rememberedPlace
  return snapshot && place && metresBetween(snapshot, place) < metres ? { address: place.address, map: place.map } : undefined
}
// While the full-size photo is still being encoded, a small copy of the finished stamp is shown, so the photo
// appears about a second sooner on a phone. The real photo view (showReview) replaces it when the encode is done.
let earlyPreview = false
function showEarlyPreview(canvas) {
  const scale = Math.min(1, 1080 / Math.max(canvas.width, canvas.height))
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(canvas.width * scale))
  small.height = Math.max(1, Math.round(canvas.height * scale))
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height)
  $('result').src = small.toDataURL('image/jpeg', 0.8)
  $('result').hidden = false
  $('result').parentElement.classList.add('photo-review')
  earlyPreview = true
  renderLiveStamp()   // the live card steps aside: the stamp is already on this picture
}
function endEarlyPreview() {
  if (!earlyPreview) return
  earlyPreview = false
  if ($('review').hidden) $('result').parentElement.classList.remove('photo-review')   // the real photo view did not follow
}
let lastTimings = [], nativeShotAt   // [step, ms since the shutter] for the last photo, to find what is slow
// Settings > bottom line: where the last photo's time went (each step's time since the shutter).
function showTimings() {
  const line = $('photoTimings')
  if (!line || !lastTimings.length) return
  const names = { shot: 'photo taken', loaded: 'loaded', overlay: 'stamp sent', composed: 'stamped on phone', fallback: 'fallback', draw: 'drawn', place: 'address', fonts: 'fonts', stamp: 'stamped', encode: 'encoded', thumbnail: 'thumbnail', saved: 'saved' }
  line.textContent = 'Last photo: ' + lastTimings.map(([step, ms]) => `${names[step] || step} ${(ms / 1000).toFixed(1)} s`).join(' · ')
  line.hidden = false
}
function prefetchPlace(snapshot) {
  if (!snapshot || noGps() || demoOn) return
  const cached = placeCache
  if (cached && usable(cached, snapshot)) return
  if (cached && !cached.done && metresBetween(snapshot, cached) < 200) return   // one request at a time nearby
  placeCache = placeEntry(snapshot)
}

function placeEntry(snapshot) {
  const entry = { lat: snapshot.lat, lon: snapshot.lon, at: Date.now(), done: false, failed: false }
  const job = locate(snapshot)
  entry.now = job.now
  entry.promise = job.then(result => {
    entry.done = true
    entry.failed = !result.address && !result.map
    entry.partial = !result.complete   // e.g. Nominatim busy: retried shortly instead of kept
    entry.result = result
    if (result.complete) rememberPlace(snapshot, result)
    setTimeout(renderLiveStamp)
    return result
  }, () => { entry.done = true; entry.failed = true; return {} })
  return entry
}

// A cached place is reused within 30 m: complete results for 10 minutes, partial ones for 20 s.
function usable(cached, snapshot) {
  const age = Date.now() - cached.at
  return !cached.failed && metresBetween(snapshot, cached) < 30 && age < (cached.partial ? 20000 : 600000)
}

function placeReady(snapshot) {
  const cached = placeCache
  return !!(snapshot && cached && cached.done && usable(cached, snapshot))
}

// The address and map for a photo: the cached ones at once, otherwise whatever arrives within `wait` ms.
// Started when the shutter is pressed, so it runs while the camera takes the photo.
async function placeFor(snapshot, wait = 2500) {
  if (!snapshot) return {}
  if (demoOn) snapshot = demoFix
  let entry = placeCache
  const nearby = entry && !entry.failed && metresBetween(snapshot, entry) < 30
  if (!(nearby && (!entry.done || usable(entry, snapshot)))) entry = placeCache = placeEntry(snapshot)
  // Not looked up in time (or offline): the remembered address and map of this spot, else what has arrived.
  const fallback = () => {
    const now = entry.now()
    return now.address && now.map ? now : rememberedNear(snapshot, 30) || now
  }
  if (entry.done) return entry.result?.address || entry.result?.map ? entry.result : fallback()
  if (navigator.onLine === false) return fallback()
  const late = Symbol('late')
  const result = await Promise.race([entry.promise, new Promise((resolve) => setTimeout(resolve, wait, late))])
  return result === late ? fallback() : result
}

// ---- Native camera (iPhone app): the phone's own photo camera, with its preview drawn by the app behind
// the page. It is driven through stand-ins for a camera stream and track, so the rest of the page
// (zoom buttons, torch, focus, pinch, flip) works the same as with the browser camera. ----
const nativeHost = typeof android?.cameraStart === 'function' ? android : undefined
let nativeOpen, nativeStopTimer, nativeEnded, nativePhotoCount = 0
const nativePhotos = new Map()
window.onNativeCamera = (state) => {
  if (state?.ended) { nativeEnded?.(); return }
  const done = nativeOpen
  nativeOpen = undefined
  done?.(state)
}
window.onNativePhoto = (id, ok, width, height) => nativePhotos.get(id)?.(ok, width, height)
const stampedWaiters = new Map()
window.onStampedPhoto = (id, ok) => stampedWaiters.get(id)?.(ok)   // the Android app has stamped a photo (or could not)
window.onNativeCameraFrame = () => { nativeFrameSeen = true }   // the first preview frame has arrived

function openNativeCamera(nextFacing) {
  return new Promise((resolve, reject) => {
    nativeFrameSeen = false
    clearTimeout(nativeStopTimer)   // flipping: stop and start become one switch
    nativeOpen?.(undefined)
    const timer = setTimeout(() => { nativeOpen = undefined; reject(new Error('timeout')) }, 60000)
    nativeOpen = (state) => {
      clearTimeout(timer)
      if (state?.ok) resolve(nativeStream(state))
      else reject(new Error(state?.error || 'unavailable'))
    }
    nativeHost.cameraStart(nextFacing)
  })
}

function nativeStream(state) {
  const settings = { facingMode: state.facing, zoom: state.zoom ?? 1, torch: false, flash: 'off', exposure: 0 }
  const track = {
    native: true,
    screenFlash: !!state.screenFlash && typeof nativeHost.setScreenBrightness === 'function',
    width: state.width,
    height: state.height,
    lenses: Array.isArray(state.lenses) ? state.lenses : undefined,
    getCapabilities: () => ({
      zoom: state.zoomMax > state.zoomMin ? { min: state.zoomMin, max: state.zoomMax, step: 0.01 } : undefined,
      torch: !!state.hasTorch,
      flash: Array.isArray(state.flashModes) && state.flashModes.length > 1 ? state.flashModes : state.screenFlash ? ['off', 'on'] : undefined,   // no flash unit but a front camera: the screen lights up instead
      exposure: state.exposureMax > state.exposureMin ? { min: state.exposureMin, max: state.exposureMax } : undefined,
      focusMode: state.canFocus ? ['single-shot'] : []
    }),
    getSettings: () => ({ ...settings }),
    getConstraints: () => ({}),
    async applyConstraints(constraints) {
      const change = constraints?.advanced?.[0] || {}
      if (Number.isFinite(change.zoom)) settings.zoom = change.zoom
      if (typeof change.torch === 'boolean') settings.torch = change.torch
      if (typeof change.flash === 'string') settings.flash = change.flash
      if (Number.isFinite(change.exposure)) settings.exposure = change.exposure
      nativeHost.cameraSet(JSON.stringify({ zoom: settings.zoom, torch: settings.torch, flash: settings.flash, exposure: settings.exposure }))
    },
    focusAt: (x, y) => nativeHost.cameraFocus(x, y),
    addEventListener: (type, listener) => { if (type === 'ended') nativeEnded = listener },
    stop: () => {
      clearTimeout(nativeStopTimer)
      nativeStopTimer = setTimeout(() => nativeHost.cameraStop(), 0)
    }
  }
  return { native: true, cameras: state.cameras || 1, getTracks: () => [track], getVideoTracks: () => [track] }
}

// Display flash (Android front camera): the screen goes white at full brightness while the photo is taken.
function lightScreenIfNeeded() {
  const track = stream?.getVideoTracks?.()[0]
  if (!track?.screenFlash || track.getSettings().flash !== 'on') return false
  $('screenFlash').hidden = false
  try { nativeHost.setScreenBrightness(1) } catch {}
  return new Promise(resolve => setTimeout(() => resolve(true), 350))   // a moment for the camera to adjust to the light
}
function endScreenFlash() {
  $('screenFlash').hidden = true
  try { nativeHost.setScreenBrightness(-1) } catch {}
}
const phoneStamping = () => typeof android !== 'undefined' && typeof android?.composePhoto === 'function' && !preferences.keepOriginal
function loadNativePhoto(id) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('photo unavailable'))
    image.src = `native-photo/${id}.jpg`
  })
}
function takeNativePhoto() {
  return new Promise((resolve, reject) => {
    const id = `photo${Date.now()}x${++nativePhotoCount}`
    const timer = setTimeout(() => { nativePhotos.delete(id); reject(new Error('timeout')) }, 20000)
    // Standard quality keeps at most 2560 px after the crop; 3420 px covers the 1:1 and 4:3 crops of a 3:4 photo.
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) nativeHost.cameraSet(JSON.stringify({ maxSide: preferences.quality === 'standard' ? 3420 : 0 }))
    nativePhotos.set(id, (ok, width, height) => {
      clearTimeout(timer)
      nativePhotos.delete(id)
      nativeShotAt = performance.now()
      if (!ok) { reject(new Error('capture failed')); return }
      // Newer Android apps stamp the photo themselves: the page then never loads the 12 MP picture, it only needs its size.
      if (phoneStamping() && width > 0 && height > 0) { resolve({ native: true, id, width, height }); return }
      loadNativePhoto(id).then(resolve, reject)
    })
    nativeHost.cameraCapture(id)
  })
}

// Size of the live picture, from the browser camera or the native one.
const liveWidth = () => stream?.native ? stream.getVideoTracks()[0].width : video.videoWidth
const liveHeight = () => stream?.native ? stream.getVideoTracks()[0].height : video.videoHeight

function stopCamera() {
  cameraRequest++
  stream?.getTracks().forEach((track) => track.stop())
  stream = undefined
  video.srcObject = null
  video.hidden = true
  document.documentElement.classList.remove('native-camera')
  $('shutter').hidden = true
  $('switchCamera').hidden = true
  resetLiveControls()
}

let switching = false
function freezeFrame() {
  const frame = $('switchFrame')
  if (stream?.native || video.hidden || !video.videoWidth || !video.videoHeight) return false
  frame.width = video.videoWidth
  frame.height = video.videoHeight
  frame.getContext('2d').drawImage(video, 0, 0)
  frame.classList.toggle('mirror', video.classList.contains('mirror'))
  frame.hidden = false
  return true
}
function releaseFrame() { $('switchFrame').hidden = true }
function endSwitch() {
  switching = false
  releaseFrame()
  $('shutter').disabled = busy
  $('switchCamera').disabled = busy
}

// Flipping cameras keeps the screen as it is (last frame, blurred) instead of the start screen.
function softStopCamera() {
  cameraRequest++
  stream?.getTracks().forEach((track) => track.stop())
  stream = undefined
  video.srcObject = null
  video.hidden = true
  for (const property of ['width', 'height', 'left', 'top', 'right', 'bottom']) video.style.removeProperty(property)   // no size left over from the other camera
  cancelCountdown()
  cameraHardware = undefined
  $('zoomControl').hidden = true
  $('torchToggle').hidden = true
  $('focusPoint').hidden = true
  video.classList.remove('can-focus')
}

async function startCamera(nextFacing = facing, { soft = false } = {}) {
  if (soft) {
    softStopCamera()
    switching = true
    $('shutter').disabled = true
    $('switchCamera').disabled = true
  } else stopCamera()
  const request = cameraRequest
  if (!soft) {
    $('start').hidden = false
    $('start').classList.add('opening')   // just the dark viewfinder; the card shows only if the camera fails
    document.documentElement.classList.add('camera-opening')
    $('startCamera').disabled = true
    $('startWithoutLocation').disabled = true
    $('startCamera').textContent = 'Opening camera…'
  }
  message('')
  try {
    let next
    if (nativeHost && captureMode === 'photo') {
      // The phone's own camera; the browser camera is only a fallback (never after a refused permission).
      next = await openNativeCamera(nextFacing).catch(error => {
        if (error.message === 'denied' || !navigator.mediaDevices?.getUserMedia) throw error
      })
    }
    if (!next) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable')
      const videoConstraints = { facingMode: { ideal: nextFacing }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      // Video mode records sound; without a microphone it still records the picture.
      next = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: captureMode === 'video' })
        .catch(error => {
          if (captureMode !== 'video') throw error
          return navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false })
        })
    }
    if (cameraRequest !== request) {
      next.getTracks().forEach((track) => track.stop())
      return
    }
    stream = next
    cameraProblem = undefined
    const track = stream.getVideoTracks()[0]
    facing = track.getSettings().facingMode || nextFacing
    document.documentElement.classList.toggle('native-camera', !!next.native)
    video.classList.toggle('mirror', facing === 'user')
    if (!next.native) {
      video.srcObject = stream
      await video.play()
      if (cameraRequest !== request) return
      if (!video.videoWidth) throw new Error('No camera frame')
    }
    $('start').hidden = true
    video.hidden = false
    // The video (video mode and web cameras) is sized by script. 'playing' can arrive while it is still hidden,
    // which skips the sizing, so size it again now that it is visible, and once more after the next frame.
    coverVideo()
    requestAnimationFrame(coverVideo)
    $('shutter').hidden = false
    showLiveControls(track)
    track.addEventListener('ended', () => {
      if (cameraRequest !== request) return
      stopCamera()
      $('start').hidden = false
      message('Camera stopped. Start it again or use your phone camera.')
    })
    const cameras = next.native ? Array.from({ length: next.cameras }, () => ({ kind: 'videoinput' }))
      : await navigator.mediaDevices.enumerateDevices().catch(() => [])
    if (cameraRequest === request) {
      $('switchCamera').hidden = cameras.filter((device) => device.kind === 'videoinput').length < 2
    }
  } catch (error) {
    if (cameraRequest !== request) return
    cameraProblem = error?.message === 'denied' || error?.name === 'NotAllowedError' ? 'denied' : 'failed'
    stopCamera()
    endSwitch()
    $('start').hidden = false
    message('Live camera unavailable. Check camera permission or use your phone camera.')
  } finally {
    if (cameraRequest === request) endSwitch()
    if (cameraRequest === request || !stream) resetStart()
  }
}

function resetStart() {
  $('start').classList.remove('opening')
  document.documentElement.classList.remove('camera-opening')
  $('startCamera').disabled = false
  $('startCamera').textContent = noGps() ? 'Start camera' : 'Start camera with location'
  $('startWithoutLocation').disabled = false
}

async function startLiveCamera(requestLocation = false) {
  // Location and the camera start together: both can take a while, and neither waits for the other.
  const wantsLocation = requestLocation || (!timestampOnly && android?.hasLocationAccess?.())
  if (wantsLocation && !manualFix && !noGps() && watchId === undefined) enableLocation()
  await startCamera()
  if (!stream || manualFix || noGps() || watchId !== undefined) return
  if (wantsLocation) {
    enableLocation()
    return
  }
  if (timestampOnly) return
  const activeStream = stream
  try {
    const permission = await navigator.permissions?.query({ name: 'geolocation' })
    if (permission?.state === 'granted' && stream === activeStream && watchId === undefined &&
        !timestampOnly && !manualFix && !noGps()) {
      enableLocation()
    }
  } catch {
    // Browsers that cannot expose the permission state leave location opt-in.
  }
}

$('startCamera').addEventListener('click', () => {
  timestampOnly = false
  startLiveCamera(true)
})
$('startWithoutLocation').addEventListener('click', () => {
  timestampOnly = true
  manualFix = undefined
  stopLocation()
  clearGpsChoice()
  startCamera()
})
$('switchCamera').addEventListener('click', () => {
  if (busy || switching) return
  startCamera(facing === 'environment' ? 'user' : 'environment', { soft: !!stream?.native || freezeFrame() })
})

function openPicker(snapshot) {
  pickerFix = snapshot
  stopCamera()
  $('start').hidden = false
  resetStart()
  file.click()
}
if (hasPhoneCamera) {
  window.setPhoneCameraMetadata = (metadata) => {
    phoneMetadata = metadata
    if (!metadata) {
      const resume = phoneRequest?.resume
      phoneRequest = undefined
      message('')
      if (resume) startLiveCamera()
    }
  }
}

function openPhoneCamera(withLocation) {
  if (busy || phoneRequest) return
  const snapshot = withLocation ? manualFix || currentFix() : undefined
  phoneRequest = { withLocation, snapshot, resume: !video.hidden }
  phoneMetadata = undefined
  stopCamera()
  $('start').hidden = false
  resetStart()
  message('Opening phone camera…')
  android.preparePhoneCamera(withLocation && !snapshot?.manual)
  file.click()
}

// Photos are taken live, in every style. The only photo that may come from a file is a Week Off one (it only says
// "I am off today", so where it was taken does not matter).
const liveOnlyText = 'Photos must be taken live with the shutter. Allow camera access to continue.'
$('fallback').addEventListener('click', () => {
  if (hasPhoneCamera) openPhoneCamera(!noGps() && !timestampOnly)
  else if (preferences.template !== 'weekoff') message(liveOnlyText, 5000)
  else requestCapture(openPicker)
})

// A GPS reading stays usable for 10 minutes: standing still, phones stop sending new readings (nothing
// changed), and the app also asks for a new one every 20 s. Moving, the watch delivers new ones at once.
const fixKeep = 600000
function currentFix() {
  if (demoOn) return demoFix
  return freshFix(fix, fixKeep)
}

// Satellite photos may fall back to the phone's last known location (see useLastKnownLocation). Every other mode
// (Attendance, Group, QR) needs a precise, recent GPS reading: at most 30 s old and within 100 m.
const preciseMode = () => preferences.template !== 'satellite'
const preciseFix = { maxAgeMs: 30000, maxAccuracyM: 100 }
let lastKnownFix   // the newest reading this session; kept when location is turned off
function captureFix() {
  if (demoOn) return demoFix
  if (!preciseMode()) return currentFix()
  const f = freshFix(fix, preciseFix.maxAgeMs)
  return f && (f.manual || f.accuracy <= preciseFix.maxAccuracyM) ? f : undefined
}

// Satellite mode, live GPS has not answered in 5 s: use the phone's last known location instead of stopping.
function useLastKnownLocation(action) {
  const use = (found) => { if (pendingCapture !== action) return; clearGpsChoice(); action(found) }
  const saved = lastKnownFix
  const again = () => { if (pendingCapture === action) requestCapture(action, { waited: true }) }
  if (!navigator.geolocation) { saved ? use(saved) : again(); return }
  navigator.geolocation.getCurrentPosition(
    ({ coords, timestamp }) => use({ lat: coords.latitude, lon: coords.longitude, timestamp: Math.min(timestamp, Date.now()), accuracy: coords.accuracy }),
    () => { saved ? use(saved) : again() },
    { enableHighAccuracy: false, maximumAge: Infinity, timeout: 2000 })
}

function freshFix(snapshot, maxAge = 60000) {
  return snapshot && (snapshot.manual || Date.now() - snapshot.timestamp <= maxAge) ? snapshot : undefined
}

let gpsWaitTimer
function clearGpsChoice() {
  pendingCapture = undefined
  clearTimeout(gpsWaitTimer)
  $('shutter').classList.remove('waiting-gps')
  $('gpsChoice').hidden = true
}

function requestCapture(action, { waited = false } = {}) {
  const snapshot = noGps() ? undefined : manualFix || captureFix()
  if (snapshot || timestampOnly || noGps()) {
    clearGpsChoice()
    action(snapshot)
    return
  }
  pendingCapture = action
  const waiting = watchId !== undefined
  if (waiting && !waited && $('gpsChoice').hidden) {
    // GPS is starting: wait quietly (a ring on the shutter) and take the photo when the location arrives.
    // Only if that takes more than 5 s does the box explain it and offer a timestamp-only photo.
    $('shutter').classList.add('waiting-gps')
    clearTimeout(gpsWaitTimer)
    gpsWaitTimer = setTimeout(() => {
      $('shutter').classList.remove('waiting-gps')
      if (pendingCapture !== action) return
      if (!preciseMode() && !manualFix) { useLastKnownLocation(action); return }
      requestCapture(action, { waited: true })
    }, 5000)
    return
  }
  $('shutter').classList.remove('waiting-gps')
  $('gpsHint').textContent = waiting
    ? (preciseMode() ? 'Finding a precise location… the photo is taken as soon as it is ready.' : 'Finding GPS… the photo is taken as soon as your location is ready.')
    : 'Enable location for the map, address, and coordinates, or continue with just the time.'
  $('captureWithLocation').textContent = waiting ? 'Cancel' : 'Enable location'
  $('captureWithLocation').dataset.action = waiting ? 'cancel' : 'enable'
  $('gpsChoice').hidden = false
  $('captureWithLocation').focus()
}

$('captureWithoutLocation').addEventListener('click', () => {
  const action = pendingCapture
  clearGpsChoice()
  action?.(undefined)
})

function updateLocationMapAction() {
  $('addLocationMap').hidden = noGps() || !!(manualFix || currentFix()) || watchId !== undefined
}

function addLocationMap() {
  if (noGps()) {
    preferences.template = 'satellite'
    document.querySelector('input[name="template"][value="satellite"]').checked = true
    savePreferences()
    updateTemplateLabel()
  }
  timestampOnly = false
  if (manualFix) {
    setLocationStatus('Manual location', true)
    return
  }
  enableLocation()
}

$('addLocationMap').addEventListener('click', addLocationMap)
$('captureWithLocation').addEventListener('click', () => {
  if ($('captureWithLocation').dataset.action === 'cancel') { clearGpsChoice(); return }
  addLocationMap()   // the photo is taken when the first reading arrives
  $('gpsHint').textContent = 'Finding GPS… the photo is taken as soon as your location is ready.'
  $('captureWithLocation').textContent = 'Cancel'
  $('captureWithLocation').dataset.action = 'cancel'
})

function setLocationStatus(message, ready = false) {
  const indicator = $('locationStatus')
  indicator.textContent = message
  indicator.dataset.ready = ready
  $('locationSheetStatus').textContent = message
  $('locationButton').dataset.state = ready ? 'ready'
    : watchId !== undefined || /finding|waiting|approximate/i.test(message) ? 'pending' : 'off'
  $('locationButton').setAttribute('aria-label', `Location: ${message}`)
  updateLocationMapAction()
  if (typeof renderLiveStamp === 'function') setTimeout(renderLiveStamp)
}

function stopLocation(status = 'Timestamp only') {
  if (watchId !== undefined) navigator.geolocation.clearWatch(watchId)
  watchId = undefined
  fix = undefined
  $('location').textContent = 'Enable location'
  $('location').setAttribute('aria-pressed', 'false')
  setLocationStatus(status)
}

function enableLocation() {
  if (watchId !== undefined) return
  const location = $('location')
  timestampOnly = false
  if (!navigator.geolocation) {
    setLocationStatus('Location unavailable')
    return
  }
  location.textContent = 'Turn off location'
  location.setAttribute('aria-pressed', 'true')
  setLocationStatus('Finding GPS…')
  document.documentElement.classList.remove('gps-slow')
  setTimeout(() => {
    if (watchId !== undefined && !manualFix && !currentFix()) document.documentElement.classList.add('gps-slow')
  }, 15000)
  const onFix = ({ coords, timestamp }) => {
    if (watchId === undefined) return
    timestamp = Math.min(timestamp, Date.now())
    // Keep the more accurate of a quick recent position and a fresh GPS reading.
    if (fix && fix.accuracy < coords.accuracy && timestamp - fix.timestamp < 10000) return
    fix = { lat: coords.latitude, lon: coords.longitude, timestamp, accuracy: coords.accuracy }
    lastKnownFix = fix
    locationDenied = false
    if (coords.accuracy <= 100) document.documentElement.classList.remove('gps-slow')
    if (coords.accuracy > 100) setLocationStatus('Approximate GPS')
    else setLocationStatus('GPS ready', true)
    prefetchPlace(fix)
    // The shutter was pressed while waiting for GPS: take that photo now (precise modes wait for a precise reading).
    if (pendingCapture && (!preciseMode() || coords.accuracy <= preciseFix.maxAccuracyM)) {
      const action = pendingCapture
      clearGpsChoice()
      action(fix)
    }
  }
  refreshFix = () => navigator.geolocation.getCurrentPosition(onFix, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
  restartWatch = () => {
    if (watchId === undefined) return
    navigator.geolocation.clearWatch(watchId)
    watchId = navigator.geolocation.watchPosition(onFix, onError, watchOptions)
    navigator.geolocation.getCurrentPosition(onFix, () => {}, { enableHighAccuracy: false, maximumAge: fixKeep, timeout: 4000 })
  }
  // A recent position (up to a minute old) appears straight away; GPS then refines it.
  navigator.geolocation.getCurrentPosition(onFix, () => {}, { enableHighAccuracy: false, maximumAge: 60000, timeout: 4000 })
  const watchOptions = { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
  const onError = (error) => {
    if (watchId === undefined) return
    if (error.code === 1) {
      locationDenied = true
      stopLocation('Location denied. Allow access in your browser’s site settings, then tap Enable location.')
      if (pendingCapture) $('gpsHint').textContent = 'Location permission is off. You can still take a timestamped photo.'
      return
    }
    if (!currentFix()) setLocationStatus('GPS unavailable. Keep waiting or use timestamp only.')
  }
  watchId = navigator.geolocation.watchPosition(onFix, onError, watchOptions)
}

// Keeps the reading fresh while the app is open, and restarts GPS when the app comes back to the front.
let refreshFix, restartWatch
setInterval(() => {
  if (document.hidden || watchId === undefined || manualFix) return
  if (!fix || Date.now() - fix.timestamp > 20000) refreshFix?.()
}, 20000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !manualFix) restartWatch?.()
})

$('location').addEventListener('click', () => {
  if (manualFix) {
    manualFix = undefined
    enableLocation()
    return
  }
  if (watchId === undefined) enableLocation()
  else {
    timestampOnly = true
    stopLocation()
    clearGpsChoice()
  }
})

const imageryTiles = 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/32246'
const imageryTileSize = 256
const mapWindow = 256

async function loadSatelliteMap({ lat, lon }, request, signal, maxZoom = 23, viewSize = mapWindow) {
  if (Math.abs(lat) > 85.051128) return undefined
  const latitude = lat * Math.PI / 180
  const normalizedX = (lon + 180) / 360
  const normalizedY = (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2

  async function getTile(zoom, column, row) {
    const count = 2 ** zoom
    const wrappedColumn = ((column % count) + count) % count
    const response = await request(`${imageryTiles}/${zoom}/${row}/${wrappedColumn}`)
    if (!response.headers.get('Content-Type')?.startsWith('image/')) throw new Error('Imagery unavailable')
    const url = URL.createObjectURL(await response.blob())
    try { return { image: await loadImage(url), column, row } }
    finally { URL.revokeObjectURL(url) }
  }

  // Probe nearby levels together so missing high-resolution tiles cannot consume the whole deadline.
  for (let highest = maxZoom; highest >= 0 && !signal.aborted; highest -= 4) {
    const levels = Array.from({ length: Math.min(4, highest + 1) }, (_, index) => highest - index)
    const centers = await Promise.allSettled(levels.map(zoom => {
      const count = 2 ** zoom
      return getTile(zoom, Math.floor(normalizedX * count), Math.floor(normalizedY * count))
    }))
    for (let index = 0; index < levels.length && !signal.aborted; index++) {
      if (centers[index].status !== 'fulfilled') continue
      const zoom = levels[index]
      const count = 2 ** zoom
      const x = normalizedX * count * imageryTileSize
      const y = normalizedY * count * imageryTileSize
      const left = x - viewSize / 2
      const top = y - viewSize / 2
      const firstColumn = Math.floor(left / imageryTileSize)
      const lastColumn = Math.floor((left + viewSize - 0.001) / imageryTileSize)
      const firstRow = Math.floor(top / imageryTileSize)
      const lastRow = Math.floor((top + viewSize - 0.001) / imageryTileSize)
      if (firstRow < 0 || lastRow >= count) continue
      const center = centers[index].value
      try {
        const neighbors = []
        for (let row = firstRow; row <= lastRow; row++) {
          for (let column = firstColumn; column <= lastColumn; column++) {
            if (column !== center.column || row !== center.row) neighbors.push(getTile(zoom, column, row))
          }
        }
        const tiles = [center, ...await Promise.all(neighbors)]
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = viewSize
        const ctx = canvas.getContext('2d')
        for (const { image, column, row } of tiles) {
          ctx.drawImage(image, column * imageryTileSize - left, row * imageryTileSize - top)
        }
        return { image: canvas, left, top, worldSize: count * imageryTileSize }
      } catch {
        // A complete lower-resolution map is preferable when a neighboring tile is missing.
      }
    }
  }
  return undefined
}
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Image unavailable'))
    image.src = url
  })
}
async function lookup(url, signal) {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' })
  if (!response.ok) throw new Error('Location lookup unavailable')
  return response
}

// Nominatim (OpenStreetMap) gives the full Indian hierarchy: village, mandal (county),
// district (state_district) and PIN code. Map it onto the app's address fields.
function nominatimAddress(result) {
  const a = result?.address
  if (!a) return undefined
  const local = a.neighbourhood || a.quarter || (isWard(a.suburb) ? '' : a.suburb)
  const out = {
    street: a.road, housenumber: a.house_number, village: a.village || a.hamlet,
    locality: local, city: a.city || a.town, county: a.county, region: a.state_district,
    state: a.state, postcode: a.postcode, country: a.country, countrycode: a.country_code
  }
  return Object.fromEntries(Object.entries(out).filter(([, value]) => value))
}

// Keep the first source's fields; fill any gaps from the next.
// Photon answers with the nearest named thing. When that is a building or shop, its street is the one on
// its own address, which can be a different road if the building is not right here; that street is dropped.
function photonAddress(feature, snapshot) {
  const properties = feature?.properties
  if (!properties) return undefined
  const [lon, lat] = feature.geometry?.coordinates || []
  if (properties.street && properties.osm_key !== 'highway' && Number.isFinite(lat) && Number.isFinite(lon) &&
      metresBetween(snapshot, { lat, lon }) > 60) {
    const { street, housenumber, ...rest } = properties
    return rest
  }
  return properties
}

function fillAddress(primary, fallback) {
  if (!primary) return fallback
  if (!fallback) return primary
  return { ...fallback, ...primary }
}

const mandalLabel = (county) => /\bmandal$/i.test(county) ? `${county.replace(/\s*mandal$/i, '')} (M)` : county
const districtLabel = (district) => `${district.replace(/\s*district$/i, '')} (Dist)`

// Address lines for the stamp and reports. In India: street; "Village (V), Mandal (M),
// District (Dist)"; "State – PIN, Country" on its own line so the PIN is never cut off.
function addressLines(address, snapshot) {
  if (!address) return []
  const indian = (address.countrycode || '').toLowerCase() === 'in' && (address.county || address.region)
  if (!indian) {
    const text = fullAddress(address)
    return text ? [[text, 2]] : []
  }
  const street = address.street ? [address.housenumber, address.street.split(',')[0].trim()].filter(Boolean).join(' ') : ''
  const village = unmappedVillageName(snapshot, address) || address.village
  const place = village ? `${village} (V)` : (address.locality || address.city || '')
  const seen = new Set()
  const admin = [place, address.county && mandalLabel(address.county), address.region && districtLabel(address.region)]
    .filter(Boolean).filter(part => {
      const key = nameSkeleton(part.replace(/\s*\((V|M|Dist)\)$/, ''))
      if (seen.has(key)) return false
      seen.add(key); return true
    })
  const tail = [[address.state, address.postcode].filter(Boolean).join(' – '), address.country].filter(Boolean).join(', ')
  return [street && [street, 1], admin.length && [admin.join(', '), 2], tail && [tail, 1]].filter(Boolean)
}

const addressText = (address, snapshot) => addressLines(address, snapshot).map(([text]) => text).join(', ')

// The phone's built-in geocoder (Android only, free, no key). Answers arrive through
// window.onPhoneAddress; a slow or missing answer never holds up the stamp.
const pendingPhoneAddresses = new Map()
let phoneAddressRequest = 0
window.onPhoneAddress = (id, value) => {
  const done = pendingPhoneAddresses.get(id)
  if (done) done(value && typeof value === 'object' ? value : undefined)
}

function phoneAddress(snapshot) {
  if (typeof android?.reverseGeocode !== 'function') return Promise.resolve(undefined)
  return new Promise(resolve => {
    const id = `address${++phoneAddressRequest}`
    const finish = (value) => {
      clearTimeout(timer)
      pendingPhoneAddresses.delete(id)
      resolve(value)
    }
    const timer = setTimeout(() => finish(undefined), 5000)
    pendingPhoneAddresses.set(id, finish)
    try { android.reverseGeocode(id, snapshot.lat, snapshot.lon) } catch { finish(undefined) }
  })
}

// Photon stays the base; the phone fills what Photon is missing, including the district.
function mergeAddresses(photon, phone) {
  const named = (value) => typeof value === 'string' && value.trim() && !/^unnamed\b/i.test(value) ? value.trim() : undefined
  const fromPhone = phone && {
    street: named(phone.thoroughfare), housenumber: named(phone.subThoroughfare),
    locality: named(phone.subLocality), city: named(phone.locality), region: named(phone.subAdminArea),
    state: named(phone.adminArea), postcode: named(phone.postalCode),
    country: named(phone.countryName), countrycode: named(phone.countryCode)
  }
  if (!fromPhone) return photon
  if (!photon) return Object.fromEntries(Object.entries(fromPhone).filter(([, value]) => value))
  const merged = { ...photon }
  if (!merged.street && !merged.name && fromPhone.street) {
    merged.street = fromPhone.street
    merged.housenumber = fromPhone.housenumber
  }
  for (const key of ['locality', 'city', 'state', 'postcode', 'country', 'countrycode']) {
    if (!merged[key] && fromPhone[key]) merged[key] = fromPhone[key]
  }
  const known = [merged.locality, merged.district, merged.city, merged.county].filter(Boolean).map(value => value.toLowerCase())
  if (fromPhone.region && !known.includes(fromPhone.region.toLowerCase())) merged.region = fromPhone.region
  return merged
}

// Looks up the address and satellite map. The returned promise settles when every service has answered
// (or after 15 s); its now() gives whatever has arrived so far, so a photo never waits for a slow service.
function demoMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')
  c.fillStyle = '#dfe8d6'; c.fillRect(0, 0, 256, 256)
  c.fillStyle = '#c3d8b4'; for (const [x, y, w, h] of [[8, 10, 90, 70], [150, 20, 96, 56], [20, 150, 70, 90], [130, 140, 110, 100]]) c.fillRect(x, y, w, h)
  c.fillStyle = '#a9c6e6'; c.fillRect(0, 108, 256, 14)
  c.strokeStyle = '#ffffff'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 90); c.lineTo(256, 130); c.moveTo(118, 0); c.lineTo(138, 256); c.stroke()
  c.strokeStyle = '#f2d98c'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 200); c.lineTo(256, 190); c.stroke()
  c.fillStyle = '#6b7a63'; c.font = '600 13px sans-serif'; c.fillText('Demo map', 168, 244)
  return canvas
}
function locate(snapshot) {
  if (!snapshot) return Object.assign(Promise.resolve({}), { now: () => ({}) })
  if (demoOn) {
    const done = { address: { name: 'Demo Office', street: 'Sample Road', locality: 'Kukatpally', region: 'Hyderabad', state: 'Telangana', postcode: '500072', country: 'India', countrycode: 'in' }, map: demoMap(), complete: true }
    return Object.assign(Promise.resolve(done), { now: () => done })
  }
  const got = {}
  const keep = (key, promise) => promise.then((value) => { got[key] = value; return value })
  const result = () => ({ address: mergeAddresses(fillAddress(got.osm, got.address), got.phone), map: got.map?.image, complete: !!(got.osm && got.map) })
  const promise = lookAround(snapshot, keep).then(result)
  return Object.assign(promise, { now: result })
}

async function lookAround(snapshot, keep) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 15000)
  const reverse = new URL('https://photon.komoot.io/reverse')
  reverse.search = new URLSearchParams({ lat: snapshot.lat, lon: snapshot.lon, limit: 1 })
  const nominatim = new URL('https://nominatim.openstreetmap.org/reverse')
  nominatim.search = new URLSearchParams({ format: 'jsonv2', lat: snapshot.lat, lon: snapshot.lon, zoom: 18, addressdetails: 1, 'accept-language': 'en' })
  const request = (url) => lookup(url, abort.signal)
  try {
    await Promise.allSettled([
      keep('address', request(reverse).then((response) => response.json()).then((data) => photonAddress(data.features?.[0], snapshot))),
      keep('map', loadSatelliteMap(snapshot, request, abort.signal)),
      keep('phone', phoneAddress(snapshot)),
      keep('osm', request(nominatim).then((response) => response.json()).then(nominatimAddress))
    ])
  } finally {
    clearTimeout(timer)
  }
}

// Villages that OpenStreetMap does not yet map as places. Near these points the
// geocoder only returns the parent town or mandal, so the stamp names the village
// instead. Once a village is mapped as place=village in OpenStreetMap, its entry
// can be removed. Cheruvugattu is a village in Narketpally mandal, Nalgonda.
const unmappedVillages = [
  {
    name: 'Cheruvugattu',
    parentArea: /^nar(?:kat|ket)pal(?:li|le|ly)(?: mandal)?$|^nalgonda(?: district)?$/i,
    radius: 225,
    points: [
      { lat: 17.1740101, lon: 79.2121757 }, // Cheruvugattu temple (OSM node 10101107918)
      { lat: 17.1743625, lon: 79.2142737 }  // Cheruvugattu-II (OSM node 11984988986)
    ]
  }
]

function metresBetween(a, b) {
  const north = (a.lat - b.lat) * 111195
  const east = (a.lon - b.lon) * 111195 * Math.cos(b.lat * Math.PI / 180)
  return Math.hypot(north, east)
}

// Ward numbers ("Ward 78 Gunfoundry") are administrative codes, not place names people use.
const isWard = (value) => /^ward\b/i.test(value || '')

function rawAreaName(address) {
  return address?.village || address?.locality || (isWard(address?.district) ? '' : address?.district) ||
    (address?.osm_key === 'place' ? address.name : '') || address?.city || address?.county || ''
}

function unmappedVillageName(snapshot, address) {
  if (!snapshot) return ''
  const local = rawAreaName(address)
  const village = unmappedVillages.find(entry => (!local || entry.parentArea.test(local)) &&
    entry.points.some(point => metresBetween(snapshot, point) <= entry.radius))
  return village?.name || ''
}

function localAreaName(snapshot, address) {
  return unmappedVillageName(snapshot, address) || rawAreaName(address)
}

// Heading: the most specific area, then the full state name and country.
function placeHeading(snapshot, address) {
  if (snapshot?.name) return snapshot.name
  const parts = [localAreaName(snapshot, address), address?.state, address?.country].filter(Boolean)
  return [...new Map(parts.map(part => [part.toLowerCase(), part])).values()].join(', ')
}

// Spelling variants of one name ("Chervugattu" / "Cheruvugattu") share their consonants.
const nameSkeleton = (value) => value.toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '')
  .replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouy]/g, '')

// Full postal address: street, area, town, mandal or county, district, "State PIN", country.
function fullAddress(address) {
  if (!address) return ''
  const isStreetResult = address.osm_key === 'highway' || address.osm_key === 'place'
  const street = address.street ? [address.housenumber, address.street].filter(Boolean).join(' ')
    : isStreetResult ? address.name : ''
  const statePin = [address.state, address.postcode].filter(Boolean).join(' ')
  const tail = new Set([address.state, address.postcode, statePin, address.country]
    .filter(Boolean).map(value => value.toLowerCase()))
  const seen = new Set()
  const parts = []
  // Some streets carry their own "Village, State PIN" suffix; split it so nothing repeats.
  for (const value of [street, address.locality, address.district, address.city, address.county, address.region]) {
    for (const piece of (value || '').split(',')) {
      const part = piece.trim()
      const key = part.length > 5 ? nameSkeleton(part) || part.toLowerCase() : part.toLowerCase()
      if (!part || seen.has(key) || tail.has(part.toLowerCase())) continue
      seen.add(key)
      parts.push(part)
    }
  }
  return [...parts, statePin, address.country].filter(Boolean).join(', ')
}

const stampFace = 'Inter, system-ui, sans-serif'
let stampFontsReady = false
// Brand badge artwork (vector wordmark and globe), drawn above the stamp card.
let stampBrand = {}
const stampFonts = Promise.all([
  (document.fonts
    ? Promise.all(['700 18px', '600 12px', '500 13px'].map(spec => document.fonts.load(`${spec} Inter`)))
    : Promise.resolve()).catch(() => {}),
  Promise.all(['assets/geoziptag-wordmark.svg', 'assets/app-icon.png'].map(src => loadImage(src).catch(() => undefined)))
    .then(([wordmark, icon]) => { stampBrand = { wordmark, icon } })
]).then(() => { stampFontsReady = true })

function formatCoordinates({ lat, lon }) {
  const part = (value, positive, negative) => `${Math.abs(value).toFixed(6)}° ${value >= 0 ? positive : negative}`
  return `Lat ${part(lat, 'N', 'S')} · Long ${part(lon, 'E', 'W')}`
}

// `base` is the size the stamp scales with (normally the photo's short side). Returns the stamp's top and
// bottom edges, tab included, in canvas pixels.
function drawStamp(canvas, { snapshot, date, picked, address, map, template = preferences.template, position = preferences.position, example = false, note = stampNote, base, attendance }) {
  const ctx = canvas.getContext('2d')
  // On a laptop or desktop (mouse, wide window) the card is drawn smaller: a webcam photo is wide, and the phone-sized card
  // would cover two thirds of it. Phones and touch tablets keep the size they have always had.
  const desktop = !example && window.matchMedia('(min-width: 1000px) and (hover: hover) and (pointer: fine)').matches
  const unit = (base || Math.min(canvas.width, canvas.height)) / 460 * (desktop ? 0.7 : 1)
  const w = canvas.width / unit, h = canvas.height / unit
  const inset = 10, padding = 8, radius = 11
  // Date & time stamps get a calendar tile where the satellite stamp has its map, so all cards match.
  const weekOff = template === 'weekoff'
  if (weekOff) snapshot = undefined, map = undefined   // Week Off: no place, no map, no coordinates
  const attendanceCard = template === 'attendance' || template === 'group' || weekOff
  const calendar = !snapshot && !attendanceCard
  const sideMap = attendanceCard && !weekOff ? map : undefined   // Attendance: the satellite map goes on the right
  if (attendanceCard) map = undefined   // the status tile takes the left
  const mapSize = map || calendar || attendanceCard ? 92 : 0
  const codeSize = template === 'qr' && snapshot ? 84 : 0
  const sideSize = sideMap ? 84 : 0
  const accentBar = mapSize ? 0 : 3
  const width = Math.min(w - 2 * inset, mapSize ? 540 : 450)
  const textX = inset + padding + (mapSize ? mapSize + padding + 2 : accentBar + padding)
  const textWidth = inset + width - padding - (codeSize || sideSize ? (codeSize || sideSize) + padding : 0) - textX
  const colors = {
    text: '#fbf8f2', muted: '#c9cfd1', coordinate: '#8fdcd8', brand: '#f47a67',
    card: 'rgba(9, 13, 14, 0.88)', accent: '#f2634e'
  }
  const lines = []

  ctx.save()
  ctx.scale(unit, unit)
  if (desktop) ctx.translate(Math.max(0, (w - 2 * inset - width) / 2), 0)   // a small card on a wide photo sits in the middle, not against the left edge
  ctx.textBaseline = 'top'
  function add(text, size, color, weight = 500, { maxLines = 2, tracking = 0, gapAfter = 0 } = {}) {
    if (!text) return
    const font = `${weight} ${size}px ${stampFace}`
    ctx.font = font
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`
    const wrapped = []
    let line = ''
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > textWidth) {
        wrapped.push(line)
        line = word
      } else {
        line = next
      }
    }
    wrapped.push(line)
    if (wrapped.length > maxLines) {
      const chars = Array.from(wrapped[maxLines - 1])
      while (chars.length && ctx.measureText(chars.join('') + '…').width > textWidth) chars.pop()
      wrapped[maxLines - 1] = chars.join('').trimEnd() + '…'
    }
    const shown = wrapped.slice(0, maxLines)
    shown.forEach((text, index) => lines.push({
      text, font, color, tracking, height: Math.round(size * 1.2) + (index === shown.length - 1 ? gapAfter : 0)
    }))
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  }
  function rounded(x, y, width, height, r = radius) {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, width, height, r)
    else ctx.rect(x, y, width, height)
  }
  const addressRows = addressLines(address, snapshot)

  const zoned = timeAt(snapshot)
  const dateLabel = `${picked ? 'Stamped ' : ''}${zoned.date.format(date)}`
  const time = zoned.time.format(date)
  if (attendanceCard) {
    // Attendance: who (large), their name, where, the coordinates and when.
    const status = attendance?.status
    const groupCard = !!attendance?.group
    const statusColor = { late: '#f0a15e', early: '#f0a15e', weekoff: '#7fb6ff', ontime: '#5fd391' }[status?.kind] || colors.brand
    if (groupCard) add(weekOff ? 'WEEK OFF · GROUP' : `${snapshot?.manual ? 'ATTENDANCE · MANUAL LOCATION' : 'ATTENDANCE'} · GROUP`, 8.5, weekOff ? '#7fb6ff' : colors.brand, 700, { maxLines: 1, tracking: 1.4, gapAfter: 3 })
    else add(weekOff ? `WEEK OFF${attendance?.source ? ` · ${attendance.source === 'id' ? 'ID CARD' : attendance.source === 'passport' ? 'PASSPORT PHOTO' : 'LIVE PHOTO'}` : ''}` : `${snapshot?.manual ? 'ATTENDANCE · MANUAL LOCATION' : 'ATTENDANCE'}${status ? ` · ${status.label}` : ''}`, 8.5, weekOff ? '#7fb6ff' : statusColor, 700, { maxLines: 1, tracking: 1.4, gapAfter: 3 })
    if (groupCard) {
      add(`Group of ${attendance.group.length}`, 19, colors.text, 700, { maxLines: 1, tracking: 0.3, gapAfter: 1 })
      if (attendance.groupLabel) add(attendance.groupLabel, 13, colors.muted, 600, { maxLines: 1, gapAfter: 3 })
    } else {
    add(attendance?.id || (template === 'group' ? 'No people chosen' : 'No employee ID'), 19, attendance?.id ? colors.text : colors.muted, 700, { maxLines: 1, tracking: 0.3, gapAfter: 1 })
    if (attendance?.name) add(attendance.name, 13, colors.muted, 600, { maxLines: 1, gapAfter: 3 })
    else if (!attendance?.id) add(template === 'group' ? 'Choose people with the ID button' : 'Choose one with the ID button', 11.5, colors.muted, 500, { maxLines: 1, gapAfter: 3 })
    }
    if (weekOff) { /* no location lines */ } else if (snapshot) {
      add(placeHeading(snapshot, address) || 'GPS location', 12.5, colors.muted, 500, { maxLines: 1 })
      add(formatCoordinates(snapshot), 11, colors.coordinate, 600, { maxLines: 1 })
    } else add('Location unavailable', 12, colors.muted, 500, { maxLines: 1 })
    add(`${sideMap ? dateLabel.replace(/^[^,]*,\s*/, '') : dateLabel} · ${time}`, 11.5, colors.text, 500, { maxLines: 1 })   // with the map on the right there is less room: no weekday
  } else if (snapshot?.manual) add('MANUAL LOCATION', 8.5, colors.brand, 700, { maxLines: 1, tracking: 1.2, gapAfter: 3 })
  if (attendanceCard) {
    // (drawn above)
  } else if (snapshot) {
    add(placeHeading(snapshot, address) || 'GPS location', 18, colors.text, 700, { gapAfter: 1 })
    addressRows.forEach(([text, maxLines], index) => add(text, 12.5, colors.muted, 500, { maxLines, gapAfter: index === addressRows.length - 1 ? 4 : 0 }))
    add(formatCoordinates(snapshot), 11.5, colors.coordinate, 600, { maxLines: 1 })
    add(`${dateLabel} · ${time}`, 11.5, colors.text, 500, { maxLines: 1 })
  } else {
    add(picked ? 'STAMPED' : 'TIMESTAMP', 8.5, colors.brand, 700, { maxLines: 1, tracking: 1.4, gapAfter: 4 })
    add(zoned.clock.format(date), 25, colors.text, 700, { maxLines: 1, gapAfter: 3 })
    add(zoned.longDate.format(date), 13.5, colors.text, 500, { maxLines: 1, gapAfter: 2 })
    add(zoneLabel(zoned, date), 11.5, colors.coordinate, 600, { maxLines: 1 })
  }
  if (note) add(`Note: ${note}`, 11.5, colors.muted, 500, { maxLines: 2 })
  const textHeight = lines.reduce((sum, item) => sum + item.height, 0) - 2
  const panelHeight = Math.max(mapSize + 2 * padding, codeSize + 2 * padding, sideSize + 2 * padding, textHeight + 2 * padding + 2)
  // Group photo: a plain box under the card with No, ID and Name; three people to a column, more columns as the group grows.
  const people = attendanceCard ? attendance?.group : undefined
  let peopleBox
  if (people?.length) {
    // One column for up to three people, otherwise two: more columns would cut the IDs and names short, so a big group grows the box downwards instead.
    const count = people.length, columns = count <= 3 ? 1 : 2, rows = Math.ceil(count / columns)
    const size = rows <= 3 ? 11 : rows <= 5 ? 10 : rows <= 8 ? 9 : 8.5, line = Math.round(size * 1.5)
    peopleBox = { count, columns, rows, size, line, height: 2 * padding + line * (rows + 1) - (line - size) + 2, gap: 6 }
  }
  const boxSpace = peopleBox ? peopleBox.height + peopleBox.gap : 0
  const top = position === 'top' ? inset : h - inset - panelHeight - boxSpace

  // Card and GeoZiptag tab are one outline, filled once so the translucent
  // background stays even where they join. The tab rises from the card's
  // top-right corner (or hangs from the bottom-right when the stamp is at the top).
  const tabHeight = 24, iconSize = 16, markHeight = 11, tabRadius = 8, joinRadius = 5
  const { wordmark, icon } = stampBrand
  const markWidth = wordmark ? markHeight * (wordmark.naturalWidth || 437) / (wordmark.naturalHeight || 102) : 0
  ctx.font = `700 12px ${stampFace}`
  const tabWidth = 7 + iconSize + 7 + (markWidth || ctx.measureText('GeoZiptag').width) + 11
  const x0 = inset, x1 = inset + width, y0 = top, y1 = top + panelHeight, tabX = x1 - tabWidth
  function cardWithTab(grow = 0) {
    const a = x0 + grow, b = x1 - grow, c = y0 + grow, d = y1 - grow, t = y0 - tabHeight + grow, tx = tabX + grow
    ctx.beginPath()
    ctx.moveTo(a + radius, c)
    ctx.lineTo(tx - joinRadius, c)
    ctx.arcTo(tx, c, tx, c - joinRadius, joinRadius)
    ctx.lineTo(tx, t + tabRadius)
    ctx.arcTo(tx, t, tx + tabRadius, t, tabRadius)
    ctx.lineTo(b - tabRadius, t)
    ctx.arcTo(b, t, b, t + tabRadius, tabRadius)
    ctx.lineTo(b, d - radius)
    ctx.arcTo(b, d, b - radius, d, radius)
    ctx.lineTo(a + radius, d)
    ctx.arcTo(a, d, a, d - radius, radius)
    ctx.lineTo(a, c + radius)
    ctx.arcTo(a, c, a + radius, c, radius)
    ctx.closePath()
  }
  ctx.save()
  if (position === 'top') {
    // Mirror the outline about the card's middle so the tab hangs below it.
    ctx.translate(0, y0 + y1)
    ctx.scale(1, -1)
  }
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = position === 'top' ? -2 : 2
  ctx.fillStyle = colors.card
  cardWithTab()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.lineWidth = 0.75
  cardWithTab(0.375)
  ctx.stroke()
  // Faint seam where the tab meets the card, as on printed tab labels.
  ctx.beginPath()
  ctx.moveTo(tabX + 0.75, y0)
  ctx.lineTo(x1 - 0.75, y0)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
  ctx.stroke()
  ctx.restore()

  if (peopleBox) {
    const { count, columns, rows, size, line, height, gap } = peopleBox
    const boxTop = position === 'top' ? top + panelHeight + tabHeight + gap : top + panelHeight + gap
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = position === 'top' ? -2 : 2
    ctx.fillStyle = colors.card
    rounded(inset, boxTop, width, height)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillStyle = colors.text
    const inner = width - 2 * padding, columnGap = 14, columnWidth = (inner - columnGap * (columns - 1)) / columns
    ctx.font = `600 ${size}px ${stampFace}`
    const numberWidth = ctx.measureText('00').width + 6
    ctx.font = `700 ${size}px ${stampFace}`
    const idWidth = Math.min(columnWidth * 0.5, Math.max(...people.map(person => ctx.measureText(person.id).width)) + 8)
    const fit = (text, room, font) => {
      ctx.font = font
      if (ctx.measureText(text).width <= room) return text
      const chars = Array.from(text)
      while (chars.length && ctx.measureText(chars.join('') + '…').width > room) chars.pop()
      return chars.join('').trimEnd() + '…'
    }
    for (let column = 0; column < columns; column++) {
      const x = inset + padding + column * (columnWidth + columnGap), nameX = x + numberWidth + idWidth, nameRoom = columnWidth - numberWidth - idWidth
      const heading = boxTop + padding
      ctx.font = `700 ${size}px ${stampFace}`
      ctx.fillText('No', x, heading); ctx.fillText('ID', x + numberWidth, heading); ctx.fillText('Name', nameX, heading)
      for (let row = 0; row < rows; row++) {
        const index = column * rows + row
        if (index >= count) break
        const y = heading + line * (row + 1)
        ctx.font = `600 ${size}px ${stampFace}`
        ctx.fillText(String(index + 1), x, y)
        ctx.font = `700 ${size}px ${stampFace}`
        ctx.fillText(fit(people[index].id, idWidth - 4, `700 ${size}px ${stampFace}`), x + numberWidth, y)
        ctx.fillText(fit(people[index].name || '', nameRoom, `600 ${size}px ${stampFace}`), nameX, y)
        ctx.font = `600 ${size}px ${stampFace}`
      }
    }
    ctx.restore()
  }

  if (accentBar) {
    ctx.fillStyle = colors.accent
    rounded(inset + padding, top + padding + 1, accentBar, panelHeight - 2 * padding - 2, 1.5)
    ctx.fill()
  }

  if (attendanceCard) {
    // Status tile: LOG IN (green) or LOG OUT (orange), the time large and the date.
    const x = inset + padding, y = top + (panelHeight - mapSize) / 2, size = mapSize, band = 24
    const out = attendance?.action === 'out', mixed = attendance?.action === 'mixed'
    const [clock, meridiem = ''] = zoned.hm.format(date).split(/\s+/)
    ctx.save()
    rounded(x, y, size, size, 8)
    ctx.clip()
    ctx.fillStyle = '#fbf8f2'
    ctx.fillRect(x, y, size, size)
    ctx.fillStyle = !attendance?.id ? '#6b7275' : weekOff ? '#2f6fd1' : mixed ? '#5f6b73' : out ? '#d9772b' : '#1f8a52'
    ctx.fillRect(x, y, size, band)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 11.5px ${stampFace}`
    ctx.fillText(!attendance?.id ? 'NO ID' : weekOff ? 'WEEK OFF' : mixed ? 'LOG IN/OUT' : out ? 'LOG OUT' : 'LOG IN', x + size / 2, y + band / 2 + 0.5)
    ctx.fillStyle = '#16191a'
    ctx.font = `700 27px ${stampFace}`
    ctx.fillText(clock, x + size / 2, y + band + 19)
    ctx.fillStyle = '#3c4447'
    ctx.font = `700 10px ${stampFace}`
    ctx.fillText(meridiem.toUpperCase(), x + size / 2, y + band + 39)
    ctx.fillStyle = '#5f676a'
    ctx.font = `600 9.5px ${stampFace}`
    ctx.fillText(zoned.dayMonth.format(date).toUpperCase(), x + size / 2, y + size - 10)
    ctx.restore()
  }

  if (calendar) {
    const x = inset + padding, y = top + (panelHeight - mapSize) / 2, size = mapSize, band = 24
    const parts = Object.fromEntries(zoned.calendar.formatToParts(date).map(part => [part.type, part.value]))
    ctx.save()
    rounded(x, y, size, size, 8)
    ctx.clip()
    ctx.fillStyle = '#fbf8f2'
    ctx.fillRect(x, y, size, size)
    ctx.fillStyle = colors.accent
    ctx.fillRect(x, y, size, band)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 12px ${stampFace}`
    ctx.fillText((parts.month || '').toUpperCase(), x + size / 2, y + band / 2 + 0.5)
    ctx.fillStyle = '#16191a'
    ctx.font = `700 38px ${stampFace}`
    ctx.fillText(parts.day || '', x + size / 2, y + band + (size - band) / 2 - 6)
    ctx.fillStyle = '#5f676a'
    ctx.font = `600 9.5px ${stampFace}`
    ctx.fillText((parts.weekday || '').toUpperCase(), x + size / 2, y + size - 11)
    ctx.restore()
  }

  if (map || sideMap) {
    const tileSize = map ? mapSize : sideSize, tileImage = map || sideMap
    const mapX = map ? inset + padding : inset + width - padding - tileSize
    const mapTop = top + (panelHeight - tileSize) / 2
    ctx.save()
    rounded(mapX, mapTop, tileSize, tileSize, 8)
    ctx.clip()
    ctx.drawImage(tileImage, mapX, mapTop, tileSize, tileSize)
    if (!example) {
      // Imagery credit (required by Esri): one small line on a faint strip, so the map stays visible.
      const credit = '© Esri, Vantor, Earthstar Geographics'
      let size = 5.6
      ctx.font = `500 ${size}px ${stampFace}`
      const room = tileSize - 6
      if (ctx.measureText(credit).width > room) {
        size *= room / ctx.measureText(credit).width
        ctx.font = `500 ${size}px ${stampFace}`
      }
      const stripHeight = size + 4
      const strip = ctx.createLinearGradient(0, mapTop + tileSize - stripHeight - 3, 0, mapTop + tileSize)
      strip.addColorStop(0, 'rgba(0, 0, 0, 0)')
      strip.addColorStop(1, 'rgba(0, 0, 0, 0.55)')
      ctx.fillStyle = strip
      ctx.fillRect(mapX, mapTop + tileSize - stripHeight - 3, tileSize, stripHeight + 3)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.fillText(credit, mapX + 3, mapTop + tileSize - size - 2)
    }
    ctx.restore()

    const x = mapX + tileSize / 2, y = mapTop + tileSize / 2
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 4
    ctx.shadowOffsetY = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x - 4, y - 6, x - 9, y - 10, x - 9, y - 15)
    ctx.arc(x, y - 15, 9, Math.PI, 0)
    ctx.bezierCurveTo(x + 9, y - 10, x + 4, y - 6, x, y)
    ctx.fillStyle = colors.accent
    ctx.fill()
    ctx.restore()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y - 15, 3, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
  }

  if (codeSize) {
    const qr = qrcode(0, 'M')
    qr.addData(mapsLink(snapshot))
    qr.make()
    const modules = qr.getModuleCount()
    const step = codeSize / (modules + 8)
    const x = inset + width - padding - codeSize
    const y = top + (panelHeight - codeSize) / 2
    ctx.fillStyle = '#ffffff'
    rounded(x, y, codeSize, codeSize, 6)
    ctx.fill()
    ctx.fillStyle = '#000000'
    for (let row = 0; row < modules; row++) {
      for (let column = 0; column < modules; column++) {
        if (!qr.isDark(row, column)) continue
        const left = Math.round((column + 4) * step * unit) / unit
        const top = Math.round((row + 4) * step * unit) / unit
        const right = Math.round((column + 5) * step * unit) / unit
        const bottom = Math.round((row + 5) * step * unit) / unit
        ctx.fillRect(x + left, y + top, right - left, bottom - top)
      }
    }
  }

  let y = top + (panelHeight - textHeight) / 2
  for (const item of lines) {
    ctx.font = item.font
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${item.tracking}px`
    ctx.fillStyle = item.color
    ctx.fillText(item.text, textX, y, textWidth)
    y += item.height
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'

  // Tab contents: the app icon and the wordmark.
  const tabTop = position === 'top' ? y1 : y0 - tabHeight
  const iconX = tabX + 7, iconY = tabTop + (tabHeight - iconSize) / 2
  ctx.save()
  rounded(iconX, iconY, iconSize, iconSize, iconSize * 0.23)
  ctx.fillStyle = '#3d97f2'
  ctx.fill()
  if (icon) {
    ctx.clip()
    ctx.drawImage(icon, iconX, iconY, iconSize, iconSize)
  }
  ctx.restore()
  const markX = iconX + iconSize + 7
  if (wordmark) ctx.drawImage(wordmark, markX, tabTop + (tabHeight - markHeight) / 2, markWidth, markHeight)
  else {
    ctx.fillStyle = colors.text
    ctx.textBaseline = 'middle'
    ctx.font = `700 12px ${stampFace}`
    ctx.fillText('GeoZiptag', markX, tabTop + tabHeight / 2)
  }
  ctx.restore()
  const edges = position === 'top'
    ? { top: top * unit, bottom: (top + panelHeight + tabHeight) * unit }
    : { top: (top - tabHeight) * unit, bottom: (top + panelHeight) * unit }
  // The strip of the picture the stamp (card, tab, people box and their shadows) can touch.
  edges.band = position === 'top'
    ? { top: 0, bottom: Math.min(canvas.height, (top + panelHeight + tabHeight + boxSpace + 24) * unit) }
    : { top: Math.max(0, (top - tabHeight - 24) * unit), bottom: canvas.height }
  return edges
}

function resetLiveControls() {
  cancelCountdown()
  clearTimeout(focusTimer)
  cameraHardware = undefined
  $('cameraGrid').hidden = true
  $('focusPoint').hidden = true
  $('zoomControl').hidden = true
  $('exposureControl').hidden = true
  exposureValue = 0
  video.classList.remove('can-focus')
}

// Phones fill the screen with the camera (cropping the edges). The iOS web view can ignore object-fit on a
// live camera, so the video element itself is sized to cover the preview area instead of relying on CSS.
function coverVideo() {
  const area = video.parentElement.getBoundingClientRect()
  const cover = getComputedStyle(video).objectFit === 'cover'
  if (!cover || stream?.native || video.hidden || !video.videoWidth || !video.videoHeight || !area.width || !area.height) {
    for (const property of ['width', 'height', 'left', 'top', 'right', 'bottom']) video.style.removeProperty(property)
    return
  }
  const scale = Math.max(area.width / video.videoWidth, area.height / video.videoHeight)
  const width = Math.ceil(video.videoWidth * scale), height = Math.ceil(video.videoHeight * scale)
  Object.assign(video.style, {
    width: `${width}px`, height: `${height}px`, right: 'auto', bottom: 'auto',
    left: `${Math.round((area.width - width) / 2)}px`, top: `${Math.round((area.height - height) / 2)}px`,
  })
}
for (const type of ['loadedmetadata', 'resize', 'playing']) video.addEventListener(type, coverVideo)
window.addEventListener('resize', coverVideo)
if ('ResizeObserver' in window) new ResizeObserver(coverVideo).observe(video.parentElement)

function videoFrame() {
  const box = video.getBoundingClientRect()
  const liveW = liveWidth(), liveH = liveHeight()
  if (!liveW || !liveH || !box.width || !box.height) return undefined
  // The full-screen phone layout fills the screen (cover) and crops the edges; otherwise it fits (contain).
  const fit = stream?.native || getComputedStyle(video).objectFit === 'cover' ? Math.max : Math.min
  const scale = fit(box.width / liveW, box.height / liveH)
  const width = liveW * scale
  const height = liveH * scale
  return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height }
}

function updateCameraGrid() {
  const grid = $('cameraGrid')
  if (!gridEnabled || video.hidden) {
    grid.hidden = true
    return
  }
  const frame = videoFrame()
  if (!frame) return
  const bounds = grid.parentElement.getBoundingClientRect()
  // Keep the grid on the visible part of the preview.
  const left = Math.max(frame.left, bounds.left), top = Math.max(frame.top, bounds.top)
  const right = Math.min(frame.left + frame.width, bounds.right), bottom = Math.min(frame.top + frame.height, bounds.bottom)
  grid.style.left = `${left - bounds.left}px`
  grid.style.top = `${top - bounds.top}px`
  grid.style.width = `${right - left}px`
  grid.style.height = `${bottom - top}px`
  grid.hidden = false
}
window.addEventListener('resize', updateCameraGrid)

// The floating bottom bar's height positions the zoom slider, messages and review photo.
function syncBottomBar() {
  const bar = $('review').hidden ? $('controls') : $('review')
  document.documentElement.style.setProperty('--bottom-bar', `${bar.offsetHeight}px`)
  if (typeof layoutFrame === 'function' && $('review').hidden) setTimeout(layoutFrame)
  if (!$('review').hidden) requestAnimationFrame(syncAd)
}
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(syncBottomBar)
  observer.observe($('controls'))
  observer.observe($('review'))
}
window.addEventListener('resize', syncBottomBar)
video.addEventListener('resize', updateCameraGrid)
$('gridToggle').addEventListener('click', () => {
  gridEnabled = !gridEnabled
  $('gridToggle').setAttribute('aria-pressed', String(gridEnabled))
  updateCameraGrid()
})

// Zoom like the iPhone camera. Back camera: lens numbers (.5, 1×, 2, 3…), the active one yellow and centred,
// showing the exact zoom while pinching. Front camera: one button between the normal and the wider view.
const zoomText = (value) => `${Number(value.toFixed(1))}`.replace(/^0\./, '.')
let zoomSteps = [], frontZoom
function setZoomLabel(value) {
  if (frontZoom) {
    const wide = value <= frontZoom.wide + 0.01
    $('zoomToggle').setAttribute('aria-label', wide ? 'Narrower' : 'Wider')
    $('zoomToggle').querySelector('use').setAttribute('href', wide ? '#i-zoom-out' : '#i-zoom-in')
    return
  }
  const buttons = [...$('zoomLenses').querySelectorAll('button')]
  const active = buttons.filter(button => Number(button.dataset.zoom) <= value + 0.05).pop() || buttons[0]
  for (const button of buttons) {
    const selected = button === active
    button.setAttribute('aria-pressed', String(selected))
    button.textContent = selected ? `${zoomText(value)}×` : zoomText(Number(button.dataset.zoom))
  }
  // Keep the active lens in the middle, as the Camera app does.
  const row = $('zoomLenses')
  if (active) {
    const centre = active.getBoundingClientRect().left - row.getBoundingClientRect().left + active.offsetWidth / 2
    row.style.transform = `translateX(${row.offsetWidth / 2 - centre}px)`
  }
}
function buildZoomButtons(min, max, track) {
  const row = $('zoomLenses')
  row.replaceChildren()
  frontZoom = undefined
  if (track?.getSettings?.().facingMode === 'user') {
    // Front camera: the full sensor (wider) or Apple's usual selfie crop (about 1.3×).
    if (max < 1.25) { $('zoomToggle').hidden = true; return 0 }
    frontZoom = { wide: Math.max(min, 1), narrow: Math.min(max, 1.3) }
    $('zoomToggle').hidden = false
    row.hidden = true
    return 1
  }
  $('zoomToggle').hidden = true
  row.hidden = false
  // Lenses: the camera's own list when it gives one (iPhone: .5, 1, 2, 3…), otherwise ultra-wide, 1× and 2×.
  const widest = min < 0.95 ? Math.max(0.5, Math.round(min * 10) / 10) : undefined
  const lenses = track?.lenses || [widest, 1, 2]
  zoomSteps = [...new Set(lenses.filter(Boolean).map(stop => Math.round(stop * 10) / 10))]
    .filter(stop => stop >= min - 0.01 && stop <= max + 0.01).sort((a, b) => a - b)
  for (const stop of zoomSteps) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.zoom = stop
    button.setAttribute('aria-label', `Zoom ${stop}×`)
    button.addEventListener('click', () => setZoom(stop))
    row.append(button)
  }
  return zoomSteps.length > 1 ? zoomSteps.length : 0
}
function setZoom(value) {
  const camera = cameraHardware
  if (!camera) return
  $('zoomSlider').value = value
  setZoomLabel(value)
  requestZoom(camera, value)
}
$('zoomToggle').addEventListener('click', () => {
  if (!frontZoom) return
  const current = $('zoomSlider').valueAsNumber
  setZoom(current <= frontZoom.wide + 0.01 ? frontZoom.narrow : frontZoom.wide)
})

function showLiveControls(track) {
  const capabilities = track.getCapabilities?.() || {}
  const settings = track.getSettings()
  const focus = capabilities.focusMode?.includes('single-shot') &&
    (!!track.native || !!navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest)
  // Brightness: the native camera's exposure bias (EV), or the browser's exposure compensation.
  const exposure = capabilities.exposure || (capabilities.exposureCompensation?.max > capabilities.exposureCompensation?.min
    ? { ...capabilities.exposureCompensation, key: 'exposureCompensation' } : undefined)
  cameraHardware = {
    track, focus, exposure, desired: {}, queue: Promise.resolve(), base: track.getConstraints?.() || {},
    flashModes: capabilities.flash, torch: capabilities.torch === true
  }
  showFlash(cameraHardware, settings)
  const zoom = capabilities.zoom
  const hasZoom = Number.isFinite(zoom?.min) && Number.isFinite(zoom?.max) && zoom.max > zoom.min
  const slider = $('zoomSlider')   // hidden; holds the zoom range and value for the buttons and pinch
  slider.disabled = !hasZoom
  $('zoomControl').hidden = !hasZoom || buildZoomButtons(zoom.min, zoom.max, track) < 1
  if (hasZoom) {
    slider.min = zoom.min
    slider.max = zoom.max
    slider.step = zoom.step > 0 ? zoom.step : 'any'
    slider.value = settings.zoom ?? Math.min(zoom.max, Math.max(zoom.min, 1))
    setZoomLabel(slider.valueAsNumber)
  }
  video.classList.toggle('can-focus', !!focus)
  updateCameraGrid()
}

function applyHardwareSetting(camera, change) {
  camera.queue = camera.queue.then(async () => {
    if (cameraHardware !== camera) return false
    const next = { ...camera.desired, ...change }
    await camera.track.applyConstraints({ ...camera.base, advanced: [next] })
    camera.desired = next
    return cameraHardware === camera
  }).catch(() => false)
  return camera.queue
}

// Flash: Off → Auto → On with the phone's own camera (it fires when the photo is taken); in a browser the
// button is a torch (Off/On).
function showFlash(camera, settings) {
  const button = $('torchToggle')
  const usable = !!camera.flashModes || camera.torch
  // The button stays in its place while the camera is live (the dock does not jump around); when this camera
  // cannot flash (the front camera, or Video mode in a phone web view) it is dimmed and says why when tapped.
  button.hidden = false
  button.disabled = false
  button.classList.toggle('unavailable', !usable)
  button.setAttribute('aria-disabled', String(!usable))
  setFlashButton(usable ? (camera.flashModes ? settings.flash || 'off' : settings.torch ? 'on' : 'off') : 'off')
}
function setFlashButton(mode) {
  const button = $('torchToggle')
  button.dataset.flash = mode
  button.setAttribute('aria-label', `Flash ${mode}`)
  button.querySelector('use').setAttribute('href', mode === 'off' ? '#i-flash-off' : '#i-flash')
}
$('torchToggle').addEventListener('click', async () => {
  const camera = cameraHardware
  if (!camera) return
  const button = $('torchToggle')
  if (button.classList.contains('unavailable')) {
    message(captureMode === 'video' ? 'Flash is not available in Video mode on this phone. Use Photo mode for flash.'
      : facing === 'user' ? 'The front camera has no flash. Flip to the back camera.' : 'This camera has no flash.', 3500)
    return
  }
  const modes = camera.flashModes
  const current = button.dataset.flash || 'off'
  const next = modes ? modes[(modes.indexOf(current) + 1) % modes.length] : current === 'on' ? 'off' : 'on'
  setFlashButton(next)
  button.disabled = true
  const applied = await applyHardwareSetting(camera, modes ? { flash: next } : { torch: next === 'on' })
  if (cameraHardware !== camera) return
  button.disabled = false
  if (!applied) {
    setFlashButton(current)
    message('Flash is unavailable on this camera.')
  } else message(`Flash ${next === 'auto' ? 'auto' : next}`, 1200)
})

$('zoomSlider').addEventListener('input', event => setZoomLabel(event.target.valueAsNumber))
$('zoomSlider').addEventListener('change', async event => {
  const camera = cameraHardware
  if (!camera) return
  const slider = event.currentTarget
  const value = slider.valueAsNumber
  const applied = await applyHardwareSetting(camera, { zoom: value })
  if (cameraHardware !== camera || slider.valueAsNumber !== value) return
  if (applied) {
    slider.value = camera.track.getSettings().zoom ?? value
  } else {
    slider.value = camera.track.getSettings().zoom ?? camera.desired.zoom ?? slider.min
    message('Zoom is unavailable on this camera.')
  }
  setZoomLabel(slider.valueAsNumber)
})

let lastTap = { time: 0, x: 0, y: 0 }
video.addEventListener('click', async event => {
  if (pinch || Date.now() - pinchEndedAt < 400 || Date.now() - modeSwipedAt < 400) return
  // Double-tap the picture: flip between the front and back camera (not when a tap takes the photo).
  const now = Date.now()
  if (preferences.tapAction !== 'capture' && now - lastTap.time < 320 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 40) {
    lastTap.time = 0
    const flip = $('switchCamera')
    if (!flip.hidden && !flip.disabled && !busy && !recording) { flip.click(); haptic() }
    return
  }
  lastTap = { time: now, x: event.clientX, y: event.clientY }
  if (preferences.tapAction === 'capture') {
    if (!busy && countdownTimer === undefined) $('shutter').click()
    return
  }
  const camera = cameraHardware
  const frame = videoFrame()
  if (!(camera?.focus || camera?.exposure) || !frame) return
  const x = (event.clientX - frame.left) / frame.width
  const y = (event.clientY - frame.top) / frame.height
  if (x < 0 || x > 1 || y < 0 || y > 1) return
  const applied = camera.track.native ? (camera.track.focusAt(event.clientX, event.clientY), true)
    : camera.focus ? await applyHardwareSetting(camera, { focusMode: 'single-shot', pointsOfInterest: [{ x: facing === 'user' ? 1 - x : x, y }] })
      : true
  if (!applied) return
  showExposureControl(camera, event.clientX, event.clientY)
  const marker = $('focusPoint')
  const bounds = marker.parentElement.getBoundingClientRect()
  marker.style.left = `${event.clientX - bounds.left}px`
  marker.style.top = `${event.clientY - bounds.top}px`
  marker.hidden = false
  clearTimeout(focusTimer)
  focusTimer = setTimeout(() => { if ($('exposureControl').hidden) marker.hidden = true }, 950)
})

// Brightness: after a tap, a sun beside the focus square; drag it up to brighten, down to darken (±2 stops).
let exposureTimer, exposureValue = 0
function exposureRange(camera) {
  const range = camera?.exposure
  return range ? { min: Math.max(-2, range.min), max: Math.min(2, range.max), key: range.key || 'exposure' } : undefined
}
function placeExposureKnob() {
  $('exposureKnob').style.top = `${(1 - (exposureValue + 2) / 4) * 122}px`
}
function hideExposureLater() {
  clearTimeout(exposureTimer)
  exposureTimer = setTimeout(() => { $('exposureControl').hidden = true; $('focusPoint').hidden = true }, 2500)
}
function showExposureControl(camera, clientX, clientY) {
  const range = exposureRange(camera)
  const control = $('exposureControl')
  if (!range) { control.hidden = true; return }
  if (exposureValue !== 0) applyHardwareSetting(camera, { [range.key]: 0 })   // a new tap starts from normal
  exposureValue = 0
  const bounds = control.parentElement.getBoundingClientRect()
  const right = clientX - bounds.left + 46 + 36 < bounds.width
  control.style.left = `${clientX - bounds.left + (right ? 46 : -82)}px`
  control.style.top = `${Math.min(Math.max(clientY - bounds.top - 75, 8), bounds.height - 158)}px`
  placeExposureKnob()
  control.hidden = false
  hideExposureLater()
}
{
  const control = $('exposureControl')
  let drag
  control.addEventListener('pointerdown', event => {
    drag = { id: event.pointerId, y: event.clientY, value: exposureValue }
    control.setPointerCapture(event.pointerId)
    clearTimeout(exposureTimer)
    event.preventDefault()
  })
  control.addEventListener('pointermove', event => {
    const camera = cameraHardware, range = exposureRange(camera)
    if (!drag || drag.id !== event.pointerId || !range) return
    const next = Math.min(range.max, Math.max(range.min, drag.value - (event.clientY - drag.y) / 122 * 4))
    if (Math.abs(next - exposureValue) < 0.05) return
    exposureValue = Math.round(next * 10) / 10
    placeExposureKnob()
    applyHardwareSetting(camera, { [range.key]: exposureValue })
  })
  const end = () => { drag = undefined; hideExposureLater() }
  control.addEventListener('pointerup', end)
  control.addEventListener('pointercancel', end)
}

// Pinch-to-zoom drives the same hardware zoom as the slider.
const touchPoints = new Map()
let pinch, pinchEndedAt = 0, zoomPending, zoomApplying

function pinchDistance() {
  const [a, b] = touchPoints.values()
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function requestZoom(camera, value) {
  zoomPending = { camera, value }
  if (zoomApplying) return
  zoomApplying = true
  ;(async () => {
    while (zoomPending) {
      const next = zoomPending
      zoomPending = undefined
      if (cameraHardware !== next.camera) break
      await applyHardwareSetting(next.camera, { zoom: next.value })
    }
    zoomApplying = false
    const camera = cameraHardware
    if (!pinch && camera) {
      const actual = camera.track.getSettings().zoom
      if (Number.isFinite(actual)) {
        $('zoomSlider').value = actual
        setZoomLabel($('zoomSlider').valueAsNumber)
      }
    }
  })()
}

video.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch') return
  touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (touchPoints.size === 2 && cameraHardware && !$('zoomSlider').disabled) {
    pinch = { camera: cameraHardware, distance: pinchDistance(), zoom: $('zoomSlider').valueAsNumber }
  }
})
video.addEventListener('pointermove', event => {
  if (!touchPoints.has(event.pointerId)) return
  touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (!pinch || touchPoints.size < 2 || cameraHardware !== pinch.camera) return
  event.preventDefault()
  const slider = $('zoomSlider')
  const target = pinch.zoom * pinchDistance() / Math.max(pinch.distance, 1)
  const before = slider.valueAsNumber
  slider.value = Math.min(Number(slider.max), Math.max(Number(slider.min), target))
  if (slider.valueAsNumber === before) return
  setZoomLabel(slider.valueAsNumber)
  requestZoom(pinch.camera, slider.valueAsNumber)
})
function endTouch(event) {
  touchPoints.delete(event.pointerId)
  if (pinch && touchPoints.size < 2) {
    pinch = undefined
    pinchEndedAt = Date.now()
    if (!zoomApplying && cameraHardware) requestZoom(cameraHardware, $('zoomSlider').valueAsNumber)
  }
}
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) video.addEventListener(type, endTouch)

// The last photo stays available from a thumbnail beside the shutter.
// The last photos of this session stay available from the thumbnail; deleting one falls back to the previous.
const photoHistory = []
const MAX_PHOTOS = 12

function setCurrentPhoto(entry) {
  lastPhoto = entry
  photoUrl = entry?.url
  originalUrl = entry?.originalUrl
}

function releasePhoto(entry) {
  for (const url of [entry.url, entry.originalUrl, entry.thumb]) if (url) URL.revokeObjectURL(url)
}

function rememberPhoto(entry) {
  photoHistory.push(entry)
  while (photoHistory.length > MAX_PHOTOS) {
    const old = photoHistory.shift()
    photoStore.remove(old.name)
    releasePhoto(old)
  }
  setCurrentPhoto(entry)
  photoStore.put(entry)
}

// The last photos are kept on the phone (IndexedDB), so the thumbnail shows the last photo taken with the app
// even after it was closed, and older photos open, share and delete as before.
const photoStore = (() => {
  let database
  const open = () => database ||= new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('no storage')); return }
    const request = indexedDB.open('geoziptag', 2)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'name' })
      if (!db.objectStoreNames.contains('uploads')) db.createObjectStore('uploads')   // small photos waiting to be sent
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const run = async (mode, work, storeName = 'photos') => {
    const db = await open()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode)
      const request = work(transaction.objectStore(storeName))
      transaction.oncomplete = () => resolve(request?.result)
      transaction.onerror = () => reject(transaction.error)
    })
  }
  return {
    put: (entry) => demoOn ? undefined : run('readwrite', store => store.put({
      name: entry.name, date: entry.date.getTime(), jpeg: entry.jpeg, kind: entry.kind || 'photo', thumbBlob: entry.thumbBlob,
      snapshot: entry.snapshot ? { ...entry.snapshot } : undefined, address: entry.address, note: entry.note, saved: entry.saved, style: entry.style
    })).catch(() => {}),
    remove: (name) => demoOn ? undefined : run('readwrite', store => store.delete(name)).catch(() => {}),
    all: () => run('readonly', store => store.getAll()).catch(() => []),
    putUpload: (ref, blob) => demoOn ? undefined : run('readwrite', store => store.put(blob, ref), 'uploads').catch(() => {}),
    getUpload: (ref) => run('readonly', store => store.get(ref), 'uploads').catch(() => undefined),
    removeUpload: (ref) => run('readwrite', store => store.delete(ref), 'uploads').catch(() => {})
  }
})()

async function thumbnailFor(blob) {
  const bitmap = await createImageBitmap(blob)
  const size = 144, canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const scale = Math.max(size / bitmap.width, size / bitmap.height)
  canvas.getContext('2d').drawImage(bitmap, (size - bitmap.width * scale) / 2, (size - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale)
  bitmap.close?.()
  const thumb = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  return thumb ? URL.createObjectURL(thumb) : undefined
}

async function restorePhotos() {
  const records = (await photoStore.all()).filter(record => record?.jpeg instanceof Blob).sort((a, b) => a.date - b.date)
  const known = new Set(photoHistory.map(entry => entry.name))
  const restored = []
  for (const record of records.slice(-MAX_PHOTOS)) {
    if (known.has(record.name)) continue
    const entry = {
      jpeg: record.jpeg, date: new Date(record.date), snapshot: record.snapshot, address: record.address, note: record.note,
      name: record.name, kind: record.kind, style: record.style, saved: !!record.saved, url: URL.createObjectURL(record.jpeg),
      thumbBlob: record.thumbBlob, shareFile: new File([record.jpeg], record.name, { type: record.jpeg.type || 'image/jpeg' })
    }
    try { entry.thumb = record.thumbBlob ? URL.createObjectURL(record.thumbBlob) : await thumbnailFor(record.jpeg) } catch {}
    restored.push(entry)
  }
  if (!restored.length) return
  photoHistory.unshift(...restored)   // older than anything taken since the app opened
  while (photoHistory.length > MAX_PHOTOS) releasePhoto(photoHistory.shift())
  if (!lastPhoto) {
    setCurrentPhoto(photoHistory[photoHistory.length - 1])
    showThumbnail(lastPhoto)
  }
}
restorePhotos()

function removePhoto(entry) {
  const index = photoHistory.indexOf(entry)
  if (index < 0) return
  photoHistory.splice(index, 1)
  photoStore.remove(entry.name)
  releasePhoto(entry)
  if (lastPhoto === entry) {
    const previous = photoHistory[photoHistory.length - 1]
    setCurrentPhoto(previous)
    showThumbnail(previous)
  }
}

function showThumbnail(entry, fresh = false) {
  const button = $('lastPhotoButton'), image = $('lastPhotoImage')
  button.classList.toggle('is-video', entry?.kind === 'video')
  if (!entry?.thumb) {
    image.hidden = true
    image.removeAttribute('src')
    button.disabled = true
    button.setAttribute('aria-label', 'Last photo. None yet')
    return
  }
  image.src = entry.thumb
  image.hidden = false
  button.disabled = false
  button.setAttribute('aria-label', 'Open last photo')
  if (fresh) {
    button.classList.remove('fresh')
    void button.offsetWidth
    button.classList.add('fresh')
  }
}

function updateThumbnail(canvas, entry) {
  const size = 144
  const thumb = document.createElement('canvas')
  thumb.width = thumb.height = size
  const scale = Math.max(size / canvas.width, size / canvas.height)
  const width = canvas.width * scale, height = canvas.height * scale
  thumb.getContext('2d').drawImage(canvas, (size - width) / 2, (size - height) / 2, width, height)
  thumb.toBlob(blob => {
    if (!blob) return
    if (!photoHistory.includes(entry)) return   // deleted or evicted while the thumbnail was being made
    entry.thumb = URL.createObjectURL(blob)
    if (lastPhoto === entry) showThumbnail(entry, true)
  }, 'image/jpeg', 0.82)
}

$('lastPhotoButton').addEventListener('click', () => {
  if (busy) return
  showReview()
})

// ---- Reviewing the last photo (opened from the thumbnail; the camera keeps running) ----
async function saveAutomatically(name, jpeg, original) {
  try {
    await exportToAndroid('save', name, jpeg)
    if (original) await exportToAndroid('save', name.replace('.jpg', '-original.jpg'), original)
  } catch {
    if (lastPhoto?.name === name) lastPhoto.saved = false
    message('Could not save the photo. Open it from the thumbnail to try again.', 6000)
  }
}

function fireFlash() {
  const flash = $('shutterFlash')
  flash.classList.remove('fire')
  void flash.offsetWidth
  flash.classList.add('fire')
}

function showReview() {
  if (!photoUrl || !lastPhoto) return
  cancelCountdown()
  clearGpsChoice()
  const { name, jpeg, shareFile } = lastPhoto
  $('start').hidden = true
  $('controls').hidden = true
  const isVideo = lastPhoto.kind === 'video'
  $('result').hidden = isVideo
  if (isVideo) {
    $('resultVideo').src = photoUrl
    $('resultVideo').hidden = false
  } else {
    $('result').src = photoUrl
  }
  $('result').parentElement.classList.add('photo-review')
  $('retakeLabel').textContent = 'Camera'
  $('save').href = photoUrl
  $('save').download = name
  $('save').hidden = hostSaves && lastPhoto.saved
  $('saveOriginal').hidden = hostSaves || !originalUrl
  if (originalUrl) {
    $('saveOriginal').href = originalUrl
    $('saveOriginal').download = name.replace('.jpg', '-original.jpg')
  } else $('saveOriginal').removeAttribute('href')
  let canShare = hostSaves
  if (!hostSaves) {
    try { canShare = !!navigator.canShare?.({ files: [shareFile] }) } catch {}
  }
  $('share').hidden = !canShare
  updateSharePreference()
  $('propertyLink').hidden = demoOn || !propertyPhotos().includes(lastPhoto)
  $('share').onclick = () => sharePhoto(lastPhoto)
  $('review').hidden = false
  updateSendTeamRow(); if (!$('sendBar').hidden) showSendBar()
  $('deletePhoto').hidden = false
  if (adHost) { $('adSlot').hidden = false; requestAnimationFrame(() => { syncBottomBar(); requestAnimationFrame(syncAd) }) }
  message('')
  ;($('share').classList.contains('share-primary') ? $('share') : $('save')).focus()
  renderLiveStamp()
}

// ---- Entitlement (start) ----
// GeoZiptag Pro (ad-free) from a redeemed code, a trial or an admin grant. The service signs an entitlement (ES256); this
// code verifies it offline with the public key below, keeps it on the phone, asks again about once a day, and keeps
// honouring it for about 7 days when offline. The identity is a random install id: no account, no phone, no hardware id.
// Contract: sohum-contracts docs/GEOZIPTAG_ENTITLEMENT_SHAPE.md 0.1.1 (commit 0a2a17c).
const ENTITLEMENTS_LIVE = false   // the owner flips this in a separate pull request, once the service is checked
const ENTITLEMENT_BASE = 'https://ziebgspujtdzkiwyybsa.supabase.co/functions/v1/geoziptag-actions'
// Public keys only (never a private key). A key id not listed here is not trusted; a new key arrives in an app update.
const ENTITLEMENT_KEYS = [
  { key_id: 'key-2026-11', alg: 'ES256',
    public_key_b64: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEDel0u7wCdMXi5+bLR5rTwT8t0I2c/RJmJ271/3E2ia5iUNzdH1ME6ntaN+WnNuv3mLxfCl5uvTZplITPSLIESQ==' }
]
const INSTALL_KEY = 'geoziptagInstallId', ENTITLEMENT_KEY = 'geoziptagEntitlement', REDEEMED_KEY = 'geoziptagRedeemed'
const PAYLOAD_SCHEMA = 'sohum.geoziptag.entitlement.payload/1', SIGNED_SCHEMA = 'sohum.geoziptag.entitlement.signed/1'
const entitlementState = { payload: undefined, envelope: undefined, loaded: false, checking: false }
let memoryInstallId

function storageGet(key) { try { return localStorage.getItem(key) } catch { return null } }
function storageSet(key, value) { try { localStorage.setItem(key, value) } catch {} }
function storageRemove(key) { try { localStorage.removeItem(key) } catch {} }

function newUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
// A random id made once on this phone. It is sent only with the entitlement calls and never joined to anything else.
function installId() {
  const saved = storageGet(INSTALL_KEY)
  if (saved && /^[0-9a-f-]{36}$/i.test(saved)) return saved.toLowerCase()
  const made = memoryInstallId || newUuid().toLowerCase()
  memoryInstallId = made
  storageSet(INSTALL_KEY, made)
  return made
}

function bytesFromBase64(text, urlSafe) {
  let s = String(text)
  if (urlSafe) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=' }
  const binary = atob(s)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}
const importedKeys = new Map()
function entitlementKey(keyId) {
  const entry = ENTITLEMENT_KEYS.find(key => key.key_id === keyId && key.alg === 'ES256')
  if (!entry) return undefined
  if (!importedKeys.has(keyId)) {
    importedKeys.set(keyId, crypto.subtle.importKey('spki', bytesFromBase64(entry.public_key_b64, false),
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']))
  }
  return importedKeys.get(keyId)
}
const isDate = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value))

// Verifies a signed envelope and returns its payload, or undefined for anything that is not exactly right. Never throws.
async function verifyEnvelope(envelope) {
  try {
    if (!envelope || typeof envelope !== 'object' || envelope.schema !== SIGNED_SCHEMA || envelope.alg !== 'ES256') return undefined
    if (typeof envelope.key_id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(envelope.payload_b64 || '') ||
        !/^[A-Za-z0-9_-]+$/.test(envelope.signature_b64 || '')) return undefined
    const key = entitlementKey(envelope.key_id)
    if (!key) return undefined   // unknown key id: untrusted
    const payloadBytes = bytesFromBase64(envelope.payload_b64, true)
    const signature = bytesFromBase64(envelope.signature_b64, true)
    if (signature.length !== 64) return undefined   // raw r||s
    const good = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await key, signature, payloadBytes)
    if (!good) return undefined
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes))   // parsed only after the signature checked out
    if (!payload || payload.schema !== PAYLOAD_SCHEMA || payload.plan !== 'pro' || payload.key_id !== envelope.key_id) return undefined
    if (!payload.subject || payload.subject.kind !== 'install' || String(payload.subject.id).toLowerCase() !== installId()) return undefined
    if (typeof payload.enabled !== 'boolean' || !isDate(payload.starts_at) || !isDate(payload.issued_at) ||
        !isDate(payload.check_after) || !isDate(payload.grace_until)) return undefined
    if (payload.ends_at !== null && !isDate(payload.ends_at)) return undefined
    return payload
  } catch { return undefined }
}

// Is Pro on? Uses the last verified payload (see loadEntitlement), so it is quick and needs no network.
function entitled(now = Date.now()) {
  if (!ENTITLEMENTS_LIVE) return false
  const p = entitlementState.payload
  if (!p || !p.enabled) return false
  const t = typeof now === 'number' ? now : +now
  if (t < Date.parse(p.starts_at)) return false
  if (p.ends_at !== null && t >= Date.parse(p.ends_at)) return false
  return t < Date.parse(p.grace_until)
}
// When Pro ends (for the Settings line): the end date, or undefined for no end.
function entitlementEnds() { return entitlementState.payload?.ends_at ? new Date(entitlementState.payload.ends_at) : undefined }

// Reads what is stored and verifies it again (the storage can be edited, so it is never trusted as it is).
async function loadEntitlement() {
  entitlementState.loaded = true
  if (!ENTITLEMENTS_LIVE) return
  entitlementState.payload = entitlementState.envelope = undefined
  const raw = storageGet(ENTITLEMENT_KEY)
  if (!raw) return
  let envelope
  try { envelope = JSON.parse(raw) } catch { return }
  const payload = await verifyEnvelope(envelope)
  if (payload) { entitlementState.payload = payload; entitlementState.envelope = envelope }
}

// Takes a service reply: null means no entitlement; a signed envelope must verify before it is kept. Returns false when
// the reply could not be trusted, and then changes nothing.
async function acceptReply(data) {
  if (data === null) {
    entitlementState.payload = entitlementState.envelope = undefined
    storageRemove(ENTITLEMENT_KEY)
    return true
  }
  const payload = await verifyEnvelope(data)
  if (!payload) return false
  entitlementState.payload = payload
  entitlementState.envelope = data
  storageSet(ENTITLEMENT_KEY, JSON.stringify(data))
  return true
}

// One call to the service. Never throws and never exposes the server's text: {ok, status, data}.
async function entitlementCall(action, body) {
  if (!ENTITLEMENTS_LIVE) return { ok: false, status: 0 }
  try {
    const response = await fetch(`${ENTITLEMENT_BASE}/${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store'
    })
    let reply
    try { reply = await response.json() } catch {}
    return { ok: response.ok && reply?.success === true, status: response.status, data: reply?.data, code: typeof reply?.error?.code === 'string' ? reply.error.code : undefined }
  } catch { return { ok: false, status: 0 } }
}

// Redeem a typed code. Returns 'ok', 'invalid' (bad, expired or used up: deliberately not told apart), 'limited' or 'offline'.
async function redeemEntitlementCode(code) {
  if (!ENTITLEMENTS_LIVE) return 'offline'
  const typed = String(code ?? '').trim()
  if (typed.length < 4 || typed.length > 40) return 'invalid'
  const reply = await entitlementCall('redeem_code', { install_id: installId(), code: typed })
  if (reply.status === 422) return 'invalid'
  if (reply.status === 429) return 'limited'
  if (!reply.ok) return 'offline'
  if (reply.data === null || reply.data === undefined) return 'offline'   // a redeem always returns an entitlement
  if (!(await acceptReply(reply.data))) return 'offline'
  storageSet(REDEEMED_KEY, '1')
  return 'ok'
}

// The re-check (about daily): on launch and when the app comes back, if it is due. A failed call changes nothing, so the
// stored entitlement keeps working until its grace period ends.
async function checkEntitlementNow({ force = false, now = Date.now() } = {}) {
  if (!ENTITLEMENTS_LIVE || entitlementState.checking) return false
  const p = entitlementState.payload
  // Due when the daily time has passed; or, with force (the app was just opened), whenever this install holds an entitlement
  // or has ever redeemed a code. A phone that never used a code never contacts the service.
  const due = p ? (force || now >= Date.parse(p.check_after)) : storageGet(REDEEMED_KEY) === '1'
  if (!due) return false
  entitlementState.checking = true
  try {
    const reply = await entitlementCall('check_entitlement', { install_id: installId() })
    if (!reply.ok || reply.data === undefined) return false
    return await acceptReply(reply.data)
  } finally { entitlementState.checking = false }
}
// ---- Pro by purchase (Google Play) ----
// Only with the native billing bridge (docs/geoziptag-app/BILLING_BRIDGE.md). Every bridge call is asynchronous: the app
// answers by calling window.onBillingResult(callId, jsonText). The purchase token goes from the bridge straight to
// verify_store_purchase; it is never shown, stored or logged. After SLOT_TAKEN it waits in memory only, for one tap on Move.
const billingHost = (typeof android !== 'undefined' && android && typeof android.billingQuery === 'function' &&
  typeof android.billingBuy === 'function' && typeof android.billingRestore === 'function') ? android : undefined
const billingWaiting = new Map()
let billingCallNo = 0
globalThis.onBillingResult = (callId, text) => {
  const done = billingWaiting.get(callId)
  if (!done) return
  billingWaiting.delete(callId)
  let value
  try { value = JSON.parse(text) } catch {}
  done(value && typeof value === 'object' ? value : { ok: false, error: 'ERROR' })
}
// Calls one bridge function; always settles with an object, {ok:false, error} when the app does not answer in time.
function billingAsk(name, timeoutMs = 120000) {
  return new Promise((resolve) => {
    const callId = `b${++billingCallNo}`
    const timer = setTimeout(() => { billingWaiting.delete(callId); resolve({ ok: false, error: 'TIMEOUT' }) }, timeoutMs)
    billingWaiting.set(callId, (value) => { clearTimeout(timer); resolve(value) })
    try { billingHost[name](callId) } catch { clearTimeout(timer); billingWaiting.delete(callId); resolve({ ok: false, error: 'ERROR' }) }
  })
}
const billingState = { info: undefined, busy: false, notConfigured: false, move: undefined }
const DEVICE_CLASSES = ['phone', 'tablet']
// What Play offers on this device: the product, its price text as Play shows it, and phone or tablet. undefined = not usable now.
async function billingLoad() {
  const reply = await billingAsk('billingQuery', 15000)
  const ok = reply.ok === true && typeof reply.product_id === 'string' && DEVICE_CLASSES.includes(reply.device_class)
  billingState.info = ok ? { product_id: reply.product_id, price: typeof reply.price === 'string' && reply.price ? reply.price : undefined, device_class: reply.device_class } : undefined
  return billingState.info
}
// Sends one purchase to the service and keeps the signed entitlement it returns (the same path as a redeemed code).
// Returns 'ok', 'slot_taken', 'pending', 'invalid', 'not_available', 'store_down', 'limited' or 'offline'.
async function verifyStorePurchase(info, token, move) {
  if (!ENTITLEMENTS_LIVE) return 'offline'
  const body = { install_id: installId(), platform: 'google', product_id: info.product_id, purchase_token: token, device_class: info.device_class }
  if (move === true) body.move = true
  const reply = await entitlementCall('verify_store_purchase', body)
  if (reply.ok) {
    if (!reply.data || !(await acceptReply(reply.data))) return 'offline'
    return 'ok'
  }
  if (reply.code === 'SLOT_TAKEN') return 'slot_taken'
  if (reply.code === 'PURCHASE_PENDING') return 'pending'
  if (reply.code === 'PURCHASE_NOT_VALID') return 'invalid'
  if (reply.code === 'NOT_CONFIGURED') return 'not_available'
  if (reply.code === 'STORE_UNAVAILABLE') return 'store_down'
  if (reply.status === 429) return 'limited'
  return 'offline'
}
// ---- Entitlement (end) ----

// ---- Banner ad (start) ----
// ---- Banner ad (apps only): a native view the app draws over the ad slot in the photo view. It is
// hidden whenever a sheet or dialog is open (it would otherwise sit on top of it). ----
const adHost = typeof android?.adShow === 'function' ? android : undefined
let adShown = false
// Pro (a redeemed code, trial or admin grant) means no banner. Any problem checking it leaves the banner as it is.
function adFree() { try { return entitled() } catch { return false } }
function syncAd() {
  if (!adHost) return
  const slot = $('adSlot')
  if (adFree()) {
    slot.hidden = true
    if (adShown) { try { adHost.adHide() } catch {} }
    adShown = false
    return
  }
  const show = !$('review').hidden && !document.hidden && !document.querySelector('dialog[open]')
  slot.hidden = $('review').hidden
  if (show) {
    const box = slot.getBoundingClientRect()
    if (box.width > 0 && box.height > 0) {
      try { adHost.adShow(box.left, box.top, box.width, box.height) } catch {}
      adShown = true
      return
    }
  }
  if (adShown) { try { adHost.adHide() } catch {} }
  adShown = false
}
if (adHost) {
  new MutationObserver(() => requestAnimationFrame(syncAd))
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
  document.addEventListener('visibilitychange', syncAd)
  window.addEventListener('resize', () => requestAnimationFrame(syncAd))
}
// ---- Banner ad (end) ----

// ---- Pro: wiring and the Redeem code sheet ----
let lastAdFree = false
const proDate = (date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
function updateProRow() {
  if (!ENTITLEMENTS_LIVE) return
  const on = entitled(), ends = entitlementEnds()
  $('proSummary').textContent = on ? (ends ? `Ads are off until ${proDate(ends)}` : 'Ads are off') : 'Enter a code to turn ads off'
  $('proStatus').textContent = proStatusText()
  updateBillingRows()
}
// What the Pro status line says: free, Pro from a code, or Pro from a Google Play purchase, and what "ends" means.
function proStatusText() {
  const p = entitlementState.payload
  if (!entitled()) return 'You are on the free version. The camera and everything else work the same; only a small banner ad is shown.'
  const ends = entitlementEnds()
  const grace = ' SoHum is asked about once a day. If this phone is offline, Pro keeps working for about 7 days.'
  if (p.source === 'store') {
    return 'Pro from your Google Play purchase. It has no end date: it stays on unless Google Play refunds or cancels the purchase, and then it stops the next time this phone checks.' + grace
  }
  const from = p.source === 'trial' ? 'a trial code' : p.source === 'team' ? 'your team' : p.source === 'admin' ? 'SoHum' : 'a code'
  return ends
    ? `Pro from ${from}. It ends on ${proDate(ends)}, and the banner ad comes back after that.` + grace
    : `Pro from ${from}. It has no end date.` + grace
}
// ---- Remove ads / Restore / Move: shown only when this app has the billing bridge ----
const billingText = {
  ok: 'Thank you. Ads are off.',
  slot_taken: '',
  pending: 'Your payment is still pending with Google Play. Pro turns on once Google Play confirms it: use Restore purchase later.',
  invalid: "Google Play doesn't show a valid purchase for this. Nothing was changed.",
  not_available: "Pro by purchase isn't available yet. If you were charged, nothing is lost: use Restore purchase later.",
  store_down: "Google Play couldn't be reached. Try again later. Your purchase is safe with Google Play.",
  limited: 'Too many tries. Please try again later.',
  offline: "Couldn't reach SoHum. Your purchase is safe with Google Play: use Restore purchase when you are online."
}
const billingBridgeError = {
  USER_CANCELED: 'No purchase was made.',
  PENDING: billingText.pending,
  ITEM_ALREADY_OWNED: 'You already own this. Use Restore purchase.',
  UNAVAILABLE: "Google Play isn't available on this phone right now.",
  NETWORK: "Google Play couldn't be reached. Try again later."
}
function billingSay(text) { const el = $('billingStatus'); el.textContent = text; el.hidden = !text }
function updateBillingRows() {
  const visible = !!billingHost && ENTITLEMENTS_LIVE && !billingState.notConfigured
  const owned = entitled()
  const info = billingState.info
  $('buyRow').hidden = !visible || owned || !info
  $('restoreRow').hidden = !visible || owned
  $('moveRow').hidden = !visible || !billingState.move
  $('buyRow').disabled = $('restoreRow').disabled = $('moveRow').disabled = billingState.busy
  $('buySummary').textContent = info?.price ? `One payment of ${info.price}. No subscription.` : 'The price is not available right now.'
  if (info) $('moveTitle').textContent = info.device_class === 'tablet' ? 'Move Pro to this tablet' : 'Move Pro to this phone'
}
// Takes one purchase token from the bridge to the service. `move` is true only for the tap on the Move row.
async function finishPurchase(token, move) {
  const result = await verifyStorePurchase(billingState.info, token, move)
  if (result === 'ok') { billingState.move = undefined; await refreshEntitlement(); haptic() }
  else if (result === 'slot_taken') {
    if (!move) billingState.move = { token }   // kept in memory only, for one tap on the Move row
  } else if (result === 'not_available') billingState.notConfigured = true
  return result
}
async function runBilling(kind) {
  if (!billingHost || billingState.busy || !ENTITLEMENTS_LIVE) return
  billingState.busy = true
  billingState.move = undefined
  updateBillingRows()
  billingSay('Checking…')
  try {
    if (!billingState.info && !(await billingLoad())) { billingSay(billingBridgeError.UNAVAILABLE); return }
    const reply = await billingAsk(kind === 'buy' ? 'billingBuy' : 'billingRestore')
    const found = kind === 'buy' ? [reply] : (Array.isArray(reply.purchases) ? reply.purchases : [])
    const mine = reply.ok === true ? found.find(x => x && x.product_id === billingState.info.product_id && typeof x.purchase_token === 'string' && x.purchase_token) : undefined
    if (!mine) {
      billingSay(reply.ok === true ? "No purchase was found for this Google Play account. Nothing was changed." : (billingBridgeError[reply.error] || 'Something went wrong. Nothing was changed.'))
      return
    }
    const result = await finishPurchase(mine.purchase_token, false)
    if (result === 'slot_taken') {
      const what = billingState.info.device_class === 'tablet' ? 'tablet' : 'phone'
      billingSay(`This purchase is already used on another ${what}. You can move Pro to this ${what}: the other one loses Pro the next time it checks. Nothing changes unless you tap Move.`)
    } else billingSay(billingText[result])
  } finally { billingState.busy = false; updateBillingRows() }
}
async function runMove() {
  const pending = billingState.move
  if (!billingHost || billingState.busy || !pending || !ENTITLEMENTS_LIVE) return
  billingState.move = undefined   // one tap, one request: after this a new restore is needed to try again
  billingState.busy = true
  updateBillingRows()
  billingSay('Moving…')
  try {
    const result = await finishPurchase(pending.token, true)
    billingSay(result === 'slot_taken' ? 'That place was taken again in the meantime. Nothing was moved. Use Restore purchase to try again.' : billingText[result])
  }
  finally { billingState.busy = false; updateBillingRows() }
}
async function refreshEntitlement({ force = false } = {}) {
  try {
    if (!entitlementState.loaded) await loadEntitlement()
    await checkEntitlementNow({ force })
  } catch {}
  updateProRow()
  const free = adFree()
  if (free !== lastAdFree) { lastAdFree = free; syncAd() }   // the banner returns by itself when Pro ends
}
if (ENTITLEMENTS_LIVE) {
  $('proGroup').hidden = false
  // Checked every time the app is opened (and each time it comes back to the front), at most once a minute, so a revoked
  // entitlement stops at the next open instead of waiting for the daily check.
  let lastOpenCheck = 0
  const openCheck = () => {
    const now = Date.now()
    if (now - lastOpenCheck < 60000) return refreshEntitlement()
    lastOpenCheck = now
    return refreshEntitlement({ force: true })
  }
  openCheck()
  document.addEventListener('visibilitychange', () => { if (!document.hidden) openCheck() })
  setInterval(refreshEntitlement, 60000)   // cheap: it only calls the service when the check is due
  const redeemMessages = {
    invalid: "This code can't be used.",
    limited: 'Too many tries. Please try again later.',
    offline: "Couldn't reach SoHum. Try again."
  }
  $('redeemForm').addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = $('redeemButton'), status = $('redeemStatus')
    button.disabled = true
    status.textContent = 'Checking…'
    const result = await redeemEntitlementCode($('redeemCode').value)
    button.disabled = false
    if (result === 'ok') {
      $('redeemCode').value = ''
      await refreshEntitlement()
      const ends = entitlementEnds()
      status.textContent = ends ? `Ads are off until ${proDate(ends)}.` : 'Ads are off.'
      haptic()
    } else status.textContent = redeemMessages[result]
  })
  $('proRow').addEventListener('click', () => {
    $('redeemStatus').textContent = ''; $('supportIdStatus').textContent = ''
    $('supportId').textContent = installId(); $('supportIdBox').hidden = false   // shown for the person to read or copy; never sent from here
    updateProRow()
  })
  $('supportIdCopy').addEventListener('click', async () => {
    const id = installId(), status = $('supportIdStatus')
    try { await navigator.clipboard.writeText(id); status.textContent = 'Copied.' } catch { status.textContent = 'Could not copy. Press and hold the number above to copy it.' }
  })
  if (billingHost) {
    $('buyRow').addEventListener('click', () => runBilling('buy'))
    $('restoreRow').addEventListener('click', () => runBilling('restore'))
    $('moveRow').addEventListener('click', runMove)
    billingLoad().then(updateBillingRows)   // the price, so the row can say what it costs
  }
}

function hideReview() {
  $('resultVideo').pause()
  $('resultVideo').hidden = true
  $('resultVideo').removeAttribute('src')
  $('result').hidden = true
  $('result').parentElement.classList.remove('photo-review')
  $('result').removeAttribute('src')
  $('review').hidden = true
  $('deletePhoto').hidden = true
  syncAd()
  $('result').style.transition = 'none'
  $('result').style.transform = ''
  $('result').style.opacity = ''
  $('controls').hidden = false
  $('start').hidden = !!stream
  message('')
  renderLiveStamp()
  if (preferences.teamSend === 'ask' && heldCount()) showSendBar()   // back on the camera: the question returns if entries are still held
}

// Leaving the photo view: back to the live camera.
function closePhotoView() {
  const newest = photoHistory[photoHistory.length - 1]
  if (newest && lastPhoto !== newest) { setCurrentPhoto(newest); showThumbnail(newest) }   // after browsing older photos
  hideReview()
  if (!stream) startLiveCamera()
}

// ---- Delete the photo being viewed ----
$('deletePhoto').addEventListener('click', () => {
  const fromDevice = hostSaves && typeof android.deletePhoto === 'function'
  $('deleteText').textContent = !hostSaves
    ? 'It is only kept in this browser session, so it will be gone for good.'
    : fromDevice ? 'It will also be removed from Pictures/GeoZipTag in your Gallery.'
      : 'It will be removed from the app. This version cannot remove it from your Gallery, so delete it there too.'
  $('deleteConfirm').showModal()
})
$('cancelDelete').addEventListener('click', () => $('deleteConfirm').close())
// Removes a photo from the app and, where the app can, from the Gallery. Returns whether the Gallery copy went too.
async function deleteEntry(entry) {
  const fromDevice = hostSaves && entry.saved && typeof android.deletePhoto === 'function'
  if (fromDevice) {
    try { await entry.saving } catch {}   // let the automatic save finish first, so no file is left behind
    android.deletePhoto(entry.name)
  }
  removePhoto(entry)
  return fromDevice
}
$('confirmDelete').addEventListener('click', async () => {
  $('deleteConfirm').close()
  const entry = lastPhoto
  if (!entry) return
  const fromDevice = await deleteEntry(entry)
  closePhotoView()
  message(hostSaves && entry.saved && !fromDevice ? 'Removed from the app. It is still in your Gallery.' : 'Photo deleted',
    hostSaves && entry.saved && !fromDevice ? 5000 : 2000)
})
// The app reports back when the file could not be removed from the Gallery.
window.onPhotoDeleted = (name, ok) => {
  if (!ok) message('Could not remove the photo from your Gallery. Delete it there.', 6000)
}

// ---- Swipe down on the photo to go back to the camera ----
{
  const area = $('result').parentElement, photo = $('result')
  let drag
  const settle = (animated) => {
    photo.style.transition = animated ? 'transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s' : 'none'
    photo.style.transform = ''
    photo.style.opacity = ''
  }
  area.addEventListener('pointerdown', (event) => {
    if (!area.classList.contains('photo-review') || earlyPreview || event.target.closest('button')) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), dy: 0, active: false }
    photo.style.transition = 'none'
  })
  area.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (!drag.active) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (dy <= 0 || Math.abs(dx) > dy) { drag = undefined; return }   // up or sideways: not a swipe down
      drag.active = true
      try { area.setPointerCapture(event.pointerId) } catch {}
    }
    drag.dy = dy
    photo.style.transform = `translateY(${dy}px) scale(${Math.max(0.8, 1 - dy / 1600)})`
    photo.style.opacity = String(Math.max(0.25, 1 - dy / 450))
  })
  const release = (event) => {
    if (!drag || drag.id !== event.pointerId) return
    const { dy, time, active } = drag
    drag = undefined
    if (!active) return
    const fast = dy / Math.max(1, performance.now() - time) > 0.6   // pixels per millisecond
    if (event.type !== 'pointercancel' && (dy > 110 || (dy > 40 && fast))) {
      photo.style.transition = 'transform .16s ease-in, opacity .16s'
      photo.style.transform = `translateY(${Math.round(window.innerHeight * 0.4)}px) scale(.8)`
      photo.style.opacity = '0'
      setTimeout(() => { closePhotoView(); settle(false) }, 150)
    } else settle(true)
  }
  photo.addEventListener('dragstart', (event) => event.preventDefault())   // the browser would otherwise start dragging the image
  area.addEventListener('pointerup', release)
  area.addEventListener('pointercancel', release)
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('review').hidden && !document.querySelector('dialog[open]')) closePhotoView()
})
// Desktop: Space takes the photo (or starts / stops the video) when nothing else has the keyboard.
document.addEventListener('keydown', (event) => {
  if (event.key !== ' ' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.target.closest?.('input, textarea, select, button, a, [contenteditable], dialog') || document.querySelector('dialog[open]')) return
  const shutter = $('shutter')
  if (!$('review').hidden || shutter.hidden || shutter.disabled) return
  event.preventDefault()
  shutter.click()
})
// ---- Swipe sideways in the photo view to browse the last photos (left: the next, newer one; right: the older one) ----
{
  const area = $('result').parentElement
  let start
  area.addEventListener('pointerdown', event => {
    if (!area.classList.contains('photo-review') || earlyPreview || event.target.closest('button')) return
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() }
  })
  area.addEventListener('pointerup', event => {
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y, quick = performance.now() - start.time < 800
    start = undefined
    if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy) || busy) return
    const index = photoHistory.indexOf(lastPhoto)
    const target = photoHistory[index + (dx < 0 ? 1 : -1)]
    if (index < 0 || !target?.url) return   // already at the newest / oldest photo
    setCurrentPhoto(target)
    showReview()
    haptic()
  })
  area.addEventListener('pointercancel', () => { start = undefined })
}

function cancelCountdown() {
  clearInterval(countdownTimer)
  countdownTimer = undefined
  $('cameraCountdown').hidden = true
  $('shutter').setAttribute('aria-label', captureMode === 'video' ? 'Record video' : 'Take photo')
  $('shutter').classList.remove('counting')
}

$('timerToggle').addEventListener('click', () => {
  cancelCountdown()
  timerSeconds = ({ 0: 3, 3: 10, 10: 0 })[timerSeconds]
  const label = timerSeconds ? `Timer ${timerSeconds}s` : 'Timer off'
  $('timerLabel').textContent = timerSeconds ? `${timerSeconds}s` : 'Off'
  $('timerToggle').setAttribute('aria-label', label)
  $('timerToggle').setAttribute('aria-pressed', String(timerSeconds > 0))
})

function takeLivePhoto(snapshot) {
  if (preferences.template === 'weekoff' && weekoffSource() === 'passport') { takePassportPhoto(); return }
  if (!timerSeconds) {
    capture(video, false, snapshot)
    return
  }
  const deadline = Date.now() + timerSeconds * 1000
  const countdown = $('cameraCountdown')
  countdown.textContent = timerSeconds
  countdown.hidden = false
  $('shutter').setAttribute('aria-label', 'Cancel timer')
  $('shutter').classList.add('counting')
  countdownTimer = setInterval(() => {
    const remaining = Math.ceil((deadline - Date.now()) / 1000)
    if (remaining > 0) {
      if (countdown.textContent !== String(remaining)) countdown.textContent = remaining
      return
    }
    cancelCountdown()
    if (!video.hidden) capture(video, false, snapshot && !snapshot.manual ? currentFix() || freshFix(snapshot) : snapshot)
  }, 100)
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelCountdown()
})

async function capture(source, picked, snapshot, { date = new Date(), imageFile = picked, phoneMode, withAttendance } = {}) {
  if (busy || (demoOn && !demoCapturing)) return   // during the tour only the tour takes photos
  busy = true
  if (snapshot && !snapshot.name && placeLabel) snapshot = { ...snapshot, name: placeLabel }
  $('shutter').disabled = true
  $('fallback').disabled = true
  $('startCamera').disabled = true
  $('switchCamera').disabled = true
  const live = source === video
  if (live) fireFlash()
  if (!live) message('Stamping photo…')
  let canvas, picture, phoneShot
  const t0 = performance.now(), mark = (label) => { lastTimings.push([label, Math.round(performance.now() - t0)]); showTimings() }
  lastTimings = []
  nativeShotAt = undefined
  const place = placeFor(snapshot)   // runs while the camera takes the photo
  try {
    if (live && stream?.native) {
      const screenLit = await lightScreenIfNeeded()
      try { source = await takeNativePhoto() } finally { if (screenLit) endScreenFlash() }   // full-quality photo from the phone's camera
      if (source.native) phoneShot = source   // the Android app will put the stamp on it
      imageFile = !phoneShot
      if (nativeShotAt) lastTimings.push(['shot', Math.round(nativeShotAt - t0)])
      mark('loaded')
    }
    const sourceWidth = phoneShot ? phoneShot.width : imageFile ? source.naturalWidth : source.videoWidth
    const sourceHeight = phoneShot ? phoneShot.height : imageFile ? source.naturalHeight : source.videoHeight
    if (!sourceWidth || !sourceHeight) throw new Error('No image frame')
    // Camera photos are cut to the chosen photo shape (the centre, as the live view shows it).
    const crop = live ? cropToShape(sourceWidth, sourceHeight) : { x: 0, y: 0, width: sourceWidth, height: sourceHeight }
    // Standard quality: at most 2560 pixels on the long side (about 1 MB), for quick sharing.
    let fit = preferences.quality === 'standard' ? Math.min(1, 2560 / Math.max(crop.width, crop.height)) : 1
    fit = Math.min(fit, speedFit(crop.width * crop.height, phoneShot ? 'phone' : 'page'))   // a slow phone gets a smaller picture, so stamping stays quick
    // Laptop webcams give 1280 x 720 or less. The card is drawn in the picture's own pixels, so on a big screen it looks soft;
    // a small webcam picture is enlarged (at most twice) to about 1920 pixels first, so the card text and map are drawn sharp.
    if (live && !phoneShot && window.matchMedia('(min-width: 1000px) and (hover: hover) and (pointer: fine)').matches) {
      const longSide = Math.max(crop.width, crop.height)
      // Aim for about the number of pixels the picture takes on this screen (a retina laptop shows it about 2800 wide), no more than
      // 2.25 times the webcam picture, and within the Standard-quality limit when that is chosen.
      const limit = preferences.quality === 'standard' ? 2560 : 2880
      const target = Math.min(limit, Math.max(1920, Math.round(window.innerWidth * (window.devicePixelRatio || 1))))
      if (longSide < target) fit = Math.max(fit, Math.min(2.25, target / longSide))
    }
    canvas = document.createElement('canvas')
    canvas.width = Math.round(crop.width * fit)
    canvas.height = Math.round(crop.height * fit)
    const context = canvas.getContext('2d', { alpha: !!phoneShot })   // with the phone stamping, this canvas only carries the stamp
    if (!context) throw new Error('out of memory')
    // Mirror (Camera settings): front-camera photos saved as seen in the preview.
    const mirrored = live && facing === 'user' && preferences.mirrorFront
    if (mirrored) context.setTransform(-1, 0, 0, 1, canvas.width, 0)
    context.imageSmoothingQuality = 'high'
    if (!phoneShot) context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height)
    if (mirrored) context.setTransform(1, 0, 0, 1, 0, 0)
    mark('draw')
    const original = preferences.keepOriginal ? await exportJpeg(canvas) : undefined
    const { address, map } = await place
    mark('place')
    await stampFonts
    mark('fonts')
    const attendance = live || phoneMode || withAttendance ? currentAttendance() : undefined
    const edges = drawStamp(canvas, { snapshot, date, picked, address, map, attendance })
    const stamped = noGps() ? undefined : snapshot   // a Week Off stamp shows no place, so sharing must not send one either
    mark('stamp')
    let jpeg
    if (phoneShot) {
      const started = performance.now()
      try {
        ;({ jpeg, picture } = await stampOnPhone(phoneShot, canvas, edges.band, crop, mirrored, mark))
        learnSpeed('phone', performance.now() - started, canvas.width * canvas.height / 1e6)
      } catch (error) {
        // The phone could not do it: this page puts the photo under the stamp and makes the JPEG, as before.
        mark('fallback')
        const image = await loadNativePhoto(phoneShot.id)
        context.globalCompositeOperation = 'destination-over'
        if (mirrored) context.setTransform(-1, 0, 0, 1, canvas.width, 0)
        context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height)
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.globalCompositeOperation = 'source-over'
        if (live && preferences.reviewAfter) showEarlyPreview(canvas)
        jpeg = await exportTimed(canvas)
      }
    } else {
      if (live && preferences.reviewAfter) showEarlyPreview(canvas)
      jpeg = await exportTimed(canvas)
    }
    if (!jpeg) throw new Error('Export unavailable')
    mark('encode')
    const name = `GeoZipTag-${date.toISOString().replace(/[:.]/g, '-')}.jpg`
    const shareFile = new File([jpeg], name, { type: 'image/jpeg' })
    fromPicker = picked
    lastPhoneMode = phoneMode
    const entry = {
      jpeg, date, snapshot: stamped, address, note: stampNote, name, shareFile, saved: false, style: attendance ? 'attendance' : preferences.template,
      url: URL.createObjectURL(jpeg), originalUrl: original ? URL.createObjectURL(original) : undefined
    }
    rememberPhoto(entry)
    const logged = attendance ? recordAttendance(attendance, { date, snapshot, address, file: name, photo: proofCopy(picture || canvas) }) : undefined
    // The photo is ready: the thumbnail updates at once and the viewfinder stays on screen.
    updateThumbnail(picture || canvas, entry)
    mark('thumbnail')
    if (hostSaves && !demoOn) {
      entry.saved = true
      entry.saving = saveAutomatically(name, jpeg, original).finally(() => mark('saved'))
      photoStore.put(entry)   // remembers that the app saved it (Delete then removes it from the gallery too)
    }
    if (live && preferences.shareAfter) sharePhoto(entry, true)
    // The finished photo stays on screen until the user swipes down (or taps Camera) for the next one.
    earlyPreview = false
    if (preferences.reviewAfter) showReview()
    if (logged) showUndo(attendance, entry, logged)
    if (!live && !stream) startLiveCamera()
    const complete = !snapshot || (address && map)
    if (complete) message(hostSaves ? '' : 'Photo ready · tap the thumbnail to save or share', hostSaves ? 0 : 3500)
    else message(map ? 'Satellite map added · address unavailable' : address ? 'Address added · satellite map unavailable' :
      'Timestamp and coordinates added · map and address unavailable', 6000)
  } catch (error) {
    endEarlyPreview()
    message(`Could not create the photo (${error?.message || 'unknown error'}). Take another photo or try the phone camera.`)
  } finally {
    // Full-resolution canvases hold about 50 MB each; free this one now (the browser caps the total).
    if (canvas) canvas.width = canvas.height = 0
    picture?.close?.()
    busy = false
    $('shutter').disabled = false
    $('fallback').disabled = false
    $('switchCamera').disabled = false
    resetStart()
  }
}

// The Android app puts the stamp on the camera photo and makes the JPEG: the page sends only the stamp, as the pixels of a
// strip (base64 RGBA), and the finished photo comes back from stamped-photo/ID.jpg. Some web views need 10 s or more to make a
// 12 MP JPEG; this takes about a second.
function bytesToBase64(bytes) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1))
    reader.onerror = () => reject(new Error('encode'))
    reader.readAsDataURL(new Blob([bytes]))
  })
}
async function stampOnPhone(shot, canvas, band, crop, mirrored, mark) {
  const top = Math.max(0, Math.floor(band.top)), bottom = Math.min(canvas.height, Math.ceil(band.bottom))
  if (bottom <= top) throw new Error('no stamp')
  const overlay = await bytesToBase64(canvas.getContext('2d').getImageData(0, top, canvas.width, bottom - top).data)
  if (overlay.length > 24e6) throw new Error('stamp too large')
  mark('overlay')
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stampedWaiters.delete(shot.id); reject(new Error('timeout')) }, 20000)
    stampedWaiters.set(shot.id, ok => { clearTimeout(timer); stampedWaiters.delete(shot.id); ok ? resolve() : reject(new Error('stamping failed')) })
  })
  android.composePhoto(shot.id, JSON.stringify({
    cx: crop.x, cy: crop.y, cw: crop.width, ch: crop.height, outW: canvas.width, outH: canvas.height,
    bandY: top, bandW: canvas.width, bandH: bottom - top, mirror: !!mirrored, quality: preferences.quality === 'standard' ? 85 : 94
  }), overlay)
  await done
  mark('composed')
  const response = await fetch(`stamped-photo/${shot.id}.jpg`)
  if (!response.ok) throw new Error('stamped photo unavailable')
  const jpeg = await response.blob()
  return { jpeg, picture: await createImageBitmap(jpeg).catch(() => undefined) }
}

function readPhotoData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function exportToAndroid(action, filename, jpeg) {
  const data = await readPhotoData(jpeg)
  android.exportPhoto(action, filename, data.slice(data.indexOf(',') + 1))
}

if (android) {
  for (const id of ['save', 'saveOriginal']) {
    $(id).addEventListener('click', async (event) => {
      event.preventDefault()
      const { href, download } = event.currentTarget
      try {
        const response = await fetch(href)
        await exportToAndroid('save', download, await response.blob())
      } catch {
        message('Could not prepare the photo for saving.')
      }
    })
  }
  // Called by the native back handler: close a sheet, or leave the photo view; false means "ask to exit".
  window.closeGeoStampDialog = () => {
    const dialog = document.querySelector('dialog[open]')
    if (dialog) {
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
      return true
    }
    if (!$('review').hidden) {
      closePhotoView()
      return true
    }
    return false
  }
}

// ---- Attendance: employee IDs, Log in / Log out on the stamp, and a register exported as CSV ----
const employeeKey = 'geoziptagEmployees', registerKey = 'geoziptagAttendance'
function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
let employees = loadJson(employeeKey, { me: '', list: [] })   // nothing built in: every phone starts with its own, empty list
if (!Array.isArray(employees.list)) employees.list = []
let register = loadJson(registerKey, [])
if (!Array.isArray(register)) register = []
let selectedEmployeeId = employees.me || ''   // each launch starts with your own ID
let logOverride                                 // 'in' or 'out' chosen in the picker for the next photo
// Group photo: several people in one photo, in the order they were ticked (at most GROUP_MAX). Off at every launch.
const GROUP_MAX = 20
// The Group stamp style is the group photo: the people ticked in the Employee picker, in the order they were ticked.
let groupIds = []
const groupOn = () => preferences.template === 'group'
const groupPeople = () => groupOn() ? groupIds.map(id => allEmployees().find(entry => entry.id === id)).filter(Boolean) : []

function employeeById(id) {
  return employees.list.find(entry => entry.id === id) || (id ? { id, name: '' } : undefined)
}
function allEmployees() {
  const list = [...employees.list]
  if (employees.me && !list.some(entry => entry.id === employees.me)) list.unshift({ id: employees.me, name: '' })
  return list
}
function saveEmployees() {
  try { localStorage.setItem(employeeKey, JSON.stringify(employees)) } catch {}
  updateEmployeeSummary()
}
// The next action for an ID: Log in unless their last entry today was a Log in.
function suggestedLog(id) {
  const now = new Date(), last = [...register].reverse().find(row => row.id === id)
  const person = allEmployees().find(entry => entry.id === id)
  // With a shift (which can run past midnight): Log out if the last entry is a Log in from within the last 20 hours.
  if (person && effective(person, now).shift) return last && last.action === 'in' && now - new Date(last.time) < 20 * 3600e3 ? 'out' : 'in'
  return last && new Date(last.time).toDateString() === now.toDateString() && last.action === 'in' ? 'out' : 'in'
}
const logWord = (action) => action === 'weekoff' ? 'Week off' : action === 'out' ? 'Log out' : 'Log in'
// The section line shown on a group card: "Office Staff › Accounts" when everyone shares it, else nothing.
function groupSectionLabel(people) {
  const first = people[0], section = sectionOf(first)
  if (!section || people.some(person => sectionOf(person) !== section)) return ''
  const sub = subOf(first), sameSub = sub && people.every(person => subOf(person) === sub)
  return sameSub ? `${sectionName(section)} › ${subName(section, sub)}` : sectionName(section)
}
function currentAttendance() {
  const group = usesEmployee() ? groupPeople() : []
  if (group.length >= 1) {
    const now = appNow()
    const people = group.map(person => {
      const action = logOverride || suggestedLog(person.id)
      return { id: person.id, name: person.name || '', action, status: attendanceStatus(person, action, now) }
    })
    const same = people.every(person => person.action === people[0].action)
    return { id: people[0].id, name: people[0].name, action: same ? people[0].action : 'mixed', group: people, groupLabel: groupSectionLabel(group) }
  }
  if (groupOn() || !usesEmployee() || !selectedEmployeeId) return undefined   // Group style with nobody ticked: no entry
  const person = allEmployees().find(entry => entry.id === selectedEmployeeId) || employeeById(selectedEmployeeId)
  if (preferences.template === 'weekoff') return { id: person.id, name: person.name || '', action: 'weekoff', source: weekoffSource(person.id), status: { kind: 'weekoff', label: 'WEEK OFF', minutes: 0 } }
  const action = logOverride || suggestedLog(person.id)
  return { id: person.id, name: person.name || '', action, status: attendanceStatus(person, action, appNow()) }
}
// One photo with several people: one register row per person (each with their own Log in / Log out and status), all sharing the photo.
function recordAttendance(attendance, details) {
  if (!attendance.group) return recordOne(attendance, details)
  const size = attendance.group.length
  const copies = attendance.group.map((person, index) => index === 0 ? details.photo : details.photo && proofCopy(details.photo))
  const all = attendance.group.map((person, index) => recordOne(person, { ...details, photo: copies[index], groupSize: size }))
  return { row: all[0].row, queued: all[0].queued, all }
}
function recordOne(attendance, { date, snapshot, address, file, photo, groupSize }) {
  const zoned = timeAt(snapshot)
  const row = {
    id: attendance.id, name: attendance.name, action: attendance.action, time: date.toISOString(),
    date: zoned.csvDate.format(date), clock: zoned.csvTime.format(date),
    place: snapshot ? placeHeading(snapshot, address) : '', address: address ? fullAddress(address) : '',
    lat: snapshot?.lat, lon: snapshot?.lon, file,
    shift: (() => { const person = allEmployees().find(entry => entry.id === attendance.id), shift = person && effective(person, date).shift; return shift ? `${shift.start}-${shift.end}` : '' })(),
    status: attendance.status?.label || '', source: attendance.source,
    section: allEmployees().find(entry => entry.id === attendance.id)?.section || '',
    sub: allEmployees().find(entry => entry.id === attendance.id)?.sub || '',
    group: groupSize > 1 ? groupSize : undefined   // people in the same photo (kept on this phone)
  }
  register.push(row)
  const queued = queueForTeam((({ group, section, sub, ...rest }) => ({ ...rest, section_name: sectionName(section) || undefined, sub_name: (section && subName(section, sub)) || undefined }))(row), photo)
  if (register.length > 5000) register = register.slice(-5000)
  try { localStorage.setItem(registerKey, JSON.stringify(register)) } catch {}
  logOverride = undefined   // the next photo for this ID suggests the opposite action
  updateEmployeeSummary()
  setTimeout(renderLiveStamp)
  return { row, queued }
}
// The undo message is a popover, so it shows above the full-screen pages (a plain fixed element would sit behind them).
function toastShow(toast) {
  // A modal page makes everything outside it unclickable, so the message moves into the page that is open.
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body
  if (toast.parentElement !== host) { try { if (toast.matches(':popover-open')) toast.hidePopover() } catch {} host.append(toast) }
  toast.hidden = false
  toast.classList.toggle('over-hub', !!document.querySelector('dialog.hub[open]'))
  try { if (!toast.matches(':popover-open')) toast.showPopover() } catch {}
}
function toastHide(toast) {
  toast.hidden = true
  try { if (toast.matches(':popover-open')) toast.hidePopover() } catch {}
}
// After an attendance photo: "Logged in 10:14 · Undo" for a few seconds. Undo removes that entry and its photo.
let undoTimer
function showUndo(attendance, entry, logged) {
  const { row } = logged, parts = logged.all || [logged]
  const toast = $('undoToast')
  clearTimeout(undoTimer)
  const word = attendance.action === 'weekoff' ? 'Week off' : attendance.action === 'out' ? 'Logged out' : attendance.action === 'mixed' ? 'Logged' : 'Logged in'
  $('undoText').textContent = attendance.group ? `${word} · ${attendance.group.length} people · ${row.clock.slice(0, 5)}` : `${word} · ${row.clock.slice(0, 5)} · ${attendance.id}`
  toastShow(toast)
  $('undoButton').onclick = async () => {
    toastHide(toast)
    clearTimeout(undoTimer)
    let sent = true
    for (const part of parts) {
      const at = register.indexOf(part.row)
      if (at >= 0) register.splice(at, 1)
      if (part.queued) {
        const index = teamQueue.indexOf(part.queued)
        if (index >= 0) { teamQueue.splice(index, 1); saveQueue(); photoStore.removeUpload(part.queued.ref); updateTeamSummary(); sent = false }
      } else sent = false
    }
    try { localStorage.setItem(registerKey, JSON.stringify(register)) } catch {}
    if (photoHistory.includes(entry)) {
      await deleteEntry(entry)
      if (!$('review').hidden) closePhotoView()
    }
    updateEmployeeSummary(); showLogChoice(); renderLiveStamp()
    message(sent ? 'Removed here. It was already sent to your team’s register.' : `${attendance.group ? 'Group photo' : logWord(attendance.action)} undone`, sent ? 5000 : 2500)
  }
  undoTimer = setTimeout(() => toastHide(toast), 3000)   // long enough to undo a wrong photo, short enough not to cover the stamp
}
function updateEmployeeSummary() {
  const count = allEmployees().length
  $('employeeSummary').textContent = count ? `${count} ID${count === 1 ? '' : 's'}${employees.me ? ` · mine: ${employees.me}` : ''}` : "Add your ID and your team's"
  $('registerCount').textContent = register.length ? `${register.length} entr${register.length === 1 ? 'y' : 'ies'}` : 'Log in / log out records'
  $('employeeButton').classList.toggle('chosen', !!selectedEmployeeId)
  $('employeeButton').setAttribute('aria-label', selectedEmployeeId ? `Employee ${selectedEmployeeId}` : 'Employee: none')
}
updateEmployeeSummary()

// The picker: a plain list of people (ID, name, status). Tap one to pick them; the Group photo switch makes it a list to tick.
const wheelItem = 44   // (the time wheels in the shift editor still use it)
let wheelEntries = []
let wheelFilter = ''
// The picker can be narrowed to one section (and one sub-section): 'all', a section id or 'none' (Unassigned).
const wheelSecKey = 'geoziptagWheelSection'
let { s: wheelSec = 'all', u: wheelSub = '' } = loadJson(wheelSecKey, {}) || {}
const saveWheelSec = () => { try { localStorage.setItem(wheelSecKey, JSON.stringify({ s: wheelSec, u: wheelSub })) } catch {} }
const inWheelSection = (entry) => {
  if (!entry) return false
  if (wheelSec === 'all') return true
  const section = sectionOf(entry)
  if (wheelSec === 'none') return !section
  if (section !== wheelSec) return false
  if (!wheelSub) return true
  return wheelSub === 'none' ? !subOf(entry) : subOf(entry) === wheelSub
}
function wheelList() {
  const all = allEmployees(), query = wheelFilter.trim().toLowerCase()
  const entries = []
  const groups = new Map()
  for (const entry of all) {
    const key = splitId(entry.id).prefix
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(entry)
  }
  for (const [prefix, list] of groups) {
    for (const entry of list) {
      if (entry.active === false && entry.id !== selectedEmployeeId) continue
      if (!inWheelSection(entry)) continue   // only the chosen section and sub-section
      if (!query || entry.id.toLowerCase().includes(query) || (entry.name || '').toLowerCase().includes(query)) entries.push({ kind: 'emp', ...entry })
    }
    const next = nextId(prefix, new Set(all.map(entry => entry.id)))
    if (!query && next && (wheelSec === 'all' || list.some(inWheelSection))) entries.push({ kind: 'add', id: '', name: '', prefix, next })   // "+" below the last ID of each series
  }
  if (!query && wheelSec !== 'all' && !entries.some(entry => entry.kind === 'emp')) {   // nobody here: say so, and offer to add someone (continuing the latest ID series)
    const lastId = [...all].reverse().find(entry => splitId(entry.id).digits)?.id
    const prefix = lastId ? splitId(lastId).prefix : ''
    return [{ kind: 'add', id: '', name: '', prefix, next: lastId ? nextId(prefix, new Set(all.map(entry => entry.id))) : '', label: 'Add employee' }]
  }
  return entries
}
function renderWheelSections() {
  if (wheelSec !== 'all' && wheelSec !== 'none' && !sections.some(item => item.id === wheelSec)) { wheelSec = 'all'; wheelSub = '' }
  if (wheelSub && wheelSub !== 'none' && !subsOf(wheelSec).some(item => item.id === wheelSub)) wheelSub = ''
  const host = $('wheelSections')
  host.hidden = !sections.length
  if (host.hidden) return
  const chipFor = (label, on, pick, extra = '') => {
    const button = document.createElement('button')
    button.type = 'button'; button.className = `sec-chip${extra}${on ? ' on' : ''}`; button.textContent = label; button.setAttribute('aria-pressed', String(on))
    button.addEventListener('click', pick)
    return button
  }
  const line = (items, extra = '') => { const row = document.createElement('div'); row.className = `sec-scroll${extra}`; row.append(...items); return row }
  const choose = (section, sub = '') => {
    wheelSec = section; wheelSub = sub; saveWheelSec(); prepareEmployeePicker(true)
    if (!groupOn() && selectedEmployeeId && !inWheelSection(allEmployees().find(entry => entry.id === selectedEmployeeId))) {   // the current person is outside: the first one here takes over, or nobody if the section is empty
      const first = wheelEntries.find(entry => entry.kind === 'emp')
      selectedEmployeeId = first ? first.id : ''; logOverride = undefined
      prepareEmployeePicker(true); updateEmployeeSummary(); showLogChoice(); renderLiveStamp()
    }
  }
  const rows = [line([
    chipFor('All', wheelSec === 'all', () => choose('all')),
    ...sections.map(item => chipFor(item.name, wheelSec === item.id, () => choose(item.id))),
    chipFor('Unassigned', wheelSec === 'none', () => choose('none'))
  ])]
  if (wheelSec !== 'all' && wheelSec !== 'none' && subsOf(wheelSec).length) {
    rows.push(line([
      chipFor(`All ${sectionName(wheelSec)}`, !wheelSub, () => choose(wheelSec), ' sub'),
      ...subsOf(wheelSec).map(item => chipFor(item.name, wheelSub === item.id, () => choose(wheelSec, item.id), ' sub')),
      chipFor('No sub-section', wheelSub === 'none', () => choose(wheelSec, 'none'), ' sub')
    ], ' sub'))
  }
  host.replaceChildren(...rows)
}
// The two lists share the sheet: one to tick people for a group photo, one to pick a single person.
function renderPickerLists(center) {
  const group = groupOn(), week = preferences.template === 'weekoff'
  $('groupRow').hidden = week   // a group Week Off is not offered
  $('groupToggle').checked = group
  $('groupPanel').hidden = !group
  $('singlePanel').hidden = group
  $('wheelEditButton').disabled = group || !allEmployees().some(entry => entry.id === selectedEmployeeId)
  if (group) renderGroupPanel(); else renderSinglePanel(center)
}
function renderGroupPanel() {
  groupIds = groupIds.filter(id => allEmployees().some(entry => entry.id === id))   // someone deleted meanwhile
  const shown = wheelList().filter(entry => entry.kind === 'emp')
  const rows = shown.map(entry => {
    const place = groupIds.indexOf(entry.id)
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'group-item'; button.setAttribute('aria-pressed', String(place >= 0))
    const number = el('span', 'num', place >= 0 ? String(place + 1) : '')
    button.append(number, el('span', 'gid', entry.id), el('span', 'gname', entry.name || ''))
    button.addEventListener('click', () => toggleGroupPerson(entry.id))
    return button
  })
  $('groupList').replaceChildren(...(rows.length ? rows : [el('p', 'group-empty', 'Nobody here yet.')]))
  $('groupCount').textContent = `${groupIds.length} selected (most ${GROUP_MAX})`
  $('groupAll').hidden = !shown.length
  $('groupClear').hidden = !groupIds.length
}
// What a person's next photo would be: their own Log in or Log out (the choice made below applies to the picked person only).
const nextActionOf = (id) => preferences.template === 'weekoff' ? 'weekoff' : id === selectedEmployeeId && logOverride ? logOverride : suggestedLog(id)
function renderSinglePanel(center) {
  const addNext = (entry) => openEmpEdit(undefined, { prefill: entry.next, section: wheelSec !== 'all' && wheelSec !== 'none' ? wheelSec : '', sub: wheelSub && wheelSub !== 'none' ? wheelSub : '' })   // the editor opens with the next ID; the check mark adds it
  const rows = wheelEntries.map(entry => {
    const button = document.createElement('button')
    button.type = 'button'
    if (entry.kind === 'add') {
      button.className = 'single-item add'
      button.append(el('span', 'sid', entry.label ? `+ ${entry.label}` : `+ Add ${entry.next}`))
      button.addEventListener('click', () => addNext(entry))
      return button
    }
    button.className = 'single-item'; button.dataset.id = entry.id
    button.setAttribute('role', 'option'); button.setAttribute('aria-selected', String(entry.id === selectedEmployeeId))
    button.append(el('span', 'sid', entry.id), el('span', 'sname', entry.name || ''), el('span', 'sstat', ''))
    button.addEventListener('click', () => { if (selectedEmployeeId === entry.id) return; selectedEmployeeId = entry.id; logOverride = undefined; singleChanged() })
    return button
  })
  $('singleList').replaceChildren(...(rows.length ? rows : [el('p', 'group-empty', 'Nobody here yet.')]))
  renderStatusColumn()
  if (center) {
    const picked = $('singleList').querySelector('[aria-selected=true]'), list = $('singleList')
    if (picked) list.scrollTop = Math.max(0, picked.offsetTop - list.offsetTop - (list.clientHeight - picked.offsetHeight) / 2)
  }
}
function renderStatusColumn() {
  for (const row of $('singleList').querySelectorAll('.single-item[data-id]')) {
    const action = nextActionOf(row.dataset.id), status = row.querySelector('.sstat')
    status.textContent = logWord(action)
    status.className = `sstat ${action}`
    row.setAttribute('aria-selected', String(row.dataset.id === selectedEmployeeId))
  }
}
// A different person was picked (or the choice changed): the card follows, the list only repaints its marks.
function singleChanged(rebuild) {
  if (rebuild) renderPickerLists(true)
  else renderStatusColumn()
  $('wheelEditButton').disabled = !allEmployees().some(entry => entry.id === selectedEmployeeId)
  showLogChoice(); updateEmployeeSummary(); renderLiveStamp(); haptic()
}
function groupChanged() {
  renderGroupPanel(); showLogChoice(); updateEmployeeSummary(); renderLiveStamp()
}
function toggleGroupPerson(id) {
  const at = groupIds.indexOf(id)
  if (at >= 0) groupIds.splice(at, 1)
  else if (groupIds.length >= GROUP_MAX) { message(`A group photo holds up to ${GROUP_MAX} people`, 2500); return }
  else groupIds.push(id)
  haptic(); groupChanged()
}
$('groupClear').addEventListener('click', () => { groupIds = []; haptic(); groupChanged() })
$('groupAll').addEventListener('click', () => {
  for (const entry of wheelList().filter(entry => entry.kind === 'emp')) if (!groupIds.includes(entry.id) && groupIds.length < GROUP_MAX) groupIds.push(entry.id)
  groupChanged()
})
$('groupLog').addEventListener('click', event => {
  const button = event.target.closest('[data-glog]')
  if (!button) return
  logOverride = button.dataset.glog || undefined
  if (groupOn()) groupChanged(); else singleChanged()
})
$('groupToggle').addEventListener('change', () => {
  const radio = document.querySelector(`input[name="template"][value="${$('groupToggle').checked ? 'group' : 'attendance'}"]`)
  radio.checked = true
  radio.dispatchEvent(new Event('change'))
})
function prepareEmployeePicker(keepPlace = false) {
  // Picking an employee is attendance: switch the stamp to the Attendance style.
  if (!usesEmployee()) {
    const radio = document.querySelector('input[name="template"][value="attendance"]')
    radio.checked = true
    radio.dispatchEvent(new Event('change'))
  }
  if (!keepPlace) { wheelFilter = ''; $('wheelSearch').value = ''; $('wheelSearchRow').hidden = true }
  if (!keepPlace && selectedEmployeeId && wheelSec !== 'all' && !inWheelSection(allEmployees().find(entry => entry.id === selectedEmployeeId))) { wheelSec = 'all'; wheelSub = ''; saveWheelSec() }   // opening on someone outside the remembered filter shows everyone
  renderWheelSections()
  wheelEntries = wheelList()
  if (!groupOn() && !selectedEmployeeId) {   // there is no "No ID" row any more: opening on nobody selects the first person
    const first = wheelEntries.find(entry => entry.kind === 'emp')
    if (first) { selectedEmployeeId = first.id; logOverride = undefined; setTimeout(() => { updateEmployeeSummary(); showLogChoice(); renderLiveStamp() }) }
  }
  renderPickerLists(!keepPlace)
  showLogChoice()
}
$('wheelEditButton').addEventListener('click', () => {
  const person = !groupOn() && allEmployees().find(item => item.id === selectedEmployeeId)
  if (person) openEmpEdit(person)
})
$('wheelClose').addEventListener('click', () => $('employeePicker').close())
// A tap anywhere outside the sheet closes it.
$('employeePicker').addEventListener('click', (event) => {
  if (event.target !== $('employeePicker')) return   // only a tap on the dimmed area itself
  const box = $('employeePicker').getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) $('employeePicker').close()
})
// The magnifier in the picker's header: filter the wheels by ID or name.
$('wheelSearchToggle').addEventListener('click', () => {
  const row = $('wheelSearchRow')
  row.hidden = !row.hidden
  if (row.hidden) { wheelFilter = ''; $('wheelSearch').value = ''; prepareEmployeePicker(true) } else $('wheelSearch').focus()
})
$('wheelSearch').addEventListener('input', () => {
  wheelFilter = $('wheelSearch').value
  prepareEmployeePicker(true)
  const first = wheelEntries.find(entry => entry.kind === 'emp')
  if (!groupOn() && wheelFilter.trim() && first) {   // the first match is picked
    selectedEmployeeId = first.id; logOverride = undefined
    singleChanged(true)
  }
})
function showLogChoice() {
  const attendance = currentAttendance()
  const weekoff = preferences.template === 'weekoff'
  $('groupLog').hidden = weekoff || !attendance
  $('groupLog').querySelectorAll('[data-glog]').forEach(button => button.setAttribute('aria-pressed', String((logOverride || '') === button.dataset.glog)))
  const last = attendance && !attendance.group && [...register].reverse().find(row => row.id === attendance.id)
  if (attendance?.group) {
    const ins = attendance.group.filter(person => person.action === 'in').length, outs = attendance.group.filter(person => person.action === 'out').length
    $('logHint').textContent = [ins && `Log in for ${ins}`, outs && `Log out for ${outs}`].filter(Boolean).join(' · ')
  } else $('logHint').textContent = !attendance ? 'Photos will have no employee ID.'
    : last ? `Last: ${logWord(last.action)} on ${last.date} at ${last.clock.slice(0, 5)}` : 'No entries yet for this ID.'
  if ($('employeePicker').open) renderStatusColumn()
}

// Employee IDs: typed one per line ("ID, Name") or imported from a text, CSV or PDF file.
const idPattern = /\b[A-Z]{2,}[A-Z0-9-]*\d{2,}[A-Z0-9-]*\b/g
function parseEmployees(text) {
  const found = new Map()
  // A table with a header row ("Employee ID, Name, Department…"): the name comes from its Name column.
  let nameColumn = -1, splitter
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const matches = [...line.toUpperCase().matchAll(idPattern)]
    if (!matches.length) {
      const separator = line.includes('\t') ? '\t' : line.includes(',') ? ',' : line.includes(';') ? ';' : undefined
      if (separator) {
        const cells = line.split(separator).map(cell => cell.trim().toLowerCase())
        const column = cells.findIndex(cell => /^(employee\s*)?(full\s*)?name$|^name\s+of/.test(cell))
        if (column >= 0) { nameColumn = column; splitter = separator }
      }
      continue
    }
    if (nameColumn >= 0 && matches.length === 1 && line.includes(splitter)) {
      const cell = (line.split(splitter)[nameColumn] || '').replace(/["']/g, '').trim()
      const id = matches[0][0]
      const name = /[A-Za-z]/.test(cell) && !/\d/.test(cell) && cell.length <= 60 ? cell : ''
      if (!found.has(id) || (name && !found.get(id))) found.set(id, name)
      continue
    }
    if (matches.length > 1) {
      for (const match of matches) if (!found.has(match[0])) found.set(match[0], '')
      continue
    }
    const [match] = matches
    const rest = (line.slice(0, match.index) + ' ' + line.slice(match.index + match[0].length))
      .replace(/[,;|\t:]+/g, ' ').split(/\s+/).filter(word => word && !/\d/.test(word) && !/^[-–.]+$/.test(word)).join(' ')
    const name = /[A-Za-z]/.test(rest) && rest.length <= 60 ? rest : ''
    if (!found.has(match[0]) || (name && !found.get(match[0]))) found.set(match[0], name)
  }
  return [...found].map(([id, name]) => ({ id, name }))
}
function listText(list) {
  return list.map(entry => entry.name ? `${entry.id}, ${entry.name}` : entry.id).join('\n')
}
// ---- Employees, shifts and week offs; the Attendance area (Employees · Shifts · Register · Team) ----
// "ENDWEMP20161" -> prefix "ENDWEMP", number 20161. "+" adds the next number of that format, keeping the zero padding.
const splitId = (id) => { const m = /^(.*?)(\d+)$/.exec(id); return m ? { prefix: m[1], digits: m[2] } : { prefix: id, digits: '' } }
function nextId(prefix, taken) {
  const numbers = [...taken].map(splitId).filter(part => part.prefix === prefix && part.digits)
  if (!numbers.length) return ''
  const width = Math.max(...numbers.map(part => part.digits.length))   // zero padding of the series
  let number = Math.max(...numbers.map(part => Number(part.digits))) + 1
  while (taken.has(prefix + String(number).padStart(width, '0'))) number++   // skip numbers already used
  return prefix + String(number).padStart(width, '0')
}
const cleanId = (value) => value.trim().toUpperCase().replace(/\s+/g, '')
function persistEmployees() {
  saveEmployees()
  renderLiveStamp()
}
function empIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', `#i-${name}`)
  svg.append(use); return svg
}
const tidy = (entry) => Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)))
// Changes an employee (ID, name, week off, shift, active); keeps "my ID" and the selection with them.
function updateEmployee(oldId, patch) {
  const wasMine = employees.me === oldId, wasSelected = selectedEmployeeId === oldId
  const index = employees.list.findIndex(entry => entry.id === oldId)
  const current = index >= 0 ? employees.list[index] : { id: oldId, name: '' }   // "my ID" that was only implied until now
  const next = tidy({ ...current, ...patch })
  if (index >= 0) employees.list[index] = next
  else employees.list.push(next)
  if (next.id !== oldId && passports?.[oldId]) { passports[next.id] = passports[oldId]; delete passports[oldId]; savePassports() }
  if (wasMine) employees.me = next.id
  if (wasSelected) selectedEmployeeId = next.id
  persistEmployees()   // earlier register entries keep the ID they were made with
  return next
}
function removeEmployee(id) {
  const index = employees.list.findIndex(entry => entry.id === id)
  const removed = index >= 0 ? employees.list.splice(index, 1)[0] : { id, name: '' }
  const wasMine = employees.me === id
  if (wasMine) employees.me = ''
  if (selectedEmployeeId === id) { selectedEmployeeId = employees.me || ''; logOverride = undefined }
  persistEmployees()
  return { removed, index, wasMine }
}

// Passport photos (35 x 45 mm shape), one per employee, kept on this phone only; Week Off stamps can use them.
const passportKey = 'geoziptagPassports'
let passports = loadJson(passportKey, {})
if (!passports || typeof passports !== 'object' || Array.isArray(passports)) passports = {}
const savePassports = () => { try { localStorage.setItem(passportKey, JSON.stringify(passports)) } catch { message('Could not save the passport photo: the phone storage is full.', 4000) } }
async function passportFromFile(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const ratio = 7 / 9
    let cw = image.naturalWidth, ch = cw / ratio
    if (ch > image.naturalHeight) { ch = image.naturalHeight; cw = ch * ratio }
    const canvas = document.createElement('canvas'); canvas.width = 420; canvas.height = 540
    canvas.getContext('2d').drawImage(image, (image.naturalWidth - cw) / 2, (image.naturalHeight - ch) / 2, cw, ch, 0, 0, 420, 540)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally { URL.revokeObjectURL(url) }
}
// The stamped picture for "Passport photo": the saved photo centred on a dark sheet, the stamp card below it.
async function passportSheet(dataUrl) {
  const photo = await loadImage(dataUrl)
  const sheet = document.createElement('canvas'); sheet.width = 1080; sheet.height = 1440
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#0d1b33'; ctx.fillRect(0, 0, sheet.width, sheet.height)
  const height = 960, width = Math.round(height * 7 / 9)
  ctx.drawImage(photo, (sheet.width - width) / 2, 90, width, height)
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3; ctx.strokeRect((sheet.width - width) / 2, 90, width, height)
  return loadImage(sheet.toDataURL('image/jpeg', 0.92))
}
async function takePassportPhoto() {
  const person = selectedEmployeeId && (allEmployees().find(entry => entry.id === selectedEmployeeId) || employeeById(selectedEmployeeId))
  if (!person) { $('employeeButton').click(); return }
  if (!passports[person.id]) { message(`No passport photo saved for ${person.id}. Add one in the employee's details, or choose Live photo or ID card.`, 5000); return }
  capture(await passportSheet(passports[person.id]), false, undefined, { imageFile: true, withAttendance: true })
}
// Week Off photo type: what the person picked, or (until they pick) their saved passport photo when there is one.
function weekoffSource(id = selectedEmployeeId) {
  if (preferences.weekoffChosen) return preferences.weekoffSource
  return id && passports[id] ? 'passport' : 'live'
}
// Week Off: the ID card guide on the viewfinder while "ID card" is the photo type.
function syncWeekoffUi() {
  $('idGuide').hidden = !(preferences.template === 'weekoff' && weekoffSource() === 'id')
}
for (const button of $('sourceChoice').querySelectorAll('[data-source]')) {
  button.addEventListener('click', event => {
    event.stopPropagation()
    preferences.weekoffSource = button.dataset.source
    preferences.weekoffChosen = true
    savePreferences(); closeLogChoice(); syncWeekoffUi(); renderLiveStamp(); haptic()
    const person = selectedEmployeeId
    if (weekoffSource() === 'passport' && person && !passports[person]) message(`No passport photo saved for ${person} yet. Add one in the employee's details.`, 4500)
  })
}

// Sections: the departments or registers of one institution (for example Office and Field staff), named by the user.
// A new install starts with none; sections can be added, renamed or deleted; an employee belongs to one section or to none.
const sectionKey = 'geoziptagSections'
let sections = loadJson(sectionKey, null)
const saveSections = () => { try { localStorage.setItem(sectionKey, JSON.stringify(sections)) } catch {} }
if (!Array.isArray(sections)) { sections = []; saveSections() }
{
  // Versions up to 1.30 added three sample sections on first run. Each one that is still untouched and unused
  // (its sample name, no sub-sections, nobody in it, no register rows) is dropped; one that was renamed or used stays.
  const samples = { regular: 'Regular Staff', temple: 'Temple Staff', outsourcing: 'Outsourcing Staff' }
  const used = new Set([...(employees.list || []).map(entry => entry.section), ...register.map(row => row.section)])
  const kept = sections.filter(item => !(samples[item.id] === item.name && !item.subs?.length && !used.has(item.id)))
  if (kept.length !== sections.length) { sections = kept; saveSections() }
}
const sectionName = (id) => sections.find(item => item.id === id)?.name || ''
const sectionOf = (entry) => entry && sections.some(item => item.id === entry.section) ? entry.section : ''   // '' = Unassigned
const rowSection = (row) => sections.some(item => item.id === row.section) ? row.section : ''
// One level of sub-sections under a section (for example Office Staff > Accounts). Each section may carry `subs: [{id, name}]`.
const subsOf = (sectionId) => sections.find(item => item.id === sectionId)?.subs || []
const subOf = (entry) => { const section = sectionOf(entry); return section && subsOf(section).some(item => item.id === entry.sub) ? entry.sub : '' }
const rowSub = (row) => { const section = rowSection(row); return section && subsOf(section).some(item => item.id === row.sub) ? row.sub : '' }
const subName = (sectionId, subId) => subsOf(sectionId).find(item => item.id === subId)?.name || ''

// Shifts: named, with a start and end time (an end before the start means it runs past midnight).
const shiftKey = 'geoziptagShifts'
let shifts = loadJson(shiftKey, [])
if (!Array.isArray(shifts)) shifts = []
const saveShifts = () => { try { localStorage.setItem(shiftKey, JSON.stringify(shifts)) } catch {} }
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clock12 = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return { time: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, ap: h >= 12 ? 'PM' : 'AM' } }
const timeLabel = (hhmm) => { const c = clock12(hhmm); return `${c.time} ${c.ap}` }
const shiftLabel = (shift) => shift ? `${timeLabel(shift.start)} – ${timeLabel(shift.end)}` : ''
const offLabel = (off) => !off?.length ? 'No week off' : off.length === 7 ? 'Every day off' : `Off ${[...off].sort().map(day => DAY_NAMES[day]).join(', ')}`
const minutesOf = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const GRACE_MINUTES = 10
// The shift that "now" belongs to: yesterday's, today's or tomorrow's, whichever starts nearest (within 4 h of its hours).
function shiftInstance(shift, now) {
  const s = minutesOf(shift.start), e = minutesOf(shift.end), overnight = e <= s
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  let best, nearest, nearestGap = Infinity, bestGap = Infinity
  for (const offset of [-1, 0, 1]) {
    const day = new Date(midnight); day.setDate(day.getDate() + offset)
    const start = new Date(day); start.setMinutes(s)
    const end = new Date(day); end.setMinutes(overnight ? e + 1440 : e)
    const gap = Math.abs(now - start)
    if (now >= start.getTime() - 4 * 3600e3 && now <= end.getTime() + 4 * 3600e3 && gap < bestGap) { best = { start, end }; bestGap = gap }
    if (gap < nearestGap) { nearest = { start, end }; nearestGap = gap }
  }
  return best || nearest
}
// ---- Rotation: an employee's shifts take turns every week, 15 days, month, 30 days or a custom number of days ----
const dayNumber = (date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5)
const parseDay = (text) => { const [y, m, d] = String(text || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : new Date() }
const dayText = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayShort = (date) => `${DAY_NAMES[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`
const everyLabel = (every) => every === 'month' ? 'Monthly' : Number(every) === 7 ? 'Weekly' : `${Number(every)} days`
function rosterStep(roster, date) {
  const count = roster?.steps?.length
  if (!count) return undefined
  const from = parseDay(roster.from)
  const turn = roster.every === 'month'
    ? date.getFullYear() * 12 + date.getMonth() - (from.getFullYear() * 12 + from.getMonth())
    : Math.floor((dayNumber(date) - dayNumber(from)) / Math.max(1, Number(roster.every) || 7))
  return roster.steps[((turn % count) + count) % count]
}
// The shift and week off that apply to a person on a day: this turn's step of their rotation, or their one shift.
function effective(person, date) {
  const step = rosterStep(person.roster, date), shift = step || person.shift
  const off = shift?.days?.length ? [0, 1, 2, 3, 4, 5, 6].filter(day => !shift.days.includes(day)) : person.off
  return { shift, off, step }
}
const minutesText = (minutes) => minutes < 60 ? `${minutes} MIN` : `${Math.floor(minutes / 60)} H${minutes % 60 ? ` ${minutes % 60} MIN` : ''}`
// How a Log in / Log out compares with the person's shift and week off.
function attendanceStatus(person, action, now) {
  if (!person) return undefined
  // A night shift that began yesterday still belongs to yesterday's turn of the rotation.
  const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1)
  let eff = effective(person, now), instance = eff.shift ? shiftInstance(eff.shift, now) : undefined
  const before = effective(person, yesterday), beforeInstance = before.shift ? shiftInstance(before.shift, now) : undefined
  if (beforeInstance && beforeInstance.start.toDateString() === yesterday.toDateString() && now <= beforeInstance.end.getTime() + 4 * 3600e3) { eff = before; instance = beforeInstance }
  const weekday = (instance ? instance.start : now).getDay()
  if (eff.off?.includes(weekday)) return { kind: 'weekoff', label: 'WEEK OFF', minutes: 0 }
  if (!instance) return undefined
  if (action === 'out') {
    const early = Math.round((instance.end - now) / 60000)
    return early > GRACE_MINUTES ? { kind: 'early', label: `EARLY ${minutesText(early)}`, minutes: early } : { kind: 'ontime', label: 'ON TIME', minutes: 0 }
  }
  const late = Math.round((now - instance.start) / 60000)
  return late > GRACE_MINUTES ? { kind: 'late', label: `LATE ${minutesText(late)}`, minutes: late } : { kind: 'ontime', label: 'ON TIME', minutes: 0 }
}

// A time wheel like the iPhone alarm's: hour, minute and AM / PM.
function timeWheel(host, onChange) {
  host.replaceChildren()
  host.className = 'wheel-wrap time-wheel'
  const columns = [Array.from({ length: 12 }, (_, i) => String(i + 1)), Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')), ['AM', 'PM']]
  const wheels = columns.map(items => {
    const wheel = document.createElement('div')
    wheel.className = 'wheel'; wheel.setAttribute('role', 'listbox')
    items.forEach((text, index) => {
      const item = document.createElement('div')
      item.className = 'wheel-item'; item.textContent = text; item.setAttribute('role', 'option')
      item.addEventListener('click', () => wheel.scrollTo({ top: index * wheelItem, behavior: 'smooth' }))
      wheel.append(item)
    })
    host.append(wheel)
    return wheel
  })
  const paint = (wheel) => {
    const centre = wheel.scrollTop / wheelItem
    ;[...wheel.children].forEach((item, index) => {
      const distance = index - centre
      item.style.opacity = String(Math.max(0.2, 1 - Math.abs(distance) * 0.32))
      item.style.transform = `rotateX(${Math.max(-60, Math.min(60, distance * -20))}deg)`
      item.setAttribute('aria-selected', String(Math.round(centre) === index))
    })
  }
  const read = () => {
    const [h, m, a] = wheels.map(wheel => Math.round(wheel.scrollTop / wheelItem))
    return `${String((h + 1) % 12 + (a === 1 ? 12 : 0)).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  let timer, quiet = false
  wheels.forEach(wheel => wheel.addEventListener('scroll', () => {
    paint(wheel)
    if (quiet) return
    clearTimeout(timer)
    timer = setTimeout(() => { onChange?.(read()); haptic() }, 120)
  }))
  return {
    get: read,
    set(hhmm) {   // call when the wheel is visible
      const [h, m] = hhmm.split(':').map(Number)
      quiet = true
      wheels[0].scrollTop = ((h % 12 || 12) - 1) * wheelItem
      wheels[1].scrollTop = m * wheelItem
      wheels[2].scrollTop = (h >= 12 ? 1 : 0) * wheelItem
      wheels.forEach(paint)
      setTimeout(() => { quiet = false }, 220)
    }
  }
}
// "Starts" and "Ends" rows that open a time wheel when tapped (one open at a time), shared by both editors.
function timeSection(prefix, onChange) {
  const rows = { start: $(`${prefix}StartRow`), end: $(`${prefix}EndRow`) }
  const hosts = { start: $(`${prefix}StartWheel`), end: $(`${prefix}EndWheel`) }
  const texts = { start: $(`${prefix}StartText`), end: $(`${prefix}EndText`) }
  const state = { start: '09:00', end: '18:00' }
  const wheels = {}
  for (const key of ['start', 'end']) {
    wheels[key] = timeWheel(hosts[key], value => { state[key] = value; texts[key].textContent = timeLabel(value); onChange?.() })
    rows[key].addEventListener('click', () => {
      const open = hosts[key].hidden
      for (const other of ['start', 'end']) { hosts[other].hidden = true; rows[other].setAttribute('aria-expanded', 'false') }
      if (open) { hosts[key].hidden = false; rows[key].setAttribute('aria-expanded', 'true'); requestAnimationFrame(() => wheels[key].set(state[key])) }
    })
  }
  return {
    set(start, end) {
      state.start = start; state.end = end
      for (const key of ['start', 'end']) { texts[key].textContent = timeLabel(state[key]); hosts[key].hidden = true; rows[key].setAttribute('aria-expanded', 'false') }
    },
    get: () => ({ start: state.start, end: state.end })
  }
}

// ---- The employee editor (laid out like the iPhone's Edit Alarm) ----
let editState
const empTimes = timeSection('ee', () => { if (editState) { editState.shift = { ...(editState.shift || {}), ...empTimes.get(), id: undefined, name: '' } } })
function drawDays() {
  const box = $('eeDays')
  box.replaceChildren()
  DAY_LETTERS.forEach((letter, day) => {
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'day'; button.textContent = letter
    button.setAttribute('aria-label', DAY_NAMES[day]); button.setAttribute('aria-pressed', String(editState.off.has(day)))
    button.addEventListener('click', () => { editState.off.has(day) ? editState.off.delete(day) : editState.off.add(day); button.setAttribute('aria-pressed', String(editState.off.has(day))); haptic() })
    box.append(button)
  })
}
function fillShiftChoices() {
  const select = $('eeShift')
  select.replaceChildren(new Option('No shift', ''), ...shifts.map(shift => new Option(`${shift.name || 'Shift'} · ${shiftLabel(shift)}`, shift.id)), new Option('Custom times…', 'custom'))
  const shift = editState.shift
  select.value = !shift ? '' : shift.id && shifts.some(item => item.id === shift.id) ? shift.id : 'custom'
  $('eeCustom').hidden = select.value !== 'custom'
  select.closest('.row').classList.toggle('last', $('eeCustom').hidden)
  if (select.value === 'custom') empTimes.set(shift.start, shift.end)
}
// ---- Rotation section of the employee editor ----
const EVERY_PRESETS = ['7', '15', 'month', '30']
function stepText(step) { return [shiftLabel(step), step.days?.length && step.days.length < 7 ? `Works ${step.days.map(day => DAY_NAMES[day]).join(', ')}` : ''].filter(Boolean).join(' · ') }
function fillRotation() {
  const r = editState.roster
  $('eeRotate').checked = r.on
  $('eeRotation').hidden = !r.on
  const preset = EVERY_PRESETS.includes(String(r.every))
  $('eeEvery').value = preset ? String(r.every) : 'custom'
  $('eeEveryRow').hidden = preset
  if (!preset) $('eeEveryDays').value = String(r.every)
  $('eeFrom').value = r.from
  $('eeAddStep').replaceChildren(new Option('Choose…', ''), ...shifts.map(shift => new Option(`${shift.name || 'Shift'} · ${shiftLabel(shift)}`, shift.id)), new Option('New for this person…', 'new'))
  drawSteps(); syncEditor()
}
function drawSteps() {
  const r = editState.roster, box = $('eeSteps')
  box.replaceChildren()
  r.steps.forEach((step, index) => {
    const row = document.createElement('div'); row.className = 'row step-row'
    const text = document.createElement('button'); text.type = 'button'; text.className = 'step-main'
    const title = document.createElement('b'); title.textContent = `${index + 1}. ${step.name || 'Shift'}`
    const detail = document.createElement('small'); detail.textContent = stepText(step)
    text.append(title, detail)
    text.addEventListener('click', () => openShiftEdit(step, { step: true, onSave: values => { Object.assign(step, values); drawSteps(); syncEditor() }, onRemove: () => { r.steps.splice(index, 1); drawSteps(); syncEditor() } }))
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'step-remove'; remove.setAttribute('aria-label', `Remove ${step.name || 'shift'} from the rotation`); remove.textContent = '✕'
    remove.addEventListener('click', () => { r.steps.splice(index, 1); drawSteps(); syncEditor() })
    row.append(text, remove)
    box.append(row)
  })
}
// What each turn covers, e.g. "Wed 2 Dec – Tue 8 Dec", and which cards apply.
function syncEditor() {
  const r = editState.roster, from = parseDay(r.from)
  if (r.every === 'month') $('eeRunHint').textContent = `Each turn runs from the 1st to the end of a calendar month, starting with ${MONTHS[from.getMonth()]} ${from.getFullYear()}. Shifts take turns in the order below.`
  else {
    const days = Math.max(1, Number(r.every) || 7), end = new Date(from); end.setDate(end.getDate() + days - 1)
    $('eeRunHint').textContent = `First turn: ${dayShort(from)} – ${dayShort(end)}, then the next shift takes over every ${days} days. Shifts take turns in the order below.`
  }
  $('eeShiftCard').hidden = r.on
  $('eeOffCard').hidden = r.on || !!(editState.shift?.days?.length)
}
$('eeRotate').addEventListener('change', () => { editState.roster.on = $('eeRotate').checked; $('eeRotation').hidden = !editState.roster.on; syncEditor(); haptic() })
$('eeEvery').addEventListener('change', () => {
  const value = $('eeEvery').value, r = editState.roster
  $('eeEveryRow').hidden = value !== 'custom'
  r.every = value === 'custom' ? Math.max(1, Number($('eeEveryDays').value) || 10) : value === 'month' ? 'month' : Number(value)
  syncEditor()
})
$('eeEveryDays').addEventListener('input', () => { editState.roster.every = Math.max(1, Math.min(365, Math.round(Number($('eeEveryDays').value)) || 1)); syncEditor() })
$('eeFrom').addEventListener('change', () => { if ($('eeFrom').value) { editState.roster.from = $('eeFrom').value; syncEditor() } })
$('eeAddStep').addEventListener('change', () => {
  const value = $('eeAddStep').value, r = editState.roster
  $('eeAddStep').value = ''
  if (!value) return
  if (value === 'new') openShiftEdit(undefined, { step: true, onSave: values => { r.steps.push(values); drawSteps(); syncEditor() } })
  else { const base = shifts.find(shift => shift.id === value); r.steps.push({ id: base.id, name: base.name, start: base.start, end: base.end, days: base.days ? [...base.days] : undefined }); drawSteps(); syncEditor() }
})
function showPassport() {
  const shown = editState.passport !== undefined ? editState.passport : passports[editState.orig?.id]
  $('eePassportImg').hidden = !shown
  if (shown) $('eePassportImg').src = shown
  $('eePassportClear').hidden = !shown
  $('eePassportPick').textContent = shown ? 'Change photo' : 'Take or choose photo'
}
$('eePassportPick').addEventListener('click', () => $('eePassportFile').click())
$('eePassportFile').addEventListener('change', async () => {
  const file = $('eePassportFile').files[0]
  $('eePassportFile').value = ''
  if (!file) return
  try { editState.passport = await passportFromFile(file); showPassport() } catch { message('That photo could not be read.', 3000) }
})
$('eePassportClear').addEventListener('click', () => { editState.passport = null; showPassport(); haptic() })
function fillSubChoices(selected) {
  const subs = subsOf($('eeSection').value)
  $('eeSub').replaceChildren(new Option('None', ''), ...subs.map(item => new Option(item.name, item.id)))
  $('eeSub').value = subs.some(item => item.id === selected) ? selected : ''
  $('eeSubRow').hidden = !subs.length
}
$('eeSection').addEventListener('change', () => fillSubChoices(''))
function openEmpEdit(entry, { prefill = '', section = '', sub = '' } = {}) {
  const isNew = !entry
  const roster = entry?.roster
  editState = { passport: undefined, orig: entry, isNew, off: new Set(entry?.off || []), shift: entry?.shift ? { ...entry.shift } : undefined,
    roster: { on: !!roster?.steps?.length, every: roster?.every ?? 7, from: roster?.from || dayText(new Date()), steps: (roster?.steps || []).map(step => ({ ...step, days: step.days ? [...step.days] : undefined })) } }
  $('empEditTitle').textContent = isNew ? 'New Employee' : 'Edit Employee'
  $('eeId').value = entry?.id || prefill
  $('eeName').value = entry?.name || ''
  $('eeSection').replaceChildren(new Option('Unassigned', ''), ...sections.map(item => new Option(item.name, item.id)))
  {
    // New people join the section of the series they continue (same ID prefix), else the section being viewed.
    const series = prefill ? allEmployees().filter(other => splitId(other.id).prefix === splitId(prefill).prefix).map(sectionOf).filter(Boolean).pop() : ''
    $('eeSection').value = entry ? sectionOf(entry) : section || series || (hubSection !== 'all' && hubSection !== 'none' ? hubSection : '')
  }
  fillSubChoices(entry ? subOf(entry) : sub && $('eeSection').value === section ? sub : (hubSub && hubSub !== 'none' && $('eeSection').value === hubSection ? hubSub : ''))
  $('eeActive').checked = entry?.active !== false
  $('eeMine').checked = !!entry && employees.me === entry.id
  $('eeDelete').hidden = isNew
  drawDays()
  fillShiftChoices()
  fillRotation()
  showPassport()
  $('empEdit').showModal()
  $('empEdit').querySelector('.hub-body').scrollTop = 0
  if (isNew) setTimeout(() => $('eeName').focus(), 80)
}
$('eeShift').addEventListener('change', () => {
  const value = $('eeShift').value
  $('eeCustom').hidden = value !== 'custom'
  $('eeShift').closest('.row').classList.toggle('last', value !== 'custom')
  if (!value) editState.shift = undefined
  else if (value === 'custom') { const base = editState.shift || { start: '09:00', end: '18:00' }; editState.shift = { start: base.start, end: base.end }; empTimes.set(base.start, base.end) }
  else { const preset = shifts.find(shift => shift.id === value); editState.shift = { id: preset.id, name: preset.name, start: preset.start, end: preset.end, days: preset.days ? [...preset.days] : undefined } }
  syncEditor()
})
function afterEmployeesChanged() {
  updateEmployeeSummary(); showLogChoice(); renderLiveStamp()
  if ($('attendanceHub').open) renderHub()
  if ($('employeePicker').open) prepareEmployeePicker(true)
}
$('eeSave').addEventListener('click', () => {
  const id = cleanId($('eeId').value), name = $('eeName').value.trim()
  if (!id) { message('An employee ID cannot be empty.', 3000); $('eeId').focus(); return }
  const orig = editState.orig
  if ((!orig || id !== orig.id) && allEmployees().some(other => other.id === id)) { message(`${id} is already in the list.`, 3500); $('eeId').focus(); return }
  const shift = editState.shift && !editState.shift.id ? { ...editState.shift, ...empTimes.get() } : editState.shift
  const rot = editState.roster, rotating = rot.on && rot.steps.length
  const patch = { id, name, section: $('eeSection').value || undefined, sub: $('eeSection').value && $('eeSub').value ? $('eeSub').value : undefined, off: rotating ? undefined : [...editState.off].sort(), shift: rotating ? undefined : shift, active: $('eeActive').checked ? undefined : false,
    roster: rotating ? { every: rot.every, from: rot.from, steps: rot.steps.map(step => tidy({ ...step })) } : undefined }
  if (editState.orig) {
    updateEmployee(orig.id, { ...patch, off: patch.off?.length ? patch.off : undefined })
  } else {
    employees.list.push(tidy(patch)); selectedEmployeeId = id; logOverride = undefined; persistEmployees()
  }
  if (editState.passport !== undefined) { if (editState.passport) passports[id] = editState.passport; else delete passports[id]; savePassports() }
  if ($('eeMine').checked) employees.me = id
  else if (employees.me === id) employees.me = ''
  saveEmployees()
  $('empEdit').close()
  afterEmployeesChanged()
})
$('eeCancel').addEventListener('click', () => $('empEdit').close())
$('eeDelete').addEventListener('click', () => {
  const id = editState.orig.id
  $('empEdit').close()
  deleteWithUndo(id)
})
function deleteWithUndo(id) {
  const { removed, index, wasMine } = removeEmployee(id)
  afterEmployeesChanged()
  undoToast(`${id} deleted`, () => {
    employees.list.splice(Math.max(0, Math.min(index, employees.list.length)), 0, removed)
    if (wasMine) employees.me = id
    persistEmployees(); afterEmployeesChanged()
  })
}

// ---- The shift editor ----
let shiftState
const shiftTimes = timeSection('se')
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
function drawShiftDays() {
  const box = $('seDays'); box.replaceChildren()
  DAY_LETTERS.forEach((letter, day) => {
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'day'; button.textContent = letter
    button.setAttribute('aria-label', DAY_NAMES[day]); button.setAttribute('aria-pressed', String(shiftState.days.has(day)))
    button.addEventListener('click', () => { shiftState.days.has(day) ? shiftState.days.delete(day) : shiftState.days.add(day); button.setAttribute('aria-pressed', String(shiftState.days.has(day))); haptic() })
    box.append(button)
  })
}
function openShiftEdit(shift, { step = false, onSave, onRemove } = {}) {
  shiftState = { orig: shift, isNew: !shift, step, onSave, onRemove, days: new Set(shift?.days?.length ? shift.days : ALL_DAYS) }
  drawShiftDays()
  $('shiftEditTitle').textContent = step ? 'Shift for this person' : shift ? 'Edit Shift' : 'New Shift'
  $('seDelete').textContent = step ? 'Remove from rotation' : 'Delete shift'
  $('seName').value = shift?.name || ''
  shiftTimes.set(shift?.start || '09:00', shift?.end || '18:00')
  $('seDelete').hidden = step ? !shift || !onRemove : !shift
  $('shiftEdit').showModal()
  $('shiftEdit').querySelector('.hub-body').scrollTop = 0
}
$('seSave').addEventListener('click', () => {
  const { start, end } = shiftTimes.get(), name = $('seName').value.trim() || 'Shift'
  const days = shiftState.days.size === 7 ? undefined : [...shiftState.days].sort()
  if (shiftState.step) {   // this person's own hours for a turn of their rotation; the shared shift is not touched
    $('shiftEdit').close(); shiftState.onSave({ id: shiftState.orig?.id, name, start, end, days }); return
  }
  if (shiftState.orig) {
    Object.assign(shiftState.orig, { name, start, end, days })
    for (const person of employees.list) if (person.shift?.id === shiftState.orig.id) person.shift = { ...person.shift, name, start, end, days }   // everyone on this shift follows
    for (const person of employees.list) for (const step of person.roster?.steps || []) if (step.id === shiftState.orig.id) step.name = name   // rotations keep each person's own hours
    saveEmployees()
  } else shifts.push(tidy({ id: `s${Date.now().toString(36)}`, name, start, end, days }))
  saveShifts()
  $('shiftEdit').close()
  renderHub(); renderLiveStamp()
})
$('seCancel').addEventListener('click', () => $('shiftEdit').close())
$('seDelete').addEventListener('click', () => {
  if (shiftState.step) { $('shiftEdit').close(); shiftState.onRemove?.(); return }
  const shift = shiftState.orig
  $('shiftEdit').close()
  shifts = shifts.filter(item => item !== shift); saveShifts()
  for (const person of employees.list) if (person.shift?.id === shift.id) person.shift = { name: '', start: person.shift.start, end: person.shift.end }   // they keep their times, as custom
  saveEmployees()
  renderHub()
  undoToast(`${shift.name} deleted`, () => { shifts.push(shift); saveShifts(); renderHub() })
})

// ---- The Attendance area ----
const hubPages = { employees: 'Employees', shifts: 'Shifts', register: 'Register', team: 'Team' }
let hubPage = 'employees', hubEditing = false, hubSection = 'all', hubSub = ''
const hubSelected = new Set()
function hubGroupHeading(text) {
  const heading = document.createElement('h4'); heading.className = 'hub-section'; heading.textContent = text; return heading
}
function swipeRow(row, onDelete) {
  let start, shown = false
  const setOffset = (offset, animate) => { row.classList.toggle('open', !!offset); row.firstElementChild.style.transition = animate ? 'transform .2s ease' : 'none'; row.firstElementChild.style.transform = offset ? `translateX(${offset}px)` : '' }
  row.addEventListener('pointerdown', event => { if (event.target.closest('.switch-wrap, .row-delete')) return; start = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false } })
  row.addEventListener('pointermove', event => {
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (!start.moved && (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx))) { start = undefined; return }
    if (Math.abs(dx) > 8) { start.moved = true; setOffset(Math.max(-88, Math.min(0, (shown ? -88 : 0) + dx)), false) }
  })
  const finish = event => {
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const moved = start.moved
    start = undefined
    if (!moved) return
    shown = (shown ? -88 : 0) + dx < -44
    setOffset(shown ? -88 : 0, true)
    row.dataset.swiped = '1'
    setTimeout(() => { delete row.dataset.swiped }, 50)
  }
  row.addEventListener('pointerup', finish)
  row.addEventListener('pointercancel', finish)
  row.querySelector('.row-delete').addEventListener('click', event => { event.stopPropagation(); onDelete() })
}
// ---- Cards for the Attendance area (people, shifts) ----
const AVATAR_COLORS = ['#ffd60a', '#5fd391', '#7fb6ff', '#f0a15e', '#d68cff', '#ff8a98', '#4fd1c5', '#c9b458']
const avatarColor = (id) => { let n = 0; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[n % AVATAR_COLORS.length] }
function initialsOf(entry) {
  const words = (entry.name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length) return (words[0][0] + (words[1]?.[0] || '')).toUpperCase()
  const letters = entry.id.replace(/[^A-Za-z]/g, ''), digits = entry.id.replace(/\D/g, '')
  return ((letters[0] || '#') + (digits.slice(-1) || '')).toUpperCase()
}
function el(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node }
function chip(text, tone, icon) {
  const node = el('span', `chip${tone ? ` ${tone}` : ''}`)
  if (icon) node.append(empIcon(icon))
  node.append(document.createTextNode(text))
  return node
}
// Seven dots, Sunday first: filled = works, hollow = week off; today has a ring.
function weekDots(off) {
  const box = el('span', 'week-dots'), today = new Date().getDay()
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', offLabel(off))
  DAY_LETTERS.forEach((letter, day) => {
    const dot = el('i', `${off?.includes(day) ? 'off' : 'on'}${day === today ? ' today' : ''}`)
    dot.title = DAY_NAMES[day]
    box.append(dot)
  })
  return box
}
function onShiftNow(shift, now) {
  if (!shift) return false
  const inst = shiftInstance(shift, now)
  return !!inst && now >= inst.start && now <= inst.end
}
function dayWord(date) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((today - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 864e5)
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
let hubQuery = ''
function renderHubEmployees() {
  const box = $('hubEmpList'), all = allEmployees(), now = new Date()
  box.replaceChildren()
  box.classList.toggle('editing', hubEditing)
  $('hubSearchRow').hidden = all.length < 6
  if (!all.length) {
    box.append(el('p', 'hint hub-empty', 'No employees yet. Tap + to add the first one, or import a file below.'))
    return
  }
  const q = hubQuery.trim().toLowerCase()
  const inView = viewEmployees()
  const shown = q ? inView.filter(entry => entry.id.toLowerCase().includes(q) || (entry.name || '').toLowerCase().includes(q)) : inView
  if (!shown.length) { box.append(el('p', 'hint hub-empty', q ? `No one matches "${hubQuery.trim()}".` : hubSection === 'all' ? 'No employees yet.' : 'No one in this section yet. Open a person and choose this section, or use Edit to move several at once.')); return }
  // Groups follow the sections and their sub-sections (then Unassigned); with no sections they follow the ID prefix, as before.
  const keyOf = (entry) => sections.length ? `${sectionOf(entry) || 'none'}|${subOf(entry)}` : splitId(entry.id).prefix
  const groups = new Map()
  if (sections.length) for (const item of sections) { groups.set(`${item.id}|`, []); for (const sub of item.subs || []) groups.set(`${item.id}|${sub.id}`, []) }
  for (const entry of shown) { const key = keyOf(entry); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(entry) }
  const headed = sections.length ? hubSection === 'all' || (hubSection !== 'none' && !hubSub && subsOf(hubSection).length > 0) : hubSection === 'all'
  for (const [key, entries] of [...groups]) {
    if (!entries.length) { groups.delete(key); continue }
    if (headed && (groups.size > 1 || key)) {
      const heading = el('h4', 'hub-section')
      const [sec, sub] = key.split('|')
      const label = sections.length ? (sec === 'none' ? 'Unassigned' : `${sectionName(sec)}${sub ? ` › ${subName(sec, sub)}` : ''}`) : (key || 'IDs')
      heading.append(el('span', undefined, label), el('em', undefined, String(entries.length)))
      box.append(heading)
    }
    const list = el('div', 'alarm-list')
    for (const entry of entries) {
      const eff = effective(entry, now), active = entry.active !== false
      const selecting = hubEditing
      const row = el('div', `alarm-row${active ? '' : ' dim'}${selecting ? ' selecting' : ''}${hubSelected.has(entry.id) ? ' selected' : ''}`)
      const main = el('div', 'alarm-content emp-card')
      if (selecting) { const mark = el('span', 'sel'); mark.setAttribute('aria-hidden', 'true'); main.append(mark) }
      const avatar = el('span', 'avatar', initialsOf(entry)); avatar.style.setProperty('--avatar', avatarColor(entry.id)); avatar.setAttribute('aria-hidden', 'true')
      const text = el('div', 'emp-text')
      const top = el('div', 'emp-top')
      const name = el('strong', `emp-name${entry.name ? '' : ' none'}`, entry.name || 'Add name')
      top.append(name)
      if (employees.me === entry.id) { const mine = empIcon('star'); mine.classList.add('mine'); top.append(mine) }
      const idLine = el('div', 'emp-idline'); idLine.append(el('span', 'emp-id', entry.id))
      const chips = el('div', 'emp-chips')
      const rotating = !!entry.roster?.steps?.length
      const offToday = !!eff.off?.includes(now.getDay()), working = active && !offToday && onShiftNow(eff.shift, now)
      if (eff.shift) chips.append(chip(rotating ? `${eff.step.name || 'Shift'} · ${shiftLabel(eff.shift)}` : shiftLabel(eff.shift), working ? 'gold' : '', 'clock'))
      else chips.append(chip('No shift', 'muted'))
      if (rotating) chips.append(chip(`${everyLabel(entry.roster.every)} rotation`, '', 'retake'))
      if (active && offToday) chips.append(chip('Off today', 'blue'))
      else if (working) chips.append(chip('On shift', 'green'))
      chips.append(weekDots(eff.off))
      text.append(top, idLine, chips)
      const wrap = el('label', 'switch-wrap'); wrap.setAttribute('aria-label', `${entry.id} active`)
      const toggle = el('input', 'switch'); toggle.type = 'checkbox'; toggle.checked = active
      toggle.addEventListener('change', () => { updateEmployee(entry.id, { active: toggle.checked ? undefined : false }); row.classList.toggle('dim', !toggle.checked); afterEmployeesChanged(); haptic() })
      wrap.append(toggle)
      main.append(avatar, text, wrap)
      const del = el('button', 'row-delete', 'Delete'); del.type = 'button'
      row.append(main, del)
      row.addEventListener('click', event => {
        if (event.target.closest('.switch-wrap, .row-delete') || row.dataset.swiped) return
        if (selecting) { hubSelected.has(entry.id) ? hubSelected.delete(entry.id) : hubSelected.add(entry.id); row.classList.toggle('selected', hubSelected.has(entry.id)); updateBulk(); haptic(); return }
        openEmpEdit(entry)
      })
      if (!selecting) swipeRow(row, () => deleteWithUndo(entry.id))
      list.append(row)
    }
    box.append(list)
  }
}
// A 24-hour bar: the shift is the lit stretch (it wraps past midnight when it ends before it starts).
function dayBar(shift) {
  const bar = el('div', 'day-bar'), s = minutesOf(shift.start), e = minutesOf(shift.end)
  const seg = (from, to) => { const part = el('i'); part.style.left = `${from / 14.4}%`; part.style.width = `${Math.max(1.5, (to - from) / 14.4)}%`; bar.append(part) }
  if (e > s) seg(s, e); else { seg(s, 1440); if (e > 0) seg(0, e) }
  const ticks = el('span', 'day-ticks'); for (const t of ['12a', '6a', '12p', '6p']) ticks.append(el('b', undefined, t))
  const wrap = el('div', 'day-bar-wrap'); wrap.append(bar, ticks)
  return wrap
}
function durationText(shift) {
  let minutes = minutesOf(shift.end) - minutesOf(shift.start); if (minutes <= 0) minutes += 1440
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`
}
function renderHubShifts() {
  const box = $('hubShiftList')
  box.replaceChildren()
  box.classList.toggle('editing', hubEditing)
  if (!shifts.length) {
    box.append(el('p', 'hint hub-empty', 'No shifts yet. Tap + to add one, for example General 9:00 AM – 6:00 PM. Then give it to employees.'))
    return
  }
  const list = el('div', 'alarm-list')
  for (const shift of shifts) {
    const row = el('div', 'alarm-row'), main = el('div', 'alarm-content shift-card')
    const head = el('div', 'shift-head')
    head.append(el('strong', 'shift-name', shift.name || 'Shift'), el('span', 'shift-length', durationText(shift)))
    const range = el('div', 'shift-range', shiftLabel(shift))
    const people = employees.list.filter(person => person.shift?.id === shift.id || person.roster?.steps?.some(step => step.id === shift.id)).length
    const foot = el('div', 'emp-chips')
    foot.append(chip(`${people} employee${people === 1 ? '' : 's'}`, people ? 'gold' : 'muted', 'person'))
    const offDays = shift.days?.length ? [0, 1, 2, 3, 4, 5, 6].filter(day => !shift.days.includes(day)) : []
    foot.append(weekDots(offDays))
    const body = el('div', 'shift-body')
    body.append(head, range, dayBar(shift), foot)
    const chevron = empIcon('chevron'); chevron.classList.add('row-chevron')
    main.append(body, chevron)
    const del = el('button', 'row-delete', 'Delete'); del.type = 'button'
    row.append(main, del)
    row.addEventListener('click', () => { if (row.dataset.swiped) return; openShiftEdit(shift) })
    swipeRow(row, () => {
      shifts = shifts.filter(item => item !== shift); saveShifts()
      for (const person of employees.list) if (person.shift?.id === shift.id) person.shift = { name: '', start: person.shift.start, end: person.shift.end }
      saveEmployees(); renderHub()
      undoToast(`${shift.name} deleted`, () => { shifts.push(shift); saveShifts(); renderHub() })
    })
    list.append(row)
  }
  box.append(list)
}
const hubSubtitles = { employees: 'People, their shifts and week offs', shifts: 'When each shift starts and ends', register: 'Every Log in, Log out and Week Off', team: 'Share attendance with your team' }
function renderHubHero() {
  $('hubSubtitle').textContent = hubSubtitles[hubPage] || ''
  const stats = $('hubStats'), now = new Date()
  stats.replaceChildren()
  const stat = (n, label, tone) => { const box = el('span', `stat${tone ? ` ${tone}` : ''}`); box.append(el('b', undefined, String(n)), el('small', undefined, label)); stats.append(box) }
  if (hubPage === 'employees') {
    const all = viewEmployees(), active = all.filter(entry => entry.active !== false)
    stat(all.length, all.length === 1 ? 'person' : 'people')
    stat(active.length, 'active', 'green')
    stat(active.filter(entry => effective(entry, now).off?.includes(now.getDay())).length, 'off today', 'blue')
  } else if (hubPage === 'shifts') {
    stat(shifts.length, shifts.length === 1 ? 'shift' : 'shifts')
    stat(employees.list.filter(person => person.shift || person.roster?.steps?.length).length, 'assigned', 'gold')
  } else if (hubPage === 'register') {
    const today = viewRegister().filter(row => new Date(row.time).toDateString() === now.toDateString())
    stat(today.filter(row => row.action === 'in').length, 'in today', 'green')
    stat(today.filter(row => row.action === 'out').length, 'out today', 'gold')
    stat(today.filter(row => row.action === 'weekoff').length, 'week off', 'blue')
  }
}
const inSection = (key, value) => key === 'all' || (value || 'none') === key
const inSub = (value) => !hubSub || (hubSub === 'none' ? !value : value === hubSub)
const viewEmployees = () => allEmployees().filter(entry => inSection(hubSection, sectionOf(entry)) && inSub(subOf(entry)))
const viewRegister = () => register.filter(row => inSection(hubSection, rowSection(row)) && inSub(rowSub(row)))
let secEditing = false, editSection = ''
function renderSectionChips() {
  const box = $('hubSections'), show = hubPage === 'employees' || hubPage === 'register'
  box.hidden = !show
  if (!show) { secEditing = false; return }
  box.replaceChildren()
  if (hubSection !== 'all' && hubSection !== 'none' && !sections.some(item => item.id === hubSection)) { hubSection = 'all'; hubSub = '' }
  if (hubSub && hubSub !== 'none' && !subsOf(hubSection).some(item => item.id === hubSub)) hubSub = ''
  if (hubSection === 'all' || hubSection === 'none') hubSub = ''
  if (secEditing && !sections.some(item => item.id === editSection)) editSection = (sections.find(item => item.id === hubSection) || sections[0])?.id || ''
  const line = el('div', 'sec-line'), scroller = el('div', 'sec-scroll')
  const count = (key) => hubPage === 'employees' ? allEmployees().filter(entry => inSection(key, sectionOf(entry))).length : register.filter(row => inSection(key, rowSection(row))).length
  if (secEditing) {
    // Edit mode: each section is a name you can change, with a delete icon; Add makes a new one. Tapping a name also
    // shows that section's sub-sections underneath, to edit the same way.
    for (const item of sections) {
      const chip = el('span', `sec-chip editing${item.id === editSection ? ' current' : ''}`)
      const input = el('input'); input.type = 'text'; input.maxLength = 40; input.value = item.name; input.size = Math.max(4, item.name.length); input.setAttribute('aria-label', 'Section name')
      input.addEventListener('input', () => { input.size = Math.max(4, input.value.length) })
      input.addEventListener('change', () => renameSection(item.id, input))
      input.addEventListener('focus', () => {
        if (editSection === item.id) return
        editSection = item.id
        box.querySelectorAll('.sec-line:not(.sub) .sec-chip.editing').forEach(node => node.classList.toggle('current', node === chip))
        renderSubLine()
      })
      input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur() })
      const del = el('button', 'sec-x'); del.type = 'button'; del.setAttribute('aria-label', `Delete ${item.name}`); del.append(empIcon('trash'))
      del.addEventListener('click', () => deleteSection(item.id))
      chip.append(input, del)
      scroller.append(chip)
    }
    const add = el('button', 'sec-chip add'); add.type = 'button'; add.append(empIcon('plus-sm'), document.createTextNode('Add'))
    add.addEventListener('click', addSection)
    scroller.append(add)
  } else {
    const chipFor = (key, label) => {
      const button = el('button', 'sec-chip'); button.type = 'button'; button.setAttribute('aria-pressed', String(hubSection === key))
      button.append(document.createTextNode(label), el('em', undefined, String(count(key))))
      button.addEventListener('click', () => { hubSection = key; hubSub = ''; hubSelected.clear(); refreshHub(); haptic() })
      scroller.append(button)
    }
    chipFor('all', 'All')
    for (const item of sections) chipFor(item.id, item.name)
    if (count('none')) chipFor('none', 'Unassigned')
  }
  const manage = el('button', `sec-manage${secEditing ? ' on' : ''}`); manage.type = 'button'
  manage.setAttribute('aria-label', secEditing ? 'Done editing sections' : 'Edit sections'); manage.setAttribute('aria-pressed', String(secEditing))
  manage.append(empIcon(secEditing ? 'check' : 'edit'))
  manage.addEventListener('click', () => { secEditing = !secEditing; renderSectionChips(); haptic() })
  line.append(scroller, manage)
  box.append(line)
  renderSubLine()
}
// The second row: the sub-sections of the chosen section (to pick one), or, in edit mode, of the section being edited (to rename, delete or add).
function renderSubLine() {
  const box = $('hubSections')
  box.querySelector('.sec-sub-wrap')?.remove()
  const wrap = el('div', 'sec-sub-wrap'), scroller = el('div', 'sec-scroll sub')
  if (secEditing) {
    const section = sections.find(item => item.id === editSection)
    if (!section) return
    wrap.append(el('div', 'sec-caption', `Sub-sections of ${section.name}`))
    for (const sub of section.subs || []) {
      const chip = el('span', 'sec-chip editing')
      const input = el('input'); input.type = 'text'; input.maxLength = 40; input.value = sub.name; input.size = Math.max(4, sub.name.length); input.setAttribute('aria-label', 'Sub-section name')
      input.addEventListener('input', () => { input.size = Math.max(4, input.value.length) })
      input.addEventListener('change', () => renameSub(section.id, sub.id, input))
      input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur() })
      const del = el('button', 'sec-x'); del.type = 'button'; del.setAttribute('aria-label', `Delete ${sub.name}`); del.append(empIcon('trash'))
      del.addEventListener('click', () => deleteSub(section.id, sub.id))
      chip.append(input, del)
      scroller.append(chip)
    }
    const add = el('button', 'sec-chip add'); add.type = 'button'; add.append(empIcon('plus-sm'), document.createTextNode('Add sub-section'))
    add.addEventListener('click', () => addSub(section.id))
    scroller.append(add)
  } else {
    if (hubSection === 'all' || hubSection === 'none' || !subsOf(hubSection).length) return
    const people = (key) => hubPage === 'employees'
      ? allEmployees().filter(entry => sectionOf(entry) === hubSection && (key === '' || (key === 'none' ? !subOf(entry) : subOf(entry) === key))).length
      : register.filter(row => rowSection(row) === hubSection && (key === '' || (key === 'none' ? !rowSub(row) : rowSub(row) === key))).length
    const chipFor = (key, label) => {
      const button = el('button', 'sec-chip sub'); button.type = 'button'; button.setAttribute('aria-pressed', String(hubSub === key))
      button.append(document.createTextNode(label), el('em', undefined, String(people(key))))
      button.addEventListener('click', () => { hubSub = key; hubSelected.clear(); refreshHub(); haptic() })
      scroller.append(button)
    }
    chipFor('', `All ${sectionName(hubSection)}`)
    for (const sub of subsOf(hubSection)) chipFor(sub.id, sub.name)
    if (people('none')) chipFor('none', 'No sub-section')
  }
  wrap.append(scroller)
  box.append(wrap)
}
// The page under the chips after a change, without rebuilding the chips (that would drop the name being edited).
function refreshBody() { if (hubPage === 'register') renderRegister(); else renderHubEmployees(); renderHubHero() }
function renameSection(id, input) {
  const item = sections.find(entry => entry.id === id), name = input.value.trim()
  if (!item) return
  if (!name) { message('A section needs a name.', 3000); input.value = item.name; return }
  if (sections.some(other => other.id !== id && other.name.toLowerCase() === name.toLowerCase())) { message('Another section already has that name.', 3000); input.value = item.name; return }
  item.name = name; input.value = name
  saveSections(); refreshBody()
  if (editSection === id) $('hubSections').querySelector('.sec-caption')?.replaceChildren(document.createTextNode(`Sub-sections of ${name}`))
}
function addSection() {
  let n = 1, name = 'New section'
  while (sections.some(item => item.name.toLowerCase() === name.toLowerCase())) name = `New section ${++n}`
  const section = { id: `s${Date.now().toString(36)}`, name, subs: [] }
  sections.push(section); editSection = section.id
  saveSections(); renderSectionChips()
  const last = [...$('hubSections').querySelectorAll('.sec-line:not(.sub) .sec-chip.editing input')].pop()
  last?.focus(); last?.select()
  $('hubSections').querySelector('.sec-line:not(.sub) .sec-scroll')?.scrollTo({ left: 99999, behavior: 'smooth' })
}
// Deleting a section keeps its people: they become Unassigned (Undo restores everything, sub-sections too).
function deleteSection(id) {
  const index = sections.findIndex(item => item.id === id)
  if (index < 0) return
  const [removed] = sections.splice(index, 1)
  const moved = employees.list.filter(entry => entry.section === id).map(entry => [entry.id, entry.sub])
  for (const entry of employees.list) if (entry.section === id) { delete entry.section; delete entry.sub }
  saveSections(); persistEmployees()
  if (hubSection === id) { hubSection = 'all'; hubSub = '' }
  renderSectionChips(); refreshBody(); afterEmployeesChanged(); haptic()
  undoToast(moved.length ? `${removed.name} deleted · ${moved.length} ${moved.length === 1 ? 'person' : 'people'} now unassigned` : `${removed.name} deleted`, () => {
    sections.splice(Math.min(index, sections.length), 0, removed)
    for (const [personId, sub] of moved) { const entry = employees.list.find(item => item.id === personId); if (entry) { entry.section = id; if (sub) entry.sub = sub } }
    saveSections(); persistEmployees(); afterEmployeesChanged()
  })
}
function renameSub(sectionId, subId, input) {
  const section = sections.find(item => item.id === sectionId), sub = section?.subs?.find(item => item.id === subId), name = input.value.trim()
  if (!sub) return
  if (!name) { message('A sub-section needs a name.', 3000); input.value = sub.name; return }
  if (section.subs.some(other => other.id !== subId && other.name.toLowerCase() === name.toLowerCase())) { message('This section already has a sub-section with that name.', 3000); input.value = sub.name; return }
  sub.name = name; input.value = name
  saveSections(); refreshBody()
}
function addSub(sectionId) {
  const section = sections.find(item => item.id === sectionId)
  if (!section) return
  section.subs ||= []
  let n = 1, name = 'New sub-section'
  while (section.subs.some(item => item.name.toLowerCase() === name.toLowerCase())) name = `New sub-section ${++n}`
  section.subs.push({ id: `u${Date.now().toString(36)}`, name })
  saveSections(); renderSubLine()
  const last = [...$('hubSections').querySelectorAll('.sec-sub-wrap .sec-chip.editing input')].pop()
  last?.focus(); last?.select()
}
// Deleting a sub-section keeps its people in the section; Undo restores it.
function deleteSub(sectionId, subId) {
  const section = sections.find(item => item.id === sectionId)
  const index = section?.subs?.findIndex(item => item.id === subId) ?? -1
  if (index < 0) return
  const [removed] = section.subs.splice(index, 1)
  const moved = employees.list.filter(entry => entry.section === sectionId && entry.sub === subId).map(entry => entry.id)
  for (const entry of employees.list) if (entry.section === sectionId && entry.sub === subId) delete entry.sub
  saveSections(); persistEmployees()
  if (hubSection === sectionId && hubSub === subId) hubSub = ''
  renderSubLine(); refreshBody(); afterEmployeesChanged(); haptic()
  undoToast(moved.length ? `${removed.name} deleted · ${moved.length} ${moved.length === 1 ? 'person stays' : 'people stay'} in ${section.name}` : `${removed.name} deleted`, () => {
    section.subs.splice(Math.min(index, section.subs.length), 0, removed)
    for (const entry of employees.list) if (moved.includes(entry.id)) entry.sub = subId
    saveSections(); persistEmployees(); afterEmployeesChanged()
  })
}
function refreshHub() { if (hubPage === 'register') renderRegister(); renderHub() }
// Edit mode on the Employees page: pick several people, then move them to a section or delete them.
function updateBulk() {
  const on = hubEditing && hubPage === 'employees'
  $('hubBulk').hidden = !on
  if (!on) return
  const visible = viewEmployees().filter(entry => !hubQuery.trim() || entry.id.toLowerCase().includes(hubQuery.trim().toLowerCase()) || (entry.name || '').toLowerCase().includes(hubQuery.trim().toLowerCase()))
  $('hubBulkCount').textContent = hubSelected.size ? `${hubSelected.size} selected` : 'Select people'
  $('hubBulkAll').textContent = visible.length && visible.every(entry => hubSelected.has(entry.id)) ? 'None' : 'All'
  $('hubBulkSection').replaceChildren(new Option('Move to…', ''), ...sections.flatMap(item => [new Option(item.name, `${item.id}|`), ...(item.subs || []).map(sub => new Option(`${item.name} › ${sub.name}`, `${item.id}|${sub.id}`))]), new Option('Unassigned', 'none'))
  $('hubBulkSection').disabled = $('hubBulkDelete').disabled = !hubSelected.size
}
function renderHub() {
  renderHubHero()
  renderSectionChips()
  updateBulk()
  if (hubPage === 'employees') renderHubEmployees()
  if (hubPage === 'shifts') renderHubShifts()
  $('hubEdit').classList.toggle('active', hubEditing)
  $('hubEdit').textContent = hubEditing ? 'Done' : 'Edit'
}
$('hubSearch').addEventListener('input', () => { hubQuery = $('hubSearch').value; renderHubEmployees() })
function showHubPage(page, { quiet = false } = {}) {
  hubPage = page; hubEditing = false; hubSelected.clear(); secEditing = false
  for (const [key, title] of Object.entries(hubPages)) {
    $(`hub${key[0].toUpperCase()}${key.slice(1)}`).hidden = key !== page
    if (key === page) { $('hubTitle').textContent = title; $('hubSmallTitle').textContent = title }
  }
  const tabs = [...document.querySelectorAll('.hub-tabs [data-tab]')]
  tabs.forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tab === page)))
  const active = tabs.find(tab => tab.dataset.tab === page)
  if (active) { $('hubHighlight').style.width = `${active.offsetWidth}px`; $('hubHighlight').style.transform = `translateX(${active.offsetLeft}px)` }
  $('hubEdit').hidden = !(page === 'employees' || page === 'shifts')
  $('hubAdd').hidden = !(page === 'employees' || page === 'shifts')
  $('hubScroll').scrollTop = 0; $('attendanceHub').classList.remove('collapsed')
  if (page === 'register') renderRegister()
  if (page === 'team') { updateTeamSummary(); refreshTeam() }
  renderHub()
  if (!quiet) haptic()
}
function openHub(page = 'employees') {
  document.querySelector('dialog[open]:not(#attendanceHub)')?.close()
  if (!$('attendanceHub').open) $('attendanceHub').showModal()
  requestAnimationFrame(() => showHubPage(page, { quiet: true }))
}
for (const tab of document.querySelectorAll('.hub-tabs [data-tab]')) tab.addEventListener('click', () => showHubPage(tab.dataset.tab))
$('hubClose').addEventListener('click', () => $('attendanceHub').close())
$('hubEdit').addEventListener('click', () => { hubEditing = !hubEditing; hubSelected.clear(); renderHub() })
$('hubAdd').addEventListener('click', () => {
  if (hubPage === 'shifts') { openShiftEdit(); return }
  // A new employee gets the next ID of the series you used last.
  const all = allEmployees(), last = all.find(entry => entry.id === selectedEmployeeId) || all[all.length - 1]
  openEmpEdit(undefined, { prefill: last ? nextId(splitId(last.id).prefix, new Set(all.map(entry => entry.id))) : '' })
})
$('hubScroll').addEventListener('scroll', () => $('attendanceHub').classList.toggle('collapsed', $('hubScroll').scrollTop > 36), { passive: true })
$('attendanceHub').addEventListener('close', () => { $('managerPin').value = ''; hubEditing = false; hubSelected.clear(); secEditing = false })
function fillEmployeesSheet() { openHub('employees') }
$('hubBulkAll').addEventListener('click', () => {
  const q = hubQuery.trim().toLowerCase()
  const visible = viewEmployees().filter(entry => !q || entry.id.toLowerCase().includes(q) || (entry.name || '').toLowerCase().includes(q))
  const all = visible.length && visible.every(entry => hubSelected.has(entry.id))
  for (const entry of visible) all ? hubSelected.delete(entry.id) : hubSelected.add(entry.id)
  renderHubEmployees(); updateBulk(); haptic()
})
$('hubBulkSection').addEventListener('change', () => {
  const target = $('hubBulkSection').value
  if (!target || !hubSelected.size) return
  const [section, sub] = target === 'none' ? [undefined, undefined] : target.split('|')
  const before = employees.list.filter(entry => hubSelected.has(entry.id)).map(entry => [entry.id, entry.section, entry.sub])
  for (const entry of employees.list) if (hubSelected.has(entry.id)) {
    if (section) entry.section = section; else delete entry.section
    if (sub) entry.sub = sub; else delete entry.sub
  }
  persistEmployees()
  const count = before.length
  hubSelected.clear(); hubEditing = false
  afterEmployeesChanged(); haptic()
  const where = section ? `${sectionName(section)}${sub ? ` › ${subName(section, sub)}` : ''}` : 'Unassigned'
  undoToast(`${count} moved to ${where}`, () => {
    for (const [id, oldSection, oldSub] of before) {
      const entry = employees.list.find(item => item.id === id)
      if (!entry) continue
      if (oldSection) entry.section = oldSection; else delete entry.section
      if (oldSub) entry.sub = oldSub; else delete entry.sub
    }
    persistEmployees(); afterEmployeesChanged()
  })
})
$('hubBulkDelete').addEventListener('click', () => {
  const ids = [...hubSelected]
  if (!ids.length) return
  const removed = ids.map(id => removeEmployee(id)).filter(item => item.removed.id)
  hubSelected.clear(); hubEditing = false
  afterEmployeesChanged()
  undoToast(`${ids.length} deleted`, () => {
    for (const { removed: entry, index, wasMine } of removed.reverse()) {
      employees.list.splice(Math.max(0, Math.min(index, employees.list.length)), 0, entry)
      if (wasMine) employees.me = entry.id
    }
    persistEmployees(); afterEmployeesChanged()
  })
})

$('employeeFile').addEventListener('change', async () => {
  const fileChosen = $('employeeFile').files?.[0]
  $('employeeFile').value = ''
  if (!fileChosen) return
  $('employeeStatus').textContent = 'Reading the file…'
  try {
    const text = /\.pdf$/i.test(fileChosen.name) || fileChosen.type === 'application/pdf' ? await pdfText(fileChosen) : await fileChosen.text()
    const imported = parseEmployees(text)
    if (!imported.length) { $('employeeStatus').textContent = 'No employee IDs found in that file.'; return }
    const known = new Map(allEmployees().map(entry => [entry.id, entry]))
    let added = 0
    for (const entry of imported) {
      const have = known.get(entry.id)
      if (!have) { added++; known.set(entry.id, { id: entry.id, name: entry.name }) }
      else if (!have.name && entry.name) have.name = entry.name
    }
    employees.list = [...known.values()]
    persistEmployees()
    renderHub()
    $('employeeStatus').textContent = `Found ${imported.length} IDs (${added} new), saved.`
  } catch {
    $('employeeStatus').textContent = 'That file could not be read. Try a text or CSV file.'
  }
})
// A short message with an Undo button (deleting an employee or a shift).
function undoToast(text, undo) {
  const toast = $('undoToast')
  clearTimeout(undoTimer)
  $('undoText').textContent = text
  toastShow(toast)
  $('undoButton').onclick = () => { toastHide(toast); clearTimeout(undoTimer); undo() }
  undoTimer = setTimeout(() => toastHide(toast), 7000)
}

// PDF text with pdf.js (loaded only when a PDF is imported), rebuilt into lines by position.
let pdfLibrary
async function pdfText(fileChosen) {
  pdfLibrary ||= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'vendor/pdf.min.js'
    script.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'
      resolve(window.pdfjsLib)
    }
    script.onerror = reject
    document.head.append(script)
  })
  const pdfjs = await pdfLibrary
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await fileChosen.arrayBuffer()) }).promise
  const lines = []
  for (let page = 1; page <= Math.min(pdf.numPages, 200); page++) {
    const content = await (await pdf.getPage(page)).getTextContent()
    const rows = new Map()
    for (const item of content.items) {
      if (!item.str?.trim()) continue
      const y = Math.round(item.transform[5] / 3)
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y).push(item)
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map(item => item.str.trim()).join(', '))
    }
  }
  return lines.join('\n')
}

// The register: the latest entries, exported as CSV (opens in Excel and Google Sheets).
function renderRegister() {
  const list = $('registerList')
  list.replaceChildren()
  const rows = viewRegister()
  $('registerSummary').textContent = rows.length ? `${rows.length} entries${hubSection === 'all' ? '' : ` in ${hubSection === 'none' ? 'Unassigned' : sectionName(hubSection)}${hubSub && hubSub !== 'none' ? ` › ${subName(hubSection, hubSub)}` : ''}`}. The newest are first.` : ''
  if (!rows.length) {
    const empty = document.createElement('p')
    empty.className = 'register-empty'
    empty.textContent = 'No attendance yet. Photos with an employee ID are added here.'
    list.append(empty)
  }
  let lastDay = ''
  for (const row of rows.slice(-300).reverse()) {
    const when = new Date(row.time), dayKey = when.toDateString()
    if (dayKey !== lastDay) {
      lastDay = dayKey
      list.append(el('h4', 'reg-day', dayWord(when)))
    }
    const item = document.createElement('div')
    item.className = 'register-row'
    const time = document.createElement('time')
    time.textContent = row.clock.slice(0, 5)
    const who = document.createElement('strong')
    who.textContent = row.name ? `${row.id} · ${row.name}` : row.id
    const log = document.createElement('span')
    log.className = `log ${row.action}`
    log.textContent = row.action === 'weekoff' ? 'WEEK OFF' : row.action === 'out' ? 'LOG OUT' : 'LOG IN'
    const place = document.createElement('small')
    place.textContent = row.action === 'weekoff' ? 'No GPS in Week Off' : (row.place || row.address || 'No location')
    item.append(time, who, log)
    if (row.status && row.action !== 'weekoff') { const status = document.createElement('em'); status.className = `status-chip${row.status.startsWith('ON TIME') ? ' ok' : ''}`; status.textContent = row.status; item.append(status) }
    if (row.group) { const together = document.createElement('small'); together.textContent = `Photo with ${row.group} people`; item.append(together) }
    item.append(place)
    list.append(item)
  }
  $('exportRegister').disabled = !rows.length
  $('clearRegister').disabled = !register.length
}
function toCsv(header, rows) {
  const cell = (value) => {
    const text = value === undefined || value === null ? '' : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return '\ufeff' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
$('exportRegister').addEventListener('click', () => {
  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const label = hubSection === 'all' ? 'all' : hubSection === 'none' ? 'unassigned' : (slug(sectionName(hubSection)) || 'section') + (hubSub && hubSub !== 'none' ? `-${slug(subName(hubSection, hubSub)) || 'sub'}` : '')
  exportCsv(`GeoZipTag-attendance${hubSection === 'all' ? '' : `-${label}`}-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Date', 'Time', 'Employee ID', 'Name', 'Section', 'Sub-section', 'Log', 'Shift', 'Status', 'Place', 'Address', 'Latitude', 'Longitude', 'Photo', 'People in photo'],
    viewRegister().map(row => [row.date, row.clock, row.id, row.name, sectionName(row.section), subName(row.section, row.sub), logWord(row.action),
      row.shift ? `${timeLabel(row.shift.split('-')[0])} – ${timeLabel(row.shift.split('-')[1])}` : '', row.status,
      row.place, row.address, row.lat?.toFixed?.(6), row.lon?.toFixed?.(6), row.file, row.group || '']))
})
async function exportCsv(name, header, rows) {
  const csv = toCsv(header, rows)
  if (typeof android?.exportText === 'function') {
    android.exportText('share', name, csv)
    return
  }
  const file = new File([csv], name, { type: 'text/csv' })
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return }
  } catch (error) { if (error.name === 'AbortError') return }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
$('clearRegister').addEventListener('click', () => {
  if (!confirm('Clear all attendance entries? Export them first if you need them.')) return
  register = []
  try { localStorage.setItem(registerKey, '[]') } catch {}
  renderRegister()
  updateEmployeeSummary()
})

// ---- Shared register (online): teams join with a code; the owner and each manager open everyone's entries with their own PIN ----
// Supabase: the tables are closed; these functions are the only way in (see the GeoZiptag migration).
const teamServer = { url: 'https://ziebgspujtdzkiwyybsa.supabase.co', key: 'sb_publishable_cp3vrEcGluNQ6Cv6uXAEeQ_ZAdJ9NRv', bucket: 'geoziptag-photos' }
const teamKey = 'geoziptagTeam', queueKey = 'geoziptagTeamQueue'
let team = loadJson(teamKey, null)
let teamQueue = loadJson(queueKey, [])
if (!Array.isArray(teamQueue)) teamQueue = []
const managerIdKey = 'geoziptagManagerId'
let syncing, lastSyncAt, lastSyncError
let managerId = '', managerPin = ''   // who has the register open now; without an ID it is the team's owner
const teamTitle = (of = team) => of.organisation ? `${of.organisation}, ${of.name}` : of.name
if (typeof preferences.sharePhotos !== 'boolean') preferences.sharePhotos = true

async function teamCall(name, body) {
  let response
  try {
    response = await fetch(`${teamServer.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: teamServer.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  } catch {
    throw new Error('No connection to the shared register. Check the internet and try again.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || `The shared register answered ${response.status}`)
  if (data?.error) throw Object.assign(new Error(data.error), { refused: true })   // the server's own "no", not a lost connection
  return data
}
const asManager = () => ({ p_code: team.code, p_manager: managerId, p_pin: managerPin })
const deviceLabel = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Web'
const newRef = () => crypto.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
function saveQueue() {
  try { localStorage.setItem(queueKey, JSON.stringify(teamQueue)) } catch {}
}
// A small JPEG copy for the register (long side 1080 px), drawn now while the photo canvas is still there.
function proofCopy(source) {
  if (!team || !preferences.sharePhotos || !source?.width) return undefined
  const scale = Math.min(1, 1080 / Math.max(source.width, source.height))
  const copy = document.createElement('canvas')
  copy.width = Math.round(source.width * scale)
  copy.height = Math.round(source.height * scale)
  copy.getContext('2d').drawImage(source, 0, 0, copy.width, copy.height)
  return copy
}
function queueForTeam(row, photo) {
  if (!team) return
  const item = { ...row, ref: newRef(), device: deviceLabel, waitingPhoto: !!photo, held: preferences.teamSend !== 'auto' || undefined }   // held: nothing leaves this phone until the user says Send
  teamQueue.push(item)
  if (teamQueue.length > 5000) teamQueue = teamQueue.slice(-5000)
  saveQueue()
  if (photo) {
    photo.toBlob(async blob => {
      photo.width = photo.height = 0
      if (blob) await photoStore.putUpload(item.ref, blob)
      else item.waitingPhoto = false
      syncTeam()
    }, 'image/jpeg', 0.7)
  } else syncTeam()
  updateTeamSummary()
  if (item.held && preferences.teamSend === 'ask') showSendBar()
  return item
}
// Sends what is waiting: photos first (their links go with the rows), then up to 200 rows in one call.
async function syncTeam() {
  if (syncing || !team || !teamQueue.some(entry => !entry.held) || navigator.onLine === false) return
  syncing = true
  try {
    const batch = teamQueue.filter(entry => !entry.held).slice(0, 200)
    for (const item of batch.filter(entry => entry.waitingPhoto && !entry.photo).slice(0, 20)) {
      const blob = await photoStore.getUpload(item.ref)
      if (!blob) { item.waitingPhoto = false; continue }
      const path = `${team.team}/${item.ref}.jpg`
      const response = await fetch(`${teamServer.url}/storage/v1/object/${teamServer.bucket}/${path}`, {
        method: 'POST', headers: { apikey: teamServer.key, Authorization: `Bearer ${teamServer.key}`, 'Content-Type': 'image/jpeg' }, body: blob
      })
      const text = response.ok ? '' : await response.text().catch(() => '')
      if (response.ok || /exists|duplicate/i.test(text)) item.photo = path
      else if (response.status >= 500) throw new Error('The photo store is busy; trying again later.')
      item.waitingPhoto = false   // sent, or refused for good: the entry goes without it
    }
    saveQueue()
    const ready = batch.filter(entry => !entry.waitingPhoto)
    if (ready.length) {
      await teamCall('geoziptag_submit', { p_code: team.code, p_rows: ready.map(({ waitingPhoto, held, ...row }) => ({ ...row, photo: row.photo })) })
      const sent = new Set(ready.map(entry => entry.ref))
      teamQueue = teamQueue.filter(entry => !sent.has(entry.ref))
      saveQueue()
      for (const ref of sent) photoStore.removeUpload(ref)
    }
    lastSyncAt = new Date()
    lastSyncError = undefined
  } catch (error) {
    lastSyncError = error.message
  } finally {
    syncing = false
    updateTeamSummary()
    if (!lastSyncError && teamQueue.some(entry => !entry.held && !entry.waitingPhoto)) setTimeout(syncTeam, 500)
  }
}
window.addEventListener('online', syncTeam)
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncTeam() })
setInterval(syncTeam, 60000)
setTimeout(syncTeam, 4000)

// Entries held back until the user decides: "Send" in the bar after a photo, "Send now" on the Team page, or automatic mode.
const heldCount = () => teamQueue.filter(entry => entry.held).length
function releaseHeld(file) {   // all held entries, or only those of one photo
  let released = 0
  for (const entry of teamQueue) if (entry.held && (!file || entry.file === file)) { delete entry.held; released++ }
  if (released) saveQueue()
  return released
}
function showSendBar() {
  const held = heldCount()
  if (!team || !held || !$('review').hidden) { toastHide($('sendBar')); return }   // with the photo view open, its checkbox is the control
  $('sendText').textContent = `Send ${held} entr${held === 1 ? 'y' : 'ies'} to ${team.name}?`
  toastShow($('sendBar'))
  // On the camera screen the question sits just above the stamp card, so it never covers it.
  const zone = $('idTap'), bar = $('sendBar')
  if (!document.querySelector('dialog[open]') && preferences.position !== 'top' && !zone.hidden) bar.style.bottom = `${Math.max(8, window.innerHeight - zone.getBoundingClientRect().top + 8)}px`
  else bar.style.bottom = ''
}
// On the photo view: "Send to <team>" for this photo's entries. Ticking it is the decision; it does not depend on Share.
function updateSendTeamRow() {
  const row = $('sendTeamRow'), file = lastPhoto?.name
  const mine = team && file && lastPhoto?.kind !== 'video' ? teamQueue.filter(item => item.file === file) : []
  const held = mine.filter(item => item.held)
  const sentBefore = !!lastPhoto?.teamSent
  row.hidden = !team || (!held.length && !sentBefore)
  if (row.hidden) return
  const n = held.length || lastPhoto.teamCount || 1
  $('sendTeamCheck').checked = !held.length
  $('sendTeamCheck').disabled = !held.length
  $('sendTeamText').textContent = held.length ? (n > 1 ? `Send ${n} entries to ${team.name}` : `Send to ${team.name}`)
    : mine.length ? (navigator.onLine === false ? `Will send to ${team.name} when online` : `Sending to ${team.name}…`) : `Sent to ${team.name} ✓`
}
$('sendTeamCheck').addEventListener('change', () => {
  if (!$('sendTeamCheck').checked || !lastPhoto) { updateSendTeamRow(); return }
  const released = releaseHeld(lastPhoto.name)
  if (released) { lastPhoto.teamSent = true; lastPhoto.teamCount = released; lastSyncError = undefined; syncTeam(); haptic() }
  updateTeamSummary(); updateSendTeamRow()
})
$('sendYes').addEventListener('click', () => {
  toastHide($('sendBar'))
  const released = releaseHeld()
  lastSyncError = undefined
  syncTeam()
  updateTeamSummary()
  if (released) message(`Sending ${released} entr${released === 1 ? 'y' : 'ies'} to ${team?.name || 'your team'}…`, 2500)
})
$('sendNotNow').addEventListener('click', () => { toastHide($('sendBar')); message('Not sent. They wait on this phone until you send them from the Team page.', 4000) })
function updateTeamSummary() {
  const held = heldCount()
  updateSendTeamRow()
  $('teamSummary').textContent = team ? `${teamTitle()} · ${held ? `${held} waiting for you to send` : teamQueue.length ? `${teamQueue.length} waiting to send` : 'all sent'}` : 'Send attendance to your team online'
  if (!$('sendBar').hidden) showSendBar()   // keeps the question in step (an Undo may have removed the entries)
  if (!$('attendanceHub').open || hubPage !== 'team') return
  $('teamJoined').hidden = !team
  $('teamNotJoined').hidden = !!team
  if (!team) return
  $('teamOrganisation').textContent = team.organisation || ''
  $('teamOrganisation').hidden = !team.organisation
  $('teamName').textContent = team.name
  $('teamCode').textContent = team.code
  $('sharePhotos').checked = preferences.sharePhotos
  $('teamSendMode').value = preferences.teamSend
  $('syncNow').textContent = held ? `Send now (${held})` : 'Send now'
  $('discardHeld').hidden = !held
  const waiting = teamQueue.length - held
  $('syncStatus').textContent = held
    ? `${held} entr${held === 1 ? 'y is' : 'ies are'} held on this phone until you send ${held === 1 ? 'it' : 'them'}.${waiting ? ` ${waiting} more ${waiting === 1 ? 'is' : 'are'} on the way.` : ''}`
    : teamQueue.length
    ? `${teamQueue.length} entr${teamQueue.length === 1 ? 'y is' : 'ies are'} waiting${lastSyncError ? `: ${lastSyncError}` : navigator.onLine === false ? ' for the internet' : ''}.`
    : lastSyncAt ? `Everything is sent (last at ${lastSyncAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).` : 'Everything is sent.'
}
function joinedTeam(result) {
  team = { code: result.code, name: result.name, team: result.team, organisation: result.organisation || undefined }
  try { localStorage.setItem(teamKey, JSON.stringify(team)) } catch {}
  updateTeamSummary()
}
// The owner can name the organisation after phones have joined: opening the Team page picks it up.
async function refreshTeam() {
  const asked = team?.code
  if (!asked) return
  const now = await teamCall('geoziptag_find_team', { p_code: asked }).catch(() => undefined)
  if (now?.team && team?.code === asked && now.organisation !== team.organisation) joinedTeam(now)
}
$('joinTeam').addEventListener('click', async () => {
  const code = $('joinCode').value.trim().toUpperCase()
  if (!code) return
  $('teamStatus').textContent = 'Joining…'
  try {
    const result = await teamCall('geoziptag_find_team', { p_code: code })
    if (!result?.team) throw new Error('No team has that code. Check it with your manager.')
    $('teamStatus').textContent = ''
    if (confirm(`Join ${teamTitle(result)}?\n\nAttendance you send goes to this team's managers.`)) joinedTeam(result)
  } catch (error) { $('teamStatus').textContent = error.message }
})
$('createTeam').addEventListener('click', async () => {
  const organisation = $('newOrganisation').value.trim(), name = $('newTeamName').value.trim(), pin = $('newTeamPin').value.trim()
  if (organisation.length < 2) { $('teamStatus').textContent = 'Type the name of your organisation.'; return }
  if (name.length < 2) { $('teamStatus').textContent = 'Give the team a name.'; return }
  if (!/^\d{6}$/.test(pin)) { $('teamStatus').textContent = 'The PIN must be 6 digits.'; return }
  $('teamStatus').textContent = 'Creating the team…'
  try {
    joinedTeam(await teamCall('geoziptag_start_team', { p_organisation: organisation, p_name: name, p_pin: pin }))
    $('newTeamPin').value = ''
    $('teamStatus').textContent = ''
    message(`Team created. Its code is ${team.code}: share it with your team.`, 6000)
  } catch (error) { $('teamStatus').textContent = error.message }
})
$('shareTeamCode').addEventListener('click', async () => {
  const text = `Join our GeoZiptag attendance team "${teamTitle()}": open GeoZiptag > Settings > Shared register and enter the code ${team.code}`
  try { if (navigator.share) { await navigator.share({ text }); return } } catch (error) { if (error.name === 'AbortError') return }
  try { await navigator.clipboard.writeText(text); message('Team code copied.', 2500) } catch { message(`Team code: ${team.code}`, 6000) }
})
$('syncNow').addEventListener('click', () => { toastHide($('sendBar')); releaseHeld(); lastSyncError = undefined; syncTeam(); updateTeamSummary() })
$('teamSendMode').addEventListener('change', () => {
  preferences.teamSend = $('teamSendMode').value
  savePreferences()
  if (preferences.teamSend === 'auto') { toastHide($('sendBar')); releaseHeld(); syncTeam() }   // choosing automatic is the decision to send what is waiting
  updateTeamSummary()
})
let discardArmed
$('discardHeld').addEventListener('click', () => {
  const held = heldCount()
  if (!held) return
  if (!confirm(`Discard ${held} unsent entr${held === 1 ? 'y' : 'ies'}? They stay in this phone's register but are never sent to the team.`)) return
  for (const entry of teamQueue.filter(item => item.held)) photoStore.removeUpload(entry.ref)
  teamQueue = teamQueue.filter(entry => !entry.held)
  saveQueue(); toastHide($('sendBar')); updateTeamSummary()
})
$('sharePhotos').addEventListener('change', () => {
  preferences.sharePhotos = $('sharePhotos').checked
  savePreferences()
})
$('leaveTeam').addEventListener('click', () => {
  if (!confirm(teamQueue.length ? `${teamQueue.length} entries have not been sent yet and will be dropped. Leave the team?` : 'Leave this team? You can join again with its code.')) return
  for (const entry of teamQueue) photoStore.removeUpload(entry.ref)
  team = null
  teamQueue = []
  saveQueue()
  try { localStorage.removeItem(teamKey); localStorage.removeItem(managerIdKey) } catch {}
  $('managerId').value = $('managerPin').value = ''
  updateTeamSummary()
})

// Manager view: the whole team's register for a period, with proof photos and CSV export.
let teamRows = [], teamPeriod = 1, teamSection = 'all'   // 'all', a section name, or 'none' (no section)
const teamShown = () => teamSection === 'all' ? teamRows : teamRows.filter(row => teamSection === 'none' ? !row.section : row.section === teamSection)
async function loadTeamRegister() {
  const since = teamPeriod ? new Date(Date.now() - (teamPeriod - 1) * 86400000) : undefined
  if (since) since.setHours(0, 0, 0, 0)
  $('teamRegisterSummary').textContent = 'Loading…'
  try {
    const result = await teamCall('geoziptag_open_register', {
      ...asManager(), p_from: since ? since.toISOString() : null, p_employee: $('teamEmployeeFilter').value.trim() || null, p_limit: 2000
    })
    teamRows = result.rows || []
    showRegisterUser(result)
    renderTeamRegister()
    signPhotos()   // the entries show at once; their photos follow
    return true
  } catch (error) {
    if (error.refused) { teamRows = []; photoLinks = new Map(); renderTeamRegister() }   // removed, or the PIN was changed: nothing stays on show
    $('teamRegisterSummary').textContent = error.message
    return false
  }
}
// Who has the register open, and what they may do: the owner also gets the Managers page.
function showRegisterUser(result) {
  $('registerWho').textContent = `${result.organisation ? `${result.organisation}, ` : ''}${result.team} · opened by ${result.owner ? 'the owner' : `${result.who} (${result.manager_id})`}`
  $('openManagers').hidden = !result.owner
  $('registerPinHint').hidden = !result.change_pin
  $('registerPinHint').textContent = result.owner
    ? 'Other people may know this PIN from before managers had their own. Change it, then add your managers.'
    : 'The owner chose this PIN for you. Change it to one only you know.'
}
// Photos are private: the server checks the manager PIN and answers with links that work for a few minutes.
let photoLinks = new Map(), photoLinksUntil = 0, signingPhotos
function signPhotos() {
  const photos = teamRows.map(row => row.photo).filter(Boolean), manager = managerId, pin = managerPin, rows = teamRows
  if (!photos.length || !pin) return
  const asked = signingPhotos = (async () => {
    try {
      const response = await fetch(`${teamServer.url}/functions/v1/geoziptag-photos`, {
        method: 'POST', headers: { apikey: teamServer.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: team.code, manager, pin, photos })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || `The photo service answered ${response.status}`)
      if (teamRows !== rows) return   // another period was opened, or the register was closed, meanwhile
      photoLinks = new Map(Object.entries(data.links || {}))
      photoLinksUntil = Date.now() + (data.expires_in - 30) * 1000
      showPhotos()
    } catch {
      if (teamRows === rows) message('The photos could not be loaded. Check the internet and open the register again.', 4000)
    } finally {
      if (signingPhotos === asked) signingPhotos = undefined
    }
  })()
}
function showPhotos() {
  for (const image of $('teamRegisterList').querySelectorAll('img.proof')) {
    const link = photoLinks.get(image.dataset.photo)
    if (link && image.src !== link) image.src = link
  }
}
// Links that ran out while the register stayed open are asked for again.
const refreshPhotos = () => { if (!signingPhotos && Date.now() > photoLinksUntil) signPhotos() }
function renderTeamRegister() {
  const list = $('teamRegisterList')
  list.replaceChildren()
  // The section filter appears once any entry carries a section (older entries and older phones have none).
  const names = [...new Set(teamRows.map(row => row.section).filter(Boolean))].sort()
  const picker = $('teamSectionFilter')
  picker.hidden = !names.length
  if (teamSection !== 'all' && teamSection !== 'none' && !names.includes(teamSection)) teamSection = 'all'
  picker.replaceChildren(new Option('All sections', 'all'), ...names.map(name => new Option(name, name)), ...(teamRows.some(row => !row.section) && names.length ? [new Option('No section', 'none')] : []))
  picker.value = teamSection
  const shown = teamShown()
  const people = new Set(shown.map(row => row.id))
  $('teamRegisterSummary').textContent = shown.length ? `${shown.length} entries · ${people.size} employee${people.size === 1 ? '' : 's'}` : 'No entries for this period.'
  $('teamEmployees').replaceChildren(...[...people].map(id => Object.assign(document.createElement('option'), { value: id })))
  for (const row of shown) {
    const item = document.createElement('div')
    item.className = `register-row${row.photo ? ' with-photo' : ''}`
    if (row.photo) {
      const image = document.createElement('img')
      image.className = 'proof'
      image.loading = 'lazy'
      image.alt = `Attendance photo of ${row.id}`
      image.dataset.photo = row.photo
      const link = photoLinks.get(row.photo)
      if (link) image.src = link
      image.addEventListener('error', refreshPhotos)
      image.addEventListener('click', () => {
        if (photoLinks.has(row.photo) && Date.now() < photoLinksUntil) window.open(photoLinks.get(row.photo), '_blank')
        else { refreshPhotos(); message('Loading the photo. Tap it again in a moment.', 2500) }
      })
      item.append(image)
    }
    // Line 1: who and Log in/out; line 2: when, where and from which phone.
    item.classList.add('team-row')
    const who = document.createElement('strong')
    who.textContent = row.name ? `${row.id} · ${row.name}` : row.id
    const log = document.createElement('span')
    log.className = `log ${row.action}`
    log.textContent = row.action === 'weekoff' ? 'WEEK OFF' : row.action === 'out' ? 'LOG OUT' : 'LOG IN'
    const place = document.createElement('small')
    const sectionText = row.section ? (row.sub ? `${row.section} › ${row.sub}` : row.section) : ''
    place.textContent = [`${row.date || ''} ${(row.clock || '').slice(0, 5)}`.trim(), sectionText, row.place || row.address || (row.action === 'weekoff' ? 'No GPS in Week Off' : 'No location'), row.device].filter(Boolean).join(' · ')
    item.append(who, log, place)
    if (row.status && row.action !== 'weekoff') { const status = document.createElement('em'); status.className = 'status-chip'; status.textContent = row.status; item.append(status) }
    list.append(item)
  }
  $('exportTeamRegister').disabled = !shown.length
}
$('teamSectionFilter').addEventListener('change', () => { teamSection = $('teamSectionFilter').value; renderTeamRegister() })
$('openTeamRegister').addEventListener('click', async () => {
  managerId = $('managerId').value.trim().toUpperCase()
  managerPin = $('managerPin').value.trim()
  if (!/^\d{6}$/.test(managerPin)) { $('managerStatus').textContent = 'Enter your 6-digit PIN.'; return }
  $('managerStatus').textContent = 'Opening…'
  teamPeriod = 1
  for (const button of document.querySelectorAll('[data-period]')) button.setAttribute('aria-pressed', String(button.dataset.period === '1'))
  $('teamEmployeeFilter').value = ''
  if (await loadTeamRegister()) {
    try { localStorage.setItem(managerIdKey, managerId) } catch {}   // the ID only, never the PIN
    $('managerId').value = managerId
    $('managerStatus').textContent = ''
    $('attendanceHub').close()
    $('teamRegisterSheet').showModal()
  } else $('managerStatus').textContent = $('teamRegisterSummary').textContent
})
for (const button of document.querySelectorAll('[data-period]')) {
  button.addEventListener('click', () => {
    teamPeriod = Number(button.dataset.period)
    for (const other of document.querySelectorAll('[data-period]')) other.setAttribute('aria-pressed', String(other === button))
    loadTeamRegister()
  })
}
$('teamEmployeeFilter').addEventListener('change', loadTeamRegister)
$('teamRegisterSheet').addEventListener('close', () => { for (const id of ['pinSheet', 'managersSheet']) if ($(id).open) $(id).close(); managerId = managerPin = ''; teamRows = []; photoLinks = new Map(); photoLinksUntil = 0; teamSection = 'all'; $('teamRegisterList').replaceChildren() })
// The export is written in the owner's record first, which also checks that this manager still has access.
$('exportTeamRegister').addEventListener('click', async () => {
  const rows = teamShown().slice().reverse()
  $('exportTeamRegister').disabled = true
  try {
    await teamCall('geoziptag_note_export', { ...asManager(), p_entries: rows.length })
    await exportCsv(`GeoZipTag-team-${team.code}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Time', 'Employee ID', 'Name', 'Section', 'Sub-section', 'Log', 'Status', 'Place', 'Address', 'Latitude', 'Longitude', 'Photo', 'Phone'],
      rows.map(row => [row.date, row.clock, row.id, row.name, row.section || '', row.sub || '', logWord(row.action), row.status,
        row.place, row.address, row.lat?.toFixed?.(6), row.lon?.toFixed?.(6), row.photo ? 'Yes' : '', row.device]))
  } catch (error) { $('teamRegisterSummary').textContent = `Not exported. ${error.message}` }
  finally { $('exportTeamRegister').disabled = !teamShown().length }
})

// ---- The owner's Managers page: the organisation's name, who can open the register, and the record ----
const when = (time) => new Date(time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const recordText = {
  open: () => 'opened the register', export: (line) => `exported ${line.entries} entr${line.entries === 1 ? 'y' : 'ies'}`,
  add: (line) => `added ${line.about}`, remove: (line) => `removed ${line.about}`, new_pin: (line) => `gave ${line.about} a new PIN`,
  change_pin: () => 'changed their own PIN', organisation: (line) => `named the organisation ${line.about}`
}
async function ownerCall(p_do, more, done = '') {   // every answer is the page as it now stands
  $('managersStatus').textContent = p_do === 'show' ? 'Loading…' : 'Saving…'
  try {
    renderManagers(await teamCall('geoziptag_owner', { p_code: team.code, p_pin: managerPin, p_do, ...more }))
    $('managersStatus').textContent = done
    return true
  } catch (error) {
    $('managersStatus').textContent = error.message
    return false
  } finally { if (p_do !== 'show') $('managersSheet').scrollTop = 0 }   // the answer is at the top
}
function renderManagers(page) {
  $('organisationName').value = page.organisation || ''
  if ((page.organisation || undefined) !== team.organisation) joinedTeam({ ...team, organisation: page.organisation })
  $('managersList').replaceChildren(managerRow({ name: 'You', about: 'Owner' }), ...page.managers.map(manager => managerRow({
    ...manager, about: [manager.id, manager.locked ? 'locked for 15 minutes after wrong PINs' : manager.opened ? `last opened ${when(manager.opened)}` : 'not opened yet'].join(' · ')
  })))
  $('registerRecord').replaceChildren(...(page.record.length ? page.record.map(line => {
    const row = el('div', 'record-row')
    row.append(el('span', '', `${line.id ? `${line.who} (${line.id})` : 'Owner'} ${recordText[line.action]?.(line) || line.action}`), el('small', '', when(line.at)))
    return row
  }) : [el('p', 'register-empty', 'Nothing yet.')]))
}
function managerRow({ id, name, about }) {
  const row = el('div', 'manager-row'), text = el('div')
  text.append(el('strong', '', name), el('small', '', about))
  row.append(text)
  if (!id) return row
  const newPin = el('button', '', 'New PIN'), remove = el('button', 'remove', 'Remove')
  newPin.type = remove.type = 'button'
  newPin.setAttribute('aria-label', `New PIN for ${name}`); remove.setAttribute('aria-label', `Remove ${name}`)
  newPin.addEventListener('click', () => openPinSheet({ id, name }))
  remove.addEventListener('click', () => {
    if (confirm(`Remove ${name} (${id})? Their PIN stops working at once.`)) ownerCall('remove', { p_id: id }, `${name} can no longer open the register.`)
  })
  row.append(newPin, remove)
  return row
}
$('openManagers').addEventListener('click', () => {
  $('managersList').replaceChildren(); $('registerRecord').replaceChildren()
  $('managersSheet').showModal()
  ownerCall('show')
})
$('organisationForm').addEventListener('submit', event => {
  event.preventDefault()
  ownerCall('organisation', { p_name: $('organisationName').value.trim() }, 'Saved. Staff see this name before they join.')
})
$('addManagerForm').addEventListener('submit', async event => {
  event.preventDefault()
  const name = $('addManagerName').value.trim(), id = $('addManagerId').value.trim().toUpperCase(), pin = $('addManagerPin').value.trim()
  if (await ownerCall('add', { p_name: name, p_id: id, p_new_pin: pin }, `Added. Tell ${name} three things: the team code ${team.code}, the manager ID ${id} and the PIN you chose.`)) $('addManagerForm').reset()
})

// One sheet for a new PIN: your own (asks for the PIN you have now), or one the owner gives a manager.
let pinFor
function openPinSheet(manager) {
  pinFor = manager
  $('pinForm').reset()
  $('pinTitle').textContent = manager ? `New PIN for ${manager.name}` : 'Change my PIN'
  $('pinOwn').hidden = $('pinAgainRow').hidden = !!manager
  $('pinNew').type = manager ? 'text' : 'password'   // the owner has to read it out to the manager
  $('pinSheetStatus').textContent = manager ? 'Their old PIN stops working. Tell them the new one.' : ''
  $('pinSheet').showModal()
}
$('changeMyPin').addEventListener('click', () => openPinSheet())
$('pinForm').addEventListener('submit', async event => {
  event.preventDefault()
  const say = (text) => { $('pinSheetStatus').textContent = text }, next = $('pinNew').value.trim()
  if (!/^\d{6}$/.test(next)) { say('The new PIN must be 6 digits.'); return }
  if (pinFor) {
    const { id, name } = pinFor
    $('pinSheet').close()
    ownerCall('new_pin', { p_id: id, p_new_pin: next }, `${name} has a new PIN. Tell them.`)
    return
  }
  if (next !== $('pinAgain').value.trim()) { say('The two new PINs are not the same.'); return }
  say('Saving…')
  try {
    await teamCall('geoziptag_change_pin', { ...asManager(), p_pin: $('pinNow').value.trim(), p_new_pin: next })
    managerPin = next
    $('registerPinHint').hidden = false
    $('registerPinHint').textContent = 'Your PIN is changed. Use the new one from now on.'
    $('pinSheet').close()
  } catch (error) { say(error.message) }
})
$('pinSheet').addEventListener('close', () => $('pinForm').reset())
try { $('managerId').value = localStorage.getItem(managerIdKey) || '' } catch {}
updateTeamSummary()

// ---- Photo / Video modes (slide sideways on the camera, or tap the label) ----
// Video records the camera picture with the live stamp drawn on every frame (its clock keeps running) and the
// sound, using the browser camera; photos keep the phone's own camera.
let modeSwipedAt = 0, recording
const videoCapable = typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream &&
  !!navigator.mediaDevices?.getUserMedia && (!hostSaves || typeof android.videoBegin === 'function')
$('modeSwitch').querySelector('[data-mode="video"]').hidden = !videoCapable

function centreMode() {
  const track = $('modeTrack'), active = track.querySelector('[aria-pressed=true]')
  if (!active) return
  // Measured inside the track (both rectangles move together with the track's own transform).
  const centre = active.getBoundingClientRect().left - track.getBoundingClientRect().left + active.offsetWidth / 2
  track.style.transform = `translateX(${track.offsetWidth / 2 - centre}px)`
}
document.fonts?.ready.then(centreMode)   // the labels change width when the app font arrives
function setMode(mode) {
  if (recording || busy || mode === captureMode || (mode === 'video' && !videoCapable)) return
  captureMode = mode
  haptic()
  for (const button of $('modeTrack').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
  document.body.classList.toggle('video-mode', mode === 'video')
  $('shutter').setAttribute('aria-label', mode === 'video' ? 'Record video' : 'Take photo')
  centreMode()
  cancelCountdown()
  if (stream || !$('start').hidden) startCamera(facing, { soft: !!stream })
}
for (const button of $('modeTrack').querySelectorAll('button')) button.addEventListener('click', () => setMode(button.dataset.mode))
window.addEventListener('resize', centreMode)
setTimeout(centreMode)
{
  const area = video.parentElement
  let swipe
  area.addEventListener('pointerdown', event => {
    if (area.classList.contains('photo-review') || event.target.closest('button, .exposure-control')) return
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() }
  })
  area.addEventListener('pointerup', event => {
    if (!swipe || swipe.id !== event.pointerId || pinch || touchPoints.size > 1) { swipe = undefined; return }
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y, quick = performance.now() - swipe.time < 700
    swipe = undefined
    if (quick && Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      modeSwipedAt = Date.now()
      setMode(dx < 0 ? 'video' : 'photo')
    }
  })
  area.addEventListener('pointercancel', () => { swipe = undefined })
}
// The Photo / Video capsule itself is slidable too (like the iPhone camera): a short swipe on it changes the mode.
{
  const strip = $('modeSwitch')
  let start
  strip.addEventListener('pointerdown', event => { start = { id: event.pointerId, x: event.clientX, y: event.clientY } })
  strip.addEventListener('pointerup', event => {
    if (!start || start.id !== event.pointerId) { start = undefined; return }
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    start = undefined
    if (Math.abs(dx) > 20 && Math.abs(dx) > 1.5 * Math.abs(dy)) setMode(dx < 0 ? 'video' : 'photo')
  })
  strip.addEventListener('pointercancel', () => { start = undefined })
}

const recordingFormats = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
function toggleRecording() {
  if (recording) stopRecording()
  else startRecording()
}
async function startRecording() {
  if (recording || busy || !stream || stream.native || !video.videoWidth) return
  const crop = cropToShape(video.videoWidth, video.videoHeight)
  const fit = Math.min(1, 1920 / Math.max(crop.width, crop.height))
  const even = (value) => Math.max(2, Math.round(value * fit / 2) * 2)
  const canvas = document.createElement('canvas'), stampLayer = document.createElement('canvas')
  canvas.width = stampLayer.width = even(crop.width)
  canvas.height = stampLayer.height = even(crop.height)
  const context = canvas.getContext('2d', { alpha: false })
  let snapshot = noGps() ? undefined : manualFix || currentFix()
  if (snapshot && !snapshot.name && placeLabel) snapshot = { ...snapshot, name: placeLabel }
  const place = snapshot && placeReady(snapshot) ? placeCache.result : {}
  const note = stampNote
  const attendance = currentAttendance()
  const drawLayer = () => {
    stampLayer.getContext('2d').clearRect(0, 0, stampLayer.width, stampLayer.height)
    drawStamp(stampLayer, { snapshot, date: new Date(), picked: false, address: place.address, map: place.map, note, attendance })
  }
  drawLayer()
  const mirrored = facing === 'user' && preferences.mirrorFront
  const state = { started: Date.now(), date: new Date(), snapshot, address: place.address, note, chunks: [], canvas }
  const drawFrame = () => {
    if (mirrored) context.setTransform(-1, 0, 0, 1, canvas.width, 0)
    context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height)
    if (mirrored) context.setTransform(1, 0, 0, 1, 0, 0)
    context.drawImage(stampLayer, 0, 0)
  }
  drawFrame()
  state.frames = setInterval(drawFrame, 1000 / 30)
  state.stampTimer = setInterval(drawLayer, 1000)
  // A thumbnail from the first frame.
  const thumb = document.createElement('canvas')
  thumb.width = thumb.height = 144
  const scale = Math.max(144 / canvas.width, 144 / canvas.height)
  thumb.getContext('2d').drawImage(canvas, (144 - canvas.width * scale) / 2, (144 - canvas.height * scale) / 2, canvas.width * scale, canvas.height * scale)
  state.thumbBlob = await new Promise(resolve => thumb.toBlob(resolve, 'image/jpeg', 0.82))

  if (attendance) state.attendance = attendance
  const output = canvas.captureStream(30)
  for (const track of stream.getAudioTracks()) output.addTrack(track)
  state.mimeType = recordingFormats.find(type => MediaRecorder.isTypeSupported?.(type)) || ''
  try {
    state.recorder = new MediaRecorder(output, { ...(state.mimeType ? { mimeType: state.mimeType } : {}), videoBitsPerSecond: 8_000_000 })
  } catch {
    clearInterval(state.frames); clearInterval(state.stampTimer)
    message('Video recording is unavailable on this phone.', 4000)
    return
  }
  state.recorder.ondataavailable = event => { if (event.data?.size) state.chunks.push(event.data) }
  state.recorder.start(1000)
  recording = state
  $('shutter').classList.add('recording')
  $('shutter').setAttribute('aria-label', 'Stop recording')
  for (const id of ['switchCamera', 'cameraPanelButton', 'lastPhotoButton']) $(id).disabled = true
  for (const button of $('modeTrack').querySelectorAll('button')) button.disabled = true
  $('recordClock').textContent = '00:00'
  $('recordTime').hidden = false
  state.clock = setInterval(() => {
    const seconds = Math.floor((Date.now() - state.started) / 1000)
    $('recordClock').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  }, 250)
}
async function stopRecording() {
  const state = recording
  if (!state) return
  recording = undefined
  const stopped = new Promise(resolve => { state.recorder.onstop = resolve })
  state.recorder.stop()
  await stopped
  clearInterval(state.frames); clearInterval(state.stampTimer); clearInterval(state.clock)
  $('recordTime').hidden = true
  $('shutter').classList.remove('recording')
  $('shutter').setAttribute('aria-label', 'Record video')
  for (const id of ['switchCamera', 'cameraPanelButton']) $(id).disabled = false
  for (const button of $('modeTrack').querySelectorAll('button')) button.disabled = false
  const type = (state.recorder.mimeType || state.mimeType || 'video/webm').split(';')[0]
  const blob = new Blob(state.chunks, { type })
  const proof = state.attendance ? proofCopy(state.canvas) : undefined   // the last frame, before the canvas is freed
  state.canvas.width = state.canvas.height = 0
  if (!blob.size) { message('The video could not be recorded.', 4000); showThumbnail(lastPhoto); return }
  const name = `GeoZipTag-${state.date.toISOString().replace(/[:.]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`
  const entry = {
    kind: 'video', jpeg: blob, thumbBlob: state.thumbBlob, date: state.date, snapshot: state.snapshot, address: state.address,
    note: state.note, name, saved: false, url: URL.createObjectURL(blob),
    thumb: state.thumbBlob ? URL.createObjectURL(state.thumbBlob) : undefined, shareFile: new File([blob], name, { type })
  }
  rememberPhoto(entry)
  showThumbnail(entry, true)
  if (state.attendance) recordAttendance(state.attendance, { date: state.date, snapshot: state.snapshot, address: state.address, file: name, photo: proof })
  if (hostSaves) {
    entry.saved = true
    entry.saving = sendVideo(name, blob, 'save')
    photoStore.put(entry)
  } else message('Video ready · tap the thumbnail to save or share', 3500)
}
document.addEventListener('visibilitychange', () => { if (document.hidden && recording) stopRecording() })

// The app receives a video in pieces (base64 travels through the bridge), then saves or shares it.
const pendingVideos = new Map()
window.onVideoSaved = (name, ok) => {
  pendingVideos.get(name)?.(ok)
  pendingVideos.delete(name)
  if (!ok) message('Could not save the video to the gallery.', 5000)
}
async function sendVideo(name, blob, action) {
  const id = `video${Date.now()}`
  const piece = 786432   // a multiple of 3, so the pieces' base64 joins up
  android.videoBegin(id, name)
  for (let offset = 0; offset < blob.size; offset += piece) {
    const data = await readPhotoData(blob.slice(offset, offset + piece))
    android.videoChunk(id, data.slice(data.indexOf(',') + 1))
  }
  const done = action === 'save'
    ? new Promise(resolve => { pendingVideos.set(name, resolve); setTimeout(() => resolve(false), 180000) })
    : Promise.resolve(true)
  android.videoEnd(id, action)
  return done
}

// ---- Camera settings tray: Ratio, Grid, Timer, Focus, Mirror, Level, Add text ----
function setCameraPanel(open) {
  $('cameraPanel').hidden = !open
  $('cameraPanelButton').setAttribute('aria-expanded', String(open))
  if (open) refreshCameraPanel()
}
function refreshCameraPanel() {
  $('ratioValue').textContent = preferences.aspect
  $('tapValue').textContent = preferences.tapAction === 'capture' ? 'Tap to shoot' : 'Tap to focus'
  $('tapTile').classList.toggle('on', preferences.tapAction === 'capture')
  $('mirrorTile').setAttribute('aria-pressed', String(preferences.mirrorFront))
  $('levelTile').setAttribute('aria-pressed', String(preferences.showLevel))
  $('noteValue').textContent = stampNote ? 'Added' : 'On the stamp'
  $('noteTile').classList.toggle('on', !!stampNote)
}
$('cameraPanelButton').addEventListener('click', () => setCameraPanel($('cameraPanel').hidden))
document.addEventListener('pointerdown', event => {
  if (!$('cameraPanel').hidden && !event.target.closest('#cameraPanel, #cameraPanelButton')) setCameraPanel(false)
})
$('ratioTile').addEventListener('click', () => {
  preferences.aspect = { '16:9': '4:3', '4:3': '1:1', '1:1': '16:9' }[preferences.aspect] || '16:9'
  $('photoShape').value = preferences.aspect
  savePreferences()
  layoutFrame()
  refreshCameraPanel()
})
$('tapTile').addEventListener('click', () => {
  preferences.tapAction = preferences.tapAction === 'capture' ? 'focus' : 'capture'
  $('tapAction').value = preferences.tapAction
  savePreferences()
  refreshCameraPanel()
})
$('mirrorTile').addEventListener('click', () => {
  preferences.mirrorFront = !preferences.mirrorFront
  savePreferences()
  refreshCameraPanel()
})
$('noteTile').addEventListener('click', () => {
  setCameraPanel(false)
  $('locationTools').showModal()
  setTimeout(() => $('stampNote').focus(), 50)
})

// Level: a line that stays level with the horizon (from the motion sensor) and turns yellow when straight.
function onMotion(event) {
  const g = event.accelerationIncludingGravity
  if (!g || g.x == null || g.y == null) return
  let angle = Math.atan2(g.x, g.y) * 180 / Math.PI
  if (angle > 90) angle -= 180   // iOS reports the opposite sign
  else if (angle < -90) angle += 180
  const line = $('levelLine')
  line.style.transform = `rotate(${angle.toFixed(1)}deg)`
  line.classList.toggle('straight', Math.abs(angle) < 1.5)
}
async function applyLevel() {
  const on = preferences.showLevel
  $('levelLine').hidden = !on
  window.removeEventListener('devicemotion', onMotion)
  if (on) window.addEventListener('devicemotion', onMotion)
}
$('levelTile').addEventListener('click', async () => {
  preferences.showLevel = !preferences.showLevel
  // iPhones ask once for motion access; this tap is the permission gesture.
  if (preferences.showLevel && /iPhone|iPad|iPod/.test(navigator.userAgent) && typeof DeviceMotionEvent?.requestPermission === 'function') {
    try { if (await DeviceMotionEvent.requestPermission() !== 'granted') preferences.showLevel = false } catch { preferences.showLevel = false }
  }
  savePreferences()
  applyLevel()
  refreshCameraPanel()
})
applyLevel()

// Volume buttons as a shutter (apps only): the app passes presses on while this is on.
function applyVolumeShutter() {
  try { android?.setVolumeShutter?.(preferences.volumeShutter) } catch {}
}
$('volumeShutterRow').hidden = typeof android?.setVolumeShutter !== 'function'
window.onHardwareShutter = () => {
  if (!video.hidden && $('review').hidden && !document.querySelector('dialog[open]') && !busy) $('shutter').click()
}
applyVolumeShutter()

// Photo shape: the long side over the short side; the photo keeps the camera's orientation.
const shapeRatios = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1 }
const shapeRatio = () => shapeRatios[preferences.aspect] || 16 / 9
function cropToShape(width, height) {
  const ratio = shapeRatio()
  const target = height >= width ? 1 / ratio : ratio   // width / height
  let cropWidth = width, cropHeight = height
  if (width / height > target) cropWidth = Math.round(height * target)
  else cropHeight = Math.round(width / target)
  return { x: Math.round((width - cropWidth) / 2), y: Math.round((height - cropHeight) / 2), width: cropWidth, height: cropHeight }
}

// ---- Sharing a photo or video with its place (start) ----
// The Google Maps address of a place: used by the QR codes, the map on the live stamp, and shared photos.
function mapsLink({ lat, lon }) {
  const link = new URL('https://www.google.com/maps/search/')
  link.search = new URLSearchParams({ api: '1', query: `${lat.toFixed(6)},${lon.toFixed(6)}` })
  return link.toString()
}
// The words that go with a shared photo or video. Nothing when it has no place (Week Off, "Timestamp only", no GPS).
function shareTextFor(entry) {
  const { lat, lon } = entry.snapshot || {}
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined
  return `Location: ${mapsLink({ lat, lon })}`
}
// iPhone, iPad and Mac: when a photo is shared together with words, WhatsApp there can drop the photo and send only the
// words (WebKit bug 251500), so the photo goes alone and the link is copied for pasting as the caption.
const appleShare = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)
// How the link travels: 'app' (the Android app adds it, 1.34 and later), 'web' (the browser adds it) or 'copy'.
function shareTextRoute(entry, text) {
  if (hostSaves) return typeof android.setShareText === 'function' ? 'app' : 'copy'
  if (appleShare) return 'copy'
  try { return navigator.canShare?.({ files: [entry.shareFile], text }) ? 'web' : 'copy' } catch { return 'copy' }
}
async function copyWords(text) {
  try { await navigator.clipboard.writeText(text); return } catch {}
  // Some Android web views refuse the call above; the older way still works there.
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true   // no keyboard
  field.style.cssText = 'position:fixed;top:0;opacity:0'
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  if (!copied) throw new Error('not copied')
}
async function sharePhoto(entry, automatic = false) {
  if (!entry) return
  const text = shareTextFor(entry)
  const route = text && shareTextRoute(entry, text)
  // Started before sharing, while the tap still counts as permission to copy.
  if (route === 'copy') {
    copyWords(text).then(() => message('Maps link copied. Paste it with the photo.', 8000), () => {})
  }
  try {
    if (route === 'app') android.setShareText(entry.name, text)
    if (hostSaves && entry.kind === 'video') await sendVideo(entry.name, entry.jpeg, 'share')
    else if (hostSaves) await exportToAndroid('share', entry.name, entry.jpeg)
    else await navigator.share(route === 'web' ? { files: [entry.shareFile], text } : { files: [entry.shareFile] })
  } catch (error) {
    // Right after the shutter a browser may refuse to open sharing; the photo view's Share still works.
    if (automatic) message('Photo saved. Open it from the thumbnail to share.', 3500)
    else if (error.name !== 'AbortError') message('Sharing is unavailable. Use Save photo instead.')
  }
}
// ---- Sharing a photo or video with its place (end) ----

// How fast this phone makes JPEGs: milliseconds per megapixel, the median of the last few photos (one slow moment is ignored).
// Some phones need about a second per megapixel, which makes a 12 MP photo take 13 s. The next photos are then fitted to
// about ENCODE_TARGET_MS, never below 1.5 MP. "Full size" in Settings turns this off.
const ENCODE_TARGET_MS = 2500, ENCODE_MIN_PIXELS = 1.5e6
const encodeKeys = { page: 'geoziptagEncodeSpeed', phone: 'geoziptagPhoneSpeed' }   // 'page': the web view makes the JPEG; 'phone': the Android app does
const encodeSamples = {}
for (const [kind, key] of Object.entries(encodeKeys)) { encodeSamples[kind] = loadJson(key, []); if (!Array.isArray(encodeSamples[kind])) encodeSamples[kind] = [] }
const encodeMsPerMP = (kind = 'page') => {
  const list = encodeSamples[kind].filter(Number.isFinite).sort((a, b) => a - b)
  return list.length ? Math.max(1, list[Math.floor(list.length / 2)]) : 0
}
function speedFit(pixels, kind = 'page') {
  const speed = encodeMsPerMP(kind)
  if (!speed || preferences.quality === 'full' || !pixels) return 1
  return Math.min(1, Math.sqrt(Math.max(ENCODE_MIN_PIXELS, ENCODE_TARGET_MS / speed * 1e6) / pixels))
}
function learnSpeed(kind, ms, megapixels) {
  if (!(megapixels >= 0.5)) return
  encodeSamples[kind] = [...encodeSamples[kind], ms / megapixels].slice(-5)
  try { localStorage.setItem(encodeKeys[kind], JSON.stringify(encodeSamples[kind])) } catch {}
  updateQualityHint()
}
async function exportTimed(canvas) {
  const started = performance.now()
  const blob = await exportJpeg(canvas)
  if (blob) learnSpeed('page', performance.now() - started, canvas.width * canvas.height / 1e6)
  return blob
}
function updateQualityHint() {
  const speed = encodeMsPerMP(phoneStamping() ? 'phone' : 'page'), limit = speed && preferences.quality !== 'full' ? Math.max(ENCODE_MIN_PIXELS, ENCODE_TARGET_MS / speed * 1e6) / 1e6 : 0
  $('qualityHint').textContent = limit && limit < 12 ? `This phone is slow at saving big pictures, so photos are fitted to about ${limit.toFixed(1)} megapixels (saving takes about ${Math.max(ENCODE_TARGET_MS / 1000, speed * limit / 1000).toFixed(1)} s). Choose Full size to turn this off.` : ''
  $('qualityHint').hidden = !$('qualityHint').textContent
}
function exportJpeg(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', preferences.quality === 'standard' ? 0.85 : 0.94))
}

// Hold the shutter to record a video (let go to stop), then the camera returns to Photo. A normal tap still takes a photo.
{
  const shutter = $('shutter')
  let holdTimer, holding = false, down = false
  const waitFor = async (ready, ms) => { const end = Date.now() + ms; while (Date.now() < end && !ready()) await new Promise(r => setTimeout(r, 100)); return ready() }
  shutter.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    down = true
    if (captureMode !== 'photo' || recording || busy || !videoCapable || countdownTimer !== undefined) return
    holdTimer = setTimeout(async () => {
      holding = true
      holdSuppressClick = true
      shutter.classList.add('holding')
      haptic()
      setMode('video')   // the camera restarts in video mode; recording starts as soon as it is ready
      if (await waitFor(() => stream && !stream.native && video.videoWidth > 0 && !busy, 6000) && down && holding) { startRecording(); haptic() }
    }, 450)
  })
  const release = async () => {
    down = false
    clearTimeout(holdTimer)
    if (!holding) return
    holding = false
    shutter.classList.remove('holding')
    if (recording) await stopRecording()
    await waitFor(() => !recording && !busy, 4000)
    setMode('photo')
    setTimeout(() => { holdSuppressClick = false }, 300)
  }
  shutter.addEventListener('pointerup', release)
  shutter.addEventListener('pointercancel', release)
  shutter.addEventListener('contextmenu', event => { if (holding) event.preventDefault() })   // no menu while holding on a touch screen
}
let holdSuppressClick = false
$('shutter').addEventListener('click', () => {
  if (holdSuppressClick) { holdSuppressClick = false; return }   // the release of a hold is not a tap
  if (captureMode === 'video') { toggleRecording(); return }
  if (countdownTimer !== undefined) cancelCountdown()
  else requestCapture(takeLivePhoto)
})
file.addEventListener('change', async () => {
  const image = file.files?.[0]
  file.value = ''
  const request = phoneRequest
  const metadata = phoneMetadata
  const savedPickerFix = pickerFix
  phoneRequest = phoneMetadata = pickerFix = undefined
  if (!image) return

  const cameraPhoto = metadata?.camera && Number.isFinite(metadata.takenAt)
  const weekOff = preferences.template === 'weekoff'
  // Not a Week Off photo: it must be one the phone's camera has just taken (the app reports when). A picture from the
  // gallery, a file or an old photo is refused, so it cannot be stamped with today's time or logged as attendance.
  if (!weekOff && !(cameraPhoto && Math.abs(Date.now() - metadata.takenAt) <= 120000)) {
    $('start').hidden = true
    message(liveOnlyText, 5000)
    if (request?.resume) startLiveCamera()
    return
  }
  const date = cameraPhoto ? new Date(metadata.takenAt) : new Date()
  let snapshot = request ? undefined : freshFix(savedPickerFix)
  if (request?.withLocation) {
    if (request.snapshot?.manual) snapshot = request.snapshot
    else if (cameraPhoto) {
      if (Number.isFinite(metadata.lat) && Number.isFinite(metadata.lon)) {
        snapshot = { lat: metadata.lat, lon: metadata.lon }
      } else if (request.snapshot && Math.abs(date.getTime() - request.snapshot.timestamp) <= 60000) {
        snapshot = request.snapshot
      }
    }
  }
  const url = URL.createObjectURL(image)
  try {
    await capture(await loadImage(url), !cameraPhoto, snapshot, {
      date, imageFile: true, phoneMode: request?.withLocation, withAttendance: weekOff
    })
  } catch { message('This image could not be opened. Try a JPEG or PNG photo.') }
  finally { URL.revokeObjectURL(url) }
})
$('retake').addEventListener('click', closePhotoView)
window.addEventListener('pagehide', () => {
  stopCamera()
  if (!$('controls').hidden) $('start').hidden = false
  resetStart()
  if (watchId !== undefined) stopLocation()
  clearGpsChoice()
})

$('stampNote').addEventListener('input', (event) => {
  setTimeout(refreshCameraPanel)
  stampNote = event.target.value.trim()
})

$('placeLabel').addEventListener('input', (event) => {
  placeLabel = event.target.value.trim()
  $('placeLabelPreview').textContent = placeLabel
  $('placeLabelPreview').hidden = !placeLabel
})

function updateTemplateLabel() {
  setTimeout(renderLiveStamp)
  syncWeekoffUi()
  prefetchPlace(manualFix || currentFix())
  $('chosenTemplate').textContent = { satellite: 'Satellite', attendance: 'Attendance', qr: 'QR Location', weekoff: 'Week Off', group: 'Group' }[preferences.template]
  for (const tab of document.querySelectorAll('[data-template]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.template === preferences.template))
  }
  if (typeof centerStylePill === 'function') centerStylePill()
  $('startWithoutLocation').hidden = noGps()
  updateLocationMapAction()
  if (!busy) resetStart()
}
updateTemplateLabel()

window.geoziptagDemo = {
  get on() { return demoOn },
  load(data) {
    employees = data.employees; register = data.register; sections = data.sections; shifts = data.shifts
    team = null; teamQueue = []; passports = {}
    selectedEmployeeId = employees.me; logOverride = undefined; wheelSec = 'all'; wheelSub = ''
    Object.assign(preferences, { reviewAfter: true, shareAfter: false, teamSend: 'hold', aspect: '16:9' })
    timestampOnly = false
    demoAt = data.start
    placeCache = placeEntry(demoFix)   // the demo place (no network), instead of the real one
    renderLiveStamp()
  },
  begin(data) {
    if (demoOn) return
    demoOn = true
    const keep = (key) => typeof key === 'string' && /^(geoziptag|geostamp)/.test(key)
    const setItem = Storage.prototype.setItem, removeItem = Storage.prototype.removeItem
    Storage.prototype.setItem = function (key, value) { if (this === localStorage && keep(key)) return; return setItem.call(this, key, value) }
    Storage.prototype.removeItem = function (key) { if (this === localStorage && keep(key)) return; return removeItem.call(this, key) }
    this.restore = () => { Storage.prototype.setItem = setItem; Storage.prototype.removeItem = removeItem }
    this.load(data)
  },
  async settle() {   // between chapters: nothing open, nothing busy
    while (busy) await new Promise(r => setTimeout(r, 50))
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
    if (!$('review').hidden) closePhotoView()
    toastHide($('undoToast'))
  },
  setClock(at) { demoAt = at; renderLiveStamp() },
  async photo(url, at) {
    demoAt = at; demoCapturing = true
    try { await capture(await loadImage(url), false, demoFix, { date: new Date(at), imageFile: true, phoneMode: true }) }
    finally { demoCapturing = false }
  },
  end() { this.restore?.(); location.reload() }
}
// Tour with demo people (Settings). It plays the app like a person would: it moves a finger to a button, presses the real
// button, and goes through every style with made-up people and AI-generated photos. Nothing is saved, shared or sent: while it
// runs the app keeps everything in memory only (see geoziptagDemo in camera.js), and when it ends the page reloads with the
// user's own data exactly as it was.
const tourSpeed = () => Number.isFinite(window.__tourSpeed) ? window.__tourSpeed : 1

function tourData(start, before = 0) {
  const morning = { id: 'demo-morning', name: 'Demo · Morning', start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5, 6] }
  const person = (n, name, section) => ({ id: `DEMO00${n}`, name: `Demo · ${name}`, section, shift: morning })
  const two = (v) => String(v).padStart(2, '0')
  const entry = (daysAgo, id, name, section, action, clock, status, extra) => {
    const day = new Date(start); day.setDate(day.getDate() - daysAgo)
    const [h, m, sec] = clock.split(':').map(Number); day.setHours(h, m, sec, 0)
    return { id, name, section, action, time: day.toISOString(), date: `${two(day.getDate())}/${two(day.getMonth() + 1)}/${day.getFullYear()}`, clock, place: 'Demo Office', status, ...extra }
  }
  const anita = 'Demo · Anita Rao', ravi = 'Demo · Ravi Kumar', meena = 'Demo · Meena Iyer', karan = 'Demo · Karan Singh', divya = 'Demo · Divya Nair'
  // Yesterday's rows are always there (oldest first, so today starts with Log in); each chapter adds today's rows as it is played.
  const rows = [entry(1, 'DEMO001', anita, 'demo-office', 'in', '08:57:30', 'ON TIME'), entry(1, 'DEMO001', anita, 'demo-office', 'out', '17:04:12', 'ON TIME')]
  const chapterRows = {
    2: () => [entry(0, 'DEMO001', anita, 'demo-office', 'in', '09:02:00', 'ON TIME')],
    3: () => [entry(0, 'DEMO002', ravi, 'demo-office', 'in', '09:24:00', 'LATE 24 MIN')],
    4: () => [['DEMO001', anita, 'demo-office'], ['DEMO002', ravi, 'demo-office'], ['DEMO003', meena, 'demo-field'], ['DEMO004', karan, 'demo-field']]
      .map(([id, name, section]) => entry(0, id, name, section, 'out', '17:05:00', 'ON TIME', { group: 4 })),
    5: () => [entry(0, 'DEMO005', divya, 'demo-field', 'weekoff', '17:10:00', 'WEEK OFF')]
  }
  for (let chapter = 2; chapter < before; chapter++) rows.push(...(chapterRows[chapter]?.() || []))
  return {
    start,
    sections: [{ id: 'demo-office', name: 'Demo · Office Staff', subs: [] }, { id: 'demo-field', name: 'Demo · Field Team', subs: [] }],
    shifts: [morning, { id: 'demo-night', name: 'Demo · Night', start: '21:00', end: '05:00' }],
    employees: { me: 'DEMO001', list: [person(1, 'Anita Rao', 'demo-office'), person(2, 'Ravi Kumar', 'demo-office'), person(3, 'Meena Iyer', 'demo-field'),
      person(4, 'Karan Singh', 'demo-field'), person(5, 'Divya Nair', 'demo-field')] },
    register: rows
  }
}

async function startTour(api) {
  if (api.on) return
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
  const start = new Date(); start.setHours(8, 50, 0, 0)
  const at = (h, m) => { const d = new Date(start); d.setHours(h, m, 0, 0); return d }
  const asset = (name) => new URL(`assets/${name}`, document.baseURI).href
  api.begin(tourData(start))

  // ---- the tour's own screen furniture: a shield that swallows stray taps, a finger, and a caption card ----
  const root = el('div', 'tour-root'), shield = el('div', 'tour-shield'), finger = el('div', 'tour-finger'), card = el('div', 'tour-card')
  const label = el('p', 'tour-step'), title = el('h2', 'tour-title'), body = el('p', 'tour-text')
  const controls = el('div', 'tour-controls'), backButton = el('button', 'tour-button round', '‹'), pauseButton = el('button', 'tour-button', 'Pause')
  const nextButton = el('button', 'tour-button round', '›'), skipButton = el('button', 'tour-button quiet', 'Skip tour')
  backButton.type = pauseButton.type = nextButton.type = skipButton.type = 'button'
  backButton.setAttribute('aria-label', 'Previous chapter'); nextButton.setAttribute('aria-label', 'Next chapter')
  controls.append(backButton, pauseButton, nextButton, skipButton); card.append(label, title, body, controls); root.append(shield, finger, card)
  root.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite')
  document.body.append(root)
  let paused = false, skipped = false, index = 0, target
  const go = (to) => { target = Math.max(0, Math.min(chapters.length - 1, to)); paused = false; pauseButton.textContent = 'Pause' }
  pauseButton.addEventListener('click', () => { paused = !paused; pauseButton.textContent = paused ? 'Resume' : 'Pause' })
  skipButton.addEventListener('click', () => { skipped = true; paused = false })
  backButton.addEventListener('click', () => go(index - 1))
  nextButton.addEventListener('click', () => go(index + 1))
  let swipeFrom
  for (const surface of [shield, card]) {   // swipe left for the next chapter, right for the previous one
    surface.addEventListener('pointerdown', (event) => { swipeFrom = event.clientX })
    surface.addEventListener('pointerup', (event) => {
      if (swipeFrom === undefined) return
      const moved = event.clientX - swipeFrom; swipeFrom = undefined
      if (Math.abs(moved) > 60) go(index + (moved < 0 ? 1 : -1))
    })
  }
  const host = setInterval(() => {   // an open sheet blocks everything outside it, so the tour moves into the open sheet
    const parent = document.querySelector('dialog[open]') || document.body
    if (root.parentNode !== parent) parent.append(root)
  }, 150)
  const origin = () => { const r = root.getBoundingClientRect(); return { x: r.left, y: r.top } }
  const check = () => { if (skipped) throw new Error('skipped'); if (target !== undefined) throw new Error('jump') }
  const wait = async (ms) => {
    let left = ms * tourSpeed()
    while (left > 0 || paused) { check(); const step = Math.min(left, 100); await new Promise(r => setTimeout(r, paused ? 100 : step)); if (!paused) left -= step }
    check()
  }
  const say = async (heading, text, ms = 3200, where) => {
    title.textContent = heading; body.textContent = text
    card.classList.toggle('low', where === 'low')
    await wait(ms)
  }
  const find = (selector) => typeof selector === 'function' ? selector() : document.querySelector(selector)
  const until = async (selector, limit = 4000) => {
    for (let waited = 0; waited <= limit * Math.max(tourSpeed(), .25); waited += 100) { const node = find(selector); if (node && node.getClientRects().length) return node; await new Promise(r => setTimeout(r, 100)) }
    throw new Error(`The tour could not find ${selector}`)
  }
  // Moves the finger to a real button, taps it, and presses it for real.
  const press = async (selector, { click = true } = {}) => {
    const node = await until(selector)
    const box = node.getBoundingClientRect(), o = origin()
    finger.classList.add('on')
    finger.style.transform = `translate(${box.left + box.width / 2 - o.x - 18}px, ${box.top + box.height / 2 - o.y - 18}px)`
    await wait(750)
    finger.classList.add('tap'); await wait(220)
    if (click) node.click()
    finger.classList.remove('tap'); await wait(450)
  }
  const pill = (name) => `.style-pill[data-template="${name}"]`
  const row = (listId, id) => () => [...document.querySelectorAll(`${listId} > button`)].find(b => b.textContent.includes(id))
  // What the camera "sees" during the tour is the demo photo, not the user's real surroundings.
  const scene = el('img', 'tour-scene'); scene.alt = ''
  $('video').after(scene)   // above the camera picture (a browser camera is opaque), below the live stamp and the controls
  const look = (photo) => { scene.src = asset(photo) }
  const shoot = async (photo, when) => {
    look(photo)
    await press('#shutter', { click: false })
    api.setClock(when)
    await api.photo(asset(photo), when)
    await wait(2200)
  }
  const back = async () => { await press('#retake'); await wait(400) }
  const choose = async (id, log) => {
    await press('#employeeButton'); await wait(500)
    await press(row('#singleList', id))
    if (log) await press(`#groupLog [data-glog="${log}"]`)
    await press('#wheelClose')
  }

  // The chapters are also the YouTube chapters of the tour video. Each one starts from a clean, known state, so the
  // arrows and swipes can go to any of them.
  const chapters = [
    { name: 'Welcome', run: async () => {
      look('stamp-example.jpg')
      await say('Welcome', 'A 2-minute tour with made-up people and AI-generated photos. Nothing is saved or sent, and your own data comes back when it ends. Swipe or use the arrows to move between chapters.', 9000)
    } },
    { name: 'Satellite stamp', run: async () => {
      look('stamp-example.jpg')
      await say('Satellite stamp', 'Every photo can carry the place, address, map, date and time. Pick the Satellite style, then press the shutter.', 2600)
      await press(pill('satellite'))
      await shoot('stamp-example.jpg', at(8, 51))
      await say('There it is', 'The stamp is part of the photo, so anyone can see where and when it was taken.', 3000)
      await back()
    } },
    { name: 'Photo attendance', run: async () => {
      look('demo-anita.jpg')
      await say('Photo attendance', 'Now Attendance: log in or log out with a photo. First, pick who is in front of the camera.', 3000)
      await press(pill('attendance'))
      await choose('DEMO001', 'in')
      await say('Anita logs in', 'The stamp shows her ID, name, LOG IN, the time and the place. ON TIME comes from her shift.', 2400)
      await shoot('demo-anita.jpg', at(9, 2))
      await say('One row in the register', 'Every photo adds a row: date, time, place and ON TIME, LATE or EARLY. You can undo it right after.', 3600)
      await back()
    } },
    { name: 'Late arrival', run: async () => {
      look('demo-ravi.jpg')
      await say('Ravi is late', 'A different person, a later time.', 2000)
      await press(pill('attendance'))
      await choose('DEMO002', 'in')
      await shoot('demo-ravi.jpg', at(9, 24))
      await say('LATE 24 MIN', 'Late and early arrivals are marked for you, using each person’s shift.', 3200)
      await back()
    } },
    { name: 'Group photo', run: async () => {
      look('demo-team.jpg')
      await say('Group photo', 'Several people in one photo? Use Group, tick everyone, and take one photo. Each person gets their own row.', 3400)
      await press(pill('group'))
      await press('#employeeButton'); await wait(500)
      await press('#groupClear')
      for (const id of ['DEMO001', 'DEMO002', 'DEMO003', 'DEMO004']) await press(row('#groupList', id))
      await press('#groupLog [data-glog="out"]')
      await press('#wheelClose')
      await shoot('demo-team.jpg', at(17, 5))
      await say('Group of 4', 'Everyone logs out together at the end of the day: one photo, four register rows, with the names listed under the stamp.', 3600)
      await back()
    } },
    { name: 'Week Off', run: async () => {
      look('stamp-example.jpg')
      await say('Week Off', 'A day off? Choose Week Off. Where the photo was taken does not matter.', 2800)
      await press(pill('weekoff'))
      await choose('DEMO005')
      await shoot('stamp-example.jpg', at(17, 10))
      await say('Marked as week off', 'It goes into the register as WEEK OFF.', 2400)
      await back()
    } },
    { name: 'QR location', run: async () => {
      look('stamp-example.jpg')
      await say('QR location', 'The QR style puts the place in a code, so anyone can scan it.', 2600)
      await press(pill('qr'))
      await shoot('stamp-example.jpg', at(17, 15))
      await back()
    } },
    { name: 'The register', run: async () => {
      await say('The register', 'Open Settings, then the Attendance register, to see everything in one list.', 2800)
      await press('[data-open="settings"]'); await wait(500)
      await press('[data-open="registerSheet"]'); await wait(900)
      await say('Every entry in one place', 'Filter by section, export a CSV for Excel, or send to your team’s shared register.', 4200, 'low')
      await press('#hubClose')
    } },
    { name: 'That is the tour', run: async () => {
      await say('That is the tour', 'The demo people and photos are removed now. Find this tour again in Settings.', 6500)
    } }
  ]

  try {
    while (index < chapters.length) {
      label.textContent = `Chapter ${index + 1} of ${chapters.length} · ${chapters[index].name}`
      try { await chapters[index].run(); index++ }
      catch (error) {
        if (error?.message !== 'jump') throw error
        index = target; target = undefined
        await api.settle()
        api.load(tourData(start, index))
        finger.classList.remove('on')
      }
    }
  } catch (error) {
    if (error?.message !== 'skipped') console.warn(error)
  } finally {
    clearInterval(host)
    scene.remove()
    root.remove()
    api.end()
  }
}

$('settingsTour').addEventListener('click', () => {
  if (demoOn) return
  $('settings').close()
  if ($('controls').hidden) { message('Start the camera first, then open the tour from Settings.', 5000); return }
  startTour(window.geoziptagDemo)
})

$('settingsPhoneCamera').addEventListener('click', () => {
  $('settings').close()
  if (hasPhoneCamera) openPhoneCamera(!noGps() && !timestampOnly)
  else $('fallback').click()
})

function savePreferences() {
  try { localStorage.setItem('geostampPreferences', JSON.stringify(preferences)) } catch {}
}

function updateSharePreference() {
  const highlightShare = (preferences.preferShare || $('save').hidden) && !$('share').hidden
  $('share').classList.toggle('share-primary', highlightShare)
  $('save').classList.toggle('primary', !highlightShare)
  $('save').classList.toggle('secondary', highlightShare)
}

let templateExample

function renderTemplatePreview() {
  const preview = $('templatePreview')
  const canvas = document.createElement('canvas')
  canvas.width = preview.width
  canvas.height = 540
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#424e65')
  gradient.addColorStop(1, '#202937')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (video.videoWidth && stream) {
    const size = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight)
    const width = video.videoWidth * size
    const height = video.videoHeight * size
    ctx.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
  } else {
    if (!templateExample) {
      templateExample = new Image()
      templateExample.addEventListener('load', () => {
        if ($('templates').open) renderTemplatePreview()
      }, { once: true })
      templateExample.src = 'assets/stamp-example.jpg'
    }
    if (templateExample.naturalWidth) {
      const scale = Math.max(canvas.width / templateExample.naturalWidth, canvas.height / templateExample.naturalHeight)
      const width = templateExample.naturalWidth * scale
      const height = templateExample.naturalHeight * scale
      ctx.drawImage(templateExample, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
    }
  }
  if (!stampFontsReady) stampFonts.then(() => { if ($('templates').open) renderTemplatePreview() })
  const isTime = noGps()
  const map = document.createElement('canvas')
  map.width = map.height = 128
  const grid = map.getContext('2d')
  grid.fillStyle = '#3e4c61'
  grid.fillRect(0, 0, 128, 128)
  grid.strokeStyle = '#a7b3ca'
  grid.lineWidth = 4
  grid.beginPath()
  grid.moveTo(8, 0)
  grid.lineTo(100, 128)
  grid.moveTo(0, 92)
  grid.lineTo(128, 44)
  grid.stroke()
  drawStamp(canvas, {
    attendance: usesEmployee() ? currentAttendance() || (preferences.template === 'group' ? { id: 'EMP1001', name: 'Anil Kumar', action: 'in', group: [['EMP1001', 'Anil Kumar'], ['EMP1002', 'Lakshmi Devi'], ['EMP1003', 'Suresh']].map(([id, name]) => ({ id, name, action: 'in', status: { kind: 'ontime', label: 'ON TIME', minutes: 0 } })), groupLabel: '' } : { id: 'EMP1001', name: '', action: preferences.template === 'weekoff' ? 'weekoff' : 'in' }) : undefined,
    snapshot: isTime ? undefined : { lat: 17.2, lon: 79.2 },
    address: isTime ? undefined : { street: 'Site access road', locality: 'Example village', county: 'Example mandal', state: 'Telangana', postcode: '500001', country: 'India' },
    note: stampNote || 'Foundation inspection, Block B',
    map: isTime ? undefined : map, date: new Date(), example: true
  })
  const y = preferences.position === 'top' ? 0 : canvas.height - preview.height
  preview.getContext('2d').drawImage(canvas, 0, y, preview.width, preview.height, 0, 0, preview.width, preview.height)
}

for (const tab of document.querySelectorAll('[data-template]')) {
  tab.addEventListener('click', () => {
    const radio = document.querySelector(`input[name="template"][value="${tab.dataset.template}"]`)
    if (busy || radio.checked) return
    radio.checked = true
    radio.dispatchEvent(new Event('change'))
  })
}

// ---- Stamp style pills above the shutter: swipe left or right; the pill over the shutter is the active style ----
function centerStylePill(smooth = true) {
  const pill = styleTrack.querySelector('[aria-pressed=true]')
  if (!pill || !styleTrack.clientWidth) return
  const left = pill.offsetLeft - (styleTrack.clientWidth - pill.offsetWidth) / 2
  if (Math.abs(styleTrack.scrollLeft - left) > 1) styleTrack.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' })
}
let styleSettle
styleTrack.addEventListener('scroll', () => {
  clearTimeout(styleSettle)
  styleSettle = setTimeout(() => {   // the swipe has settled: the pill nearest the middle becomes the style
    if (busy) { centerStylePill(); return }
    const middle = styleTrack.scrollLeft + styleTrack.clientWidth / 2
    let nearest, best = Infinity
    for (const pill of styleTrack.children) {
      const distance = Math.abs(pill.offsetLeft + pill.offsetWidth / 2 - middle)
      if (distance < best) { best = distance; nearest = pill }
    }
    if (nearest && nearest.dataset.template !== preferences.template) { nearest.click(); haptic() }
  }, 140)
}, { passive: true })
window.addEventListener('resize', () => centerStylePill(false))
requestAnimationFrame(() => centerStylePill(false))

for (const element of document.querySelectorAll('input[name="template"]')) {
  element.checked = element.value === preferences.template
  element.addEventListener('change', () => {
    preferences.template = element.value
    if (groupOn()) { if (!groupIds.length && selectedEmployeeId) groupIds = [selectedEmployeeId]; logOverride = undefined }
    if ($('employeePicker').open) prepareEmployeePicker(true)
    updateTemplateLabel()
    savePreferences()
    clearGpsChoice()
    renderTemplatePreview()
  })
}

$('stampPosition').value = preferences.position
$('keepOriginal').checked = preferences.keepOriginal
$('preferShare').checked = preferences.preferShare
$('photoShape').value = preferences.aspect
$('photoQuality').value = preferences.quality
updateQualityHint()
$('tapAction').value = preferences.tapAction
$('volumeShutter').checked = preferences.volumeShutter
$('shareAfter').checked = preferences.shareAfter
$('reviewAfter').checked = preferences.reviewAfter

$('settings').addEventListener('change', () => {
  setTimeout(renderLiveStamp)
  preferences.position = $('stampPosition').value
  preferences.keepOriginal = $('keepOriginal').checked
  preferences.preferShare = $('preferShare').checked
  preferences.aspect = $('photoShape').value
  preferences.quality = $('photoQuality').value
  updateQualityHint()
  preferences.tapAction = $('tapAction').value
  preferences.volumeShutter = $('volumeShutter').checked
  preferences.shareAfter = $('shareAfter').checked
  preferences.reviewAfter = $('reviewAfter').checked
  applyVolumeShutter()
  savePreferences()
  layoutFrame()
  updateSharePreference()
})

let pinPreview, pinAbort

function readManualFix() {
  const lat = $('manualLat').valueAsNumber
  const lon = $('manualLon').valueAsNumber
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined
  return { lat, lon, name: $('manualName').value.trim(), manual: true }
}

function setManualFields(snapshot) {
  $('manualLat').value = snapshot ? snapshot.lat.toFixed(6) : ''
  $('manualLon').value = snapshot ? snapshot.lon.toFixed(6) : ''
}

function resetPinPreview() {
  pinAbort?.abort()
  pinAbort = undefined
  pinPreview = undefined
  $('pinView').hidden = true
  $('loadPinMap').disabled = false
}

function paintPin(x, y) {
  const canvas = $('pinMap')
  const ctx = canvas.getContext('2d')
  ctx.drawImage(pinPreview.image, 0, 0, canvas.width, canvas.height)
  ctx.beginPath()
  ctx.arc(x, y, 7, 0, Math.PI * 2)
  ctx.fillStyle = '#db3846'
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  ctx.stroke()
}

$('loadPinMap').addEventListener('click', async () => {
  const snapshot = readManualFix()
  if (!snapshot) {
    $('pinStatus').textContent = 'Enter valid latitude and longitude first.'
    return
  }
  resetPinPreview()
  const abort = new AbortController()
  pinAbort = abort
  const timer = setTimeout(() => abort.abort(), 5000)
  $('loadPinMap').disabled = true
  $('pinStatus').textContent = 'Loading satellite preview…'
  try {
    const map = await loadSatelliteMap(snapshot, url => lookup(url, abort.signal), abort.signal, 17, 256)
    if (pinAbort !== abort) return
    if (map) {
      pinPreview = map
      paintPin(128, 128)
      $('pinView').hidden = false
      $('pinStatus').textContent = 'Tap the map to move the pin, or edit the coordinates.'
    } else {
      $('pinStatus').textContent = 'Satellite preview unavailable. You can still use the coordinates.'
    }
  } finally {
    clearTimeout(timer)
    if (pinAbort === abort) {
      pinAbort = undefined
      $('loadPinMap').disabled = false
    }
  }
})

$('pinMap').addEventListener('click', (event) => {
  if (!pinPreview) return
  const canvas = $('pinMap')
  const { left, top, width, height } = canvas.getBoundingClientRect()
  const x = Math.max(0, Math.min(255, (event.clientX - left) / width * canvas.width))
  const y = Math.max(0, Math.min(255, (event.clientY - top) / height * canvas.height))
  const normalizedX = ((pinPreview.left + x) / pinPreview.worldSize + 1) % 1
  const normalizedY = (pinPreview.top + y) / pinPreview.worldSize
  setManualFields({
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * normalizedY))) * 180 / Math.PI,
    lon: normalizedX * 360 - 180
  })
  paintPin(x, y)
})

for (const id of ['manualLat', 'manualLon']) {
  $(id).addEventListener('input', () => {
    resetPinPreview()
    $('pinStatus').textContent = 'Preview the pin to check the updated coordinates.'
  })
}

$('copyGps').addEventListener('click', () => {
  const use = (snapshot) => {
    if (!$('manual').open) return
    resetPinPreview()
    setManualFields(snapshot)
    $('pinStatus').textContent = 'Coordinates ready. Preview the pin to confirm or adjust it.'
  }
  const snapshot = currentFix()
  if (snapshot) {
    use(snapshot)
  } else if (navigator.geolocation) {
    $('pinStatus').textContent = 'Requesting device location…'
    navigator.geolocation.getCurrentPosition(({ coords }) => use({ lat: coords.latitude, lon: coords.longitude }), () => {
      if ($('manual').open) $('pinStatus').textContent = 'Device location unavailable. You can enter coordinates manually.'
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 })
  } else {
    $('pinStatus').textContent = 'Device location unavailable. You can enter coordinates manually.'
  }
})

$('manualForm').addEventListener('submit', (event) => {
  event.preventDefault()
  const snapshot = readManualFix()
  if (!snapshot) return
  stopLocation()
  manualFix = snapshot
  prefetchPlace(snapshot)
  timestampOnly = false
  $('location').textContent = 'Use device location'
  setLocationStatus('Manual location ready', true)
  clearGpsChoice()
  $('manual').close()
})

$('clearManual').addEventListener('click', () => {
  manualFix = undefined
  $('manual').close()
  enableLocation()
})
$('manual').addEventListener('close', resetPinPreview)

function locationLabel(photo) {
  const { snapshot, address } = photo || {}
  if (!snapshot) return ''
  const place = placeHeading(snapshot, address)
  const coordinates = `${snapshot.lat.toFixed(6)}, ${snapshot.lon.toFixed(6)}`
  return [place, `${snapshot.manual ? 'Manual location' : 'GPS'} ${coordinates}`].filter(Boolean).join(' · ')
}

function updateReportFields() {
  const comparison = $('reportType').value === 'comparison'
  $('reportCompareFields').hidden = !comparison
  $('reportPhotoFields').hidden = comparison
  $('reportLocation').placeholder = comparison || $('reportPhoto').files[0] ? 'Site or address' : locationLabel(lastPhoto) || 'Site or address'
  $('reportStatus').textContent = ''
}
for (const input of document.querySelectorAll('.file-input')) {
  const drop = document.querySelector(`label.file-drop[for="${input.id}"]`)
  const hint = drop?.querySelector('small')
  const empty = hint?.textContent
  input.addEventListener('change', () => {
    const chosen = input.files?.[0]
    drop?.classList.toggle('has-file', !!chosen)
    if (hint) hint.textContent = chosen ? chosen.name : empty
  })
}
$('reportType').addEventListener('change', updateReportFields)
$('reportPhoto').addEventListener('change', updateReportFields)

// ---------- PDF report ----------
// One layout for the browser print dialog and the Android print service.
const reportHost = typeof android === 'object' && android ? android : undefined
const reportCss = `
@page { size: A4; margin: 14mm 14mm 16mm;
  @bottom-left { content: "GeoZiptag photo report"; font: 500 7.5pt Inter, system-ui, sans-serif; color: #7a8487; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 500 7.5pt Inter, system-ui, sans-serif; color: #7a8487; } }
#reportDocument { display: block; color: #1d2528; font: 9.5pt/1.45 Inter, system-ui, sans-serif;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
#reportDocument * { box-sizing: border-box; }
.gz-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 8mm;
  padding-bottom: 3.5mm; border-bottom: 0.6mm solid #c3422b; }
.gz-logo { display: block; height: 8.5mm; width: auto; }
.gz-company-logo { height: auto; max-height: 15mm; max-width: 62mm; object-fit: contain; }
.gz-head-meta { display: grid; justify-items: end; gap: 0.6mm; color: #5b6669; font-size: 8pt; text-align: right; }
.gz-kicker { color: #123f49; font-size: 7.5pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.gz-title { margin: 7mm 0 5mm; }
.gz-title h1 { margin: 0; color: #123f49; font-size: 20pt; line-height: 1.15; letter-spacing: -.02em; }
.gz-title p { margin: 1.5mm 0 0; color: #5b6669; font-size: 10.5pt; font-weight: 500; }
.gz-summary { display: flex; gap: 6mm; align-items: flex-start; margin-bottom: 6mm; padding: 4.5mm 5mm;
  border-radius: 2.5mm; background: #f6f1e7; break-inside: avoid; }
.gz-details { flex: 1; display: grid; grid-template-columns: 27mm 1fr; gap: 1.8mm 4mm; margin: 0; }
.gz-details dt { color: #7a8487; font-size: 7.5pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; padding-top: .4mm; }
.gz-details dd { margin: 0; color: #1d2528; font-weight: 500; }
.gz-details dd.gz-strong { color: #123f49; font-size: 11pt; font-weight: 700; }
.gz-qr { flex: 0 0 auto; display: grid; justify-items: center; gap: 1.5mm; margin: 0; }
.gz-qr img { display: block; width: 24mm; height: 24mm; padding: 1.5mm; border-radius: 1.5mm; background: #fff; image-rendering: pixelated; }
.gz-qr figcaption { color: #5b6669; font-size: 6.5pt; font-weight: 600; letter-spacing: .04em; text-align: center; }
.gz-photos { display: grid; gap: 5mm; }
.gz-photos.gz-pair { grid-template-columns: 1fr 1fr; }
.gz-photo { display: grid; justify-items: center; align-content: start; margin: 0; break-inside: avoid; }
.gz-photo img { display: block; max-width: 100%; max-height: 150mm; width: auto; height: auto; border-radius: 2mm; }
.gz-pair .gz-photo img { max-height: 110mm; }
.gz-photo figcaption { display: flex; align-items: center; gap: 2.5mm; margin-top: 2mm; color: #5b6669; font-size: 8pt; }
.gz-label { padding: .5mm 2.2mm; border-radius: 99mm; background: #123f49; color: #fff; font-size: 7pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.gz-pair .gz-photo:last-child .gz-label { background: #c3422b; }
.gz-notes { margin-top: 6mm; padding-top: 4mm; border-top: 0.25mm solid #d9dcdc; break-inside: avoid; }
.gz-notes h2 { margin: 0 0 2mm; color: #123f49; font-size: 8pt; letter-spacing: .14em; text-transform: uppercase; }
.gz-notes p { margin: 0; white-space: pre-wrap; }
`

let reportAssets
async function loadReportAssets() {
  if (reportAssets) return reportAssets
  const text = async (path) => (await fetch(path)).text()
  const dataUrl = async (path) => readPhotoBlob(await (await fetch(path)).blob())
  const [logo, font] = await Promise.all([
    text('assets/geoziptag-wordmark-light.svg').then(svg => `data:image/svg+xml;base64,${btoa(svg)}`).catch(() => ''),
    reportHost ? dataUrl('assets/inter.woff2').catch(() => '') : Promise.resolve('')
  ])
  reportAssets = { logo, font }
  return reportAssets
}

function readPhotoBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function mapsQrDataUrl(snapshot) {
  const qr = qrcode(0, 'M')
  qr.addData(mapsLink(snapshot))
  qr.make()
  return qr.createDataURL(4, 0)
}

const reportDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

function reportElement(tag, text, parent, className) {
  const element = document.createElement(tag)
  if (text) element.textContent = text
  if (className) element.className = className
  parent.append(element)
  return element
}

// Company logo for reports: chosen once, kept on this device as a clean PNG.
const reportLogoKey = 'geoziptagReportLogo'
let reportLogo = ''
try { reportLogo = localStorage.getItem(reportLogoKey) || '' } catch {}

function showReportLogo() {
  $('reportLogoPreview').src = reportLogo || ''
  $('reportLogoPreview').hidden = !reportLogo
  $('removeReportLogo').hidden = !reportLogo
  $('reportLogoHint').textContent = reportLogo ? 'Shown on every report' : 'Optional · PNG, JPG or SVG'
  document.querySelector('label.logo-drop').classList.toggle('has-file', !!reportLogo)
}
showReportLogo()

$('reportLogo').addEventListener('change', async () => {
  const chosen = $('reportLogo').files?.[0]
  $('reportLogo').value = ''
  if (!chosen) return
  const url = URL.createObjectURL(chosen)
  try {
    const image = await loadImage(url)
    // Redraw into a bounded PNG: strips anything but pixels and keeps transparency.
    const width = image.naturalWidth || 600, height = image.naturalHeight || 200
    const scale = Math.min(1, 1200 / width, 400 / height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    reportLogo = canvas.toDataURL('image/png')
    let kept = true
    try { localStorage.setItem(reportLogoKey, reportLogo) } catch { kept = false }
    showReportLogo()
    $('reportStatus').textContent = kept ? '' : 'Logo added for now, but it could not be saved for next time.'
  } catch {
    $('reportStatus').textContent = 'This logo could not be opened. Try a PNG or JPG image.'
  } finally {
    URL.revokeObjectURL(url)
  }
})

$('removeReportLogo').addEventListener('click', () => {
  reportLogo = ''
  try { localStorage.removeItem(reportLogoKey) } catch {}
  showReportLogo()
})

let reportUrls = []
function clearReportImages() {
  reportUrls.forEach(url => URL.revokeObjectURL(url))
  reportUrls = []
  $('reportDocument').replaceChildren()
}
$('reports').addEventListener('close', clearReportImages)

// ---------- Save the report as a PDF file (Android app) ----------
// The Android print dialog does not always offer "Save as PDF", so the app can make the file itself: the report is drawn
// at A4 size (the same layout as the print view), cut into pages, and each page is stored as a JPEG inside a small PDF.
// Text in this PDF is part of the page picture, not selectable. The browser app keeps using the print dialog.
const REPORT_PAGE = { w: 794, h: 1123, top: 53, side: 53, bottom: 70, scale: 2 }   // CSS pixels at 96 dpi = A4
const canSaveReportPdf = !!reportHost && typeof reportHost.saveReportPdf === 'function'
function loadSvgImage(markup) {
  // A data: address (not a blob: one) keeps the canvas readable once the picture is drawn on it.
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('report picture failed'))
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
  })
}
async function reportPageJpegs(report, fontFace) {
  const P = REPORT_PAGE
  const box = document.createElement('div')
  box.style.cssText = `position:absolute;left:-10000px;top:0;width:${P.w}px;padding:0 ${P.side}px;background:#fff;box-sizing:border-box`
  const style = document.createElement('style')
  style.textContent = fontFace + reportCss
  box.append(style, report.cloneNode(true))
  document.body.append(box)
  const contentHeight = Math.max(1, Math.ceil(box.getBoundingClientRect().height))
  box.style.position = 'static'
  box.style.left = '0'
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${P.w}" height="${contentHeight}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`
  box.remove()
  const picture = await loadSvgImage(markup)
  const slice = P.h - P.top - P.bottom
  const pages = Math.max(1, Math.ceil(contentHeight / slice))
  const out = []
  for (let page = 0; page < pages; page++) {
    const canvas = document.createElement('canvas')
    canvas.width = P.w * P.scale
    canvas.height = P.h * P.scale
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, P.top * P.scale, canvas.width, slice * P.scale)
    ctx.clip()
    ctx.drawImage(picture, 0, (P.top - page * slice) * P.scale, P.w * P.scale, contentHeight * P.scale)
    ctx.restore()
    ctx.fillStyle = '#7a8487'
    ctx.font = `${10 * P.scale}px system-ui, sans-serif`
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.fillText('GeoZiptag photo report', P.side * P.scale, (P.h - 30) * P.scale)
    ctx.textAlign = 'right'
    ctx.fillText(`Page ${page + 1} of ${pages}`, (P.w - P.side) * P.scale, (P.h - 30) * P.scale)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) throw new Error('report page failed')
    out.push({ w: canvas.width, h: canvas.height, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return out
}
// A PDF with one full-page JPEG per page (A4: 595.28 x 841.89 points).
function pdfFromJpegs(pages) {
  const enc = new TextEncoder()
  const chunks = []
  let length = 0
  const offsets = []
  const put = (part) => { const bytes = typeof part === 'string' ? enc.encode(part) : part; chunks.push(bytes); length += bytes.length }
  const begin = (number) => { offsets[number] = length; put(`${number} 0 obj\n`) }
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  const count = pages.length
  begin(1); put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  begin(2); put(`<< /Type /Pages /Count ${count} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>\nendobj\n`)
  pages.forEach((page, i) => {
    const id = 3 + i * 3
    begin(id); put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>\nendobj\n`)
    const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q'
    begin(id + 1); put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
    begin(id + 2); put(`<< /Type /XObject /Subtype /Image /Width ${page.w} /Height ${page.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`)
    put(page.bytes); put('\nendstream\nendobj\n')
  })
  const objects = 2 + count * 3
  const xref = length
  put(`xref\n0 ${objects + 1}\n0000000000 65535 f \n`)
  for (let n = 1; n <= objects; n++) put(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`)
  put(`trailer\n<< /Size ${objects + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  const file = new Uint8Array(length)
  let at = 0
  for (const part of chunks) { file.set(part, at); at += part.length }
  return file
}
if (canSaveReportPdf) {
  $('printReport').textContent = 'Print'
  $('saveReportPdf').hidden = false
}

$('reportForm').addEventListener('submit', async (event) => {
  event.preventDefault()
  const asPdf = canSaveReportPdf && event.submitter?.id === 'saveReportPdf'
  const comparison = $('reportType').value === 'comparison'
  const chosenPhoto = $('reportPhoto').files[0]
  const photos = comparison ? [
    { file: $('beforePhoto').files[0], label: 'Before' },
    { file: $('afterPhoto').files[0], label: 'After' }
  ] : [{ file: chosenPhoto || lastPhoto?.jpeg, label: 'Photo' }]
  if (photos.some(photo => !photo.file)) {
    $('reportStatus').textContent = comparison ? 'Choose both a before and an after photo.' : 'Take a photo or choose one for the report.'
    return
  }

  clearReportImages()
  const report = $('reportDocument')
  $('printReport').disabled = $('saveReportPdf').disabled = true
  $('reportStatus').textContent = 'Preparing report…'
  try {
    const { logo, font } = await loadReportAssets()
    const company = $('reportCompany').value.trim()
    const project = $('reportProject').value.trim()
    const enteredLocation = $('reportLocation').value.trim()
    const notes = $('reportNote').value.trim()
    // Capture details are only known for the latest photo taken in the app.
    const captured = !comparison && !chosenPhoto ? lastPhoto : undefined
    const kind = comparison ? 'Before and after' : 'Photo report'

    const head = reportElement('header', '', report, 'gz-head')
    if (reportLogo || logo) {
      const image = reportElement('img', '', head, reportLogo ? 'gz-logo gz-company-logo' : 'gz-logo')
      image.src = reportLogo || logo
      image.alt = reportLogo ? (company || 'Company logo') : 'GeoZiptag'
    } else reportElement('strong', 'GeoZiptag', head)
    const meta = reportElement('div', '', head, 'gz-head-meta')
    reportElement('span', kind, meta, 'gz-kicker')
    reportElement('span', `Prepared ${reportDay.format(new Date())}`, meta)

    const title = reportElement('section', '', report, 'gz-title')
    reportElement('h1', project || (comparison ? 'Before and after comparison' : 'Site photo report'), title)
    if (company) reportElement('p', company, title)

    const details = []
    const place = enteredLocation || (captured?.snapshot ? placeHeading(captured.snapshot, captured.address) : '')
    if (place) details.push(['Location', place, true])
    if (captured?.address) details.push(['Address', addressText(captured.address, captured.snapshot)])
    if (captured?.snapshot) {
      details.push(['Coordinates', `${formatCoordinates(captured.snapshot)}${captured.snapshot.manual ? ' (manual pin)' : ' (GPS)'}`])
    }
    if (captured) details.push(['Captured', timeAt(captured.snapshot).full.format(captured.date)])
    if (captured?.note) details.push(['Stamp note', captured.note])
    if (details.length) {
      const summary = reportElement('section', '', report, 'gz-summary')
      const list = reportElement('dl', '', summary, 'gz-details')
      for (const [label, value, strong] of details) {
        reportElement('dt', label, list)
        reportElement('dd', value, list, strong ? 'gz-strong' : '')
      }
      if (captured?.snapshot) {
        const code = reportElement('figure', '', summary, 'gz-qr')
        const image = reportElement('img', '', code)
        image.src = mapsQrDataUrl(captured.snapshot)
        image.alt = 'QR code linking to this location on a map'
        reportElement('figcaption', 'Scan to open location', code)
      }
    }

    const images = reportElement('section', '', report, comparison ? 'gz-photos gz-pair' : 'gz-photos')
    await Promise.all(photos.map(async ({ file, label }) => {
      const figure = reportElement('figure', '', images, 'gz-photo')
      const image = reportElement('img', '', figure)
      image.alt = label
      const caption = reportElement('figcaption', '', figure)
      reportElement('span', label, caption, 'gz-label')
      if (captured) reportElement('span', 'Stamped by GeoZiptag at capture', caption)
      else if (file.name) reportElement('span', file.name, caption)
      if (reportHost) image.src = await readPhotoBlob(file)
      else {
        const url = URL.createObjectURL(file)
        reportUrls.push(url)
        image.src = url
      }
      await image.decode()
    }))

    if (notes) {
      const section = reportElement('section', '', report, 'gz-notes')
      reportElement('h2', 'Notes', section)
      reportElement('p', notes, section)
    }

    const fileTitle = ['GeoZiptag', project || kind, new Date().toISOString().slice(0, 10)].join(' - ')
    if (asPdf) {
      $('reportStatus').textContent = 'Saving the PDF…'
      const fontFace = font ? `@font-face { font-family: Inter; src: url(${font}) format("woff2"); font-weight: 400 700; }` : ''
      let pdf
      try { pdf = pdfFromJpegs(await reportPageJpegs(report, fontFace)) } catch (error) {
        console.warn('Report PDF failed:', error?.message)
        $('reportStatus').textContent = 'The PDF could not be made. Use Print instead.'
        return
      }
      const name = ['GeoZiptag', (project || kind).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'report', new Date().toISOString().slice(0, 10)].join('_') + '.pdf'
      reportHost.saveReportPdf(name, await bytesToBase64(pdf))
      $('reportStatus').textContent = 'The PDF is ready.'
      return
    }
    $('reportStatus').textContent = canSaveReportPdf ? 'Choose a printer in the print dialog.' : 'Choose Save as PDF in the print dialog to keep a copy.'
    if (reportHost) {
      const fontFace = font ? `@font-face { font-family: Inter; src: url(${font}) format("woff2"); font-weight: 400 700; }` : ''
      const title = document.createElement('title')
      title.textContent = fileTitle
      reportHost.printReport(`<!doctype html><meta charset="utf-8">${title.outerHTML}<style>${fontFace}${reportCss}</style>${report.outerHTML}`)
    } else {
      let style = $('reportStyle')
      if (!style) {
        style = document.createElement('style')
        style.id = 'reportStyle'
        style.media = 'print'
        style.textContent = reportCss
        document.head.append(style)
      }
      const pageTitle = document.title
      document.title = fileTitle
      window.print()
      document.title = pageTitle
    }
  } catch {
    $('reportStatus').textContent = 'A photo could not be opened. Try a JPEG or PNG image.'
  } finally {
    $('printReport').disabled = $('saveReportPdf').disabled = false
  }
})

for (const button of document.querySelectorAll('[data-open]')) {
  button.addEventListener('click', () => {
    if (busy) return
    cancelCountdown()
    const panel = button.dataset.open
    if (panel === 'templates') renderTemplatePreview()
    if (panel === 'manual') {
      const snapshot = manualFix || currentFix()
      $('manualName').value = manualFix?.name || ''
      setManualFields(snapshot)
      $('pinStatus').textContent = 'Enter coordinates or use a GPS fix, then preview the pin.'
    }
    if (panel === 'employeePicker') setTimeout(prepareEmployeePicker)
    if (panel === 'employeesSheet' || panel === 'registerSheet' || panel === 'teamSheet') {   // these three now live in the Attendance area
      openHub({ employeesSheet: 'employees', registerSheet: 'register', teamSheet: 'team' }[panel])
      return
    }
    if (panel === 'reports') {
      $('reportSource').textContent = lastPhoto ? 'The latest stamped photo is ready to use.' : 'Take a photo first or select one below.'
      updateReportFields()
    }
    document.querySelector('dialog[open]')?.close()
    $(panel).showModal()
    requestAnimationFrame(() => { $(panel).scrollTop = 0 })   // focusing the first control can scroll it
  })
}

// Sheets close by pulling them down (from the top of their content), like system sheets.
for (const sheet of document.querySelectorAll('dialog')) {
  let startY, startTime, drag = 0, dragging = false
  const reset = () => { sheet.style.transition = ''; sheet.style.transform = ''; sheet.style.opacity = ''; sheet.scrollTop = 0 }
  sheet.addEventListener('close', reset)
  sheet.addEventListener('touchstart', event => {
    startY = undefined
    if (event.touches.length !== 1 || event.target.closest('select, textarea, input[type=range], .wheel, .register-list, .group-list, .hub-scroll, .hub-body')) return
    if (sheet.scrollTop > 0 && !event.target.closest('.sheet-head')) return
    startY = event.touches[0].clientY
    startTime = performance.now()
    drag = 0
    dragging = false
  }, { passive: true })
  sheet.addEventListener('touchmove', event => {
    if (startY === undefined) return
    const distance = event.touches[0].clientY - startY
    if (!dragging) {
      if (distance < -6) { startY = undefined; return }   // scrolling up: leave it to the sheet
      if (distance < 8) return
      dragging = true
      sheet.style.transition = 'none'
    }
    drag = Math.max(0, distance - 8)
    sheet.style.transform = `translateY(${drag}px)`
    event.preventDefault()
  }, { passive: false })
  sheet.addEventListener('touchend', () => {
    if (!dragging) { startY = undefined; return }
    const fast = drag / Math.max(1, performance.now() - startTime) > 0.5
    startY = undefined
    dragging = false
    if (drag > 110 || (drag > 40 && fast)) {
      sheet.style.transition = 'transform .18s ease-in, opacity .18s'
      sheet.style.transform = `translateY(${Math.max(drag, sheet.offsetHeight)}px)`
      sheet.style.opacity = '0'
      setTimeout(() => { sheet.close(); reset() }, 170)
    } else {
      sheet.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'
      sheet.style.transform = ''
    }
  })
}

function openViewfinderOnEntry() {
  if (window.isSecureContext && window.self === window.top && (nativeHost || navigator.mediaDevices?.getUserMedia) && $('review').hidden) {
    startLiveCamera(!timestampOnly)
  }
}

openViewfinderOnEntry()
window.addEventListener('pageshow', event => {
  if (event.persisted) openViewfinderOnEntry()
})

// ---- Startup readiness gate (apps) ----
// The launch cover (on iPhone also the native launch video on top of it) stays until the app can take AND save a
// correctly stamped photo at once. ALL of these must be true:
//   1. camera permission granted, camera session running, first preview frame on screen
//   2. location permission granted and a FRESH fix (determined after launch, accurate, recent), not a cached one
//   3. the address for that fix is resolved
//   4. the satellite map for that same fix is downloaded and decoded
//   5. fonts, wordmark and the other stamp resources are loaded
//   6. the shutter and the stamping pipeline are ready (a real stamp has been drawn and encoded once)
// Nothing here ends on a timer, on the video ending, on a cached place or on the camera alone. (The one time rule:
// the splash is never shown for less than 3 s; being ready is still required on top of that.) When something is
// refused, fails or stalls, a recovery panel (Try again / Open Settings) appears on the cover instead; the user is
// never left on an endless animation, and nothing is skipped or invented.
// minSplashMs: the splash is always shown for at least 3 s (counted from when the page starts), even if the app is ready sooner.
const startupLimits = { fixMaxAgeMs: 60000, fixMaxAccuracyM: 100, stallMs: 15000, minSplashMs: 3000 }
const launchEpoch = Date.now()
let launchTimer, pipelineWarm = false, pipelineWarming = false, pipelineFailed = false
let nativeSplashActive = typeof android?.launchReady === 'function'   // iPhone: the native video is on top
let progressKey = '', progressAt = performance.now(), shownProblem = ''

function startupStatus() {
  const now = Date.now()
  const live = !video.hidden
  const frame = stream?.native ? nativeFrameSeen : live && video.readyState >= 2 && video.videoWidth > 0
  const f = fix
  const location = !!f && f.timestamp >= launchEpoch - 1000 && f.accuracy <= startupLimits.fixMaxAccuracyM &&
    now - f.timestamp <= startupLimits.fixMaxAgeMs
  const entry = location && placeCache && metresBetween(f, placeCache) < 30 ? placeCache : undefined
  const address = !!(entry?.done && entry.result?.address)
  const map = !!(entry?.done && entry.result?.map)
  const noPlace = noGps()   // Week Off stamps carry no place, so there is nothing to wait for
  return {
    camera: live && frame, location: noPlace || location, address: noPlace || address, map: noPlace || map,
    placeFailed: !noPlace && !!(entry?.done && !(address && map)),
    resources: stampFontsReady && document.fonts?.status !== 'loading',
    pipeline: pipelineWarm && !$('shutter').hidden && !$('shutter').disabled && !busy
  }
}

// Draws and encodes one real stamp (the fresh location, its address and map, the selected style) so the first
// shutter press has nothing left to prepare. The picture is thrown away.
async function warmUpPipeline() {
  pipelineWarming = true
  try {
    const snapshot = noGps() ? undefined : { ...fix }
    if (snapshot && placeLabel) snapshot.name = placeLabel
    const { address, map } = snapshot ? await placeFor(snapshot, 0) : {}
    await stampFonts
    const canvas = document.createElement('canvas')
    canvas.width = 540; canvas.height = 960
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('canvas')
    context.fillStyle = '#10181a'
    context.fillRect(0, 0, 540, 960)
    drawStamp(canvas, { snapshot, date: new Date(), picked: false, address, map, attendance: currentAttendance() })
    const jpeg = await exportJpeg(canvas)
    canvas.width = canvas.height = 0
    if (!jpeg || jpeg.size < 1000) throw new Error('encode')
    pipelineWarm = true
  } catch {
    pipelineFailed = true
  } finally {
    pipelineWarming = false
  }
}

const startupProblems = {
  'camera-denied': ['Camera access is off', 'GeoZiptag needs the camera to take stamped photos.', true],
  'camera-failed': ['The camera did not start', 'Close other apps that use the camera, then try again.', false],
  'location-denied': ['Location access is off', 'GeoZiptag stamps every photo with where it was taken.', true],
  'location-slow': ['Still looking for your location', 'Move to an open area or near a window, then try again.', false],
  place: ['Could not load the address and map', 'Check your internet connection, then try again.', false],
  pipeline: ['Photo stamping did not start', 'Try again.', false],
  slow: ['Starting is taking longer than usual', 'Try again.', false]
}

function startupProblem(s, stalled) {
  if (!s.camera && cameraProblem === 'denied') return 'camera-denied'
  if (!s.location && locationDenied) return 'location-denied'
  if (!s.camera && cameraProblem) return 'camera-failed'
  if (s.placeFailed || (s.location && !(s.address && s.map) && navigator.onLine === false)) return 'place'
  if (pipelineFailed) return 'pipeline'
  if (!stalled) return ''
  if (!s.camera) return 'camera-failed'
  if (!s.location) return 'location-slow'
  if (!(s.address && s.map)) return 'place'
  return 'slow'
}

function showStartupProblem(kind) {
  if (kind === shownProblem) return
  shownProblem = kind
  const panel = $('launchProblem')
  if (!kind) { panel.hidden = true; return }
  const [title, text, needsSettings] = startupProblems[kind]
  $('launchProblemTitle').textContent = title
  $('launchProblemText').textContent = text
  $('launchSettings').hidden = !(needsSettings && typeof android?.openSettings === 'function')
  panel.hidden = false
  if (nativeSplashActive) {   // iPhone: lift the video so the cover and its buttons can be seen
    nativeSplashActive = false
    try { android.launchProblem() } catch {}
  }
}

// Try again: restart whatever is not working, and give it a fresh 15 s before judging it stalled.
function retryStartup() {
  cameraProblem = undefined
  locationDenied = false
  pipelineWarm = pipelineFailed = false
  placeCache = undefined                       // look the address and map up again
  progressKey = ''
  progressAt = performance.now()
  showStartupProblem('')
  if (!stream) startLiveCamera(true)
  if (watchId !== undefined) { navigator.geolocation.clearWatch(watchId); watchId = undefined }
  fix = undefined
  if (stream || watchId === undefined) enableLocation()
}

function releaseLaunch() {
  clearInterval(launchTimer)
  liveStampSettled = true
  liveStamp.classList.add('settled')
  renderLiveStamp()
  if (nativeSplashActive) {
    // iPhone: the native launch video is on top. The page's own cover goes away at once and the video
    // fades out over the finished camera.
    launchCover.remove()
    try { android.launchReady() } catch {}
  } else {
    launchCover.classList.add('done')
    setTimeout(() => launchCover.remove(), 400)
  }
}

if (launchCover) {
  $('launchRetry').addEventListener('click', retryStartup)
  $('launchSettings').addEventListener('click', () => { try { android.openSettings() } catch {} })
  // Back from Settings (or any other app): try again with whatever the user changed.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shownProblem) retryStartup() })
  launchTimer = setInterval(() => {
    const s = startupStatus()
    if (s.camera && s.location && s.address && s.map && s.resources && !pipelineWarm && !pipelineWarming && !pipelineFailed) warmUpPipeline()
    if (s.camera && s.location && s.address && s.map && s.resources && s.pipeline && performance.now() >= startupLimits.minSplashMs) { releaseLaunch(); return }
    // Stalled = nothing has moved forward for 15 s of the app being in use (time in the background does not count).
    const key = [s.camera, s.location, s.address, s.map, s.resources, s.pipeline, s.placeFailed, pipelineFailed].join()
    const now = performance.now()
    if (key !== progressKey || document.hidden) { progressKey = key; progressAt = now }
    showStartupProblem(startupProblem(s, now - progressAt > startupLimits.stallMs))
  }, 100)
}

// Live stamp preview (phones): the stamp as it will appear, drawn over the camera
// preview and under the controls. Refreshed every second and whenever data changes.
const liveStamp = $('liveStamp')
let liveStampSettled = false, liveStampSince = performance.now()
const phoneLayout = window.matchMedia('(max-width: 759px)')
const desktopLayout = window.matchMedia('(min-width: 1000px) and (hover: hover) and (pointer: fine)')   // laptops and desktops with a mouse or trackpad
let liveStampBox = '', stampClearance = ''
function renderLiveStamp() {
  if (document.hidden) return   // nothing to see while the app is in the background (saves battery)
  const show = (phoneLayout.matches || (desktopLayout.matches && video.videoWidth > 0)) && (!video.hidden || switching) && $('review').hidden && !earlyPreview
  liveStamp.hidden = !show
  if (!show) { for (const id of ['logTap', 'idTap', 'mapTap', 'noteTap']) $(id).hidden = true; $('logChoice').hidden = true; return }
  const scale = Math.min(window.devicePixelRatio || 1, 3)
  // The stamp preview sits exactly where it lands on the photo, behind the see-through controls.
  let frame = video.parentElement.getBoundingClientRect()
  if (desktopLayout.matches) {
    // Laptops: the picture is shown whole inside the (wider) preview, and the photo is cut to the chosen shape from its centre.
    // The card is drawn over exactly that part, so the preview shows what the saved photo will carry.
    const fit = Math.min(frame.width / video.videoWidth, frame.height / video.videoHeight)
    const crop = cropToShape(video.videoWidth, video.videoHeight)
    const left = frame.left + (frame.width - video.videoWidth * fit) / 2 + crop.x * fit
    const top = frame.top + (frame.height - video.videoHeight * fit) / 2 + crop.y * fit
    frame = { left, top, width: crop.width * fit, height: crop.height * fit, right: left + crop.width * fit, bottom: top + crop.height * fit }
  }
  const box = `${frame.left}/${frame.top}/${frame.width}/${frame.height}`
  if (box !== liveStampBox) {   // styles are only written when they change, so the page is not re-laid out every second
    liveStampBox = box
    Object.assign(liveStamp.style, { left: `${frame.left}px`, top: `${frame.top}px`, width: `${frame.width}px`, height: `${frame.height}px` })
  }
  const width = Math.round(frame.width * scale), height = Math.round(frame.height * scale)
  if (liveStamp.width !== width || liveStamp.height !== height) { liveStamp.width = width; liveStamp.height = height }
  liveStamp.getContext('2d').clearRect(0, 0, width, height)
  let snapshot = noGps() ? undefined : manualFix || currentFix()
  if (snapshot && !snapshot.name && placeLabel) snapshot = { ...snapshot, name: placeLabel }
  // The live card: this spot's address and map, or the remembered ones nearby until they arrive.
  const place = snapshot && placeReady(snapshot) ? placeCache.result : rememberedNear(snapshot, 200)
  // While starting, the card stays invisible until it is complete (or after 6 s), then fades in once.
  if (!liveStampSettled && !launchCover?.isConnected) {
    const locating = watchId !== undefined && !manualFix
    liveStampSettled = !locating || !!(place?.address && place?.map) || performance.now() - liveStampSince > 6000
    if (liveStampSettled) liveStamp.classList.add('settled')
  }
  const edges = drawStamp(liveStamp, { snapshot, date: appNow(), picked: false, address: place?.address, map: place?.map, base: desktopLayout.matches ? undefined : width, attendance: currentAttendance() })
  if (desktopLayout.matches) { for (const id of ['logTap', 'idTap', 'mapTap', 'noteTap']) $(id).hidden = true; return }   // the phone's tap spots over the card are not used with a mouse
  placeLogTap(frame, edges, scale)
  // Keeps the zoom buttons clear of the stamp preview when the stamp is at the bottom.
  const stampTop = frame.top + edges.top / scale
  const clearance = preferences.position === 'top' ? '0px' : `${Math.max(0, frame.bottom - stampTop)}px`
  if (clearance !== stampClearance) {
    stampClearance = clearance
    document.documentElement.style.setProperty('--stamp-clearance', clearance)
  }
}
// Attendance: an invisible button over the card's LOG IN / LOG OUT tile; tapping it offers Log in or Log out
// (for the next photo only; after that the app goes back to choosing by itself).
function placeLogTap(frame, edges, scale) {
  const attendance = usesEmployee()
  const unit = frame.width / 460   // the stamp is drawn in units of a 460th of its width
  const top = `${frame.top + edges.top / scale}px`, height = `${(edges.bottom - edges.top) / scale}px`
  const zone = (id, from, width, on) => {
    const el = $(id)
    el.hidden = !on
    if (on) Object.assign(el.style, { left: `${frame.left + from * unit}px`, top, width: `${width * unit}px`, height })
  }
  zone('logTap', 10, 104, attendance)      // the LOG IN / LOG OUT tile
  zone('idTap', 114, 336, attendance)      // the ID and name: opens the wheels
  zone('mapTap', 10, 104, !attendance)     // the map tile: opens Maps
  zone('noteTap', 114, 336, !attendance)   // the text: edits the note
  if (!attendance) closeLogChoice()
}
function closeLogChoice() { $('logChoice').hidden = true; $('sourceChoice').hidden = true }
function openLogChoice() {
  if (!selectedEmployeeId) { $('employeeButton').click(); return }   // no ID yet: pick one first
  const weekoff = preferences.template === 'weekoff'
  const choice = weekoff ? $('sourceChoice') : $('logChoice')
  if (weekoff) for (const button of choice.querySelectorAll('[data-source]')) button.setAttribute('aria-pressed', String(button.dataset.source === weekoffSource()))
  if (!choice.hidden) { closeLogChoice(); return }
  const current = currentAttendance()?.action
  for (const button of choice.querySelectorAll('[data-choose]')) button.setAttribute('aria-pressed', String(button.dataset.choose === current))
  choice.hidden = false
  const rect = $('logTap').getBoundingClientRect()
  choice.style.left = `${Math.max(8, Math.min(window.innerWidth - choice.offsetWidth - 8, rect.left))}px`
  choice.style.top = `${Math.max(8, rect.top - choice.offsetHeight - 8)}px`
}
// Gestures on the live card. Up or down: roll the ID and name, or flip Log in / Log out. Left or right: the stamp style.
// A tap keeps its own meaning (the wheels, the Log in / Log out choice, Maps, the note).
function stepEmployee(direction) {
  if (groupOn()) return   // a group photo has its own list in the picker
  const list = allEmployees()
  if (!list.length) return
  const index = list.findIndex(entry => entry.id === selectedEmployeeId)
  const next = list[Math.max(0, Math.min(list.length - 1, (index < 0 ? 0 : index) + direction))]
  if (!next || next.id === selectedEmployeeId) return
  selectedEmployeeId = next.id
  logOverride = undefined   // a new person: back to the automatic Log in / Log out
  updateEmployeeSummary(); showLogChoice(); syncWeekoffUi(); renderLiveStamp(); haptic()
}
function flipLog() {
  const attendance = currentAttendance()
  if (!attendance || attendance.action === 'weekoff') return
  logOverride = attendance.action === 'in' ? 'out' : 'in'
  showLogChoice(); renderLiveStamp(); haptic()
}
function stepStyle(direction) {
  const pills = [...$('styleTrack').children]
  const index = pills.findIndex(pill => pill.dataset.template === preferences.template)
  const next = pills[Math.max(0, Math.min(pills.length - 1, index + direction))]
  if (!next || index < 0 || next.dataset.template === preferences.template || busy) return
  next.click(); haptic()
}
// Laptops: a two-finger swipe sideways on the trackpad (a horizontal wheel) steps the stamp style, like swiping the card on a phone.
// One swipe moves one card; the trackpad's coasting after the fingers lift is ignored, and the browser's own back / forward swipe is held off.
{
  let travel = 0, lastWheel = 0, spent = false
  $('controls').closest('main').addEventListener('wheel', event => {
    if (!desktopLayout.matches || !$('review').hidden || document.querySelector('dialog[open]')) return
    if (Math.abs(event.deltaX) < 1.5 * Math.abs(event.deltaY) || event.ctrlKey) return   // mostly sideways only; pinch-zoom and scrolling pass by
    event.preventDefault()
    const now = performance.now()
    if (now - lastWheel > 220) { travel = 0; spent = false }   // a fresh swipe
    lastWheel = now
    if (spent) return
    travel += event.deltaX
    if (Math.abs(travel) >= 70) { spent = true; stepStyle(travel > 0 ? 1 : -1) }   // fingers swiped left = the next card
  }, { passive: false })
}
function cardGesture(button, { tap, vertical }) {
  let start, swiped = false
  button.style.touchAction = 'none'
  button.addEventListener('pointerdown', event => { start = { id: event.pointerId, x: event.clientX, y: event.clientY }; swiped = false })
  button.addEventListener('pointerup', event => {
    if (!start || start.id !== event.pointerId) { start = undefined; return }
    const dx = event.clientX - start.x, dy = event.clientY - start.y, ax = Math.abs(dx), ay = Math.abs(dy)
    start = undefined
    if (ax > 36 && ax > 1.5 * ay) { swiped = true; stepStyle(dx < 0 ? 1 : -1) }
    else if (ay > 22 && ay > 1.5 * ax && vertical) { swiped = true; vertical(dy < 0 ? 1 : -1) }   // swipe up = next, like scrolling a list
  })
  button.addEventListener('pointercancel', () => { start = undefined })
  button.addEventListener('click', event => {
    event.stopPropagation()
    if (swiped) { swiped = false; return }
    tap?.(event)
  })
}
cardGesture($('logTap'), { tap: openLogChoice, vertical: flipLog })
cardGesture($('idTap'), { tap: () => { closeLogChoice(); $('employeeButton').click() }, vertical: stepEmployee })
cardGesture($('mapTap'), { tap: () => {
  const snapshot = manualFix || currentFix()
  if (!snapshot) return
  window.open(mapsLink(snapshot), '_blank', 'noopener')   // the app opens it in the phone's Maps / browser
} })
cardGesture($('noteTap'), { tap: () => { $('locationTools').showModal(); setTimeout(() => $('stampNote').focus(), 50) } })
for (const button of $('logChoice').querySelectorAll('[data-choose]')) {
  button.addEventListener('click', event => {
    event.stopPropagation()
    logOverride = button.dataset.choose
    showLogChoice()
    closeLogChoice()
    renderLiveStamp()
  })
}
document.addEventListener('click', event => { if (!$('logChoice').hidden && !event.target.closest('#logChoice')) closeLogChoice() })
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderLiveStamp() })
setInterval(renderLiveStamp, 1000)
window.addEventListener('resize', renderLiveStamp)

let nativeLayoutKey = ''
// Phones: the camera area takes the photo's shape, full width and centred, so the live view shows exactly
// what the photo will contain (the camera image fills it, cropped at the centre like the photo).
function layoutFrame() {
  const root = document.documentElement.style
  if (!phoneLayout.matches) {
    for (const name of ['--frame-top', '--frame-height', '--frame-left', '--frame-width', '--frame-gap']) root.removeProperty(name)
    return
  }
  const screenWidth = window.innerWidth, screenHeight = window.innerHeight
  // The frame rests on the shutter tray: its bottom edge, where the stamp sits, must never go under the tray.
  const trayTop = Math.min(screenHeight, screenHeight - ($('controls').offsetHeight || 0))
  let width = screenWidth, height = Math.round(screenWidth * shapeRatio())
  if (height > trayTop) {   // a tall shape (16:9) on a short screen: narrow the frame so all of it fits above the tray
    height = trayTop
    width = Math.min(screenWidth, Math.round(height / shapeRatio()))
  }
  const left = Math.round((screenWidth - width) / 2)
  const top = Math.max(0, Math.round(trayTop - height))
  root.setProperty('--frame-top', `${top}px`)
  root.setProperty('--frame-height', `${height}px`)
  root.setProperty('--frame-left', `${left}px`)
  root.setProperty('--frame-width', `${width}px`)
  root.setProperty('--frame-gap', `${screenHeight - top - height}px`)
  // The native preview is only moved when the camera area really changed (this runs on every resize and bar change).
  const layoutKey = `${left}/${top}/${width}/${height}`
  if (layoutKey !== nativeLayoutKey) {
    nativeLayoutKey = layoutKey
    try { nativeHost?.cameraLayout?.(left, top, width, height) } catch {}
  }
  coverVideo()
  updateCameraGrid()
  renderLiveStamp()
}
window.addEventListener('resize', layoutFrame)
phoneLayout.addEventListener?.('change', layoutFrame)
layoutFrame()
stampFonts.then(renderLiveStamp)

// ---- Property links: all the photos of one property open from one link ----
// The user picks some of the last photos; smaller copies go to a private online store (never the attendance register's) and
// open from one link, on the page web/p/. Nothing is sent before the "Put ... online" button. The link holds a secret that
// cannot be guessed; the key that can delete it stays on this phone. Server side: supabase/functions/geoziptag-property.
const propertyService = `${teamServer.url}/functions/v1/geoziptag-property`
const propertyLinksKey = 'geoziptagPropertyLinks', propertyPhoneKey = 'geoziptagPropertyPhone'
const PROPERTY_PHOTO_SIZE = 1600, PROPERTY_PHOTO_BYTES = 1500000, PROPERTY_NEAR = 100   // pixels on the long side, bytes, metres
const propertyPreview = (() => {
  try { if (JSON.parse(android.updateInfo()).channel === 'preview') return true } catch {}
  return location.pathname.includes('/preview/')
})()
const propertyUrl = (link) => `https://app.geoziptag.com/${propertyPreview ? 'preview/' : ''}p/#${link}`
let propertyLinks = loadJson(propertyLinksKey, [])
propertyLinks = (Array.isArray(propertyLinks) ? propertyLinks : []).filter(item => item?.link && item.key && Date.parse(item.until) > Date.now())
let propertyChosen = new Set(), propertySending = false
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

// Photos that show staff details (Attendance, Week Off, Group) are never offered. Photos kept by an older version have no
// style noted, so the attendance register is asked whether the photo belongs to an entry.
function propertyPhotos() {
  const staff = new Set(register.map(row => row.file))
  return photoHistory.filter(entry => entry.kind !== 'video' && !staff.has(entry.name) &&
    (!entry.style || entry.style === 'satellite' || entry.style === 'qr'))
}
function savePropertyLinks() {
  if (demoOn) return
  try { localStorage.setItem(propertyLinksKey, JSON.stringify(propertyLinks)) } catch {}
}
async function propertyCall(body, headers = {}) {
  let response
  try {
    response = await fetch(propertyService, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', ...headers },
      body: body instanceof Blob ? body : JSON.stringify(body)
    })
  } catch {
    throw Object.assign(new Error('No internet connection. Check it and try again.'), { again: true })
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw Object.assign(new Error(data?.error || 'The photo service did not answer. Try again in a moment.'), { again: response.status >= 500 })
  return data
}
async function propertyCopy(entry) {
  const bitmap = await createImageBitmap(entry.jpeg)
  const scale = Math.min(1, PROPERTY_PHOTO_SIZE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  let blob
  for (const quality of [0.8, 0.65, 0.45]) {
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= PROPERTY_PHOTO_BYTES) break
  }
  const { width, height } = canvas
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('A photo could not be prepared. Close other apps and try again.')
  return { blob, width, height }
}

function drawPropertyPhotos() {
  const photos = propertyPhotos()
  $('propertyGrid').replaceChildren(...photos.map((entry, index) => {
    const tile = el('button', 'property-tile'), image = el('img')
    tile.type = 'button'
    tile.setAttribute('aria-pressed', String(propertyChosen.has(entry)))
    tile.setAttribute('aria-label', `Photo ${index + 1}, ${entry.date.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`)
    image.src = entry.thumb || entry.url
    image.alt = ''
    tile.append(image)
    tile.addEventListener('click', () => {
      if (propertySending) return
      if (!propertyChosen.delete(entry)) propertyChosen.add(entry)
      tile.setAttribute('aria-pressed', String(propertyChosen.has(entry)))
      updatePropertyForm()
    })
    return tile
  }))
  $('propertyNone').hidden = photos.length > 0
  updatePropertyForm()
}
function updatePropertyForm() {
  const chosen = [...propertyChosen], located = chosen.filter(entry => entry.snapshot)
  const spread = located.length ? Math.max(...located.map(entry => metresBetween(entry.snapshot, located[0].snapshot))) : 0
  $('propertySend').disabled = propertySending || !chosen.length
  if (!propertySending) $('propertySend').textContent = chosen.length ? `Put ${plural(chosen.length, 'photo')} online and make the link` : 'Choose the photos'
  $('propertySpread').hidden = spread <= PROPERTY_NEAR
  $('propertySpread').textContent = `Some of these photos were taken ${spread >= 1000 ? `${(spread / 1000).toFixed(1)} km` : `${Math.round(spread)} m`} apart. Check that they are all of the same property.`
}

function openPropertySheet(entry) {
  propertyLinks = propertyLinks.filter(item => Date.parse(item.until) > Date.now())
  if (!propertySending) {
    // The photo being viewed, and the others the app knows were taken at the same place.
    const photos = propertyPhotos(), start = photos.includes(entry) ? entry : undefined
    propertyChosen = new Set(photos.filter(other => other === start ||
      (start?.snapshot && other.snapshot && other.style && metresBetween(other.snapshot, start.snapshot) <= PROPERTY_NEAR)))
    $('propertyTitle').value = ''
    $('propertyStatus').textContent = ''
    showPropertyForm(!!start || !propertyLinks.length)
  }
  drawPropertyLinks()
  document.querySelector('dialog[open]')?.close()
  $('propertySheet').showModal()
}
function showPropertyForm(show) {
  $('propertyForm').hidden = !show
  $('propertyNew').hidden = show
  if (show) drawPropertyPhotos()
}

async function makePropertyLink() {
  const chosen = propertyPhotos().filter(entry => propertyChosen.has(entry))
  if (propertySending || demoOn || !chosen.length) return
  const say = (text) => { $('propertyStatus').textContent = text }
  let made
  const auth = () => ({ 'x-link': made.link, 'x-key': made.key })
  propertySending = true
  $('propertyTitle').disabled = $('propertySend').disabled = true
  $('propertySend').textContent = 'Making the link…'
  try {
    let phone = storageGet(propertyPhoneKey)
    if (!phone) storageSet(propertyPhoneKey, phone = newUuid())   // a random number, only so one phone cannot make endless links
    const at = chosen.find(entry => entry.snapshot), title = $('propertyTitle').value.trim()
    made = await propertyCall({
      action: 'create', phone, title,
      place: at ? fullAddress(at.address) || placeHeading(at.snapshot, at.address) : '', lat: at?.snapshot.lat, lon: at?.snapshot.lon
    })
    for (const [index, entry] of chosen.entries()) {
      say(`Sending photo ${index + 1} of ${chosen.length}…`)
      const { blob, width, height } = await propertyCopy(entry)
      const headers = { ...auth(), 'Content-Type': 'image/jpeg', 'x-photo': [index, width, height, entry.date.getTime()].join() }
      for (let attempt = 1; ; attempt++) {
        try { await propertyCall(blob, headers); break } catch (error) {
          if (!error.again || attempt === 3) throw error
          await new Promise(resolve => setTimeout(resolve, 1500 * attempt))
        }
      }
    }
    const { expires_at: until } = await propertyCall({ action: 'publish', link: made.link, key: made.key, photos: chosen.length })
    propertyLinks.unshift({ link: made.link, key: made.key, title, photos: chosen.length, until })
    savePropertyLinks()
    propertySending = false
    showPropertyForm(false)
    drawPropertyLinks()
    $('propertyDone').textContent = 'Your link is ready. Send it to anyone who should see this property.'
    $('propertySheet').scrollTop = 0
    if (!$('propertySheet').open) message('Your property link is ready: Settings, Property links.', 6000)
  } catch (error) {
    // Nothing opens half finished: what was sent is removed (or, with no connection, cleared by the server within a day or so).
    if (made) propertyCall({ action: 'delete', link: made.link, key: made.key }).catch(() => {})
    say(`${error.message} No link was made.`)
    if (!$('propertySheet').open) message('The property link could not be made. Open Property links in Settings to try again.', 6000)
  } finally {
    propertySending = false
    $('propertyTitle').disabled = false
    updatePropertyForm()
  }
}

async function copyPropertyLink(url, button) {
  let copied = false
  try { await navigator.clipboard.writeText(url); copied = true } catch {}
  button.textContent = copied ? 'Copied' : 'Press and hold the link to copy'
  setTimeout(() => { button.textContent = 'Copy' }, 2500)
}
function drawPropertyLinks() {
  $('propertyDone').textContent = ''
  $('propertyListHead').hidden = !propertyLinks.length
  $('propertySummary').textContent = propertyLinks.length ? plural(propertyLinks.length, 'link') : "One link for all of a property's photos"
  $('propertyList').replaceChildren(...propertyLinks.map(item => {
    const url = propertyUrl(item.link), text = `${item.title || 'Property photos'}\n${url}`
    const card = el('div', 'property-card'), actions = el('div', 'property-actions'), open = el('a', 'property-url', url)
    open.href = url
    const whatsapp = el('a', 'primary', 'WhatsApp')
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(text)}`
    for (const anchor of [open, whatsapp]) { anchor.target = '_blank'; anchor.rel = 'noopener' }
    const button = (label, action, className = '') => {
      const node = el('button', className, label)
      node.type = 'button'
      node.addEventListener('click', () => action(node))
      return node
    }
    actions.append(whatsapp, button('Copy', node => copyPropertyLink(url, node)))
    if (navigator.share) actions.append(button('Share', () => navigator.share({ title: item.title || 'Property photos', text: item.title || 'Property photos', url }).catch(() => {})))
    actions.append(button('Delete', node => deletePropertyLink(item, node), 'property-delete'))
    card.append(el('strong', '', item.title || 'Property photos'),
      el('small', '', `${plural(item.photos, 'photo')} · works until ${new Date(item.until).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`), open, actions)
    return card
  }))
}
async function deletePropertyLink(item, button) {
  if (!confirm(`Delete this link${item.title ? ` (${item.title})` : ''}? It stops working for everyone, and its photos are removed from the internet. Your own photos stay on this phone.`)) return
  button.disabled = true
  try {
    await propertyCall({ action: 'delete', link: item.link, key: item.key })
    propertyLinks = propertyLinks.filter(other => other !== item)
    savePropertyLinks()
    drawPropertyLinks()
    $('propertyDone').textContent = 'The link is deleted.'
    if (!propertyLinks.length) showPropertyForm(true)
  } catch (error) {
    button.disabled = false
    $('propertyDone').textContent = `${error.message} The link still works.`
  }
}
$('propertyLink').addEventListener('click', () => openPropertySheet(lastPhoto))
$('propertyRow').addEventListener('click', () => openPropertySheet())
$('propertyNew').addEventListener('click', () => { propertyChosen = new Set(); $('propertyDone').textContent = ''; showPropertyForm(true) })
$('propertyForm').addEventListener('submit', event => { event.preventDefault(); makePropertyLink() })
drawPropertyLinks()

// ---- App updates (Android and iOS apps): the app downloads signed web updates in the background ----
if (typeof android !== 'undefined' && android && typeof android.updateInfo === 'function') {
  let info = {}
  try { info = JSON.parse(android.updateInfo()) } catch {}
  $('appVersion').textContent = `GeoZiptag · v${info.app || '?'} · web ${info.web || ''}${info.channel === 'preview' ? ' (preview)' : ''}`.trim()
  if (info.updates) {
    $('updatesGroup').hidden = false
    const messages = {
      checking: () => 'Checking…',
      current: () => 'You have the latest version.',
      ready: (label) => `Update ${label} is ready. Restart to apply it.`,
      'needs-apk': () => 'This update needs a newer app version. Install the latest APK.',
      'needs-app': () => 'This update needs a newer version of the app. Install the latest build.',
      error: (text) => text || 'Could not check for updates. Try again later.'
    }
    window.onOtaStatus = (state, detail) => {
      $('updateStatus').textContent = (messages[state] || (() => ''))(detail)
      $('checkUpdates').disabled = state === 'checking'
      $('updateReady').hidden = state !== 'ready'
    }
    if (info.pending) window.onOtaStatus('ready', info.pendingLabel)
    // Preview versions: every change on a work branch is published to a separate preview address; this switch makes
    // this phone follow it (and back). Each side keeps its own downloads, so switching never mixes versions.
    // Older installs of the app do not have this call, so the row stays hidden there.
    if (typeof android.setUpdateChannel === 'function') {
      const toggle = $('previewChannel')
      // For testers only: hidden unless this phone already follows the preview (it must always have the way back),
      // or the version line at the bottom of Settings was tapped 7 times, each within 2 seconds of the last.
      // Nothing is stored for this: closing the app hides the row again once the phone is back on the live version.
      toggle.checked = info.channel === 'preview'
      $('previewRow').hidden = !toggle.checked
      let versionTaps = 0, lastVersionTap = 0
      $('appVersion').addEventListener('click', () => {
        const now = Date.now()
        versionTaps = now - lastVersionTap < 2000 ? versionTaps + 1 : 1
        lastVersionTap = now
        if (versionTaps >= 7 && $('previewRow').hidden) {
          $('previewRow').hidden = false
          $('updateStatus').textContent = 'Preview versions are now shown below.'
        }
      })
      $('previewHint').textContent = toggle.checked ? 'This phone follows the preview. Turn off to go back to the live version.' : 'Try the newest changes before they go live'
      toggle.addEventListener('change', () => {
        toggle.disabled = true
        $('updateStatus').textContent = toggle.checked ? 'Switching to the preview version…' : 'Switching back to the live version…'
        android.setUpdateChannel(toggle.checked ? 'preview' : 'live')   // the app restarts the page on the other version
      })
    }
    $('checkUpdates').addEventListener('click', () => android.checkForUpdates())
    $('updateReady').addEventListener('click', () => {
      // Not while the start-up checks are still running: a reload now would restart the camera mid-start.
      if (launchCover?.isConnected) return
      android.applyUpdate()
    })
  }
} else {
  $('appVersion').textContent = 'GeoZiptag · web version'
}
// The page started properly: an update being served is good (otherwise it is rolled back).
try { android?.otaConfirm?.() } catch {}

// ---- PREVIEW BRANCH ONLY, never for main: manager PINs with a practice team ----
// The server side of manager PINs is not live yet. So a practice team answers inside this page: made-up people, nothing saved
// or sent, and the phone's own data comes back when it ends (the tour's way of doing that, see geoziptagDemo). Outside the
// practice, a real team goes on with the calls the live app uses, with one shared PIN and no organisation name.
const liveTeamCall = teamCall, liveSignPhotos = signPhotos, liveShowUser = showRegisterUser
let practice
teamCall = async (name, body) => {
  if (practice) {
    await new Promise(r => setTimeout(r, 250))
    const answer = practice(name.replace('geoziptag_', ''), body)
    if (answer?.error) throw Object.assign(new Error(answer.error), { refused: true })
    return answer
  }
  const { p_manager, p_organisation, ...rest } = body
  if (name === 'geoziptag_find_team') return liveTeamCall('geoziptag_join', body)
  if (name === 'geoziptag_start_team') return liveTeamCall('geoziptag_create_team', rest)
  if (name === 'geoziptag_note_export') return { noted: true }
  if (name === 'geoziptag_open_register') {
    if (p_manager) throw new Error('Manager IDs work only in the practice team for now. Leave the ID empty for your real team.')
    return { ...await liveTeamCall('geoziptag_list', rest), owner: true }
  }
  if (/^geoziptag_(owner|change_pin)$/.test(name)) throw new Error('This works only in the practice team for now.')
  return liveTeamCall(name, body)
}
showRegisterUser = (result) => {
  liveShowUser(result)
  if (!practice) $('openManagers').hidden = $('changeMyPin').hidden = true
}
signPhotos = () => {
  if (!practice) return liveSignPhotos()
  photoLinks = new Map(teamRows.filter(row => row.photo).map(row => [row.photo, row.photo])); photoLinksUntil = Infinity
  showPhotos()
}

// The same rules as supabase/migrations/0006_geoziptag_manager_pins.sql, for one team at a time in this page's memory.
function practiceServer() {
  const teams = [], digits = /^\d{6}$/, clean = (text) => String(text || '').trim()
  const two = (n) => String(n).padStart(2, '0'), today = new Date()
  const row = (id, name, action, h, m, status, photo) => {
    const at = new Date(today); at.setHours(h, m, 0, 0)
    return { id, name: `Demo · ${name}`, action, time: at.toISOString(), date: `${two(at.getDate())}/${two(at.getMonth() + 1)}/${at.getFullYear()}`, clock: `${two(h)}:${two(m)}:00`, place: 'Demo Office', status, device: 'Android', photo: photo && new URL('assets/stamp-example.jpg', document.baseURI).href }
  }
  const rows = [row('DEMO003', 'Meena Iyer', 'weekoff', 9, 40, 'WEEK OFF'), row('DEMO002', 'Ravi Kumar', 'in', 9, 24, 'LATE 24 MIN', true), row('DEMO001', 'Anita Rao', 'in', 8, 57, 'ON TIME', true)]
  const find = (code) => teams.find(item => item.code === clean(code).toUpperCase())
  const about = (item) => ({ code: item.code, name: item.name, team: item.team, organisation: item.organisation })
  const note = (item, who, action, extra) => {
    if (action === 'open' && item.record.some(line => line.action === 'open' && line.by === who && Date.now() - new Date(line.at) < 600000)) return
    item.record.unshift({ at: new Date().toISOString(), action, by: who, who: who === item.owner ? 'Owner' : who.name, id: who.id, ...extra })
  }
  const signIn = (code, id, pin) => {
    const item = find(code), wanted = clean(id).toUpperCase()
    if (!item) return { error: 'Unknown team code' }
    const who = wanted ? item.managers.find(manager => manager.id === wanted) : item.owner
    if (who?.failed >= 10 && Date.now() - who.since < 900000) return { error: 'Too many wrong PINs. Try again in 15 minutes.' }
    if (who?.pin !== pin) {
      if (who) { if (!(Date.now() - who.since < 900000)) { who.failed = 0; who.since = Date.now() } who.failed++ }
      return { error: wanted ? 'Wrong manager ID or PIN' : 'Wrong PIN. If the owner gave you a manager ID, type it too.' }
    }
    who.failed = 0
    return { item, who }
  }
  const page = (item) => ({
    organisation: item.organisation,
    managers: item.managers.map(manager => ({ id: manager.id, name: manager.name, locked: manager.failed >= 10 && Date.now() - manager.since < 900000,
      opened: item.record.find(line => line.action === 'open' && line.by === manager)?.at })).sort((a, b) => a.name.localeCompare(b.name)),
    record: item.record.map(({ by, ...line }) => line)
  })
  const calls = {
    find_team: ({ p_code }) => { const item = find(p_code); return item ? about(item) : null },
    start_team: ({ p_organisation, p_name, p_pin }) => {
      const code = `${(p_name.toUpperCase().replace(/[^A-Z]/g, '') + 'TEAM').slice(0, 4)}-${two(Math.floor(Math.random() * 100))}${two(Math.floor(Math.random() * 100))}`
      const item = { code, name: clean(p_name), team: newRef(), organisation: clean(p_organisation), owner: { pin: p_pin, own: true }, managers: [], record: [] }
      teams.push(item)
      return about(item)
    },
    open_register: ({ p_code, p_manager, p_pin, p_employee }) => {
      const { error, item, who } = signIn(p_code, p_manager, p_pin)
      if (error) return { error }
      note(item, who, 'open')
      return { team: item.name, code: item.code, organisation: item.organisation, who: who.name || 'Owner', manager_id: who.id, owner: who === item.owner, change_pin: !who.own,
        rows: rows.filter(entry => !p_employee || entry.id === p_employee.toUpperCase()) }
    },
    note_export: ({ p_code, p_manager, p_pin, p_entries }) => {
      const { error, item, who } = signIn(p_code, p_manager, p_pin)
      if (error) return { error }
      note(item, who, 'export', { entries: p_entries })
      return { noted: true }
    },
    change_pin: ({ p_code, p_manager, p_pin, p_new_pin }) => {
      const { error, item, who } = signIn(p_code, p_manager, p_pin)
      if (error) return { error }
      if (p_new_pin === p_pin) return { error: 'That is the PIN you have now. Choose a different one.' }
      if (who === item.owner && item.managers.some(manager => manager.pin === p_new_pin)) return { error: 'Choose a different PIN: a manager has this one.' }
      who.pin = p_new_pin; who.own = true
      note(item, who, 'change_pin')
      return { changed: true }
    },
    owner: ({ p_code, p_pin, p_do, p_id, p_name, p_new_pin }) => {
      const { error, item, who } = signIn(p_code, '', p_pin)
      if (error) return { error }
      const id = clean(p_id).toUpperCase(), name = clean(p_name), manager = item.managers.find(one => one.id === id)
      if (p_do === 'add' || p_do === 'new_pin') {
        if (!digits.test(p_new_pin)) return { error: 'The manager\'s PIN must be 6 digits.' }
        if (p_new_pin === p_pin) return { error: 'Choose a different PIN: this one is yours.' }
      }
      if (p_do === 'organisation') {
        if (name.length < 2) return { error: 'Type the organisation\'s name.' }
        item.organisation = name; note(item, who, p_do, { about: name })
      }
      if (p_do === 'add') {
        if (!/^[A-Z0-9][A-Z0-9._-]{0,19}$/.test(id) || id === 'OWNER') return { error: 'The manager ID can have letters, numbers, dots and dashes, up to 20.' }
        if (name.length < 2) return { error: 'Type the manager\'s name.' }
        if (manager) return { error: 'A manager already has that ID.' }
        item.managers.push({ id, name, pin: p_new_pin }); note(item, who, p_do, { about: `${name} (${id})` })
      }
      if (p_do === 'new_pin') { Object.assign(manager, { pin: p_new_pin, own: false, failed: 0 }); note(item, who, p_do, { about: `${manager.name} (${id})` }) }
      if (p_do === 'remove') { item.managers = item.managers.filter(one => one !== manager); note(item, who, p_do, { about: `${manager.name} (${id})` }) }
      return page(item)
    }
  }
  return (name, body) => calls[name]?.(body) ?? null
}
{
  const card = el('div', 'practice-card'), start = el('button', 'primary', 'Try it with a practice team')
  start.type = 'button'; start.id = 'startPractice'
  card.append(el('strong', '', 'New: a PIN for each manager'), el('p', 'hint', 'In this preview it works in a practice team, with made-up people. Nothing is saved or sent. Your real team works as before, with its one PIN and no organisation name yet.'), start)
  $('hubTeam').prepend(card)
  start.addEventListener('click', () => {
    if (demoOn) return
    const day = new Date(); day.setHours(9, 0, 0, 0)
    window.geoziptagDemo.begin(tourData(day))
    practice = practiceServer()
    card.hidden = true
    $('changeMyPin').hidden = false
    $('newOrganisation').value = 'Demo Temple'; $('newTeamName').value = 'Main Office'
    $('managerId').value = $('managerPin').value = $('newTeamPin').value = $('teamStatus').textContent = $('managerStatus').textContent = ''
    const bar = el('div', 'practice-bar'), end = el('button', '', 'End practice')
    end.type = 'button'
    end.addEventListener('click', () => window.geoziptagDemo.end())
    bar.append(el('span', '', 'Practice team. Nothing is saved or sent.'), end)
    setInterval(() => { const parent = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body; if (bar.parentNode !== parent) parent.append(bar) }, 150)   // stays on top of whatever is open
    openHub('team')
  })
}

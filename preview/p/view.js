// The page behind a property link: asks for the property's photos with the secret after the #, and shows them.
const SERVICE = 'https://ziebgspujtdzkiwyybsa.supabase.co/functions/v1/geoziptag-property'
const $ = (id) => document.getElementById(id)
let photos = [], openedAt = 0, asking = false

const link = () => location.hash.slice(1)
const say = (text, retry = false) => {
  $('status').textContent = text
  $('status').hidden = !text
  $('again').hidden = !retry
}

async function ask() {
  let response
  try {
    // text/plain: no second round trip to ask permission first, which matters on a slow phone connection
    response = await fetch(SERVICE, { method: 'POST', body: JSON.stringify({ action: 'view', link: link() }), credentials: 'omit' })
  } catch {
    throw Object.assign(new Error('The photos could not be opened. Check the internet and try again.'), { retry: true })
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(data?.photos)) {
    throw Object.assign(new Error(data?.error || 'The photos could not be opened. Try again.'), { retry: response.status !== 404 })
  }
  openedAt = Date.now()
  return data
}

function picture(photo, index, lazy) {
  const image = document.createElement('img')
  image.alt = `Photo ${index + 1} of ${photos.length}`
  image.decoding = 'async'
  if (lazy) image.loading = 'lazy'
  image.width = photo.width
  image.height = photo.height
  image.src = photo.url
  return image
}

async function open() {
  if (asking) return
  asking = true
  $('head').hidden = $('photos').hidden = true
  say('Opening the photos…')
  try {
    if (!link()) throw new Error('This link is not complete. Ask the person who sent it to send it again.')
    const home = await ask()
    photos = home.photos
    $('title').textContent = home.title || 'Property photos'
    document.title = `${home.title || 'Property photos'} · GeoZiptag`
    $('place').textContent = home.place || ''
    $('place').hidden = !home.place
    const located = Number.isFinite(home.lat) && Number.isFinite(home.lon)
    if (located) {
      const maps = new URL('https://www.google.com/maps/search/')
      maps.search = new URLSearchParams({ api: '1', query: `${home.lat.toFixed(6)},${home.lon.toFixed(6)}` })
      $('maps').href = maps
    }
    $('maps').hidden = !located
    const taken = photos.map(photo => Date.parse(photo.taken_at)).filter(Number.isFinite)
    const day = taken.length ? new Date(Math.max(...taken)).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
    $('count').textContent = `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}${day ? ` · taken ${day}` : ''}`
    $('photos').replaceChildren(...photos.map((photo, index) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.append(picture(photo, index, index > 5))
      button.addEventListener('click', () => show(index))
      return button
    }))
    $('head').hidden = $('photos').hidden = false
    say('')
  } catch (error) {
    say(error.message, error.retry)
  } finally {
    asking = false
  }
}

// ---- One photo at a time, over the whole screen: swipe, the arrows or the arrow keys ----
const strip = $('strip')
const current = () => Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth))
function count() {
  const index = current()
  $('counter').textContent = `${index + 1} / ${photos.length}`
  $('previous').disabled = index <= 0
  $('next').disabled = index >= photos.length - 1
}
function show(index) {
  strip.replaceChildren(...photos.map((photo, at) => picture(photo, at, Math.abs(at - index) > 1)))
  $('viewer').showModal()
  strip.scrollLeft = index * strip.clientWidth
  count()
}
const step = (by) => strip.scrollTo({ left: (current() + by) * strip.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
strip.addEventListener('scroll', count, { passive: true })
$('previous').addEventListener('click', () => step(-1))
$('next').addEventListener('click', () => step(1))
$('close').addEventListener('click', () => $('viewer').close())
$('viewer').addEventListener('close', () => strip.replaceChildren())
$('viewer').addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return
  event.preventDefault()
})

$('again').addEventListener('click', open)
$('report').addEventListener('click', () => {
  $('report').href = `mailto:support@geoziptag.com?${new URLSearchParams({ subject: 'Report a property link', body: `Page: ${location.href}\n\nWhat is wrong: ` }).toString().replaceAll('+', '%20')}`
})
window.addEventListener('hashchange', open)
// The photo links run out after an hour: coming back to a page left open asks for new ones.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && photos.length && Date.now() - openedAt > 50 * 60000 && !$('viewer').open) open()
})
open()

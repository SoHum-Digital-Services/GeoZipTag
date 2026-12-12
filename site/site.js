const menu = document.querySelector('.hamb')
const nav = document.getElementById('nav')
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
  nav.classList.toggle('shown', open)
}
menu.addEventListener('click', () => toggleMenu(!nav.classList.contains('shown')))
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('shown')) {
    toggleMenu(false)
    menu.focus()
  }
})
document.addEventListener('focusin', event => {
  if (!event.target.closest('header')) toggleMenu(false)
})

const picks = Array.from(document.querySelectorAll('.pick'))
function choose(key) {
  for (const pick of picks) {
    const active = pick.dataset.key === key
    document.getElementById(pick.dataset.key).hidden = !active
    if (active) pick.setAttribute('aria-current','true')
    else pick.removeAttribute('aria-current')
  }
}
function sync() {
  const key = location.hash.slice(1)
  const found = picks.some(pick => pick.dataset.key === key)
  if (found || !key) choose(found ? key : 'camera')
  if (found) document.getElementById('features').scrollIntoView()
}
if (picks.length) {
  choose('camera')
  sync()
  window.addEventListener('hashchange', sync)
  window.addEventListener('popstate', sync)
  picks.forEach(pick => pick.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (location.hash !== pick.hash) history.pushState(null,'',pick.hash)
    sync()
  }))
}

const viewer = document.getElementById('viewer')
const media = viewer.querySelector('.media')
document.querySelectorAll('[data-film],[data-shot]').forEach(trigger => {
  trigger.addEventListener('click', event => {
    if (!viewer.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    const isFilm = trigger.hasAttribute('data-film')
    const item = document.createElement(isFilm ? 'video' : 'img')
    if (isFilm) {
      item.controls = true
      item.playsInline = true
      item.setAttribute('aria-label', trigger.dataset.title)
    } else item.alt = trigger.dataset.title
    item.src = trigger.href
    media.replaceChildren(item)
    viewer.querySelector('h2').textContent = trigger.dataset.title
    viewer.querySelector('p').textContent = trigger.dataset.copy
    viewer.showModal()
    if (isFilm) item.play().catch(() => {})
  })
})
viewer.querySelector('.exit').addEventListener('click', () => viewer.close())
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close()
})
viewer.addEventListener('close', () => {
  media.querySelector('video')?.pause()
  media.replaceChildren()
})

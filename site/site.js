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
  for (const dot of document.querySelectorAll('.swipe button')) {
    if (dot.dataset.key === key) dot.setAttribute('aria-current','true')
    else dot.removeAttribute('aria-current')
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

// Swipe the phone picture sideways to see the next or the previous screen (the four choices above still work by tapping).
// The dots under the picture show which one is open and are buttons too; the hint line only shows on touch screens.
if (picks.length) {
  const arts = Array.from(document.querySelectorAll('.panel .art'))
  const open = () => picks.findIndex(pick => pick.hasAttribute('aria-current'))
  const show = index => {
    const key = picks[(index + picks.length) % picks.length].dataset.key
    choose(key)
    history.replaceState(null, '', '#' + key)
  }
  for (const art of arts) {
    const bar = document.createElement('div')
    bar.className = 'swipe'
    const row = document.createElement('div')
    for (const pick of picks) {
      const dot = document.createElement('button')
      dot.type = 'button'
      dot.dataset.key = pick.dataset.key
      dot.setAttribute('aria-label', pick.querySelector('b')?.textContent || pick.dataset.key)
      dot.addEventListener('click', () => show(picks.indexOf(pick)))
      row.append(dot)
    }
    const hint = document.createElement('small')
    hint.textContent = 'Swipe to see more screens'
    bar.append(row, hint)
    art.append(bar)
    let from, swiped
    art.addEventListener('pointerdown', event => {
      if (event.target.closest('.swipe')) return
      from = { x: event.clientX, y: event.clientY }
      swiped = false
    })
    art.addEventListener('pointerup', event => {
      if (!from) return
      const dx = event.clientX - from.x, dy = event.clientY - from.y
      from = undefined
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return
      swiped = true
      show(open() + (dx < 0 ? 1 : -1))
    })
    art.addEventListener('pointercancel', () => { from = undefined })
    art.addEventListener('click', event => {
      if (!swiped) return
      swiped = false
      event.preventDefault()
      event.stopPropagation()
    }, true)
  }
  choose(document.querySelector('.pick[aria-current]')?.dataset.key || 'camera')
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

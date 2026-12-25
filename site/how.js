// The player of how.html. The slides are in the page itself, one section each. In them:
//   data-at="7"      it appears in the 7th second
//   data-until="9"   it goes in the 9th second
//   data-lit="4"     it is marked from the 4th second on
//   data-lasts="30"  on a section: the next one comes after that
// Without this script the page is all of the slides, one below the other.
// The dinner on the slides says and does what the app does that Given made (examples/dinner), but it is a copy that lives in this page.
for (const el of document.querySelectorAll('.dinner')) {
  const names = el.dataset.names.split(','), seats = Number(el.dataset.seats)
  const draw = (message = '', typed = '') => {
    el.innerHTML = '<h3>Dinner</h3><p>Guest list for my dinner on Friday.</p><h4>Who is coming</h4><ol></ol>'
      + (names.length < seats ? '<form>' + (message ? '<p class="message" role="alert"></p>' : '') + '<label>Your name<input name="name" autocomplete="off"></label><button>Add me</button></form>' : '<p class="full" role="status">Sorry, the table is full.</p>')
    for (const n of names) { const li = document.createElement('li'); li.textContent = n; el.querySelector('ol').append(li) }
    const form = el.querySelector('form'); if (!form) return
    form.querySelector('input').value = typed
    if (message) form.querySelector('.message').textContent = message
    form.onsubmit = (e) => {
      e.preventDefault()
      const name = form.querySelector('input').value.trim()
      const wrong = !name ? 'Please write your name.' : name.length > 80 ? 'Please write a shorter name.' : names.some((n) => n.toLowerCase() === name.toLowerCase()) ? 'This name is already on the list.' : ''
      if (!wrong) names.push(name)
      draw(wrong, wrong ? name : '')
      el.querySelector('input')?.focus({ preventScroll: true })
    }
  }
  draw()
}

const film = document.querySelector('.film'), scenes = [...film.querySelectorAll('.scene')]
const play = film.querySelector('.play'), backward = film.querySelector('.back'), forward = film.querySelector('.next'), bar = forward.querySelector('i'), list = film.querySelector('.controls ol')
const small = matchMedia('(max-width: 47rem)'), still = matchMedia('(prefers-reduced-motion: reduce)').matches
let aloud = false, i = 0, t = 0, running = false, last = 0

const at = (el) => Number(el.dataset.at ?? 0), parts = () => [...scenes[i].querySelectorAll('.part')], lasts = () => Number(scenes[i].dataset.lasts)
/** Every moment at which something happens in this slide. */
const moments = () => [...scenes[i].querySelectorAll('[data-at], [data-until], [data-lit]')].flatMap((el) => [el.dataset.at, el.dataset.until, el.dataset.lit]).filter(Boolean).map(Number).sort((a, b) => a - b)
const shown = () => Math.max(0, ...moments())

const chapters = []
scenes.forEach((s, n) => {
  if (s.dataset.chapter) chapters.push({ name: s.dataset.chapter, from: n, to: n })
  chapters.at(-1).to = n
})
for (const c of chapters) {
  const li = document.createElement('li')
  li.style.flexGrow = c.to - c.from + 1
  li.innerHTML = '<button type="button"><i><b></b></i><span></span></button>'
  li.querySelector('span').textContent = c.name
  li.firstChild.onclick = () => { running = !still; go(c.from) }
  list.append(li)
  c.button = li.firstChild; c.far = li.querySelector('b')
}

function look() {
  for (const el of scenes[i].querySelectorAll('[data-at]')) el.classList.toggle('yet', t < at(el))
  for (const el of scenes[i].querySelectorAll('[data-until]')) el.classList.toggle('gone', t >= Number(el.dataset.until))
  for (const el of scenes[i].querySelectorAll('[data-lit]')) el.classList.toggle('now', t >= Number(el.dataset.lit))
  // A small screen has one thing at a time: the newest.
  const newest = parts().filter((x) => at(x) <= t).at(-1) ?? parts()[0]
  for (const x of parts()) x.classList.toggle('newest', x === newest)
  const over = i === scenes.length - 1 && t >= shown()
  play.dataset.is = over ? 'again' : running ? 'pause' : 'play'
  play.ariaLabel = over ? 'Play again' : running ? 'Pause' : 'Play'
  backward.disabled = i === 0
  forward.disabled = over
  bar.style.transform = `scaleX(${running && !over ? Math.min(1, t / lasts()) : 0})`
  chapters.forEach((c) => {
    const here = i >= c.from && i <= c.to
    if (here) c.button.setAttribute('aria-current', 'step'); else c.button.removeAttribute('aria-current')
    c.far.style.transform = `scaleX(${i > c.to ? 1 : here ? (i - c.from + Math.min(1, t / lasts())) / (c.to - c.from + 1) : 0})`
  })
}

/** Shows slide n. What was there before glides to where it is now. */
function go(n, all) {
  const was = new Map(parts().filter((x) => x.offsetParent && !x.classList.contains('yet')).map((x) => [x.dataset.card, x.getBoundingClientRect()]))
  scenes[i].classList.remove('on')
  i = Math.max(0, Math.min(scenes.length - 1, n)); t = 0
  scenes[i].classList.add('on')
  if (aloud) film.querySelector('.aloud').textContent = scenes[i].querySelector('.caption').textContent
  aloud = true
  if (all || (still && !small.matches)) t = shown()
  look()
  if (!still) for (const x of parts()) {
    const from = was.get(x.dataset.card), to = x.getBoundingClientRect()
    if (from && to.width && at(x) <= t) x.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.3, .9, .3, 1)' })
  }
  wake()
}
let frame = 0
function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick) } }
function tick(now) {
  frame = 0
  if (!running) { look(); return }
  t += last ? Math.min((now - last) / 1000, .25) * (small.matches && t < shown() ? .75 : 1) : 0
  last = now
  if (t >= lasts()) { if (i < scenes.length - 1) { go(i + 1); return } running = false }
  look()
  frame = requestAnimationFrame(tick)
}
/** What a slide still has to show comes before the next slide. */
function next() {
  if (t >= shown()) { if (i < scenes.length - 1) go(i + 1); return }
  const cards = parts().map(at).filter((x) => x > t)
  t = small.matches && cards.length ? Math.max(cards[0], ...moments().filter((x) => x < (cards[1] ?? Infinity))) : shown()
  look(); wake()
}
const back = () => go(i - 1, true)
function pressed() {
  if (i === scenes.length - 1 && t >= shown()) { running = true; go(0); return }
  running = !running
  if (running && t >= lasts()) go(i + 1); else { look(); wake() }
}
/** Whoever touches something wants to look at it, not have it taken away. */
function hold() { running = false; if (t < shown()) t = shown(); look() }

play.onclick = pressed; forward.onclick = next; backward.onclick = back
for (const s of scenes) { s.querySelector('.stage')?.addEventListener('pointerdown', hold); s.querySelector('.stage')?.addEventListener('focusin', hold) }
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input')) return
  if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') { if (i) back() } else if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); pressed() }
})
// Nobody misses anything while they are somewhere else.
document.addEventListener('visibilitychange', () => { last = 0 })

film.classList.add('plays')
running = !still
go(0)

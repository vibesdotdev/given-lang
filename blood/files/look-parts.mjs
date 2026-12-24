// Tries a part that somebody drew: does to its things and places what a person would, and says what is to be seen of them. It comes after look.mjs, in
// the same file. It knows nothing of what was asked for, nor of what a part is about: parts_look.blood does. A part is what is in [data-given-part],
// a thing in it has data-given-thing with its id, and a place has data-given-place with what being there means.

MORE.looking.push(() => {
  const { words, one, named, seen, shown, every, holds, top, whole, still, asked, trouble } = window.look.inner
  const boxOf = (name) => every(document.body, '[data-given-part]').find((e) => e.dataset.givenPart === name)
  const inBox = (name, css) => every(boxOf(name) ?? document.createElement('i'), css)
  const things = (name, id) => inBox(name, '[data-given-thing]').filter((e) => id === undefined || e.dataset.givenThing === String(id))
  const places = (name) => inBox(name, '[data-given-place]')
  /** The same values in any order are the same place, and lastName is last-name. */
  const same = (a, b) => { const flat = (x) => JSON.stringify(Object.entries(x).map(([k, v]) => [k.replace(/[^a-z0-9]/gi, '').toLowerCase(), v]).sort(([p], [q]) => (p < q ? -1 : 1))); return flat(a) === flat(b) }
  const placeOf = (name, to) => places(name).filter((e) => same(JSON.parse(e.dataset.givenPlace), to))
  /** The days that are said in it as days, whatever they look like. */
  const days = (e) => [...(e.matches('time[datetime]') ? [e] : []), ...every(e, 'time[datetime]')].filter(seen).map((x) => x.dateTime)
  const told = (e) => ({ text: one(words(e, true)), heard: one(e.getAttribute('aria-label') ?? words(e)), days: days(e), seen: seen(e) })

  /** Everything that is drawn: what it is, where, and in which colours. What a mouse or the keyboard does to it for a moment is no part of that. */
  function picture(name) {
    const box = boxOf(name)
    if (!box) return []
    const from = box.getBoundingClientRect()
    return every(box, '*').filter((e) => e.checkVisibility()).map((e) => {
      const r = e.getBoundingClientRect()
      const how = getComputedStyle(e)
      const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('').replace(/\s+/g, ' ').trim()
      return { e: e.tagName.toLowerCase(), text, heard: e.getAttribute('aria-label') ?? '', at: [r.left - from.left, r.top - from.top, r.width, r.height].map(Math.round), how: [how.color, how.backgroundColor, how.fill, how.opacity, how.transform].join(' ') }
    })
  }
  const settled = async () => { document.activeElement?.blur?.(); await still(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); await still() }
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) <= 1)
  /** The first thing that is not the same in two pictures, in words, or nothing. */
  function unlike(was, now) {
    for (let i = 0; i < Math.max(was.length, now.length); i++) {
      const [a, b] = [was[i], now[i]]
      const say = (x) => (x.text || x.heard ? `"${(x.text || x.heard).slice(0, 40)}"` : `a <${x.e}>`)
      if (!a) return `${say(b)} is there as well`
      if (!b) return `${say(a)} is gone`
      if (a.e !== b.e || a.text !== b.text || a.heard !== b.heard) return `there is ${say(b)} where there should be ${say(a)}`
      if (!near(a.at, b.at)) return `${say(a)} is somewhere else, or of another size`
      if (a.how !== b.how) return `${say(a)} has another colour`
    }
    return ''
  }
  let kept = []
  Object.assign(window.look.more, {
    async drawn(name) {
      const so = JSON.stringify((await asked('now'))?.world ?? {})
      await settled()
      const box = boxOf(name)
      const alert = every(document.body, '[role=alert]').map((e) => one(words(e, true))).join(' ')
      return {
        there: !!box, so: JSON.parse(so), alert, text: box ? one(words(box, true)) : '', bits: box ? every(box, '*').filter(shown).map((e) => one([...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' '))).filter((x) => x) : [], days: box ? days(box) : [],
        things: things(name).map((e) => ({ id: +e.dataset.givenThing, ...told(e), held: e.getAttribute('aria-pressed') === 'true' })),
        places: places(name).map((e) => ({ to: JSON.parse(e.dataset.givenPlace), ...told(e) })),
        within: [...things(name), ...places(name)].filter((e) => [...things(name), ...places(name)].some((x) => x !== e && holds(x, e))).map((e) => told(e).heard),
        ...(trouble.length ? { trouble: trouble[0] } : {}),
      }
    },
    /** Remembers how it looks. */
    async keep(name) { await settled(); kept = picture(name); return true },
    /** Whether it looks as it did then. */
    async back(name) { await settled(); return unlike(kept, picture(name)) },
    /** Whether it looks as it does when it is drawn from the start, with everything as it is now. */
    async fresh(name) { await settled(); const now = picture(name); await asked('again'); await settled(); return unlike(picture(name), now) },
    /** How it looks but for what is written, to see whether anything else follows from what it gets. */
    async shape(name) { await settled(); return JSON.stringify(picture(name).filter((x) => !x.text).map((x) => [x.e, x.at, x.how])) },
    /** Is all of it there, and on the screen? */
    async fits(name) {
      await settled()
      const box = boxOf(name)
      if (!box) return { wide: 0, across: 0 }
      const across = document.documentElement.scrollWidth
      const lying = new Set(places(name))
      const { cut, covered } = whole(box, (e) => lying.has(e))
      const small = [...things(name), ...places(name)].filter((e) => e.matches('[role=button], button')).find((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24 })
      return { wide: document.documentElement.clientWidth, across, ...(cut ? { cut } : {}), ...(covered ? { covered } : {}), ...(small ? { small: told(small).heard } : {}) }
    },
  })
  /** Where someone would press this: its middle, or else anywhere on it where nothing lies over it. */
  function spot(e) {
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    const r = e.getBoundingClientRect()
    for (const [x, y] of [[0.5, 0.5], ...[0.1, 0.3, 0.5, 0.7, 0.9].flatMap((y) => [0.5, 0.1, 0.3, 0.7, 0.9].map((x) => [x, y]))]) {
      const at = [r.left + r.width * x, r.top + r.height * y]
      const hit = top(...at)
      if (hit && holds(e, hit)) return { at, free: true }
    }
    return { at: [r.left + r.width / 2, r.top + r.height / 2], free: false }
  }
  window.look.part = { things, placeOf, spot, told: (e) => told(e).heard || told(e).text }
})
MORE.inside.push('drawn', 'keep', 'back', 'fresh', 'shape', 'fits')

async function one_(tab, what, name, key) {
  const e = (await tab.evaluateHandle(([what, name, key]) => window.look.part[what === 'thing' ? 'things' : 'placeOf'](name, key)[0], [what, name, key])).asElement()
  if (!e) throw new Error(what === 'thing' ? 'it isn\'t there to be picked up' : 'that place isn\'t there')
  return e
}
async function middle(tab, e, what) {
  const { at, free } = await tab.evaluate((e) => window.look.part.spot(e), e)
  if (!free && what) throw new Error(`nobody can ${what}, as something lies over it or lets the mouse through`)
  return at
}
/** Picks up a thing and puts it on a place: how is "drag", "press" or "keys". */
MORE.does.put = async (tab, name, id, to, how) => {
  const thing = await one_(tab, 'thing', name, id)
  const place = await one_(tab, 'place', name, to)
  if (how === 'keys') {
    for (const e of [thing, place]) {
      await e.focus()
      if (!(await e.evaluate((x) => x === document.activeElement && x.tabIndex >= 0))) throw new Error('the keyboard can\'t get to it')
      await tab.keyboard.press('Enter')
    }
    return
  }
  const { mouse } = tab
  await mouse.move(...await middle(tab, thing, 'pick it up'))
  await mouse.down()
  if (how === 'press') {
    await mouse.up()
    await mouse.move(...await middle(tab, place))
    await mouse.down()
    await mouse.up()
  } else {
    // Both have to be on the screen, so what comes last is where the page is scrolled to, and the mouse goes there bit by bit.
    const [x, y] = await tab.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, place)
    const [a, b] = await tab.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, thing)
    // Back to the place it lies on is a way too: out and in again, as without any way it was only pressed.
    const near = Math.hypot(a - x, b - y) < 30
    await mouse.move((a + x) / 2 + (near ? 30 : 0), (b + y) / 2, { steps: 2 })
    await mouse.move(x, y, { steps: 2 })
    await mouse.up()
  }
  await mouse.move(0, 0)
}
/** Presses a place with nothing in hand. */
MORE.does.add = async (tab, name, to, how) => {
  const place = await one_(tab, 'place', name, to)
  if (how === 'keys') { await place.focus(); if (!(await place.evaluate((x) => x === document.activeElement && x.tabIndex >= 0))) throw new Error('the keyboard can\'t get to it'); await tab.keyboard.press('Enter'); return }
  await tab.mouse.click(...await middle(tab, place, 'press it'))
  await tab.mouse.move(0, 0)
}

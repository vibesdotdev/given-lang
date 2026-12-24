// Opens a generated page in a browser, does to it what it is told, and says what it sees. It is plain JavaScript for Node or
// Bun, and knows nothing of any sentence: the `given` in Blood works out what to do and what should be there. See look.blood.

import { existsSync, readFileSync } from 'node:fs'
import * as module from 'node:module'
import { delimiter, dirname, join } from 'node:path'

const HOME = 'http://page.test'
const NEEDS = 'Looking at a page needs Svelte, Playwright and a browser: npm install svelte playwright && npx playwright install chromium'

// ---- finding what is installed

const read = (path) => readFileSync(path, 'utf8')
/** Where a package is, for a file in this folder. */
function installed(name, from) {
  for (let at = from; ; at = dirname(at)) {
    if (existsSync(join(at, 'node_modules', name, 'package.json'))) return join(at, 'node_modules', name)
    if (at === dirname(at)) return undefined
  }
}
/** A package beside the page or wherever this was started, or else among those installed for everyone. */
function anywhere(name, dir) {
  const shared = [...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p), join(dirname(process.execPath), '../lib/node_modules')]
  return installed(name, dir) ?? installed(name, process.cwd()) ?? shared.map((p) => join(p, name)).find((p) => existsSync(join(p, 'package.json')))
}
/** What a package says to use for this name, in a browser. */
function chosen(from) {
  if (typeof from !== 'object' || !from) return from
  for (const [when, then] of Object.entries(from)) if (['browser', 'svelte', 'import', 'production', 'default'].includes(when)) { const at = chosen(then); if (at) return at }
}
function named(all, name) {
  if (all?.[name]) return chosen(all[name])
  for (const [key, to] of Object.entries(all ?? {})) {
    const [before, after] = key.split('*')
    if (after !== undefined && name.startsWith(before) && name.endsWith(after)) return chosen(to)?.replaceAll('*', name.slice(before.length, name.length - after.length))
  }
}
/** The file that `import … from 'name'` means in the file at `path`. */
function found(name, path, svelte) {
  if (name.startsWith('#')) {
    let at = dirname(path)
    while (!existsSync(join(at, 'package.json'))) at = dirname(at)
    return join(at, named(JSON.parse(read(join(at, 'package.json'))).imports, name))
  }
  const parts = name.split('/')
  const of = parts.splice(0, name.startsWith('@') ? 2 : 1).join('/')
  const at = of === 'svelte' ? svelte : installed(of, dirname(path))
  if (!at) return undefined // only named in a comment, or the browser will say what is missing
  const says = JSON.parse(read(join(at, 'package.json')))
  const file = named(says.exports, ['.', ...parts].join('/')) ?? (parts.length ? parts.join('/') : says.module ?? says.main ?? 'index.js')
  return join(at, file)
}

// ---- the page

const strip = (text) => (globalThis.Bun ? new Bun.Transpiler({ loader: 'ts', target: 'browser' }).transformSync(text) : module.stripTypeScriptTypes(text))
/** Everything the browser asks for, made into what it can run, one file at a time. */
function served(dir, svelte, compile) {
  const inside = (code, path) => code.replace(/(\bfrom\s*|\bimport\s*)(['"])([^'"./][^'"]*)\2/g, (all, before, q, name) => { const at = found(name, path, svelte); return at ? `${before}${q}${pathOf(at)}${q}` : all })
  const pathOf = (file) => `/${encodeURI(file.replaceAll('\\', '/').replace(/^\//, ''))}`
  const fileOf = (path) => (process.platform === 'win32' ? decodeURI(path).slice(1) : decodeURI(path))
  const start = `
import { mount, unmount } from 'svelte'
import App from '${pathOf(join(dir, 'App.svelte'))}'
import * as logic from '${pathOf(join(dir, 'logic/index'))}'
const show = () => mount(App, { target: document.body })
let app = show()
Object.assign(window, { logic, again: () => { unmount(app); app = show() } })`
  return (url) => {
    if (url === `${HOME}/`) return ['text/html', `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><title>page</title><body><script type="module">${inside(start, join(dir, 'App.svelte'))}</script></body>`]
    const asked = fileOf(new URL(url).pathname)
    const path = [asked, `${asked}.ts`, `${asked}.js`].find((p) => /\.\w+$/.test(p) && existsSync(p))
    if (!path) return undefined
    const text = read(path)
    if (path.endsWith('.css')) return ['text/javascript', `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(text)} }))`]
    return ['text/javascript', inside(path.endsWith('.svelte') ? compile(text, { filename: path, generate: 'client' }).js.code : path.endsWith('.ts') ? strip(text) : text, path)]
  }
}

/** Runs in the browser. It reads what a person could: something hidden, or without a size, is not there. */
function readScreen() {
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().height > 1
  const text = (e) => (e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? e.innerText.replace(/\s+/g, ' ').trim() : '')
  const controls = (e) => [...e.querySelectorAll('button, input, select')].filter(seen).map((c) => {
    if (c instanceof HTMLButtonElement) return { press: text(c) }
    const label = [...(c.labels?.[0]?.childNodes ?? [])].map((n) => (n.nodeType === 3 ? n.textContent : '')).join('').trim() // not what its options say
    if (c instanceof HTMLSelectElement) return { box: 'select', label, value: c.selectedOptions[0]?.label ?? '', options: [...c.options].map((o) => o.label) }
    return { box: c.type, label, value: c.type === 'checkbox' ? c.checked : c.value }
  })
  const pressed = (e) => (e.matches('a') ? { link: text(e), to: e.getAttribute('href') } : text(e))
  const parts = (within) => [...within.children].flatMap((e) => {
    if (e.getAttribute('role') === 'alert') return text(e) ? [{ refused: text(e) }] : []
    if (!seen(e)) return []
    if (e.matches('.beside')) return parts(e)
    if (e.matches('h1')) return [{ heading: text(e) }]
    if (e.matches('form')) return [{ form: e.getAttribute('aria-label') ?? '', controls: controls(e) }]
    if (e.matches('nav')) return [{ links: [...e.querySelectorAll('a')].filter(seen).map(text) }]
    if (e.matches('section')) {
      const label = document.getElementById(e.getAttribute('aria-labelledby') ?? '')
      if (e.matches('.group')) return [{ section: text(label), parts: parts(e) }]
      const items = [...e.querySelectorAll('ul > li')].filter(seen)
      const rows = items.filter((li) => li.firstElementChild).map((li) => ({
        ...(li.querySelector(':scope > span') ? { name: text(li.querySelector(':scope > span')) } : {}),
        columns: [...li.querySelectorAll('dl > div')].map((d) => [text(d.querySelector('dt')), text(d.querySelector('dd'))]),
        controls: controls(li),
      }))
      const finder = e.querySelector('.find'), count = e.querySelector('.found'), more = e.querySelector('.more')
      const bare = items.find((li) => !li.firstElementChild)
      return [{ list: text(label), ...(finder || count ? { find: finder ? controls(finder) : [], count: text(count) } : {}), rows, ...(bare ? { empty: text(bare) } : {}), ...(more && seen(more) ? { more: text(more) } : {}) }]
    }
    if (e.querySelector('button, p > a')) return [{ buttons: [...e.querySelectorAll('button, a')].filter(seen).map(pressed) }]
    return e.matches('.group > h2') ? [] : [{ says: text(e) }]
  })
  const main = document.querySelector('main')
  return [...[...document.querySelectorAll('body > header')].filter(seen).map((e) => ({ header: parts(e) })), ...(main ? parts(main) : [])]
}

/**
 * Runs in the browser. Where each part of the page is, as [left, top, right, bottom], and the first thing that is cut off or has
 * something else on top of it. A part is what a sentence shows: a list, a form, a button, some words, or a section.
 */
function measure() {
  const { innerHeight: high } = window
  const wide = document.documentElement.clientWidth
  const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(Math.round) }
  const says = (e) => `${e.labels?.[0]?.innerText ?? e.innerText ?? ''}`.replace(/\s+/g, ' ').trim().slice(0, 40) || e.tagName.toLowerCase()
  const visible = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  scrollTo(0, 0)
  const top = [...document.querySelectorAll('header')].filter((e) => visible(e) && !e.closest('main, section, article, nav, aside'))
  const boxes = []
  const go = (e) => {
    if (e.matches('h1, h2, [role=alert]')) return
    if (e.matches('.group')) boxes.push(box(e))
    if (e.matches('.beside, .group')) return [...e.children].forEach(go)
    if (e.matches('p') && e.querySelector('button, a')) return boxes.push(...[...e.querySelectorAll('button, a')].map(box))
    boxes.push(box(e))
  }
  for (const e of [...top, ...document.querySelectorAll('main')]) [...e.children].forEach(go)

  // What can be read or used has to be whole, and has to be what is there at its spot.
  let cut, covered
  const across = document.documentElement.scrollWidth
  for (const e of document.querySelectorAll('body *')) {
    const control = e.matches('button, input, select, a')
    const words = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim())
    if ((!control && !words.length) || e.closest('option, script, style, [role=status]') || !visible(e)) continue
    const rects = () => (control ? [e.getBoundingClientRect()] : words.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()] })).filter((r) => r.width && r.height)
    e.scrollIntoView({ block: 'center', inline: 'nearest' })
    const all = rects()
    if (!all.length || all.some((r) => r.left < -1 || r.right > wide + 1)) cut ??= says(e)
    for (let up = control ? e.parentElement : e; up && up !== document.body; up = up.parentElement) {
      if (getComputedStyle(up).overflow === 'visible') continue
      const edge = up.getBoundingClientRect()
      if (all.some((r) => r.left < edge.left - 1 || r.right > edge.right + 1 || r.top < edge.top - 1 || r.bottom > edge.bottom + 1)) cut ??= says(e)
    }
    for (const r of all) for (const [x, y] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]]) {
      const at = [r.left + r.width * x, r.top + r.height * y]
      if (at[0] < 0 || at[0] > wide || at[1] < 0 || at[1] > high) continue
      const hit = document.elementFromPoint(...at)
      if (hit !== e && !e.contains(hit)) covered ??= says(e)
    }
  }
  scrollTo(0, 0)

  // At the end of a page that is long enough to scroll.
  let end
  if (top[0]) {
    const more = document.createElement('div')
    more.style.cssText = 'height: 300vh; grid-column: 1 / -1'
    document.querySelector('main').append(more)
    scrollTo(0, document.documentElement.scrollHeight)
    const r = top[0].getBoundingClientRect()
    const paint = document.createElement('canvas').getContext('2d')
    paint.fillStyle = getComputedStyle(top[0]).backgroundColor
    paint.fillRect(0, 0, 1, 1)
    const hit = document.elementFromPoint(wide / 2, r.top + r.height / 2)
    end = { top: Math.round(r.top), seen: !!hit && top[0].contains(hit), solid: paint.getImageData(0, 0, 1, 1).data[3] === 255 }
    more.remove()
    scrollTo(0, 0)
  }
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(visible)
  return {
    wide, high, across, boxes, headers: top.length, mains: document.querySelectorAll('main').length,
    levels: headings.map((e) => +e.tagName[1]),
    unnamed: [...document.querySelectorAll('section')].filter((e) => { const by = document.getElementById(e.getAttribute('aria-labelledby') ?? ''); return !by || by !== e.querySelector('h1, h2, h3, h4, h5, h6') || !by.innerText.trim() }).length,
    ...(top[0] ? { header: box(top[0]), end } : {}), ...(cut ? { cut } : {}), ...(covered ? { covered } : {}),
  }
}
/** Runs in the browser. Puts whoever uses the keyboard just before everything, or just after it. */
function edge(back) {
  document.getElementById('look-edge')?.remove()
  const e = Object.assign(document.createElement('button'), { id: 'look-edge' })
  e.style.cssText = 'position: fixed; opacity: 0; width: 1px; height: 1px; min-height: 0; padding: 0; border: 0; pointer-events: none'
  if (back) document.body.append(e)
  else document.body.prepend(e)
  scrollTo(0, back ? document.documentElement.scrollHeight : 0)
  e.focus({ preventScroll: true })
}
/** Runs in the browser. Which of all that can be used the keyboard is on, and whether that can be seen. */
function onto() {
  const e = document.activeElement
  if (!e || e === document.body || e.id === 'look-edge') return undefined
  const all = [...document.querySelectorAll('a[href], button, input, select')].filter((x) => x.id !== 'look-edge' && x.checkVisibility({ visibilityProperty: true }))
  const r = e.getBoundingClientRect()
  const says = `${e.labels?.[0]?.innerText ?? e.innerText ?? ''}`.replace(/\s+/g, ' ').trim().slice(0, 40)
  const seen = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]].every(([x, y]) => { const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return !!hit && (hit === e || e.contains(hit)) })
  return { at: all.indexOf(e), of: all.length, says, seen }
}
/** Goes through the whole page with Tab, or back with Shift and Tab. What went wrong first, or nothing. */
async function tabs(tab, back) {
  await tab.evaluate(edge, back)
  const count = await tab.evaluate(() => [...document.querySelectorAll('a[href], button, input, select')].filter((x) => x.id !== 'look-edge' && x.checkVisibility({ visibilityProperty: true })).length)
  let next = back ? count - 1 : 0
  let last = -1
  try {
    for (let i = 0; i < count * 4 + 4; i++) { // a date is several stops
      await tab.keyboard.press(back ? 'Shift+Tab' : 'Tab')
      const now = await tab.evaluate(onto)
      if (!now) break
      if (now.at === last) continue
      if (now.at !== next) return `goes to "${now.says}" out of turn`
      if (!now.seen) return `goes to "${now.says}", which can't be seen then`
      last = now.at
      next += back ? -1 : 1
    }
    return next === (back ? -1 : count) ? '' : `reaches ${back ? count - 1 - next : next} of the ${count} things that can be used`
  } finally { await tab.evaluate(() => { document.getElementById('look-edge')?.remove(); scrollTo(0, 0) }) }
}
/** Runs in the browser, once a link has been followed: where that went, and whether it can be seen. */
function landed() {
  const e = document.querySelector(':target')
  if (!e) return { to: '' }
  const r = e.getBoundingClientRect()
  const hit = document.elementFromPoint(r.left + 2, r.top + r.height / 2)
  return { to: e.innerText.replace(/\s+/g, ' ').trim(), seen: r.top >= 0 && r.bottom <= innerHeight && (hit === e || e.contains(hit)) }
}

/** Runs in the browser, for what is not done by hand. */
function under([what, ...with_]) {
  const { logic, timers } = window
  const [name, id, to] = with_
  if (what === 'time') return void timers.at(-name).run()
  if (what === 'call') return void logic[name](...with_.slice(1))
  if (what === 'add') return void logic.change(() => logic[name].add(id))
  if (what === 'remove') return void logic.change(() => logic[name].remove((r) => r.id === id))
  if (what === 'set') return void logic.change(() => logic[name].set((r) => r.id === id, to))
  if (what === 'again') return void window.again()
  if (what === 'afresh') { history.replaceState(null, '', '/'); return void window.again() }
  if (what === 'many') return logic[name].rows.length
  if (what === 'said') return document.querySelector('[role=alert]')?.textContent ?? ''
  if (what === 'held') return document.activeElement !== document.body
  if (what !== 'rows') throw new Error(`I can't do "${what}".`)
  logic.ids.next = (rows) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
  for (const [table, rows] of Object.entries(name)) logic[table].rows = rows
  if (logic.me) logic.me.signIn(id)
  logic.change(() => {}) // and says so to whoever follows it
}

/**
 * Each step is a list: what to do, and with what. A place is a list of which one of what, each inside the one before it:
 * [["main > form", 0], ["button", 0]]. Gives what was seen by each step that looks at something, and stops when one can't be done.
 */
async function walk(tab, steps, trouble) {
  const saw = []
  const at = (place) => place.reduce((in_, [css, nth]) => in_.locator(css).nth(nth), tab)
  for (const [i, step] of steps.entries()) {
    const [what, a, b] = step
    try {
      if (what === 'see') saw.push({ page: await tab.evaluate(readScreen), ...(trouble.length ? { trouble: trouble[0] } : {}) })
      else if (what === 'click') await at(a).click()
      else if (what === 'focus') await at(a).focus()
      else if (what === 'key') await tab.keyboard.press(a)
      else if (what === 'type') await at(a).fill(b)
      else if (what === 'tick') await at(a).setChecked(b)
      else if (what === 'choose') await at(a).selectOption({ index: b })
      else if (what === 'size') await tab.setViewportSize({ width: a, height: b })
      else if (what === 'back') { await tab.goBack(); await tab.waitForTimeout(50) }
      else if (what === 'heard') { await tab.waitForTimeout(600); saw.push(await tab.evaluate((nth) => document.querySelectorAll('main section:has(> ul)')[nth].querySelector('[role=status]')?.textContent ?? '', a)) }
      else if (what === 'measure') saw.push(await tab.evaluate(measure))
      else if (what === 'tabs') saw.push(await tabs(tab, a))
      else if (what === 'follow') { await at(a).click(); await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); saw.push(await tab.evaluate(landed)) }
      else { const said = await tab.evaluate(under, step); if (said !== undefined) saw.push(said) }
    } catch (e) { return { saw, stopped: { at: i, why: trouble[0] ?? e.message.split('\n')[0] } } }
  }
  return { saw }
}

/** One message in, one answer out: {dir, steps}, or {texts} to have these put in the order a browser gives them. */
export async function main() {
  let text = ''
  for await (const part of process.stdin.setEncoding('utf8')) text += part
  const { dir, steps, texts } = JSON.parse(text)
  if (texts) {
    const { compare } = new Intl.Collator('en-US')
    const all = [...texts].sort(compare)
    return process.stdout.write(JSON.stringify(texts.map((x) => all.findIndex((y) => compare(x, y) === 0))))
  }
  if (!globalThis.Bun && !module.stripTypeScriptTypes) throw new Error(`Node ${process.versions.node} is too old to run TypeScript: it has to be 22.18 or later.`)
  const [svelte, playwright] = ['svelte', 'playwright'].map((x) => anywhere(x, dir))
  if (!svelte || !playwright) return process.stdout.write(JSON.stringify({ needs: NEEDS }))
  const require = module.createRequire(join(dir, 'page.js'))
  let browser
  try { browser = await require(playwright).chromium.launch() } catch (e) { return process.stdout.write(JSON.stringify({ needs: `${NEEDS}\n${e.message.split('\n')[0]}` })) }
  try {
    const tab = await (await browser.newContext({ locale: 'en-US' })).newPage()
    const trouble = []
    tab.on('pageerror', (e) => trouble.push(e.message))
    tab.on('console', (m) => { if (m.type() === 'error') trouble.push(m.text()) })
    tab.setDefaultTimeout(3000)
    // Time goes by when it is told to.
    await tab.addInitScript(() => { const timers = []; Object.assign(window, { timers, setInterval: (run, ms) => timers.push({ run, ms }) }) })
    const give = served(dir, svelte, require(join(svelte, 'compiler/index.js')).compile)
    const broken = [] // the first file that can't be made says more than all that goes wrong without it
    await tab.route('**/*', async (r) => {
      let given
      try { given = give(r.request().url()) } catch (e) { broken.push(e.message.split('\n')[0]) }
      await r.fulfill(given ? { contentType: given[0], body: given[1] } : { status: 404 })
    })
    await tab.goto(`${HOME}/`)
    if (!broken.length && !trouble.length) await tab.waitForFunction(() => window.logic).catch(() => {})
    process.stdout.write(JSON.stringify(broken.length ? { saw: [], stopped: { at: 0, why: broken[0] } } : await walk(tab, steps, trouble)))
  } finally {
    await browser.close()
  }
}

// Which page an address is, and what going from one to another has to do. It knows nothing about the app, and nothing about Svelte.

/** `by`: there is one for each thing, and this field of it is the last part of its address. */
export type Page = { at: string; by?: string }
/** `page` is missing when nothing is at that address. `which` is the last part, for a page there is one of for each. */
export type Place = { path: string; page?: Page; which?: string }

let pages: Page[] = []
let first: Page | undefined // the one that "/" shows when none is there
let place: Place = { path: '/' }
let moved = false // has someone gone anywhere yet? The browser takes care of the first page itself
let used = false // has anything on the page had the keyboard?
let from = '' // where they were before
let back = false
let entry = 0
const heights = new Map<number, number>()
const heard = new Set<(p: Place) => void>()

const plain = (path: string) => (path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path)
const start = (p: Page) => (p.at === '/' ? '/' : `${p.at}/`)
const decoded = (x: string) => { try { return decodeURIComponent(x) } catch { return x } }

export function placeOf(address: string): Place {
  const path = plain(address)
  const one = pages.find((p) => !p.by && p.at === path) ?? (path === '/' ? first : undefined)
  if (one) return { path, page: one }
  const each = pages.find((p) => p.by && path.startsWith(start(p)) && path.length > start(p).length && !path.slice(start(p).length).includes('/'))
  return each ? { path, page: each, which: decoded(path.slice(start(each).length)) } : { path }
}
/** The address of one of these. Without that field it has none. */
export const addressOf = (p: Page, one: object | undefined) => { const x = p.by && (one as Record<string, unknown> | undefined)?.[p.by]; return x === undefined || x === null || x === '' || x === false ? undefined : start(p) + encodeURIComponent(String(x)) }
/** Is this the one? As words, so that "/issues/07" is not issue 7. */
export const isAt = (p: Page, one: object, which: string) => String((one as Record<string, unknown>)[p.by ?? '']) === which

export const here = { subscribe(run: (p: Place) => void) { heard.add(run); run(place); return () => void heard.delete(run) } }
function show(address: string) {
  const next = placeOf(address)
  if (next.path === place.path) return
  from = place.path
  place = next
  moved = true
  for (const run of heard) run(place)
}

/** Follows the links to pages of the app, and leaves every other to the browser. */
export function starts(all: Page[], start: Page) {
  pages = all
  first = start
  place = placeOf(location.pathname)
  for (const run of heard) run(place)
  entry = history.state?.entry ?? 0
  history.replaceState({ entry }, '')
  history.scrollRestoration = 'manual'
  const click = (e: MouseEvent) => {
    const a = (e.target as Element).closest?.('a')
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download') || a.origin !== location.origin) return
    if (a.hash && a.pathname === location.pathname) return
    if (!placeOf(a.pathname).page) return
    e.preventDefault()
    if (a.href === location.href) return
    back = false
    heights.set(entry, scrollY) // a page that has just moved says so only with the next picture
    history.pushState({ entry: ++entry }, '', a.href)
    if (plain(a.pathname) === place.path) dispatchEvent(new PopStateEvent('popstate', { state: history.state })) // only what is looked for there is another
    show(a.pathname)
  }
  const pop = (e: PopStateEvent) => {
    back = true
    entry = e.state?.entry ?? entry
    show(location.pathname)
  }
  const touched = () => { used = true }
  const scrolled = () => void heights.set(entry, scrollY)
  const leave = () => { history.scrollRestoration = 'auto' } // a reload stays where it was
  document.addEventListener('click', click)
  document.addEventListener('focusin', touched)
  addEventListener('popstate', pop)
  addEventListener('scroll', scrolled, { passive: true })
  addEventListener('pagehide', leave)
  return () => { document.removeEventListener('click', click); document.removeEventListener('focusin', touched); removeEventListener('popstate', pop); removeEventListener('scroll', scrolled); removeEventListener('pagehide', leave) }
}

/**
 * Once the new page is there: a link starts at its top, and a keyboard goes on from its heading. Back is where someone was, on the
 * link they had followed.
 */
export function arrived() {
  if (!moved) return
  const link = back && [...document.querySelectorAll<HTMLAnchorElement>('main a')].find((a) => plain(a.pathname) === from)
  scrollTo(0, back ? heights.get(entry) ?? 0 : 0)
  if (link) link.focus({ preventScroll: true })
  else heading(document.querySelector('h1'))
}
export function heading(h: HTMLElement | null) {
  if (!h) return
  h.tabIndex = -1
  h.focus({ preventScroll: true })
}
/** The keyboard goes on from here when what it was on is gone. A page that was only just opened has nothing to lose. */
export function whenLost(h: HTMLElement) { if (used) queueMicrotask(() => { if (document.activeElement === document.body) heading(h) }) }

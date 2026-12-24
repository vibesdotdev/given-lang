// What someone looks for in a list, and what matches it. It is in the address of the page too, so that it can be sent to somebody and is
// there after a reload, and Back undoes a step of looking. Nothing here knows about the app.

import { tick } from 'svelte'

/** `search` is as it was typed. In `by` is what was chosen for each field, and nothing chosen is ''. `sort` is '' for the list's own order. */
export type Asked<K extends string = string> = { search: string; by: Record<K, string>; sort: string; shown: number }
/** Whether anything may be left out by this. */
export const narrows = ({ search, by }: Asked) => !!search.trim() || Object.values(by).some((x) => x)

/** `by`: what there is to choose from for each field, or nothing when it is one of some other things. `step`: how many at a time, or 0 for all. */
export function looking<K extends string>(list: string, by: Record<K, string[] | undefined>, sorts: string[], step: number) {
  const fields = Object.entries(by) as [K, string[] | undefined][]
  const here = typeof location === 'object'
  const start = step || Infinity
  const called = (field: string) => (['search', 'sort', 'shown'].includes(field) ? `by.${field}` : field) // those three are something else already
  const read = (): Asked<K> => {
    const all = new URLSearchParams(here ? location.search : '')
    const said = (name: string) => all.get(`${list}.${name}`) ?? ''
    const sort = said('sort')
    // What isn't so in an address is as if it weren't there.
    const fits = (x: string, options?: string[]) => (options ? options.includes(x) : /^[1-9]\d{0,15}$/.test(x)) ? x : ''
    return {
      search: said('search'), sort: sorts.includes(sort) ? sort : '', shown: Math.max(start, step ? Number(fits(said('shown'))) : 0),
      by: Object.fromEntries(fields.map(([name, options]) => [name, fits(said(called(name)), options)])) as Record<K, string>,
    }
  }
  let now = read()
  let typing = false // since the last step, so that a word is one step and not one for each letter
  let later: ReturnType<typeof setTimeout> | undefined
  const heard = new Set<(now: Asked<K>) => void>()
  const tell = () => { for (const run of heard) run(now) }

  function keep(step: boolean) {
    clearTimeout(later)
    later = undefined
    const to = new URL(location.href)
    // Each goes to the end in turn, so that what is looked for has one address, whichever of it was said first.
    const put = (name: string, x: string) => { to.searchParams.delete(`${list}.${name}`); if (x) to.searchParams.append(`${list}.${name}`, x) }
    put('search', now.search.trim() && now.search)
    for (const [name] of fields) put(called(name), now.by[name])
    put('sort', now.sort)
    put('shown', now.shown > start ? String(now.shown) : '')
    if (to.href !== location.href) history[step ? 'pushState' : 'replaceState'](history.state, '', to)
  }
  /** What was typed so far goes in the address before anything else does. */
  const settled = () => { if (later) keep(!typing); typing = false }
  const asks = (next: Partial<Asked<K>>, step: boolean) => { settled(); now = { ...now, shown: start, ...next }; keep(step); tell() }
  const back = () => { clearTimeout(later); later = undefined; typing = false; now = read(); tell() }

  return {
    subscribe(run: (now: Asked<K>) => void) {
      if (!heard.size && here) addEventListener('popstate', back)
      heard.add(run)
      run(now)
      return () => {
        heard.delete(run)
        if (heard.size || !here) return
        removeEventListener('popstate', back)
        clearTimeout(later)
      }
    },
    /** A browser allows only so many changes of the address in a while, so it waits until nothing was typed for a moment. */
    type(search: string) {
      now = { ...now, search, shown: start }
      clearTimeout(later)
      later = setTimeout(() => { keep(!typing); typing = true }, 300)
      tell()
    },
    settled,
    choose: (name: K, x: string) => asks({ by: { ...now.by, [name]: x } }, true),
    sort: (sort: string) => asks({ sort }, true),
    /** The box or button this was asked with goes away with it, so the keyboard goes on from the first one there is. */
    clear(button: HTMLElement) {
      const first = button.parentElement!.querySelector<HTMLElement>('input, select')
      asks({ search: '', by: Object.fromEntries(fields.map(([name]) => [name, ''])) as Record<K, string> }, true)
      first?.focus()
    },
    /** The keyboard goes on from the first of the new ones. */
    async more(button: HTMLElement) {
      const list = button.parentElement!.querySelector('ul, tbody')!
      const from = list.children.length
      asks({ shown: now.shown + step }, false)
      await tick()
      const next = list.children[from] as HTMLElement | undefined
      if (next) next.tabIndex = -1
      next?.focus()
    },
  }
}

// ---- what matches

const ALIKE: Record<string, string> = { Ø: 'O', Ł: 'L', Đ: 'D', Ħ: 'H', Ŧ: 'T', Æ: 'AE', Œ: 'OE' }
/** A text without what doesn't count: "Café" is CAFE, "Straße" is STRASSE and "Łódź" is LODZ. */
export const folded = (text: string) => (/^[\x20-\x7e]*$/.test(text) ? text.toUpperCase() : text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[ØŁĐĦŦÆŒ]/g, (x) => ALIKE[x]!))
export const words = (typed: string) => folded(typed).split(/\s+/).filter((x) => x)
/** Is each of these words in one of these? */
export function has(words: string[], ...texts: (string | number | undefined)[]) {
  if (!words.length) return true
  const all = texts.map((x) => folded(String(x ?? '')))
  return words.every((w) => all.some((x) => x.includes(w)))
}
/** Is it what was chosen, if anything was? */
export const is = (chosen: string, x: string | number | boolean | undefined) => !chosen || (x !== undefined && chosen === (typeof x === 'boolean' ? (x ? 'yes' : 'no') : String(x)))
/** Earliest first, and whatever has no date after all that have. */
export const byDay = (a: string, b: string, down: boolean) => (a === b ? 0 : !a ? 1 : !b ? -1 : a < b === down ? 1 : -1)

/** What whoever looks may not see is not there, and comes after all that is. */
export const hiddenLast = <T,>(a: T | undefined, b: T | undefined, order: (a: T, b: T) => number) => (a === undefined ? (b === undefined ? 0 : 1) : b === undefined ? -1 : order(a, b))

// ---- how many there are

export function counted(found: number, asked: Asked, one: string, many: string) {
  const end = narrows(asked) ? ' found' : ''
  if (found > asked.shown) return `Showing ${asked.shown} of ${found} ${many}${end}`
  return found || end ? `${found || 'No'} ${found === 1 ? one : many}${end}` : ''
}
const said = new WeakSet<Element>()
/** A screen reader reads what changes in here, so it only does once nothing has for a while, and not when the page opens. */
export const heard = (text: string) => (place: HTMLElement) => {
  if (!said.has(place)) { said.add(place); place.textContent = text; return }
  const later = setTimeout(() => { place.textContent = text }, 500)
  return () => clearTimeout(later)
}

// What matches what someone looks for. Where a page has no server it looks by this, and where a server does the looking so does that, so it
// means the same in both. Nothing here knows about the app.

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
/** What whoever looks may not see is not there, and comes after all that is, in no order of its own: its place would tell what it is. */
export const hiddenLast = <T,>(a: T | undefined, b: T | undefined, order: (a: T, b: T) => number) => (a === undefined ? (b === undefined ? 0 : 1) : b === undefined ? -1 : order(a, b))

// ---- all at once, for a server

export type Field = { name: string; as: string; type: 'flag' | 'text' | 'number' | 'date' | 'choice' | 'ref'; options?: string[]; to?: string }
/** `hides`: not everyone may see it, or what it leads to is called. */
export type Order = { at: string; as: string; type: Field['type']; options?: string[]; to?: string; hides?: true; down: boolean }
/** What someone looks for. `sort` is '' for the list's own order, `shown` how many they see, and `of` whose page it is on. */
export type Question = { search: string; by: Record<string, string>; sort: string; shown: number; of?: number }
/** `names`: which field says what something is called that these belong to. */
export type Part = { search: Field[]; filters: Field[]; sorts: Order[]; own: Order; names: Record<string, string>; of?: string }
type Any = Record<string, any> & { id: number }

const collators = new Map<string, Intl.Collator>()
/** Texts in the order of this language. A page says which its browser has, and one that nobody knows is as if none was said. */
export function inLanguage(language: string): (a: string, b: string) => number {
  let c = collators.get(language)
  if (!c) {
    try { c = new Intl.Collator(language || undefined) } catch { c = new Intl.Collator() }
    if (collators.size < 100) collators.set(language, c)
  }
  return c.compare
}
/** The first so many of them in this order, without putting the rest in order too. What is equal stays as it was. */
export function first<T>(all: T[], compare: (a: T, b: T) => number, most: number): T[] {
  if (most * 4 > all.length) return all.toSorted(compare).slice(0, most)
  const out: T[] = []
  for (const x of all) {
    if (out.length === most && compare(x, out[most - 1]!) >= 0) continue
    let from = 0, to = out.length
    while (from < to) { const half = (from + to) >> 1; if (compare(x, out[half]!) < 0) to = half; else from = half + 1 }
    out.splice(from, 0, x)
    if (out.length > most) out.pop()
  }
  return out
}
/** The texts of a row as they are looked in, by which fields those are. A row is never changed, but another one takes its place, so this stays right. With 100,000 of them it is what takes the time. */
const plain = new Map<string, WeakMap<object, string>>()
/** Which of these rows are on the screen, and how many match. `called`: what the one with this id is called, among those that may be seen. */
export function found(rows: Any[], p: Part, q: Question, called: (to: string, id: number) => string | undefined, language: string): { ids: number[]; found: number } {
  const { search, filters, sorts, of } = p
  const typed = search.length ? words(q.search) : []
  const chosen = filters.filter((f) => q.by[f.name])
  const own = search.filter((f) => !f.to), refs = search.filter((f) => f.to).map((f) => ({ as: f.as, to: f.to!, had: new Map<number, string>() })) // the same few names again and again
  const which = own.map((f) => f.as).join()
  const texts = plain.get(which) ?? new WeakMap<object, string>()
  plain.set(which, texts)
  const matches = (r: Any) => {
    let its = texts.get(r)
    if (its === undefined) texts.set(r, (its = own.map((f) => folded(String(r[f.as] ?? ''))).join('\n'))) // no word has that in it
    return typed.every((w) => its.includes(w) || refs.some(({ as, to, had }) => {
      const id = r[as]
      let x = had.get(id)
      if (x === undefined) had.set(id, (x = folded(called(to, id) ?? '')))
      return x.includes(w)
    }))
  }
  const all = !of && !typed.length && !chosen.length ? rows : rows.filter((r) => (!of || r[of] === q.of) && chosen.every((f) => is(q.by[f.name]!, r[f.as])) && (!typed.length || matches(r)))
  const by = sorts.find((s) => s.at === q.sort) ?? p.own
  const alphabet = inLanguage(language)
  const way = by.down ? -1 : 1
  const its = (r: Any) => { const x = r[by.as]; return by.to ? (called(by.to, x) ?? (by.hides ? undefined : '')) : x }
  const compare = (a: Any, b: Any): number => hiddenLast<any>(its(a), its(b), (x, y) =>
    by.type === 'date' ? byDay(x, y, by.down) : way * (by.type === 'choice' ? by.options!.indexOf(x) - by.options!.indexOf(y) : by.type === 'text' || by.to ? alphabet(x, y) : x - y))
  const those = by.as === 'id' && !by.down ? all.slice(0, q.shown) : first(all, compare, q.shown)
  return { ids: those.map((r) => r.id), found: all.length }
}

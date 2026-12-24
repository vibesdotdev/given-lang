// What stands in for the rules on a page that has a server. The page shows what the server last said, and asks it for every change: nothing
// is decided here. It has what the page needs of the rules' own given.ts, so the page is the same either way.

type Row = { id: number }
type Said = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number> }
type News = { run?: string; turn?: number; view?: Said }
type Answer = News & { done?: true; refused?: string; statement?: string; gone?: string; cannot?: string; failed?: string }
/** A day, written 2026-12-23, or '' for none. In this form the order of the text is the order of the days. */
export type Day = string

const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())
/** Something a page can follow. This is the Svelte store contract, so a component can write `$activeUsers`. */
abstract class Live<V> {
  protected abstract now(): V
  subscribe(run: (value: V) => void): () => void {
    const listener = () => run(this.now())
    listeners.add(listener)
    listener()
    return () => listeners.delete(listener)
  }
}

let view: Said = { me: 0, world: {}, sets: {}, numbers: {} }
/** Which start of the server that was from, and how many times it had changed. An answer and the news can overtake each other, and the later one counts. */
let last = { run: '', turn: 0 }
let where = ''
let as = 0
let words = { away: '', late: '' }
const to = (path: string) => `${where}/given/${path}${as ? `?as=${as}` : ''}`

const lists: There<any>[] = []
function take(said: News, by: number) {
  if (!said.view || by !== as || (said.run === last.run && said.turn! <= last.turn)) return
  last = { run: said.run!, turn: said.turn! }
  view = said.view
  for (const l of lists) l.read()
  tell()
}

class Why extends Live<string> {
  value = ''
  statement = ''
  protected now() { return this.value }
}
/** What to tell whoever made the last change, if it wasn't made. */
export const refusal = new Why()
function why(value: string, statement = '') { refusal.value = value; refusal.statement = statement; tell() }

/** How long to wait for an answer, how often to ask again, and how long the server may say nothing at all before it counts as gone. */
const WAIT = 10_000, TRIES = 3, SILENCE = 40_000
const adding = new Map<string, Promise<boolean>>()
/** Asks for a change, and says whether it was made. Asking again has the same `once`, so that nothing is ever done twice. */
async function ask(what: { do: string; [key: string]: unknown }): Promise<boolean> {
  const by = as, body = JSON.stringify({ ask: what, once: crypto.randomUUID() })
  let answer: Answer = { failed: words.away }
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 300 * i))
    try {
      answer = (await (await fetch(to('ask'), { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(WAIT) })).json()) as Answer
      break
    } catch { /* It may have been done all the same. Asking again then says so. */ }
  }
  take(answer, by)
  why(answer.refused ?? answer.gone ?? answer.cannot ?? answer.failed ?? '', answer.statement)
  return !!answer.done
}
/** Adding the same again while it is still being added is one press too many. */
function add(what: { do: string; set: string; with: object }): Promise<boolean> {
  const key = JSON.stringify(what)
  const now = adding.get(key) ?? ask(what).finally(() => adding.delete(key))
  adding.set(key, now)
  return now
}

/** The things of one kind that the server lets this page have. `names`: what each field is called there. */
class There<T extends Row> extends Live<T[]> {
  rows: T[] = []
  readonly name: string
  private names: Record<string, string>
  constructor(name: string, names: Record<string, string>) { super(); this.name = name; this.names = names; lists.push(this) }
  read() { this.rows = (view.world[this.name] ?? []).map((r) => Object.fromEntries([['id', r.id], ...Object.entries(this.names).filter(([, n]) => n in r).map(([k, n]) => [k, r[n]])]) as T) }
  protected now() { return this.rows }
  get(id: number): T | undefined { return this.rows.find((r) => r.id === id) }
  private said(values: Partial<T>) { return Object.fromEntries(Object.entries(values).filter(([k, v]) => k in this.names && v !== undefined && !Number.isNaN(v)).map(([k, v]) => [this.names[k]!, v])) }
  add(values: Partial<T>): Promise<boolean> { return add({ do: 'add', set: this.name, with: this.said(values) }) }
  async set(which: (row: T) => boolean, values: Partial<T>): Promise<boolean> {
    const all = await Promise.all(this.rows.filter(which).map((r) => ask({ do: 'set', set: this.name, id: r.id, with: this.said(values) })))
    return all.every((x) => x)
  }
}
class Some<T extends Row> extends Live<T[]> {
  private name: string
  private of: There<T>
  constructor(name: string, of: There<T>) { super(); this.name = name; this.of = of }
  get rows(): T[] { const those = new Set(view.sets[this.name]); return this.of.rows.filter((r) => those.has(r.id)) }
  protected now() { return this.rows }
  get(id: number): T | undefined { return this.rows.find((r) => r.id === id) }
}
class Total extends Live<number> {
  private name: string
  constructor(name: string) { super(); this.name = name }
  get value(): number { return view.numbers[this.name] ?? 0 }
  protected now() { return this.value }
}
class Me extends Live<number> {
  get id(): number { return view.me }
  protected now() { return this.id }
  /** While you try it, this one is asking. A server that people use doesn't listen to that. */
  signIn(id: number): void { if (id === as) return; as = id; last = { run: '', turn: 0 }; follow(); void look() }
}
export const there = <T extends Row>(name: string, names: Record<string, string>) => new There<T>(name, names)
export const some = <T extends Row>(name: string, of: There<T>) => new Some<T>(name, of)
export const total = (name: string) => new Total(name)
export const press = (button: string, label: string) => Object.assign((id?: number) => ask({ do: 'press', button, id }), { label })
export const signedIn = () => new Me()

/** Do some work as one change, and wait for the answer. Doing nothing is a change that goes well, so what was refused before is no longer said. */
export async function change(work: () => unknown): Promise<boolean> {
  const done = work()
  if (done === undefined && refusal.value !== words.late) why('')
  return (await done) !== false
}

/** Gets what there is now. */
export async function look(): Promise<void> {
  const by = as
  try { take((await (await fetch(to('view'), { signal: AbortSignal.timeout(WAIT) })).json()) as News, by) } catch { why(words.late) }
}
let news: EventSource | undefined
let quiet: ReturnType<typeof setTimeout> | undefined
/** Hears of every change, whoever makes it. The browser connects again by itself, but not when a connection only looks as if it were there. */
function follow() {
  if (!globalThis.EventSource) return
  const by = as
  news?.close()
  const mine = (news = new EventSource(to('changes')))
  const heard = () => { clearTimeout(quiet); quiet = setTimeout(follow, SILENCE); if (refusal.value === words.late) why('') }
  heard()
  mine.onmessage = (e) => { heard(); take(JSON.parse(e.data), by) }
  mine.addEventListener('still', heard)
  mine.onerror = () => { setTimeout(() => { if (mine === news && mine.readyState !== 1) { why(words.late); if (mine.readyState === 2) follow() } }, 3000) }
}
/** Starts, with what there is before anything is shown. `at`: where the server is, when that isn't where the page came from. */
export async function start(says: typeof words, at = ''): Promise<void> { words = says; where = at; follow(); if (globalThis.location || at) await look() }

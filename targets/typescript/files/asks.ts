// What stands in for the rules on a page that has a server. The page shows what the server last said, and asks it for every change: nothing
// is decided here. It has what the page needs of the rules' own given.ts, so the page is the same either way.

type Row = { id: number }
type Said = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number>; counts?: Record<string, Record<string, Record<number, number>>>; signing?: Signing }
/** Who is signed in, and what they should know: that somebody made a link that lets someone in as them, and whether it was used. */
type Signing = { in: boolean; name: string; anyone: boolean; open: boolean; notices: { id: number; by: string; made: string; used: boolean }[]; came: { id: number; name: string; at: string }[] }
type Link = { id: number; name: string; link: string }
type News = { run?: string; turn?: number; view?: Said; at?: number }
type Answer = News & { done?: true; removed?: { set: string; id: number }[]; links?: Link[]; refused?: string; statement?: string; gone?: string; over?: string; cannot?: string; failed?: string }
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
/** Whose news that was, since which start of the server, and how many times it had changed. An answer and the news can overtake each other, and the later
 * one counts. `at`: when it was asked for, which decides when it is somebody else's: who signs out or is removed goes on as nobody. */
let last = { run: '', turn: 0, at: 0 }
let clock = 0
let where = ''
let as = 0
let words = { away: '', late: '' }
const to = (path: string) => `${where}/given/${path}${as ? `?as=${as}` : ''}`

const lists: There<any>[] = []
const older = (x: News, than: News) => (x.run === than.run ? x.turn! <= than.turn! : x.at! < than.at!)
/** How many answers are on their way. Until the last of them is there nobody knows who removed what is missing in the news, so that waits. */
let pending = 0
let held: News | undefined
const lacks = (next: Said) => Object.entries(view.world).some(([name, all]) => { const now = new Set(next.world[name]?.map((r) => r.id)); return all.some((r) => !now.has(r.id)) })
function take(said: News, by: number) {
  if (!said.view || by !== as || older(said, last)) return
  if (pending && lacks(said.view)) { if (!held || !older(said, held)) held = said; return }
  if (held && !older(held, said)) held = undefined // which is from before this
  const other = last.run !== '' && last.run !== said.run
  last = { run: said.run!, turn: said.turn!, at: said.at! }
  view = said.view
  for (const l of lists) l.read()
  tell()
  if (other && said.at !== since) follow() // as what is followed is still the news of who it was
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
const gone = new Map<string, Set<number>>()
/** Did something that was asked for here remove this one, by itself or by a "whenever"? */
export const removedHere = (list: There<any>, id: number): boolean => !!gone.get(list.name)?.has(id)
let looking: { answer?: Promise<Answer> } | undefined
/** What a change would remove, after every sentence had its say. Nothing is changed. When it would be refused that is said, and there is no answer. */
export async function would(work: () => unknown): Promise<((list: There<any>, id: number) => boolean) | undefined> {
  const mine: { answer?: Promise<Answer> } = (looking = {})
  try { work() } finally { looking = undefined }
  const answer = await mine.answer
  return answer?.done && ((list, id) => !!answer.removed?.some((r) => r.set === list.name && r.id === id))
}
type What = { do: string; [key: string]: unknown }
/** Asks for a change, and says whether it was made. */
async function ask(what: What): Promise<boolean> {
  if (looking) { looking.answer = send(what, true); return true }
  return !!(await send(what)).done
}
/** Asking again has the same `once`, so that nothing is ever done twice. */
async function send(what: What, dry = false): Promise<Answer> {
  const by = as, body = JSON.stringify({ ask: what, once: crypto.randomUUID(), ...(dry && { dry }) })
  let answer: Answer = { failed: dry ? words.late : words.away }
  let at = 0
  pending++
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 300 * i))
    at = ++clock
    try {
      answer = (await (await fetch(to('ask'), { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(WAIT) })).json()) as Answer
      break
    } catch { /* It may have been done all the same. Asking again then says so. */ }
  }
  pending--
  if (!dry) for (const { set, id } of answer.removed ?? []) gone.set(set, (gone.get(set) ?? new Set()).add(id))
  if (answer.links) links = [...links.filter((l) => !answer.links!.some((x) => x.id === l.id)), ...answer.links]
  take({ ...answer, at }, by)
  if (held && !pending) { const h = held; held = undefined; take(h, by) }
  why(answer.refused ?? answer.gone ?? answer.over ?? answer.cannot ?? answer.failed ?? '', answer.statement)
  return answer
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
class Counts extends Live<(set: string, by: string, id: number) => number> { protected now() { return (set: string, by: string, id: number) => view.counts?.[set]?.[by]?.[id] ?? 0 } }
/** How many there are, where everyone may know that, also of those that whoever looks at this may not see. */
export const counts = new Counts()
class Me extends Live<number> {
  get id(): number { return view.me }
  protected now() { return this.id }
  /** While you try it, this one is asking. A server that people use doesn't listen to that. */
  signIn(id: number): void { if (id === as) return; as = id; last = { run: '', turn: 0, at: ++clock }; follow(); void look() }
}
/** Links that were made on this page, which the server doesn't know any more: it only keeps what they come to. */
let links: Link[] = []
/** Signing in, for a page that has it. Nobody signs in here: a link leads to a page of the server's own, which gives a cookie that nothing here can read. */
class Signs extends Live<(Signing & { links: Link[] }) | undefined> {
  protected now() { return view.signing && { ...view.signing, links: links.map((l) => ({ ...l, link: `${where || globalThis.location?.origin || ''}/given/enter#${l.link}` })) } }
  async leave(everywhere = false): Promise<void> { links = []; await this.says('leave', { everywhere }); last = { run: '', turn: 0, at: ++clock }; follow(); await look() }
  /** They have read it. */
  knows(id: number): Promise<void> { return this.says('known', { id }) }
  /** The link was handed on, so it needn't be here any longer. */
  putAway(id: number): void { links = links.filter((l) => l.id !== id); tell() }
  private async says(path: string, what: object) {
    try { await fetch(to(path), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what), signal: AbortSignal.timeout(WAIT) }) } catch { why(words.away) }
  }
}
export const signing = new Signs()
class Known extends Live<boolean> { protected now() { return !!last.run } }
/** Did the server say anything yet? Until it did, nobody knows what isn't there. */
export const known = new Known()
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
  const by = as, at = ++clock
  try { take({ ...((await (await fetch(to('view'), { signal: AbortSignal.timeout(WAIT) })).json()) as News), at }, by) } catch { why(words.late) }
}
let news: EventSource | undefined
let quiet: ReturnType<typeof setTimeout> | undefined
/** When what is followed now was asked for. */
let since = 0
/** Hears of every change, whoever makes it. The browser connects again by itself, but not when a connection only looks as if it were there. */
function follow() {
  if (!globalThis.EventSource) return
  const by = as
  news?.close()
  const mine = (news = new EventSource(to('changes')))
  since = ++clock
  const heard = () => { clearTimeout(quiet); quiet = setTimeout(follow, SILENCE); if (refusal.value === words.late) why('') }
  heard()
  mine.onopen = () => { if (mine === news) since = ++clock } // also each time the browser connects again
  mine.onmessage = (e) => { heard(); if (mine === news) take({ ...JSON.parse(e.data), at: since }, by) }
  mine.addEventListener('over', () => { if (mine === news) { follow(); void look() } }) // whoever this was is signed out
  mine.addEventListener('still', heard)
  mine.onerror = () => { setTimeout(() => { if (mine === news && mine.readyState !== 1) { why(words.late); if (mine.readyState === 2) follow() } }, 3000) }
}
/** Starts, with what there is before anything is shown. `at`: where the server is, when that isn't where the page came from. */
export async function start(says: typeof words, at = ''): Promise<void> { words = says; where = at; follow(); if (globalThis.location || at) await look() }

// What stands in for the rules on a page that has a server. The page shows what the server last said, and asks it for every change: nothing
// is decided here. It has what the page needs of the rules' own given.ts, so the page is the same either way.

type Row = { id: number }
type Said = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number>; counts?: Record<string, Record<string, Record<number, number>>>; parts?: Record<string, { ids: number[]; found: number }>; signing?: Signing }
/** Who is signed in, and what they should know: that somebody made a link that lets someone in as them, and whether it was used. */
type Signing = { in: boolean; name: string; anyone: boolean; notices: { id: number; by: string; made: string; used: boolean }[]; came: { id: number; name: string; at: string }[] }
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
const to = (path: string, look = '') => { const all = new URLSearchParams({ ...(as && { as: String(as) }), ...(look && { look }) }).toString(); return `${where}/given/${path}${all && `?${all}`}` }

// Of a long list the server only sends what is on the screen, so it is told what that is.
/** What someone looks for in a list that is shown some at a time, and how many of them they see. `of`: whose page it is on. */
export type Asked = { search: string; by: Record<string, string>; sort: string; shown: number; of?: number }
const parts = new Map<string, Part<any>>()
const ones = new Map<string, One>()
/** What is on the screen now, or '' when that is no part of anything. An address has room for only so much, and nobody types this much by hand. */
function wanted(): string {
  if (!parts.size && !ones.size) return ''
  const said = Object.fromEntries([...parts].map(([name, { asked: { search, by, ...rest } }]) => [name, { search: search.trim().slice(0, 1000), by: Object.fromEntries(Object.entries(by).filter(([, x]) => x)), ...rest }]))
  return JSON.stringify({ parts: said, ones: Object.fromEntries([...ones].map(([name, o]) => [name, o.which])), in: globalThis.navigator?.language ?? '' })
}
/** What the server was asked last, and what the view here is an answer to. */
let asked = '', shown = ''
/** Did the server say what is on the screen now? What was seen before can be old. */
const isNow = () => last.turn > 0 && shown === wanted()
/** What was seen before, so that Back shows it while the server is asked again. A change that is made here ends that. */
const before = new Map<string, Said>()
const PAUSE = 150
let soon: ReturnType<typeof setTimeout> | undefined
let sent = 0
/** Asks again if something else is on the screen by now: at once, but while someone types only every now and then. */
function again(typing = false) {
  clearTimeout(soon)
  soon = setTimeout(() => {
    const next = wanted()
    if (next === asked) return
    turnTo(next)
    follow()
  }, typing ? Math.max(0, sent + PAUSE - performance.now()) : 0)
}
function turnTo(next: string) {
  sent = performance.now()
  if (next === asked) return
  asked = next
  last = { ...last, turn: 0 } // each question has numbers of its own
  held = undefined
  const was = before.get(next)
  if (was) { view = was; shown = next; for (const l of lists) l.read(); tell() }
}

const lists: There<any>[] = []
const older = (x: News, than: News) => (x.run === than.run ? x.turn! <= than.turn! : x.at! < than.at!)
/** How many answers are on their way. Until the last of them is there nobody knows who removed what is missing in the news, so that waits. */
let pending = 0
let held: { said: News; by: number; look: string } | undefined
const lacks = (next: Said) => Object.entries(view.world).some(([name, all]) => { const now = new Set(next.world[name]?.map((r) => r.id)); return all.some((r) => !now.has(r.id)) })
function take(said: News, by: number, look: string) {
  if (!said.view || by !== as || look !== asked || older(said, last)) return
  if (pending && look === shown && lacks(said.view)) { if (!held || !older(said, held.said)) held = { said, by, look }; return }
  if (held && !older(held.said, said)) held = undefined // which is from before this
  const other = last.run !== '' && last.run !== said.run
  if (other) before.clear() // that was for somebody else
  last = { run: said.run!, turn: said.turn!, at: said.at! }
  view = said.view
  shown = look
  before.delete(look)
  if (look) before.set(look, view)
  if (before.size > 20) before.delete(before.keys().next().value!)
  for (const l of lists) l.read()
  tell()
  if (other && said.at !== since) follow() // as what is followed is still the news of who it was
}

/** Somebody else is asking from here on, or nobody. What was sent to the last one isn't shown again. */
function another(): void { last = { run: '', turn: 0, at: ++clock }; before.clear(); held = undefined; follow() }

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
/** What would go away, and all of it: what isn't on the screen is known by its number alone. */
type Gone = ((list: There<any>, id: number) => boolean) & { all(list: There<any>): Row[] }
let looking: { answer?: Promise<Answer> } | undefined
/** What a change would remove, after every sentence had its say. Nothing is changed. When it would be refused that is said, and there is no answer. */
export async function would(work: () => unknown): Promise<Gone | undefined> {
  const mine: { answer?: Promise<Answer> } = (looking = {})
  try { work() } finally { looking = undefined }
  const answer = await mine.answer
  if (!answer?.done) return undefined
  const all = (list: There<any>) => (answer.removed ?? []).filter((r) => r.set === list.name)
  return Object.assign((list: There<any>, id: number) => all(list).some((r) => r.id === id), { all: (list: There<any>) => all(list).map((r): Row => list.get(r.id) ?? { id: r.id }) })
}
type What = { do: string; [key: string]: unknown }
/** Asks for a change, and says whether it was made. */
async function ask(what: What): Promise<boolean> {
  if (looking) { looking.answer = send(what, true); return true }
  return !!(await send(what)).done
}
/** Asking again has the same `once`, so that nothing is ever done twice. */
async function send(what: What, dry = false): Promise<Answer> {
  const by = as, look = asked, body = JSON.stringify({ ask: what, ...(look && { look: JSON.parse(look) }), once: crypto.randomUUID(), ...(dry && { dry }) })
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
  if (!dry && answer.done) before.clear()
  take({ ...answer, at }, by, look)
  if (held && !pending) { const h = held; held = undefined; take(h.said, h.by, h.look) }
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
/** What is on the screen of a list that is shown some at a time. `asked` is what that is the answer to, and until there is one it isn't there. */
class Part<T extends Row> extends Live<{ rows: T[]; found: number; asked?: Asked }> {
  asked: Asked = { search: '', by: {}, sort: '', shown: 1 }
  private name: string
  private of: { rows: T[] }
  private answered?: { look: string; asked: Asked }
  constructor(name: string, of: { rows: T[] }) { super(); this.name = name; this.of = of }
  protected now() {
    const its = view.parts?.[this.name]
    if (!its) return { rows: [], found: 0 }
    if (this.answered?.look !== shown) this.answered = { look: shown, asked: { search: '', by: {}, sort: '', ...JSON.parse(shown).parts[this.name] } }
    const all = new Map(this.of.rows.map((r) => [r.id, r]))
    return { rows: its.ids.flatMap((id) => all.get(id) ?? []), found: its.found, asked: this.answered!.asked }
  }
  /** Says what is on the screen now. */
  look(asked: Asked): void {
    const typing = parts.get(this.name) === this && asked.search !== this.asked.search
    this.asked = asked
    parts.set(this.name, this)
    again(typing)
  }
  leave(): void { if (parts.get(this.name) === this) { parts.delete(this.name); again() } }
  /** When what was asked last is there. */
  there(): Promise<void> { return new Promise((r) => { const see = () => { if (isNow()) { listeners.delete(see); r() } }; listeners.add(see); see() }) }
}
/** The one whose page is open. */
class One {
  which = ''
  private name: string
  constructor(of: There<any>) { this.name = of.name }
  look(which: string): void { this.which = which; ones.set(this.name, this); again() }
  leave(): void { if (ones.get(this.name) === this) { ones.delete(this.name); again() } }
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
  signIn(id: number): void { if (id === as) return; as = id; another(); void look() }
}
/** Links that were made on this page, which the server doesn't know any more: it only keeps what they come to. */
let links: Link[] = []
/** Signing in, for a page that has it. Nobody signs in here: a link leads to a page of the server's own, which gives a cookie that nothing here can read. */
class Signs extends Live<(Signing & { links: Link[] }) | undefined> {
  protected now() { return view.signing && { ...view.signing, links: links.map((l) => ({ ...l, link: `${where || globalThis.location?.origin || ''}/given/enter#${l.link}` })) } }
  async leave(everywhere = false): Promise<void> { links = []; await this.says('leave', { everywhere }); another(); await look() }
  /** They have read it. */
  knows(id: number): Promise<void> { return this.says('known', { id }) }
  /** The link was handed on, so it needn't be here any longer. */
  putAway(id: number): void { links = links.filter((l) => l.id !== id); tell() }
  private async says(path: string, what: object) {
    try { await fetch(to(path), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what), signal: AbortSignal.timeout(WAIT) }) } catch { why(words.away) }
  }
}
export const signing = new Signs()
class Known extends Live<boolean> { protected now() { return isNow() } }
/** Did the server say what is on the screen now? Until it did, nobody knows what isn't there. */
export const known = new Known()
export const there = <T extends Row>(name: string, names: Record<string, string>) => new There<T>(name, names)
export const some = <T extends Row>(name: string, of: There<T>) => new Some<T>(name, of)
export const partOf = <T extends Row>(name: string, of: { rows: T[] }) => new Part<T>(name, of)
export const pageOf = (of: There<any>) => new One(of)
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
  turnTo(wanted())
  const by = as, look = asked, at = ++clock
  try { take({ ...((await (await fetch(to('view', look), { signal: AbortSignal.timeout(WAIT) })).json()) as News), at }, by, look) } catch { why(words.late) }
}
let news: EventSource | undefined
let quiet: ReturnType<typeof setTimeout> | undefined
/** When what is followed now was asked for. */
let since = 0
/** Hears of every change, whoever makes it. The browser connects again by itself, but not when a connection only looks as if it were there. */
function follow() {
  if (!globalThis.EventSource) return
  const by = as, what = asked
  news?.close() // first, as a browser has only so many connections to one place
  const mine = (news = new EventSource(to('changes', what)))
  since = ++clock
  const heard = () => { clearTimeout(quiet); quiet = setTimeout(follow, SILENCE); if (refusal.value === words.late) why('') }
  heard()
  mine.onopen = () => { if (mine === news) since = ++clock } // also each time the browser connects again
  mine.onmessage = (e) => { heard(); if (mine === news) take({ ...JSON.parse(e.data), at: since }, by, what) }
  mine.addEventListener('over', () => { if (mine === news) { another(); void look() } }) // whoever this was is signed out
  mine.addEventListener('still', heard)
  mine.onerror = () => { setTimeout(() => { if (mine === news && mine.readyState !== 1) { why(words.late); if (mine.readyState === 2) follow() } }, 3000) }
}
/** Starts, with what there is before anything is shown. `at`: where the server is, when that isn't where the page came from. */
export async function start(says: typeof words, at = ''): Promise<void> {
  words = says
  where = at
  // Somebody came in, in another tab. The server can't tell a page that, as it only knows whom a page asked for.
  if (globalThis.location) new BroadcastChannel('given').onmessage = () => { another(); void look() }
  follow()
  if (globalThis.location || at) await look()
}

// The small runtime under generated TypeScript. One change from outside sets off every "whenever"
// until nothing more happens. If anything refuses, the whole change is undone.

export type Row = { id: number }
export type Snapshot = Map<Table<any>, Row[]>

/** A sentence said no. The message is for whoever asked, and `statement` is the number of the sentence, as "7" or "accounts 7". */
export class Refused extends Error {
  readonly statement: string
  constructor(message: string, statement = '') { super(message); this.statement = statement }
}
const LIMIT = 1000
/** From here on numbers are no longer exact, so nothing that gets there can be kept. */
const TOO_BIG = 'That makes a number too big to go on with.'
const NOT_WHOLE = 'Numbers here are whole, such as 1 or 2.'
/** Why this can't be kept as a number, or nothing if it can. */
export const unkept = (x: unknown): string => (Number.isSafeInteger(x) ? '' : typeof x === 'number' && Math.abs(x) > Number.MAX_SAFE_INTEGER ? TOO_BIG : NOT_WHOLE)

const tables: Table<any>[] = []
const reactions: { set: Rows<any>; on: 'gains' | 'loses'; run: (it: any) => void }[] = []
const limits: { table: Table<any>; act: 'add' | 'remove' | 'change'; ok: (it: any) => boolean; why: string; statement: string; field?: string }[] = []
const refusals: { wrong: () => Row[]; why: string; statement: string }[] = []
const listeners = new Set<() => void>()
const totals: { value: number }[] = []

/** How new rows get an id. */
export const ids = { next: (rows: readonly Row[], last: number): number => rows.reduce((most, r) => Math.max(most, r.id), last) + 1 }

/** What is new, and gets its id from the place where it is kept, has one below 0 until then. */
let unnamed = -(2 ** 52)
/** What each thing belongs to. */
const links: { table: Table<any>; field: string; to: Table<any> }[] = []

/** Something a page can follow. This is the Svelte store contract, so a component can write `$activeUsers`. */
export abstract class Live<V> {
  protected abstract now(): V
  subscribe(run: (value: V) => void): () => void {
    const listener = () => run(this.now())
    listeners.add(listener)
    listener()
    return () => listeners.delete(listener)
  }
}

export abstract class Rows<T extends Row> extends Live<T[]> {
  abstract get rows(): T[]
  /** What these are some of. */
  abstract get table(): Table<T>
  protected now() { return this.rows }
  /** Is this one of them? With a field: does any of them belong to it? */
  has(id: number, field: string = 'id'): boolean { return this.rows.some((r) => (r as Record<string, unknown>)[field] === id) }
  get(id: number): T | undefined { return this.rows.find((r) => r.id === id) }
}

export class Table<T extends Row> extends Rows<T> {
  rows: T[]
  last = 0
  /** Is it kept somewhere that says itself what the id of a new one is? */
  named = false
  readonly name: string
  readonly blank: Omit<T, 'id'>
  readonly start: T[]
  get table() { return this }
  constructor(name: string, blank: Omit<T, 'id'>, start: T[]) { super(); this.name = name; this.blank = blank; this.rows = this.start = start; tables.push(this) }
  add(...all: Partial<T>[]): void {
    change(() => {
      for (const values of all) {
        const row = { id: this.named ? ++unnamed : ids.next(this.rows, this.last), ...this.blank, ...known(values) } as T
        this.last = Math.max(this.last, row.id)
        allow(this, 'add', row)
        this.rows = [...this.rows, row].sort((a, b) => a.id - b.id)
      }
    })
  }
  remove(which: (row: T) => boolean): void {
    change(() => {
      for (const row of this.rows.filter(which)) {
        allow(this, 'remove', row)
        this.rows = this.rows.filter((r) => r.id !== row.id)
      }
    })
  }
  set(which: (row: T) => boolean, values: Partial<T> | ((row: T) => Partial<T>)): void {
    change(() => {
      // Everything is worked out before anything changes.
      const all = this.rows.filter(which).map((row) => ({ row, next: { ...row, ...known(typeof values === 'function' ? values(row) : values) } }))
      for (const { row, next } of all) {
        const changed = Object.keys(next).filter((k) => next[k as keyof T] !== row[k as keyof T])
        if (!changed.length) continue
        if (next.id !== row.id) throw new Refused('An id never changes.')
        allow(this, 'change', row, changed)
        this.rows = this.rows.map((r) => (r.id === row.id ? next : r))
      }
    })
  }
}

class View<T extends Row> extends Rows<T> {
  private of: Rows<T>
  private where: (row: T) => boolean
  constructor(of: Rows<T>, where: (row: T) => boolean) { super(); this.of = of; this.where = where }
  get table() { return this.of.table }
  get rows(): T[] { const so = inside.known?.get(this); return so ? this.table.rows.filter((r) => so.has(r.id)) : this.of.rows.filter(this.where) }
}
class Total<T extends Row> extends Live<number> {
  private of: Rows<T>
  private each: (row: T) => number
  constructor(of: Rows<T>, each: (row: T) => number) { super(); this.of = of; this.each = each; totals.push(this) }
  get value(): number { return this.of.rows.reduce((sum, r) => sum + (this.each(r) || 0), 0) }
  protected now() { return this.value }
}
class Why extends Live<string> {
  value = ''
  statement = ''
  protected now() { return this.value }
}

/** Compares two things that may not be there. Nothing is never equal to, different from, more or less than anything. */
export function holds(a: Value | undefined, how: '===' | '!==' | '>' | '<' | '>=' | '<=', b: Value | undefined): boolean {
  if (a === undefined || b === undefined || Number.isNaN(a) || Number.isNaN(b)) return false
  return how === '===' ? a === b : how === '!==' ? a !== b : how === '>' ? a > b : how === '<' ? a < b : how === '>=' ? a >= b : a <= b
}
type Value = string | number | boolean
/** A day, written 2026-12-23, or '' for none. In this form the order of the text is the order of the days. */
export type Day = string
/** Leaves out what could not be worked out. */
const known = <T extends object>(values: T): T => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && !Number.isNaN(v))) as T

/** Whoever is asking for a change. Until someone is signed in, and once they no longer exist, that is nobody. */
class Me<T extends Row> extends Live<T | undefined> {
  private who = 0
  readonly of: Table<T>
  constructor(of: Table<T>) { super(); this.of = of; inside.asking = this }
  protected now() { return this.of.get(this.who) }
  /** Whoever it is, or undefined for nobody. */
  get one(): T | undefined { return this.now() }
  /** Their id, or 0 for nobody. */
  get id(): number { return this.now()?.id ?? 0 }
  /** Is someone signed in, and is this true of them? */
  is(ok: (my: T) => boolean = () => true): boolean { const my = this.now(); return !!my && ok(my) }
  /** From now on, this one is asking. For a page, where there is one person. Check who they are first. */
  signIn(id: number): void { this.who = id; listeners.forEach((l) => l()) }
  signOut(): void { this.signIn(0) }
  /** Only while this work runs, this one is asking. For a server, where every request is someone else's. */
  as<R>(id: number, work: () => R): R {
    const was = this.who
    this.who = id
    try { return work() } finally { this.who = was }
  }
}
export const signedIn = <T extends Row>(of: Table<T>) => new Me(of)

export const table = <T extends Row>(name: string, blank: Omit<T, 'id'>, start: T[] = []) => new Table<T>(name, blank, start)
/** A table with exactly one row, from the start and always. */
export const single = <T extends Row>(name: string, blank: Omit<T, 'id'>, start: Partial<T> = {}) => table<T>(name, blank, [{ id: 1, ...blank, ...start } as T])
export const view = <T extends Row>(of: Rows<T>, where: (row: T) => boolean): Rows<T> => new View(of, where)
export const count = <T extends Row>(of: Rows<T>) => new Total(of, () => 1)
export const total = <T extends Row>(of: Rows<T>, each: (row: T) => number) => new Total(of, each)

export const whenever = <T extends Row>(set: Rows<T>) => ({
  gains: (run: (it: T) => void) => void reactions.push({ set, on: 'gains', run }),
  loses: (run: (it: T) => void) => void reactions.push({ set, on: 'loses', run }),
})
export const only = <T extends Row>(table: Table<T>) => ({
  add: (ok: (it: T) => boolean, why: string, statement: string) => void limits.push({ table, act: 'add', ok, why, statement }),
  remove: (ok: (it: T) => boolean, why: string, statement: string) => void limits.push({ table, act: 'remove', ok, why, statement }),
  /** Judged by how things are just before the change. With a field: only when that one changes. */
  change: (ok: (it: T) => boolean, why: string, statement: string, field?: string) => void limits.push({ table, act: 'change', ok, why, statement, field }),
})
/** What something belongs to is said when it is made, and stays. */
export const settled = <T extends Row>(table: Table<T>, field: string, why: string, statement: string) => only(table).change(() => false, why, statement, field)
/** Refuse any change after which something would belong to what isn't there. */
export const belongs = <T extends Row>(table: Table<T>, field: keyof T, to: Table<any>, why: string, statement: string) => {
  links.push({ table, field: field as string, to })
  refusals.push({ why, statement, wrong: () => { const there = new Set(to.rows.map((r) => r.id)); return table.rows.filter((r) => !there.has(r[field] as number)) } })
}
/** Refuse any change after which there would be some of these. */
export const never = <T extends Row>(set: Rows<T>, why: string, statement: string) => void refusals.push({ why, statement, wrong: () => set.rows })
/** Refuse any change after which there would be more than this many, in all or for each value of a field. */
export const atMost = <T extends Row>(max: number, set: Rows<T>, per: keyof T | null, why: string, statement: string) =>
  void refusals.push({ why, statement, wrong: () => { const all = set.rows; return all.filter((r) => all.filter((x) => per === null || x[per] === r[per]).length > max) } })

/** What a button does, for one of a set. Pressing it returns false, with nothing changed, when a sentence refuses. */
export const button = <T extends Row>(label: string, set: Rows<T>, run: (it: T) => void) =>
  Object.assign((id: number): boolean => { const it = set.get(id); return !!it && change(() => run(it)) }, { label })
export const alone = (label: string, run: () => void) => Object.assign((): boolean => change(run), { label })

/** No timer in JavaScript waits longer than this, which is almost 25 days. One that is asked to doesn't wait at all. */
const LONGEST = 2 ** 31 - 1
/** Does something every so often, however long that is: a long wait is so many short ones. Returns what stops it. */
function often(seconds: number, run: () => void): () => void {
  const ms = seconds * 1000
  let parts = Math.ceil(ms / LONGEST)
  while (ms % parts) parts++ // whole milliseconds, or it would come too early
  let gone = 0
  const timer = setInterval(() => { if (++gone % parts === 0) run() }, ms / parts)
  return () => clearInterval(timer)
}

/** What happens as time goes by. `startClock` makes it happen; anything else can call `run` itself. */
export const clock: { seconds: number; run: () => boolean }[] = []
export const every = (seconds: number, run: () => void) => void clock.push({ seconds, run: () => changed(run, undefined, false) })
export function startClock(): () => void {
  const stops = [...clock.map((c) => often(c.seconds, c.run)), ...keepsUp.map((k) => k.start())]
  return () => stops.forEach((stop) => stop())
}
/** What goes on by itself, and has to be up to date before anything changes: what day it is. `start` keeps it so from then on. */
export const keepsUp: { table: Table<any>; now: () => void; start: () => () => void }[] = []
let catching = false
export function keepUp(): void {
  if (catching || busy) return
  catching = true
  try { keepsUp.forEach((k) => k.now()) } finally { catching = false }
}

type Question = Row & { answer: string }
type Reply<T> = string | Partial<T>
const outsides: { by: string; table: Table<any>; answers: string[]; after?: number; asked: Set<number>; reply: (id: number, answer: any) => boolean }[] = []
const handlers = new Map<string, (question: any) => unknown>()

/** Things that something outside answers. A question is kept with the change that asked it, and sent after. */
export function outside<T extends Question>(by: string, table: Table<T>, answers: T['answer'][], gives: (keyof T & string)[] = [], after?: number) {
  /** Put in an answer, such as from a webhook. Returns false, with nothing changed, if there already was one. */
  const reply = (id: number, said: T['answer'] | Partial<T>): boolean => {
    const { answer = 'answered', ...given } = (typeof said === 'string' ? { answer: said } : said) as Partial<T>
    const right = (f: keyof T & string) => { const v = (given as Partial<T>)[f]; return typeof v === typeof (table.blank as T)[f] && !Number.isNaN(v) }
    if (!answers.includes(answer) || !Object.keys(given).every((f) => gives.includes(f as never)) || (answer === 'answered' ? !gives.every(right) : Object.keys(given).length))
      throw new Error(`${by} can't answer ${JSON.stringify(said)}`)
    return changed(() => table.set((q) => q.id === id, { ...given, answer } as Partial<T>), undefined, false)
  }
  outsides.push({ by, table, answers, after, asked: new Set(), reply })
  return reply
}
/**
 * Say what answers "@bank.charge". It is given each question that is still waiting, now and after every
 * change. One that was sent before the program stopped is sent again with the same id, so pass that id on
 * to whatever must not do it twice.
 */
export function answers<T extends Question = any>(by: string, handle: (question: T) => Reply<T> | Promise<Reply<T>>): void {
  handlers.set(by, handle)
  ask()
}
function ask() {
  for (const o of outsides) {
    const handle = handlers.get(o.by)
    if (!handle) continue
    for (const q of o.table.rows as Question[]) {
      if (q.answer !== 'waiting' || o.asked.has(q.id)) continue
      o.asked.add(q.id)
      const waiting = () => (o.table.get(q.id) as Question | undefined)?.answer === 'waiting'
      const failed = (why: unknown) => {
        if (waiting() && o.answers.includes('failed')) o.reply(q.id, 'failed')
        else console.error(`${o.by}, question ${q.id}:`, why)
      }
      const late = o.after === undefined ? undefined : often(o.after, () => { late?.(); if (waiting()) failed('no answer in time') })
      Promise.resolve().then(() => handle(inside.sent(o.by, o.table, q))).then((said) => { if (waiting()) o.reply(q.id, said) }).catch(failed).finally(() => late?.())
    }
  }
}
listeners.add(ask)

/** What to tell whoever made the last change, if a sentence refused it, and which statement that was. Both are empty if it went through. */
export const refusal = new Why()

function allow(table: Table<any>, act: 'add' | 'remove' | 'change', row: Row, changed: string[] = []) {
  const no = limits.find((l) => l.table === table && l.act === act && (!l.field || changed.includes(l.field)) && !l.ok(row))
  if (no) throw new Refused(no.why, no.statement)
}

const snapshot = (): Snapshot => new Map(tables.map((t) => [t, t.rows]))
const restore = (s: Snapshot) => s.forEach((rows, t) => (t.rows = rows))
function during<R>(s: Snapshot, look: () => R): R {
  const now = snapshot()
  restore(s)
  try { return look() } finally { restore(now) }
}

/** For seen.ts, which works out what there is for one person. `known`: what is in a set that everyone may know. */
export const inside: { tables: Table<any>[]; links: typeof links; asking?: { id: number; of: Table<any> }; known?: Map<Rows<any>, Set<number>>; during: typeof during; sent: <T extends Row>(by: string, table: Table<any>, row: T) => T } =
  { tables, links, during, sent: (_by, _table, row) => row }

// ---- keeping things somewhere

/** One row to write, or the id of one to delete. `was`: how it was, unless it is new. */
export type Write = { table: string; put: Row; was?: Row } | { table: string; drop: number; was: Row }
export type Store = {
  /** The rows, and the highest id ever used, so that an id never comes to mean something else. */
  load(table: string, blank: Record<string, unknown>): { rows: Row[]; last: number }
  /** Write all of it or none of it. Throw `Stale` if someone else has written since the last load. */
  save(writes: Write[]): Named | void
  /** Has someone else written since the last load? */
  stale(): boolean
  /** Only for a place that says itself what the id of a new row is: `save` gives those ids. This looks again, and has what is different arrive. */
  again?(): void
  /** Can it keep the day it is there too? Then days that went by while nobody looked still go by, one at a time, and only once for everyone. */
  days?: true
}
/** The ids that new rows got, by the ones they had until then. */
export type Named = Map<number, number>
export class Stale extends Error {}

const kept: { store: string; table: Table<any>; name: string }[] = []
const stores = new Map<string, Store>()
export const keep = (store: string, table: Table<any>, name: string) => void kept.push({ store, table, name })

/** Say where "@db" is. From then on its things are read from there, and every change is written there. */
export function connect(name: string, store: Store): void {
  stores.set(name, store)
  for (const k of kept) if (k.store === name) k.table.named = !!store.again
  const days = store.days && !kept.some((k) => keepsUp.some((x) => x.table === k.table)) ? keepsUp : []
  for (const { table } of days) keep(name, table, table.name)
  reload([name])
  if (days.length) change(() => days.forEach(({ table }) => { table.rows = table.rows.map((r) => ({ ...r })) })) // so that it is there from now on
  listeners.forEach((l) => l())
}
function reload(names: string[]) {
  for (const { store, table, name } of kept) {
    if (!names.includes(store)) continue
    const { rows, last } = stores.get(store)!.load(name, table.blank)
    if (rows.length || !keepsUp.some((x) => x.table === table)) table.rows = rows.sort((a, b) => a.id - b.id)
    table.last = last
  }
}
function writes(start: Snapshot, store: string): Write[] {
  return kept.filter((k) => k.store === store).flatMap(({ table, name }): Write[] => {
    if (start.get(table) === table.rows) return []
    const before = new Map((start.get(table) ?? []).map((r) => [r.id, r]))
    const after = new Set(table.rows.map((r: Row) => r.id))
    return [
      ...[...before.keys()].filter((id) => !after.has(id)).map((drop) => ({ table: name, drop, was: before.get(drop)! })),
      ...table.rows.filter((r: Row) => before.get(r.id) !== r).map((put: Row) => ({ table: name, put, was: before.get(put.id) })),
    ]
  })
}

/** Stores that may have something else than what is here, because half of a change stayed there. */
const doubted = new Set<string>()

/** Writes what is different since `start`, one store after the other. If one can't, the ones before it get back what they had. */
function store(start: Snapshot) {
  const done: [string, Write[]][] = []
  const left = new Map([...stores].map(([name, s]) => [name, s] as const).filter(([name]) => writes(start, name).length))
  if (left.size > 1) for (const s of left.values()) if (!s.again && s.stale()) throw new Stale() // before anything is written anywhere
  // First what gives new ids, as others may need those. Last what is removed where it can't be put back.
  const rank = ([name, s]: readonly [string, Store]) => { const w = writes(start, name); return !s.again ? 2 : w.some((x) => 'put' in x && x.put.id < 0) ? 0 : w.some((x) => 'drop' in x) ? 3 : 1 }
  while (left.size) {
    const waits = (name: string) => kept.some((k) => k.store === name && links.some((l) => l.table === k.table && !kept.some((x) => x.store === name && x.table === l.to) && k.table.rows.some((r: any) => r[l.field] < 0)))
    const next = [...left].sort((a, b) => rank(a) - rank(b)).find(([name]) => !waits(name))
    try {
      if (!next) throw new Refused('New things in two places belong to each other, and neither place can be first.')
      const [name, s] = next
      const all = writes(start, name)
      const names = s.save(all)
      done.push([name, all.map((w) => ('put' in w && names?.has(w.put.id) ? { ...w, put: { ...w.put, id: names.get(w.put.id)! } } : w))])
      if (names) rename(name, names)
      left.delete(name)
    } catch (e) {
      const stays = done.reverse().filter(([name, all]) => !putBack(name, all)).map(([name]) => `@${name}`)
      if (!stays.length) throw e
      throw new Error(`Half of a change stays in ${stays.join(' and ')}, because the rest could not be kept: ${(e as Error).message || 'someone else changed it'}`)
    }
  }
}
function putBack(name: string, all: Write[]): boolean {
  const s = stores.get(name)!
  try {
    if (s.again && all.some((w) => 'drop' in w)) throw new Error('it would get another id')
    s.save(all.map((w): Write => ('drop' in w ? { table: w.table, put: w.was } : w.was ? { table: w.table, put: w.was, was: w.put } : { table: w.table, drop: w.put.id, was: w.put })).reverse())
    return true
  } catch {
    doubted.add(name)
    return false
  }
}
/** From now on new things have the ids they got, and so has everything that belongs to them. */
function rename(name: string, names: Named) {
  const to = kept.filter((k) => k.store === name).map((k) => k.table)
  for (const t of tables) {
    const fields = [...(to.includes(t) ? ['id'] : []), ...links.filter((l) => l.table === t && to.includes(l.to)).map((l) => l.field)]
    if (!t.rows.some((r) => fields.some((f) => names.has(r[f])))) continue
    t.rows = t.rows.map((r) => fields.reduce((x, f) => (names.has(x[f]) ? { ...x, [f]: names.get(x[f]) } : x), r)).sort((a, b) => a.id - b.id)
  }
}

let busy = false
/** Something that happened elsewhere. `acts`: does "whenever" do something about it? */
type Arriving = { acts: boolean }

/** Do some work as one change. Returns false, with nothing changed, when a sentence refuses it. */
export const change = (work: () => void): boolean => changed(work)

/** What was there at the start and isn't now. */
const missing = (start: Snapshot): Map<object, Set<number>> => new Map([...start].filter(([t, rows]) => t.rows !== rows).map(([t, rows]) => { const now = new Set(t.rows.map((r: Row) => r.id)); return [t, new Set(rows.map((r) => r.id).filter((id) => !now.has(id)))] }))
const gone = new Map<object, Set<number>>()
/** Did something that was asked for here remove this one, by itself or by a "whenever"? Not the clock, nor anyone elsewhere. */
export const removedHere = (list: Rows<any>, id: number): boolean => !!gone.get(list)?.has(id)
const DRY = {}
/** What a change would remove, after every sentence had its say. Nothing is changed. When it would be refused that is said, and there is no answer. */
export function would(work: () => void): ((list: Rows<any>, id: number) => boolean) | undefined {
  const last = tables.map((t) => t.last)
  let all: Map<object, Set<number>> | undefined
  try { changed(work, undefined, false, (start) => { all = missing(start) }) } catch (e) { if (e !== DRY) throw e } finally { tables.forEach((t, i) => { t.last = last[i]! }) }
  return all && ((list, id) => !!all!.get(list)?.has(id))
}
/**
 * Take in what happened elsewhere, which `work` puts in the tables as it is. Nobody here did it, so no "only" is asked. The
 * rest holds: "whenever" acts on it, and if it breaks a promise nothing of it is taken. Returns why, or nothing if it is.
 */
export function arrive(work: () => void, acts = true): string {
  try { return changed(work, { acts }), '' } catch (e) { return (e as Error).message || 'something else changed all the time' }
}
/** `here`: somebody asked for it on this page. `dry`: only looks at what would come of it. */
function changed(work: () => void, arriving?: Arriving, here = !arriving, dry?: (start: Snapshot) => void): boolean {
  if (busy) return work(), true
  if (!arriving) keepUp()
  for (let tries = 0; ; tries++)
    try {
      for (const [name, s] of stores) {
        if (s.again ? arriving || !(s.stale() || doubted.has(name)) : !s.stale() && !doubted.has(name)) continue
        doubted.delete(name)
        if (s.again) s.again()
        else reload([name])
      }
      return once(work, arriving, here, dry)
    } catch (e) {
      if (e instanceof Refused && !arriving) return refuse(e)
      if (!(e instanceof Stale) || tries > 20) throw e // someone else wrote in between: look again, and redo it
    }
}
function refuse(e: Refused): false {
  refusal.value = e.message
  refusal.statement = e.statement
  tell()
  return false
}
/** Have everything that follows something here look again. */
export const tell = () => listeners.forEach((l) => l())
/** The sentences that something breaks as it is now. */
export const broken = () => refusals.flatMap(({ wrong, why, statement }) => { const n = wrong().length; return n ? [{ why, statement, n }] : [] })

function once(work: () => void, arriving?: Arriving, here = false, dry?: (start: Snapshot) => void): boolean {
  const start = snapshot()
  busy = true
  try {
    work()
    const came = arriving ? snapshot() : start // which is there already
    let was = start
    for (let i = 0; arriving?.acts !== false; i++) {
      if (i > LIMIT) throw new Error('the "whenever" sentences never finish')
      const base = snapshot()
      const due = reactions.flatMap(({ set, on, run }) => {
        const [before, after] = [during(was, () => set.rows), set.rows]
        const [from, to] = on === 'gains' ? [after, before] : [before, after]
        const those = new Set(to.map((r) => r.id)) // looking through all of them for each one takes 15 seconds with 100,000
        return from.filter((r) => !those.has(r.id)).map((it) => () => run(it))
      })
      if (!due.length) break
      due.forEach((run) => run())
      was = base
    }
    for (const { wrong, why, statement } of refusals) {
      const old = during(start, wrong)
      if (wrong().some((x) => !old.some((y) => y.id === x.id))) throw new Refused(why, statement)
    }
    const old = new Set([...start.values()].flat())
    // Also what isn't a number where one belongs, as code that isn't TypeScript can say.
    const made = tables.flatMap((t) => t.rows.filter((r) => !old.has(r)).flatMap((r) => Object.entries(r).filter(([k, x]) => typeof x === 'number' || typeof t.blank[k as never] === 'number').map(([, x]) => x)))
    for (const x of [...made, ...totals.map((t) => t.value)]) if (unkept(x)) throw new Refused(unkept(x))
    if (dry) { dry(start); throw DRY }
    store(came)
    if (here) for (const [t, all] of missing(start)) gone.set(t, new Set([...(gone.get(t) ?? []), ...all]))
    if (!arriving) refusal.value = refusal.statement = ''
  } catch (e) {
    restore(start)
    throw e
  } finally {
    busy = false
  }
  tell()
  return true
}

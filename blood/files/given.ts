// The small runtime under generated TypeScript. One change from outside sets off every "whenever"
// until nothing more happens. If anything refuses, the whole change is undone.

export type Row = { id: number }
type Snapshot = Map<Table<any>, Row[]>

/** A sentence said no. The message is for whoever asked, and `statement` is the number of the sentence, as "7" or "accounts 7". */
export class Refused extends Error {
  readonly statement: string
  constructor(message: string, statement = '') { super(message); this.statement = statement }
}
const LIMIT = 1000

const tables: Table<any>[] = []
const reactions: { set: Rows<any>; on: 'gains' | 'loses'; run: (it: any) => void }[] = []
const limits: { table: Table<any>; act: 'add' | 'remove' | 'change'; ok: (it: any) => boolean; why: string; statement: string; field?: string }[] = []
const refusals: { wrong: () => Row[]; why: string; statement: string }[] = []
const listeners = new Set<() => void>()

/** How new rows get an id. */
export const ids = { next: (rows: readonly Row[], last: number): number => Math.max(last, ...rows.map((r) => r.id)) + 1 }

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

export abstract class Rows<T extends Row> extends Live<T[]> {
  abstract get rows(): T[]
  protected now() { return this.rows }
  /** Is this one of them? With a field: does any of them belong to it? */
  has(id: number, field: string = 'id'): boolean { return this.rows.some((r) => (r as Record<string, unknown>)[field] === id) }
  get(id: number): T | undefined { return this.rows.find((r) => r.id === id) }
}

export class Table<T extends Row> extends Rows<T> {
  rows: T[]
  last = 0
  readonly name: string
  readonly blank: Omit<T, 'id'>
  readonly start: T[]
  constructor(name: string, blank: Omit<T, 'id'>, start: T[]) { super(); this.name = name; this.blank = blank; this.rows = this.start = start; tables.push(this) }
  add(...all: Partial<T>[]): void {
    change(() => {
      for (const values of all) {
        const row = { id: ids.next(this.rows, this.last), ...this.blank, ...known(values) } as T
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
  get rows(): T[] { return this.of.rows.filter(this.where) }
}
class Total<T extends Row> extends Live<number> {
  private of: Rows<T>
  private each: (row: T) => number
  constructor(of: Rows<T>, each: (row: T) => number) { super(); this.of = of; this.each = each }
  get value(): number { return this.of.rows.reduce((sum, r) => sum + this.each(r), 0) }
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
  private of: Table<T>
  constructor(of: Table<T>) { super(); this.of = of }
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
export const belongs = <T extends Row>(table: Table<T>, field: keyof T, to: Table<any>, why: string, statement: string) =>
  void refusals.push({ why, statement, wrong: () => { const there = new Set(to.rows.map((r) => r.id)); return table.rows.filter((r) => !there.has(r[field] as number)) } })
/** Refuse any change after which there would be some of these. */
export const never = <T extends Row>(set: Rows<T>, why: string, statement: string) => void refusals.push({ why, statement, wrong: () => set.rows })
/** Refuse any change after which there would be more than this many, in all or for each value of a field. */
export const atMost = <T extends Row>(max: number, set: Rows<T>, per: keyof T | null, why: string, statement: string) =>
  void refusals.push({ why, statement, wrong: () => { const all = set.rows; return all.filter((r) => all.filter((x) => per === null || x[per] === r[per]).length > max) } })

/** What a button does, for one of a set. Pressing it returns false, with nothing changed, when a sentence refuses. */
export const button = <T extends Row>(label: string, set: Rows<T>, run: (it: T) => void) =>
  Object.assign((id: number): boolean => { const it = set.get(id); return !!it && change(() => run(it)) }, { label })
export const alone = (label: string, run: () => void) => Object.assign((): boolean => change(run), { label })

/** What happens as time goes by. `startClock` makes it happen; anything else can call `run` itself. */
export const clock: { seconds: number; run: () => boolean }[] = []
export const every = (seconds: number, run: () => void) => void clock.push({ seconds, run: () => change(run) })
export function startClock(): () => void {
  const timers = clock.map((c) => setInterval(c.run, c.seconds * 1000))
  return () => timers.forEach(clearInterval)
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
    return change(() => table.set((q) => q.id === id, { ...given, answer } as Partial<T>))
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
      const late = o.after === undefined ? undefined : setTimeout(() => waiting() && failed('no answer in time'), o.after * 1000)
      Promise.resolve().then(() => handle(q)).then((said) => { if (waiting()) o.reply(q.id, said) }).catch(failed).finally(() => clearTimeout(late))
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

// ---- keeping things somewhere

/** One row to write, or the id of one to delete. */
export type Write = { table: string; put: Row } | { table: string; drop: number }
export type Store = {
  /** The rows, and the highest id ever used, so that an id never comes to mean something else. */
  load(table: string, blank: Record<string, unknown>): { rows: Row[]; last: number }
  /** Write all of it or none of it. Throw `Stale` if someone else has written since the last load. */
  save(writes: Write[]): void
  /** Has someone else written since the last load? */
  stale(): boolean
}
export class Stale extends Error {}

const kept: { store: string; table: Table<any>; name: string }[] = []
const stores = new Map<string, Store>()
export const keep = (store: string, table: Table<any>, name: string) => void kept.push({ store, table, name })

/** Say where "@db" is. From then on its things are read from there, and every change is written there. */
export function connect(name: string, store: Store): void {
  stores.set(name, store)
  reload([name])
  listeners.forEach((l) => l())
}
function reload(names: string[]) {
  for (const { store, table, name } of kept) {
    if (!names.includes(store)) continue
    const { rows, last } = stores.get(store)!.load(name, table.blank)
    table.rows = rows.sort((a, b) => a.id - b.id)
    table.last = last
  }
}
function writes(start: Snapshot, store: string): Write[] {
  return kept.filter((k) => k.store === store).flatMap(({ table, name }): Write[] => {
    const before = new Map((start.get(table) ?? []).map((r) => [r.id, r]))
    const after = new Set(table.rows.map((r: Row) => r.id))
    return [
      ...[...before.keys()].filter((id) => !after.has(id)).map((drop) => ({ table: name, drop })),
      ...table.rows.filter((r: Row) => before.get(r.id) !== r).map((put: Row) => ({ table: name, put })),
    ]
  })
}

let busy = false

/** Do some work as one change. Returns false, with nothing changed, when a sentence refuses it. */
export function change(work: () => void): boolean {
  if (busy) return work(), true
  for (let tries = 0; ; tries++)
    try {
      reload([...stores].filter(([, s]) => s.stale()).map(([name]) => name))
      return once(work)
    } catch (e) {
      if (!(e instanceof Stale) || tries > 20) throw e // someone else wrote in between: look again, and redo it
    }
}

function once(work: () => void): boolean {
  const start = snapshot()
  busy = true
  try {
    work()
    let was = start
    for (let i = 0; ; i++) {
      if (i > LIMIT) throw new Error('the "whenever" sentences never finish')
      const base = snapshot()
      const due = reactions.flatMap(({ set, on, run }) => {
        const [before, after] = [during(was, () => set.rows), set.rows]
        const [from, to] = on === 'gains' ? [after, before] : [before, after]
        return from.filter((r) => !to.some((x) => x.id === r.id)).map((it) => () => run(it))
      })
      if (!due.length) break
      due.forEach((run) => run())
      was = base
    }
    for (const { wrong, why, statement } of refusals) {
      const old = during(start, wrong)
      if (wrong().some((x) => !old.some((y) => y.id === x.id))) throw new Refused(why, statement)
    }
    for (const [name, store] of stores) {
      const w = writes(start, name)
      if (w.length) store.save(w)
    }
    refusal.value = refusal.statement = ''
  } catch (e) {
    restore(start)
    if (!(e instanceof Refused)) throw e
    refusal.value = e.message
    refusal.statement = e.statement
    listeners.forEach((l) => l())
    return false
  } finally {
    busy = false
  }
  listeners.forEach((l) => l())
  return true
}

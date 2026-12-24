// Who may see what. What there is for someone is worked out as if nothing else were there: a list, a set, a count and a link all
// come from the tables without what they may not see.
//
// This keeps nothing from whoever has the tables. On a page that is whoever sits there, so there it only decides what is shown. On
// a server it is what may leave it: `me.as(id, shown)` is all there is for that person, and nothing else may be sent to them.

import { inside, Live, Rows, Table, type Row, type Snapshot } from './given'

/** A row as someone sees it. What they may not see of it is left out. */
export type Seen<T extends Row> = Partial<T> & Row

const sights: { table: Table<any>; ok: (it: any) => boolean; field?: string }[] = []
const known = new Set<Live<any>>()
const named: { name: string; what: Rows<any> | (Live<number> & { value: number }) }[] = []
const counted: { name: string; set: Rows<any> }[] = []
const services: { by: string; table: Table<any>; field: string }[] = []

/** Only show a row, or one field of it, to whoever this is so for. All that are about the same have to be so. */
export const onlyShow = <T extends Row>(table: Table<T>, ok: (it: T) => boolean, field?: keyof T & string) => void sights.push({ table, ok, field })
/** This is told as it is, although some may not see what it is worked out from. */
export const everyoneMayKnow = (what: Live<any>) => void known.add(what)
/** How many there are of these is told as it is, in all and for each thing that they belong to. */
export const everyoneMayCount = (name: string, set: Rows<any>) => void counted.push({ name, set })
/** This service is sent the field, although not everyone may see it. */
export const mayKnow = <T extends Row>(by: string, table: Table<T>, field: keyof T & string) => void services.push({ by, table, field })
/** What a set or a number is called in what is sent to someone. */
export const called = (name: string, what: (typeof named)[number]['what']) => void named.push({ name, what })

inside.sent = (by, table, row) => {
  const hidden = sights.filter((s) => s.table === table && s.field && !services.some((x) => x.by === by && x.table === table && x.field === s.field)).map((s) => s.field)
  return hidden.length ? Object.fromEntries(Object.entries(row).filter(([f]) => !hidden.includes(f))) as typeof row : row
}

/** What may not be seen, while something is worked out from it: equal to nothing, itself neither, and never more or less. */
const HIDDEN = NaN
let last: { of: Row[][]; who: number; tables: Snapshot } | undefined
/** The tables as they are for whoever is asking. A link to what they may not see leads nowhere. */
function eyes(): Snapshot {
  const all = inside.tables, who = inside.asking?.id ?? 0
  if (last?.who === who && last.of.length === all.length && all.every((t, i) => t.rows === last!.of[i])) return last.tables
  const may = (t: Table<any>, row: Row, field?: string) => sights.every((s) => s.table !== t || s.field !== field || s.ok(row))
  const whole = new Set(all.flatMap((t) => t.rows.filter((r) => may(t, r)))) // who may not see themselves is still signed in
  const there = new Map(all.map((t) => [t, new Map((t.rows as Row[]).filter((r) => whole.has(r) || (t === inside.asking?.of && r.id === who)).map((r) => [r.id, r]))]))
  const tables: Snapshot = new Map(all.map((t) => {
    const fields = [...new Set(sights.filter((s) => s.table === t && s.field).map((s) => s.field!))], links = inside.links.filter((l) => l.table === t)
    return [t, [...there.get(t)!.values()].map((row) => {
      const mine: Record<string, unknown> = { ...row }
      for (const f of Object.keys(row)) if (f !== 'id' && !whole.has(row)) mine[f] = HIDDEN
      for (const f of fields) if (!may(t, row, f)) mine[f] = HIDDEN
      for (const { field, to } of links) if (to.get(mine[field] as number) && !there.get(to)!.has(mine[field] as number)) mine[field] = HIDDEN
      return mine as Row
    })]
  }))
  last = { of: all.map((t) => t.rows), who, tables }
  return tables
}
/** Do some work with only what whoever is asking may see. */
function seeing<R>(work: () => R): R {
  const sets = new Map([...known].filter((k) => k instanceof Rows).map((k) => [k as Rows<any>, new Set<number>((k as Rows<any>).rows.map((r) => r.id))]))
  const tables = eyes()
  const was = inside.known
  try { return inside.during(tables, () => { inside.known = sets; return work() }) } finally { inside.known = was }
}
const shows = <T extends Row>(row: T) => Object.fromEntries(Object.entries(row).filter(([, v]) => !Number.isNaN(v))) as Seen<T>

class SeenRows<T extends Row> extends Rows<Seen<T>> {
  private all: Rows<T>
  constructor(all: Rows<T>) { super(); this.all = all }
  get table() { return this.all.table as unknown as Table<Seen<T>> }
  get rows(): Seen<T>[] { return seeing(() => this.all.rows).map(shows) }
}
class SeenNumber extends Live<number> {
  private all: Live<number> & { value: number }
  constructor(all: Live<number> & { value: number }) { super(); this.all = all }
  get value(): number { return known.has(this.all) ? this.all.value : seeing(() => this.all.value) }
  protected now() { return this.value }
}
/** The same set, with only what whoever is asking may see. */
export const seen = <T extends Row>(all: Rows<T>): Rows<Seen<T>> => new SeenRows(all)
export const seenNumber = (all: Live<number> & { value: number }): Live<number> & { value: number } => new SeenNumber(all)
/** May whoever is asking see this one? To them, one that they may not see isn't there, so what they ask about it has to be answered the same. */
export const sees = (table: Table<any>, id: number): boolean => eyes().get(table)!.some((r) => r.id === id)
/** All there is for whoever is asking, as it can be sent: what they may see, and what everyone may know. */
export const shown = () => ({
  me: inside.asking?.id ?? 0,
  world: Object.fromEntries(inside.tables.map((t) => [t.name, eyes().get(t)!.map(shows)])),
  sets: Object.fromEntries(named.flatMap(({ name, what }) => (what instanceof Rows ? [[name, seen(what).rows.map((r) => r.id)]] : []))),
  numbers: Object.fromEntries(named.flatMap(({ name, what }) => (what instanceof Rows ? [] : [[name, seenNumber(what).value]]))),
  counts: Object.fromEntries(counted.map(({ name, set }) => [name, { all: set.rows.length, by: Object.fromEntries(inside.links.filter((l) => l.table === set.table).map((l) => [l.field, Object.fromEntries(l.to.rows.map((x: Row) => [x.id, set.rows.filter((r) => r[l.field] === x.id).length]))])) }])),
})

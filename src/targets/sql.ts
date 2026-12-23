// Sentences as SQL, for every database: sqlite.ts, postgres.ts and mysql.ts.

import { blankOf, canonical, isMe, kept, looks, snake, thingOf, type Effect, type Expr, type Field, type Limit, type Lit, type Pred, type Some, type Spec, type Thing, type Value } from '../ir'
import { placeOf } from './typescript'

const OPS = { eq: '=', ne: '<>', gt: '>', lt: '<', ge: '>=', le: '<=' }

/** Sentences as SQL. This is what every database says alike, with SQLite's way for the rest; each other one says where it differs. */
export class SqlWriter {
  constructor(protected spec: Spec) {}
  q(name: string): string { return `"${name.replaceAll('"', '""')}"` }
  lit(v: Lit): string { return typeof v === 'boolean' ? String(Number(v)) : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'` }
  readonly no: string = '0'
  readonly who: string = '(SELECT who FROM given_me)'
  /** Without a remainder. SQLite's % would first drop the part after the point. */
  divides(a: string, by: number): string { return `(${a}) = ${by} * CAST((${a}) / ${by} AS INTEGER)` }

  /** The table a thing is in: the one it is said to come from, or one named after it. */
  table(t: Thing): string { return kept(this.spec, t.name) ? placeOf(this.spec.sources.find((s) => s.thing === t.name)!.from, t).table : snake(t.plural) }
  set(name: string): string { return this.spec.views.has(name) || this.spec.numbers.has(name) ? this.q(snake(name)) : this.q(this.table(thingOf(this.spec, name))) }

  column(f: Field): string {
    const start = f.type === 'ref' ? '' : ` DEFAULT ${this.lit(blankOf(f))}`
    if (f.type === 'flag') return `${this.q(f.name)} BOOLEAN NOT NULL${start} CHECK (${this.q(f.name)} IN (0, 1))`
    if (f.type === 'choice') return `${this.q(f.name)} TEXT NOT NULL${start} CHECK (${this.q(f.name)} IN (${f.options.map((x) => this.lit(x)).join(', ')}))`
    if (f.type === 'ref') return `${this.q(f.name)} INTEGER NOT NULL DEFAULT 0 REFERENCES ${this.q(this.table(this.spec.things.get(f.to)!))} (id) DEFERRABLE INITIALLY DEFERRED`
    return `${this.q(f.name)} ${f.type === 'number' ? 'NUMERIC' : 'TEXT'} NOT NULL${start}`
  }
  create(t: Thing): string { return `CREATE TABLE ${this.q(this.table(t))} (\n  ${['id INTEGER PRIMARY KEY AUTOINCREMENT', ...t.fields.map((f) => this.column(f))].join(',\n  ')}\n);\n` }

  /** `it` is how to write a field of the one the sentence is about: NEW."name", OLD."name" or :name. */
  value(v: Value, it: (field: string) => string): string {
    if ('lit' in v) return this.lit(v.lit)
    if ('its' in v) return it(v.its)
    if ('calc' in v) return this.expr(v.calc, { row: it, it })
    if (v.named === 'me') return `coalesce((SELECT id FROM ${this.users()} WHERE id = ${this.who}), 0)`
    return String(this.spec.ones.find((o) => o.name === v.named)!.id)
  }
  /** NULL is nothing, but comparing with it gives NULL again, so a comparison that could says no instead. */
  expr(e: Expr, names: Record<string, (field: string) => string>): string {
    const say = (x: Expr) => this.expr(x, names)
    const maybe = (x: Expr): boolean => 'find' in x || ('var' in x && x.var === 'me') || ('get' in x && maybe(x.of)) || ('op' in x && ['plus', 'minus', 'times'].includes(x.op) && x.of.some(maybe))
    if ('lit' in e) return this.lit(e.lit)
    if ('get' in e) {
      if ('var' in e.of) return e.of.var === 'me' ? `(SELECT given_my.${this.q(e.get)} FROM ${this.users()} AS given_my WHERE given_my.id = ${this.who})` : names[e.of.var]!(e.get)
      if ('find' in e.of) { const as = `given_of_${this.deep++}`; const id = say(e.of.id); this.deep--; return `(SELECT ${as}.${this.q(e.get)} FROM ${this.set(e.of.find)} AS ${as} WHERE ${as}.id = ${id})` }
    }
    if ('some' in e || 'count' in e) {
      const as = `given_${e.as}`
      const all = 'op' in e.where && e.where.op === 'and' && !e.where.of.length
      const from = `FROM ${this.set('some' in e ? e.some : e.count)} AS ${as}${all ? '' : ` WHERE ${this.expr(e.where, { ...names, [e.as]: (f) => `${as}.${this.q(f)}` })}`}`
      return 'some' in e ? `EXISTS (SELECT 1 ${from})` : `(SELECT count(*) ${from})`
    }
    if (!('op' in e)) throw new Error('a whole thing has no value of its own')
    if (e.op === 'and') return e.of.map(say).join(' AND ')
    if (e.op === 'not') return `NOT ${say(e.of[0])}`
    if (e.op === 'divides') { const a = say(e.of[0]); const test = this.divides(a, e.by); return maybe(e.of[0]) ? `coalesce(${test}, ${this.no})` : test }
    const [a, b] = e.of
    if (e.op === 'plus' || e.op === 'minus' || e.op === 'times') return `(${say(a)} ${{ plus: '+', minus: '-', times: '*' }[e.op]} ${say(b)})`
    const test = `${say(a)} ${OPS[e.op]} ${say(b)}`
    return maybe(a) || maybe(b) ? `coalesce(${test}, ${this.no})` : test
  }
  private deep = 1
  protected users(): string { return this.q(this.table(this.spec.things.get(this.spec.me!.thing)!)) }
  pred(p: Pred, row: (field: string) => string, it: (field: string) => string): string {
    if (p.op === 'me') return `EXISTS (SELECT 1 FROM ${this.users()} AS given_my WHERE given_my.id = ${this.who}${p.is ? ` AND ${this.pred(p.is, (f) => `given_my.${this.q(f)}`, it)}` : ''})`
    if (p.op === 'is') return this.expr(p.test, { row, it })
    if (p.op === 'any') return `(${p.of.map((x) => this.pred(x, row, it)).join(' OR ')})`
    if (p.op === 'none') return `NOT EXISTS (SELECT 1 FROM ${this.set(p.set)})`
    if (p.op === 'in' || p.op === 'notin') return `${row(p.field)} ${p.op === 'in' ? 'IN' : 'NOT IN'} (SELECT ${this.q(p.by ?? 'id')} FROM ${this.set(p.set)})`
    const test = `${row(p.field)} ${OPS[p.op]} ${'calc' in p.value ? this.expr(p.value.calc, { it, row }) : this.value(p.value, it)}`
    if ('calc' in p.value) return `coalesce(${test}, ${this.no})`
    return isMe(p.value) ? `(${test} AND ${this.value(p.value, it)} <> 0)` : test
  }
  protected readonly through: RegExp = /"(test|calc)":/
  where(s: Some, it?: (field: string) => string): string {
    // Looking through another table as well, each field says whose it is.
    const row = canonical(s.where).match(this.through) ? (f: string) => `${this.set(s.from)}.${this.q(f)}` : (f: string) => this.q(f)
    return s.where.length ? ` WHERE ${s.where.map((p) => this.pred(p, row, it ?? row)).join(' AND ')}` : ''
  }
  some(s: Some, columns = '*', it?: (field: string) => string): string { return `SELECT ${columns} FROM ${this.set(s.from)}${this.where(s, it)}` }

  effect(e: Effect, it: (field: string) => string): string {
    if (e.do === 'add') {
      const t = this.spec.things.get(e.thing)!
      const withs = Object.entries(e.with)
      if (e.each) { // every row is worked out first, and then put in one at a time, so that each gets its own id
        const from = this.set(e.each)
        const row = (f: string) => `${from}.${this.q(f)}`
        return `INSERT INTO ${this.q(`given_add_${this.table(t)}`)} (${withs.map(([f]) => this.q(f)).join(', ') || 'id'}) SELECT ${withs.map(([, v]) => ('calc' in v ? this.expr(v.calc, { it, row }) : this.value(v, it))).join(', ') || 'NULL'} FROM ${from} ORDER BY ${row('id')};`
      }
      return `INSERT INTO ${this.q(this.table(t))} (${['id', ...withs.map(([f]) => f)].map((x) => this.q(x)).join(', ')}) VALUES (${[`(SELECT id FROM ${this.q(`given_next_${this.table(t)}`)})`, ...withs.map(([f, v]) => ('calc' in v ? `coalesce(${this.value(v, it)}, ${this.lit(blankOf(t.fields.find((x) => x.name === f)!))})` : this.value(v, it)))].join(', ')});`
    }
    const t = this.q(this.table(thingOf(this.spec, e.which.from)))
    const where = this.spec.views.has(e.which.from) ? ` WHERE id IN (${this.some(e.which, 'id', it)})` : this.where(e.which, it)
    if (e.do === 'remove') return `DELETE FROM ${t}${where};`
    if ('calc' in e.value) { // worked out for every row before any of them changes
      const from = this.set(e.which.from)
      const v = this.expr(e.value.calc, { it, row: (f) => `${from}.${this.q(f)}` })
      return `UPDATE ${t} SET ${this.q(e.field)} = ${e.how ? `${t}.${this.q(e.field)} ${e.how === 'up' ? '+' : '-'} ` : ''}given_new.value FROM (${this.some(e.which, `${from}.id, ${v} AS value`, it)}) AS given_new WHERE given_new.id = ${t}.id AND given_new.value IS NOT NULL;`
    }
    const v = this.value(e.value, it)
    const next = e.how ? `${this.q(e.field)} ${e.how === 'up' ? '+' : '-'} ${v}` : v
    return `UPDATE ${t} SET ${this.q(e.field)} = ${next}${where};`
  }

  offenders(l: Limit): string {
    if (l.kind === 'never') return this.some(l.which, 'id')
    if (!l.per) return `SELECT id FROM (${this.some(l.of)}) WHERE (SELECT count(*) FROM (${this.some(l.of)})) > ${l.max}`
    return `SELECT id FROM (${this.some(l.of)}) AS x WHERE (SELECT count(*) FROM (${this.some(l.of)}) AS y WHERE y.${this.q(l.per)} = x.${this.q(l.per)}) > ${l.max}`
  }

  /** Can a change to one row only ever move that row in or out of this set? */
  alone(s: Some): boolean {
    const view = this.spec.views.get(s.from)
    return (!view || this.alone(view.of)) && !canonical(s.where).match(/"(set|some|count|find)":/)
  }
  /** Every table that decides who is in this set. */
  tables(s: Some, out = new Set<Thing>()): Set<Thing> {
    const view = this.spec.views.get(s.from)
    if (view) this.tables(view.of, out)
    else out.add(thingOf(this.spec, s.from))
    const look = (p: Pred): void => {
      if (p.op === 'in' || p.op === 'notin' || p.op === 'none') this.tables({ from: p.set, where: [] }, out)
      if (p.op === 'any') p.of.forEach(look)
      const e = p.op === 'is' ? p.test : 'value' in p && 'calc' in p.value ? p.value.calc : undefined
      if (e) looks(this.spec, e, { row: thingOf(this.spec, s.from), it: thingOf(this.spec, s.from) }, (set) => void this.tables({ from: set, where: [] }, out))
    }
    s.where.forEach(look)
    return out
  }
}

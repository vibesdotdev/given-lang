// Postgres and MySQL as targets. One transaction is one change, as it is to the checker: first everything
// that was asked for, then every "whenever" it sets off, in rounds, and only then is it seen whether anything
// refuses it. What was changed is noted down, as it was and as it is, so that the sentences only look at what that can
// matter to and not at every row. Two changes wait for each other only when one could look at what the other does: see reach.ts.

import { asks, blankOf, canonical, saidOf, slug, snake, thingOf, type Effect, type Field, type Limit, type Meaning, type N, type Pred, type Some, type Spec, type Thing } from '../ir'
import { sameId, sayerOf } from '../say'
import { Reach, type Change, type Hold, type Kind, type Known, type Look, type Need } from './reach'
import { SqlWriter } from './sql'
import type { Unit } from './target'
import { buttonName, statementFiles } from './typescript'

export abstract class ServerWriter extends SqlWriter {
  override readonly no = 'FALSE'
  override readonly who = 'given_me()'
  override divides(a: string, by: number): string { return `mod(${a}, ${by}) = 0` }

  /** The type of a column, and what has to be so for its values. */
  abstract type(f: Field): string
  abstract holds(f: Field): string
  abstract override create(t: Thing): string
  /** Something to run by name. `with` is what it is given, and `about` whose row "it" is. */
  abstract routine(name: string, body: string, on?: { with?: Field[]; about?: Thing; settles?: boolean }): string
  /** `settles`: a part of acting on what was changed, which is told since when, and what kinds of things. */
  abstract call(name: string, settles?: boolean): string
  abstract refuse(why: string): string
  abstract it(field: string): string
  /** What a routine was given. */
  given(f: string): string { return `given_${snake(f)}` }
  /** For each row that this rule is due for, with that row as "it". */
  abstract each(rule: string, t: Thing, body: string): string
  /** With the row it was given the id of as "it", if that is in the set. */
  abstract one(set: string, t: Thing, body: string): string
  /** A whole row, to be remembered, and the same to put one in a list or take its place. */
  abstract whole(t: Thing, x: string): string
  abstract remember(list: string, select: string): string
  abstract trigger(name: string, on: 'INSERT' | 'UPDATE' | 'DELETE', t: Thing, body: string): string
  abstract differs(a: string, b: string): string

  protected override readonly through = /"(test|calc)":|"op":"(in|notin)"/
  // Asked of the one row there may be, where IN would have the whole set worked out.
  override pred(p: Pred, row: (f: string) => string, it: (f: string) => string): string {
    if (p.op !== 'in' && p.op !== 'notin') return super.pred(p, row, it)
    return `${p.op === 'in' ? '' : 'NOT '}EXISTS (SELECT 1 FROM ${this.set(p.set)} AS given_in WHERE given_in.${this.q(p.by ?? 'id')} = ${row(p.field)})`
  }

  /** Every one of these with its id and what `value` says. */
  private worked(e: Extract<Effect, { do: 'set' }>, it: (f: string) => string): string {
    const from = this.set(e.which.from)
    return this.some(e.which, `${from}.id, ${'calc' in e.value ? this.expr(e.value.calc, { it, row: (f) => `${from}.${this.q(f)}` }) : this.value(e.value, it)} AS value`, it)
  }
  abstract update(t: string, field: string, next: string, from: string): string
  abstract delete(t: string, from: string): string
  abstract nothing(t: Thing): string
  abstract index(t: Thing, f: Field): string

  override effect(e: Effect, it: (field: string) => string): string {
    if (e.do === 'add') {
      const t = this.spec.things.get(e.thing)!
      const table = this.q(this.table(t))
      const from = e.each && this.set(e.each)
      const withs = Object.entries(e.with)
      const blank = (f: string) => this.lit(blankOf(t.fields.find((x) => x.name === f)!))
      const values = withs.map(([f, v]) => ('calc' in v ? `coalesce(${this.expr(v.calc, { it, row: from ? (x) => `${from}.${this.q(x)}` : it })}, ${blank(f)})` : this.value(v, it)))
      const into = `INSERT INTO ${table} (${withs.length ? withs.map(([f]) => this.q(f)).join(', ') : 'id'})`
      if (from) return `${into} SELECT ${values.join(', ') || this.nothing(t)} FROM ${from} ORDER BY ${from}.id;`
      return `${into} VALUES (${values.join(', ') || 'DEFAULT'});`
    }
    const t = this.q(this.table(thingOf(this.spec, e.which.from)))
    const direct = this.direct(e.which, it)
    if (direct !== undefined && (e.do === 'remove' || !canonical(e.value).match(/"(some|count|find|named|me)"/))) {
      const where = direct && ` WHERE ${direct}`
      if (e.do === 'remove') return `DELETE FROM ${t}${where};`
      const value = 'calc' in e.value ? this.expr(e.value.calc, { it, row: (f) => `${t}.${this.q(f)}` }) : this.value(e.value, it)
      return `UPDATE ${t} SET ${this.q(e.field)} = ${e.how ? `${t}.${this.q(e.field)} ${e.how === 'up' ? '+' : '-'} ` : ''}${value}${where};`
    }
    if (e.do === 'remove') return this.delete(t, this.some(e.which, 'id', it))
    const field = `${t}.${this.q(e.field)}`
    return this.update(t, this.q(e.field), e.how ? `${field} ${e.how === 'up' ? '+' : '-'} given_new.value` : 'given_new.value', this.worked(e, it))
  }

  /** `among`: only those that share it with one of these. */
  override offenders(l: Limit, among = ''): string {
    if (l.kind === 'never') return this.some(l.which, 'id')
    return `SELECT id FROM (SELECT id, count(*) OVER (${l.per ? `PARTITION BY ${this.q(l.per)}` : ''}) AS many FROM (${this.some(l.of)}) AS given_all${l.per && among ? ` WHERE ${this.oneOf(this.q(l.per), [among])}` : ''}) AS given_many WHERE many > ${l.max}`
  }

  // ---- what has changed

  /** Whose change it is, so that several can be noted down side by side. */
  abstract readonly whose: string
  /** A field as it was noted down in `rec`, which is nothing if there was no such row. */
  abstract past(rec: string, f: Field): string
  abstract moved(e: string, f: string): string
  abstract oneOf(value: string, queries: string[]): string
  /** Is there anything new of one of these? */
  abstract touched(ts: Iterable<Thing>): string

  field(t: Thing, f: string): Field { return f === 'id' ? ID : t.fields.find((x) => x.name === f)! }
  /** What this change has changed. `since`: only in this round. */
  noted(t: Thing, since: boolean, e = 'e', from = `given_changed AS ${e}`): string { return `FROM ${from} WHERE ${e}.whose = ${this.whose} AND ${e}.kind = ${this.lit(this.table(t))}${since ? ` AND ${e}.n > given_since` : ''}` }
  /** The first of those for each row, which says how it was before. */
  first(t: Thing, since: boolean): string { return `${this.noted(t, since)} AND e.n IN (SELECT min(b.n) ${this.noted(t, since, 'b')} GROUP BY b.id)` }
  was(t: Thing, rec: string, e = 'e'): (f: string) => string { return (f) => (f === 'id' ? `CASE WHEN ${e}.${rec} IS NOT NULL THEN ${e}.id END` : this.past(`${e}.${rec}`, this.field(t, f))) }
  /** Is this row in the set? Only for one that a row is in or out of by itself. */
  inside(s: Some, row: (f: string) => string): string {
    const view = this.spec.views.get(s.from)
    return [...(view ? [this.inside(view.of, row)] : []), ...s.where.map((p) => this.pred(p, row, row))].filter((x) => x).join(' AND ')
  }
  wasIn(s: Some, t: Thing, rec = 'was', e = 'e'): string { const is = this.inside(s, this.was(t, rec, e)); return `${e}.${rec} IS NOT NULL${is && ` AND ${is}`}` }
  /** Of what was noted, only what changed one of these fields, or whether the row is there at all. */
  about(t: Thing, cols: Set<string>, e = 'e'): string {
    if (cols.has('*')) return ''
    return ` AND (${[`${e}.was IS NULL`, `${e}.now IS NULL`, ...t.fields.filter((f) => cols.has(f.name)).map((f) => this.moved(e, f.name))].join(' OR ')})`
  }
  /** Everything in the set that what was changed can have moved in or out. Without an answer, that could be anything. */
  near(base: Thing, cols: Set<string>, looks: Look[], since: boolean): string[] | undefined {
    const out = [`SELECT e.id ${this.noted(base, since)}${this.about(base, cols)}`]
    for (const l of looks) {
      if (!l.near) return
      const { col, ids } = l.near
      out.push(ids(['was', 'now'].map((rec) => `SELECT ${this.was(l.thing, rec)(col)} AS id ${this.noted(l.thing, since)}${this.about(l.thing, l.cols)}`).join(' UNION ALL ')))
    }
    return out
  }

  /** Straight from the row itself when that is all it takes, so that a row that someone else just changed is looked at as it is now. */
  protected direct(which: Some, it: (f: string) => string): string | undefined {
    const t = this.q(this.table(thingOf(this.spec, which.from)))
    if (!this.alone(which) || asks(this.spec, which)) return
    const view = this.spec.views.get(which.from)
    const row = (f: string) => `${t}.${this.q(f)}`
    return [...(view ? [this.inside(view.of, row)] : []), ...which.where.map((p) => this.pred(p, row, it))].filter((x) => x).join(' AND ')
  }
}

const ID: Field = { name: 'id', type: 'ref', to: '' }

type Watch = { name: string; notes?: string; learns?: string }

export const names = (n: N, k: number) => `given_${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
export const every = (n: N, k: number) => `every_${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
export const buttonRoutine = (spec: Spec, b: Spec['buttons'][number]) => snake(buttonName(spec, b).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase())
export const answer = (table: string) => `answer_${table}`
/** The parts, and what each of them is for. `asks`: whether changes can only be made between a start and a finish. */
export type Parts = { tables: Unit[]; sets: Unit[]; rules: Unit[]; changes: Unit[] }

/** What is done as a change is settled: see to what is new, see to what that sets off, and see that nothing refuses it. */
export type Settle = { notes: string; happens: string; checks: string }

export function parts(spec: Spec, w: ServerWriter, reach: Reach, own: string, first: string, settle: (s: Settle) => string, how: { note: string; needs: string; begins: string; ends: string; now: (name: string) => string; clock: (name: string, seconds: number) => string }): Parts {
  const out: Parts = { tables: [], sets: [], rules: [], changes: [] }
  const doc = (m: Meaning) => `-- ${sayerOf(spec).say(m)}\n`
  const things = [...spec.things.values()]
  const put = (where: keyof Parts, path: string, text: () => string) => out[where].push({ path: `${where}/${path}.sql`, text })
  if (own) put('tables', '_given', () => own)
  // A table comes after the ones it points into, when it can.
  const made = new Set<Thing>()
  const make = (t: Thing, on: Thing[] = []): void => {
    if (made.has(t) || on.includes(t)) return
    for (const f of t.fields) if (f.type === 'ref') make(spec.things.get(f.to)!, [...on, t])
    if (made.has(t)) return
    made.add(t)
    put('tables', w.table(t), () => w.create(t) + w.trigger(`given_id_${w.table(t)}`, 'UPDATE', t, `  IF NEW.id <> OLD.id THEN\n    ${w.refuse(sameId(t.name))}\n  END IF;\n`) + (t.single ? `INSERT INTO ${w.q(w.table(t))} (${['id', ...Object.keys(t.single)].map((x) => w.q(x)).join(', ')}) VALUES (${['1', ...Object.values(t.single).map((x) => w.lit(x))].join(', ')});\n` : ''))
  }
  things.forEach((t) => make(t))
  for (const { n: _n, ...v } of spec.views.values()) put('sets', snake(v.name), () => `${doc(v)}CREATE VIEW ${w.set(v.name)} AS ${w.some(v.of)};\n`)
  for (const { n: _n, ...v } of spec.numbers.values())
    put('sets', snake(v.name), () => `${doc(v)}CREATE VIEW ${w.set(v.name)} AS SELECT ${v.sum ? `coalesce(sum(${v.sum.map((x) => w.q(x)).join(' * ')}), 0)` : 'count(*)'} AS value FROM ${w.set(v.of.from)}${w.where(v.of)};\n`)

  if (spec.rules.length + saidOf(spec.guards).length + spec.refuses.length)
    for (const t of things.filter((x) => x.single))
      put('rules', `_${w.table(t)}`, () => (['INSERT', 'DELETE'] as const).map((on) => w.trigger(`given_one_${w.table(t)}_${on.toLowerCase()}`, on, t, `  ${w.refuse(`There is always exactly one ${t.name}.`)}\n`)).join(''))

  if (first) put('rules', '_waits', () => first)

  const watches: Watch[] = []
  const checks: string[] = []
  for (const { m: said, k } of statementFiles([...spec.guards, ...spec.refuses, ...spec.rules])) {
    const { n, ...m } = said
    const name = names(n, k)
    const file = `${slug(n)}${k > 1 ? `-${k}` : ''}`
    if (m.kind === 'guard') {
      const t = spec.things.get(m.thing)!
      put('rules', file, () => {
        const [on, row] = m.act === 'add' ? (['INSERT', 'NEW'] as const) : m.act === 'remove' ? (['DELETE', 'OLD'] as const) : (['UPDATE', 'OLD'] as const)
        const changes = m.act === 'change' ? `(${(m.field ? [m.field] : t.fields.map((f) => f.name)).map((f) => w.differs(`OLD.${w.q(f)}`, `NEW.${w.q(f)}`)).join(' OR ') || 'FALSE'}) AND ` : ''
        const it = (f: string) => `${row}.${w.q(f)}`
        return doc(m) + w.trigger(name, on, t, `  IF ${changes}NOT (${m.when.map((p) => w.pred(p, it, it)).join(' AND ')}) THEN\n    ${w.refuse(sayerOf(spec).say(m))}\n  END IF;\n`)
      })
      continue
    }
    const { set: of, base: t, alone, cols, looks } = reach.sentences.find((x) => x.m === said)!
    const table = w.q(w.table(t))
    const x = (f: string) => `x.${w.q(f)}`
    const isIn = w.inside(of, x)
    const and = (s: string) => (s ? ` AND ${s}` : '')
    const now = m.kind === 'rule' ? w.some(of) : w.offenders(m.what)
    const list = w.q(name)
    const listed = `EXISTS (SELECT 1 FROM ${list} WHERE ${list}.id = x.id)`
    const all = new Set([t, ...looks.map((l) => l.thing)])
    const when = (body: string) => `  IF ${w.touched(all)} THEN\n${body}  END IF;\n`
    if (m.kind === 'refuse') {
      checks.push(name)
      const no = w.refuse(sayerOf(spec).say(m))
      const l = m.what
      const none = (test: string) => `    IF EXISTS (${test}) THEN\n      ${no}\n    END IF;\n`
      if (alone) {
        put('rules', file, () => {
          if (l.kind === 'never') return doc(m) + w.routine(`${name}_holds`, when(none(`SELECT 1 FROM (SELECT e.id, e.was ${w.first(t, false)}) AS e JOIN ${table} AS x ON x.id = e.id WHERE ${isIn || 'TRUE'} AND NOT coalesce(${w.wasIn(of, t)}, FALSE)`)), { settles: true })
          const per = l.per
          const was = w.wasIn(of, t)
          // How many share it with this one, and how many did before: those there now, without who came and with who left.
          const kin = (v: string) => `WHERE ${isIn || 'TRUE'}${per ? ` AND ${x(per)} = ${v}` : ''}`
          const old = (v: string) => `(SELECT count(*) FROM ${table} AS x ${kin(v)}) - (SELECT count(*) FROM (SELECT e.id ${w.first(t, false)}) AS e JOIN ${table} AS x ON x.id = e.id ${kin(v)}) + (SELECT count(*) ${w.first(t, false)} AND ${was}${per ? ` AND ${w.was(t, 'was')(per)} = ${v}` : ''})`
          const groups = per ? `SELECT DISTINCT ${x(per)} AS per FROM (SELECT e.id ${w.noted(t, false)}) AS e JOIN ${table} AS x ON x.id = e.id${isIn && ` WHERE ${isIn}`}` : `SELECT 1 AS per ${w.noted(t, false)} LIMIT 1`
          const over = `SELECT g.per FROM (${groups}) AS g WHERE (SELECT count(*) FROM (SELECT 1 FROM ${table} AS x WHERE ${isIn || 'TRUE'}${per ? ` AND ${x(per)} = g.per` : ''} LIMIT ${l.max + 1}) AS some_of_them) > ${l.max}`
          const then = `SELECT 1 FROM ${table} AS y LEFT JOIN (SELECT e.id, e.was ${w.first(t, false)}) AS o ON o.id = y.id WHERE ${w.inside(of, (f) => `y.${w.q(f)}`) || 'TRUE'}${per ? ` AND ${w.oneOf(`y.${w.q(per)}`, [over])}` : ''} AND NOT CASE WHEN o.id IS NULL THEN ${old(per ? `y.${w.q(per)}` : '')} > ${l.max} ELSE ${w.wasIn(of, t, 'was', 'o')} AND ${old(per ? w.was(t, 'was', 'o')(per) : '')} > ${l.max} END`
          return `${doc(m)}-- What was already wrong before a change is let be.\n${w.routine(`${name}_holds`, when(`    IF EXISTS (${over}) THEN\n      IF EXISTS (${then}) THEN\n        ${no}\n      END IF;\n    END IF;\n`), { settles: true })}`
        })
        continue
      }
      watches.push({ name, learns: `  DELETE FROM ${list};\n  INSERT INTO ${list} (id) ${now};\n` })
      put('rules', file, () => {
        const near = w.near(t, cols, looks, false)
        let [among, mine, wrong] = [near ? `${w.oneOf('x.id', near)} AND ` : '', near ? `${w.oneOf(`${list}.id`, near)} AND ` : '', now]
        if (l.kind === 'atmost' && l.per && near) {
          const shared = `SELECT ${w.q(l.per)} FROM ${table} WHERE ${w.oneOf('id', near)} UNION ALL ${['was', 'now'].map((r) => `SELECT ${w.was(t, r)(l.per!)} ${w.noted(t, false)}`).join(' UNION ALL ')}`
          ;[among, mine, wrong] = ['', `${w.oneOf(`${list}.id`, [`SELECT id FROM ${table} WHERE ${w.oneOf(w.q(l.per), [shared])}`, `SELECT e.id ${w.noted(t, false)}`])} AND `, w.offenders(l, shared)]
        } else if (l.kind === 'atmost') [among, mine] = ['', '']
        return `${doc(m)}-- What was already wrong when this was said is let be, and listed here.\nCREATE TABLE ${list} (id INTEGER PRIMARY KEY);\n${w.routine(`${name}_holds`, when(
          `${none(`SELECT 1 FROM (${wrong}) AS x WHERE ${among}NOT ${listed}`)}    IF EXISTS (SELECT 1 FROM ${list}) THEN\n      DELETE FROM ${list} WHERE ${mine}NOT EXISTS (SELECT 1 FROM (${wrong}) AS x WHERE x.id = ${list}.id);\n    END IF;\n`), { settles: true })}`
      })
      continue
    }
    const rule = w.lit(name)
    const added = m.on === 'added'
    const due = `INSERT INTO given_due (whose, rule, id, was) SELECT ${w.whose}, ${rule}`
    const dues = `SELECT id FROM given_due WHERE whose = ${w.whose} AND rule = ${rule}`
    let notes: () => string
    if (alone) notes = () => (added
      ? `    ${due}, x.id, ${w.whole(t, 'x')} FROM (SELECT e.id, e.was ${w.first(t, true)}) AS e JOIN ${table} AS x ON x.id = e.id WHERE ${isIn || 'TRUE'} AND NOT coalesce(${w.wasIn(of, t)}, FALSE);\n`
      : `    ${due}, e.id, e.was ${w.first(t, true)} AND ${w.wasIn(of, t)} AND NOT EXISTS (SELECT 1 FROM ${table} AS x WHERE x.id = e.id${and(isIn)});\n`)
    else notes = () => {
      const near = w.near(t, cols, looks, true)
      const [mine, theirs] = near ? [`${w.oneOf(`${list}.id`, near)} AND `, `${w.oneOf('x.id', near)} AND `] : ['', '']
      const isNow = `EXISTS (SELECT 1 FROM (${now}) AS x WHERE x.id = ${list}.id)`
      return added
        ? `    ${due}, x.id, ${w.whole(t, 'x')} FROM (${now}) AS x WHERE ${theirs}NOT ${listed};\n    DELETE FROM ${list} WHERE ${mine}NOT ${isNow};\n    INSERT INTO ${list} (id) ${dues};\n`
        : `    ${due}, id, was FROM ${list} WHERE ${mine}NOT ${isNow};\n    DELETE FROM ${list} WHERE id IN (${dues});\n    ${w.remember(list, `SELECT x.id, ${w.whole(t, 'x')} FROM (${now}) AS x${theirs ? ` WHERE ${theirs.slice(0, -5)}` : ''}`)}\n`
    }
    watches.push({ name, notes: 'yes', ...(alone ? {} : { learns: `  DELETE FROM ${list};\n  INSERT INTO ${list} (${added ? 'id' : 'id, was'}) SELECT x.id${added ? '' : `, ${w.whole(t, 'x')}`} FROM (${now}) AS x;\n` }) })
    put('rules', file, () => {
      const it = (f: string) => w.it(f)
      const does = m.do.map((e) => `${w.effect(e, it)}\n`)
      const body = m.if.length ? `    IF ${m.if.map((p) => w.pred(p, it, it)).join(' AND ')} THEN\n${does.map((x) => `      ${x}`).join('')}    END IF;\n` : does.map((x) => `    ${x}`).join('')
      return `${doc(m)}${alone ? '' : `-- Who is in it, as of the last time this was looked at.\nCREATE TABLE ${list} (id INTEGER PRIMARY KEY${added ? '' : `, was ${w.whole(t, '')} NOT NULL`});\n`}` +
        w.routine(`${name}_notes`, when(notes()), { settles: true }) + w.routine(`${name}_happens`, w.each(name, t, body), { about: t })
    })
  }

  const rules = watches.filter((x) => x.notes)
  const runs = (xs: string[], what: string, settles = false) => xs.map((x) => `    ${w.call(`${x}_${what}`, settles)}\n`).join('')
  const last = settle({ notes: runs(rules.map((x) => x.name), 'notes', true), happens: runs(rules.map((x) => x.name), 'happens'), checks: runs(checks, 'holds', true) })
  const learns = watches.flatMap((x) => (x.learns ? [x.learns] : []))
  const learn = learns.length ? `\n-- Run this after putting rows in some other way: nothing reacts to what is there already.\n${w.routine('given_learn', learns.join(''))}${how.now('given_learn')}\n` : ''
  // What a sentence looks for by its value is found by it.
  const sought = reach.sought().filter(({ table, col }) => col !== 'id' && w.field(table, col).type !== 'ref')
  if (sought.length) put('rules', '_indexes', () => sought.map(({ table, col }) => w.index(table, w.field(table, col))).join(''))
  if (last) put('rules', 'zz_settle', () => `${last}${learn}`)

  const change = (name: string, m: Meaning & { do: Effect[]; set?: string }, note: string) => put('changes', name, () => {
    const about = m.set ? thingOf(spec, m.set) : undefined
    const does = m.do.map((e) => `  ${w.effect(e, (f) => w.it(f))}\n`).join('')
    return `${doc(m)}-- ${note}\n${w.routine(name, `${how.needs}${how.begins}${about ? w.one(m.set!, about, does) : does}${how.ends}`, { ...(about ? { with: [ID], about } : {}) })}`
  })
  for (const b of spec.buttons) {
    const name = buttonRoutine(spec, b)
    const { n: _n, ...m } = b
    change(name, m, how.note.replace('?', `${name}(${b.set ? 'id' : ''})`))
  }
  for (const { m: { n, ...e }, k } of statementFiles(spec.everys)) change(every(n, k), e, how.clock(every(n, k), e.seconds))
  for (const { n: _n, ...m } of spec.outsides) {
    const t = spec.things.get(m.thing)!
    const fields = [...m.gives, t.fields.find((f) => f.name === 'answer')!]
    const table = w.table(t)
    put('changes', answer(table), () => `${doc(m)}-- Something else has to ask. What is still waiting for an answer: SELECT * FROM ${w.q(table)} WHERE answer = 'waiting'\n` +
      w.routine(answer(table), `${how.needs}  UPDATE ${w.q(table)} SET ${fields.map((f) => `${w.q(f.name)} = ${w.given(f.name)}`).join(', ')} WHERE id = ${w.given('id')};\n`, { with: [ID, ...fields] }))
  }
  return out
}

/** When something has to be waited for: as a row is added or removed, or as one of these fields changes. */
export type When = { add: boolean; remove: boolean; fields: string[] }
/** Everything that changes to one table wait for, with what several kinds of change share said once. `which`: only for these changes. */
export function waits(reach: Reach, t: Thing, which: (c: Change) => boolean): { needs: { need: Need; shut: boolean; when: When }[]; holds: { hold: Hold; when: When }[]; looks: boolean } {
  const all = reach.changes().filter((c) => c.thing === t && which(c)).map((c) => ({ c, ...reach.of(c) }))
  const merge = <T>(xs: { c: Change; x: T }[], key: (x: T) => unknown) => {
    const out = new Map<string, { x: T; when: When }>()
    for (const { c, x } of xs) {
      const k = canonical(key(x))
      if (!out.has(k)) out.set(k, { x, when: { add: false, remove: false, fields: [] } })
      const { when } = out.get(k)!
      if (c.kind === 'change') when.fields.push(c.field!)
      else when[c.kind] = true
    }
    return [...out.values()]
  }
  const names = [...reach.changes()].map((c) => c.thing.name)
  const at = (x: Thing) => names.indexOf(x.name)
  return {
    needs: merge(all.flatMap(({ c, needs }) => needs.map((x) => ({ c, x }))), (n) => [n.table.name, n.col, n.gate, n.val, n.only, reach.shuts(n)]).map(({ x, when }) => ({ need: x, shut: reach.shuts(x), when })),
    holds: merge(all.flatMap(({ c, holds }) => holds.map((x) => ({ c, x }))), (h) => [h.table.name, h.col, h.val, h.how, h.looks]).map(({ x, when }) => ({ hold: x, when })).sort((a, b) => at(a.hold.table) - at(b.hold.table)),
    looks: all.some(({ needs }) => needs.some((n) => n.looks)),
  }
}
/** A number for a table, or for a table and a column, that is the same everywhere. What is waited for is taken in this order. */
export function family(w: ServerWriter, n: { table: Thing; col?: string; gate?: true }): number {
  let h = 2166136261
  for (const c of `given ${w.table(n.table)}.${n.col ?? (n.gate ? '' : '*')}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619)
  return h >>> 1
}
export type { Kind, Known }

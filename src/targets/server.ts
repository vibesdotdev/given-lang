// Postgres and MySQL as targets. One transaction is one change, as it is to the checker: first everything
// that was asked for, then every "whenever" it sets off, in rounds, and only then is it seen whether anything
// refuses it. What was changed is noted down, so that the sentences only look at that and not at every row.

import { blankOf, saidOf, slug, snake, thingOf, type Effect, type Field, type Limit, type Meaning, type N, type Some, type Spec, type Thing } from '../ir'
import { sameId, sayerOf } from '../say'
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
  abstract routine(name: string, body: string, on?: { with?: Field[]; about?: Thing }): string
  abstract call(name: string): string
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

  /** Every one of these with its id and what `value` says. */
  private worked(e: Extract<Effect, { do: 'set' }>, it: (f: string) => string): string {
    const from = this.set(e.which.from)
    return this.some(e.which, `${from}.id, ${'calc' in e.value ? this.expr(e.value.calc, { it, row: (f) => `${from}.${this.q(f)}` }) : this.value(e.value, it)} AS value`, it)
  }
  abstract update(t: string, field: string, next: string, from: string): string
  abstract delete(t: string, from: string): string
  abstract nothing(t: Thing): string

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
    if (e.do === 'remove') return this.delete(t, this.some(e.which, 'id', it))
    const field = `${t}.${this.q(e.field)}`
    return this.update(t, this.q(e.field), e.how ? `${field} ${e.how === 'up' ? '+' : '-'} given_new.value` : 'given_new.value', this.worked(e, it))
  }

  /** `near`: only among those that something was changed for, as nobody else can have become one too many. */
  override offenders(l: Limit, near = false): string {
    if (l.kind === 'never') return this.some(l.which, 'id')
    return `SELECT id FROM (SELECT id, count(*) OVER (${l.per ? `PARTITION BY ${this.q(l.per)}` : ''}) AS many FROM (${this.some(l.of)}) AS given_all${near && l.per && this.alone(l.of) ? ` WHERE ${this.q(l.per)} IN (SELECT given_near.${this.q(l.per)} FROM given_changed JOIN ${this.q(this.table(thingOf(this.spec, l.of.from)))} AS given_near ON given_near.id = given_changed.id WHERE given_changed.kind = ${this.lit(this.table(thingOf(this.spec, l.of.from)))})` : ''}) AS given_many WHERE many > ${l.max}`
  }

  // ---- what has changed

  changed(ts: Iterable<Thing>, since = ' AND NOT seen'): string {
    const names = [...ts].map((t) => this.lit(this.table(t)))
    return `SELECT 1 FROM given_changed WHERE kind ${names.length > 1 ? `IN (${names.join(', ')})` : `= ${names[0]}`}${since}`
  }
  /** When only a change to a row itself can move it in or out, the others need no looking at. */
  among(s: Some, id: string, since?: string): string {
    return this.alone(s) ? `${id} IN (${this.changed([thingOf(this.spec, s.from)], since).replace('SELECT 1', 'SELECT given_changed.id')}) AND ` : ''
  }
}

const ID: Field = { name: 'id', type: 'ref', to: '' }

type Watch = { name: string; notes?: string; learns: string }

export const names = (n: N, k: number) => `given_${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
export const every = (n: N, k: number) => `every_${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
export const buttonRoutine = (spec: Spec, b: Spec['buttons'][number]) => snake(buttonName(spec, b).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase())
export const answer = (table: string) => `answer_${table}`
/** The parts, and what each of them is for. `asks`: whether changes can only be made between a start and a finish. */
export type Parts = { tables: Unit[]; sets: Unit[]; rules: Unit[]; changes: Unit[] }

export function parts(spec: Spec, w: ServerWriter, own: string, settle: (rounds: string, checks: string, watched: Set<Thing>) => string, how: { note: string; needs: string; now: (name: string) => string; clock: (name: string, seconds: number) => string }): Parts {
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

  const watches: Watch[] = []
  const checks: string[] = []
  const watched = new Set<Thing>()
  for (const { m: { n, ...m }, k } of statementFiles([...spec.guards, ...spec.refuses, ...spec.rules])) {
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
    const of = m.kind === 'rule' ? m.set : m.what.kind === 'never' ? m.what.which : m.what.of
    const t = thingOf(spec, of.from)
    const now = m.kind === 'rule' ? w.some(of) : w.offenders(m.what)
    const list = w.q(name)
    const isNow = `EXISTS (SELECT 1 FROM (${now}) AS x WHERE x.id = ${list}.id)`
    const listed = `EXISTS (SELECT 1 FROM ${list} WHERE ${list}.id = x.id)`
    for (const x of w.tables(of)) watched.add(x)
    const looks = (body: string, since?: string) => `  IF EXISTS (${w.changed(w.tables(of), since)}) THEN\n${body}  END IF;\n`
    if (m.kind === 'refuse') {
      checks.push(name)
      const alone = m.what.kind === 'never' ? w.among(of, 'x.id', '') : ''
      watches.push({ name, learns: `  DELETE FROM ${list};\n  INSERT INTO ${list} (id) ${now};\n` })
      put('rules', file, () => `${doc(m)}-- What was already wrong when this was said is let be, and listed here.\nCREATE TABLE ${list} (id INTEGER PRIMARY KEY);\n` + w.routine(`${name}_holds`, looks(
        `    IF EXISTS (SELECT 1 FROM (${w.offenders(m.what, true)}) AS x WHERE ${alone}NOT ${listed}) THEN\n      ${w.refuse(sayerOf(spec).say(m))}\n    END IF;\n    IF EXISTS (SELECT 1 FROM ${list}) THEN\n      DELETE FROM ${list} WHERE NOT ${isNow};\n    END IF;\n`, '')))
      continue
    }
    const rule = w.lit(name)
    const added = m.on === 'added'
    const [mine, theirs] = [w.among(of, `${list}.id`), w.among(of, 'x.id')]
    watches.push({ name, learns: `  DELETE FROM ${list};\n  INSERT INTO ${list} (${added ? 'id' : 'id, was'}) SELECT x.id${added ? '' : `, ${w.whole(t, 'x')}`} FROM (${now}) AS x;\n`, notes: looks(added
      ? `    INSERT INTO given_due (rule, id, was) SELECT ${rule}, x.id, ${w.whole(t, 'x')} FROM (${now}) AS x WHERE ${theirs}NOT ${listed};\n` +
        `    DELETE FROM ${list} WHERE ${mine}NOT ${isNow};\n` +
        `    INSERT INTO ${list} (id) SELECT id FROM given_due WHERE rule = ${rule};\n`
      : `    INSERT INTO given_due (rule, id, was) SELECT ${rule}, id, was FROM ${list} WHERE ${mine}NOT ${isNow};\n` +
        `    DELETE FROM ${list} WHERE id IN (SELECT id FROM given_due WHERE rule = ${rule});\n` +
        `    ${w.remember(list, `SELECT x.id, ${w.whole(t, 'x')} FROM (${now}) AS x${theirs ? ` WHERE ${theirs.slice(0, -5)}` : ''}`)}\n`) })
    const notes = watches.at(-1)!.notes!
    put('rules', file, () => {
      const it = (f: string) => w.it(f)
      const does = m.do.map((e) => `${w.effect(e, it)}\n`)
      const body = m.if.length ? `    IF ${m.if.map((p) => w.pred(p, it, it)).join(' AND ')} THEN\n${does.map((x) => `      ${x}`).join('')}    END IF;\n` : does.map((x) => `    ${x}`).join('')
      return `${doc(m)}-- Who is in it, as of the last time this was looked at.\nCREATE TABLE ${list} (id INTEGER PRIMARY KEY${added ? '' : `, was ${w.whole(t, '')} NOT NULL`});\n` +
        w.routine(`${name}_notes`, notes) + w.routine(`${name}_happens`, w.each(name, t, body), { about: t })
    })
  }

  const rules = watches.filter((x) => x.notes)
  const runs = (xs: Watch[], what: string) => xs.map((x) => `    ${w.call(`${x.name}_${what}`)}\n`).join('')
  const last = settle(rules.length ? `${runs(rules, 'notes')}    UPDATE given_changed SET seen = TRUE;\n${runs(rules, 'happens')}` : '', checks.map((x) => `  ${w.call(`${x}_holds`)}\n`).join(''), watched)
  const learn = watches.length ? `\n-- Run this after putting rows in some other way: nothing reacts to what is there already.\n${w.routine('given_learn', `${watches.map((x) => x.learns).join('')}  DELETE FROM given_changed;\n`)}${how.now('given_learn')}\n` : ''
  if (last) put('rules', 'zz_settle', () => `${last}${learn}`)

  const change = (name: string, m: Meaning & { do: Effect[]; set?: string }, note: string) => put('changes', name, () => {
    const about = m.set ? thingOf(spec, m.set) : undefined
        const does = m.do.map((e) => `  ${w.effect(e, (f) => w.it(f))}\n`).join('')
    return `${doc(m)}-- ${note}\n${w.routine(name, `${how.needs}${about ? w.one(m.set!, about, does) : does}`, { ...(about ? { with: [ID], about } : {}) })}`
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

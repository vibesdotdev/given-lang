// SQLite as a target: the database applies the sentences itself, so no program that uses it can skip
// one. A named set is a view. "Whenever" is a pair of triggers: one keeps a list of who is in the set,
// and the other acts when that list gains or loses someone.

import { asks, blankOf, canonical, isMe, kept, looks, slug, snake, thingOf, type Effect, type Expr, type Field, type Limit, type Lit, type Meaning, type N, type Pred, type Some, type Spec, type Thing, type Value } from '../ir'
import { sayerOf } from '../say'
import type { Target, Unit } from './target'
import { buttonName, namesUsed, placeOf, statementFiles } from './typescript'

const q = (name: string) => `"${name.replaceAll('"', '""')}"`
const lit = (v: Lit): string => (typeof v === 'boolean' ? String(Number(v)) : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`)

const OPS = { eq: '=', ne: '<>', gt: '>', lt: '<', ge: '>=', le: '<=' }

export class SqlWriter {
  constructor(private spec: Spec) {}

  /** The table a thing is in: the one it is said to come from, or one named after it. */
  table(t: Thing): string { return kept(this.spec, t.name) ? placeOf(this.spec.sources.find((s) => s.thing === t.name)!.from, t).table : snake(t.plural) }
  set(name: string): string { return this.spec.views.has(name) || this.spec.numbers.has(name) ? q(snake(name)) : q(this.table(thingOf(this.spec, name))) }

  column(f: Field): string {
    const start = f.type === 'ref' ? '' : ` DEFAULT ${lit(blankOf(f))}`
    if (f.type === 'flag') return `${q(f.name)} BOOLEAN NOT NULL${start} CHECK (${q(f.name)} IN (0, 1))`
    if (f.type === 'choice') return `${q(f.name)} TEXT NOT NULL${start} CHECK (${q(f.name)} IN (${f.options.map(lit).join(', ')}))`
    if (f.type === 'ref') return `${q(f.name)} INTEGER NOT NULL DEFAULT 0 REFERENCES ${q(this.table(this.spec.things.get(f.to)!))} (id) DEFERRABLE INITIALLY DEFERRED`
    return `${q(f.name)} ${f.type === 'number' ? 'NUMERIC' : 'TEXT'} NOT NULL${start}`
  }
  create(t: Thing): string { return `CREATE TABLE ${q(this.table(t))} (\n  ${['id INTEGER PRIMARY KEY AUTOINCREMENT', ...t.fields.map((f) => this.column(f))].join(',\n  ')}\n);\n` }

  /** `it` is how to write a field of the one the sentence is about: NEW."name", OLD."name" or :name. */
  value(v: Value, it: (field: string) => string): string {
    if ('lit' in v) return lit(v.lit)
    if ('its' in v) return it(v.its)
    if ('calc' in v) return this.expr(v.calc, { row: it, it })
    if (v.named === 'me') return `coalesce((SELECT id FROM ${this.users()} WHERE id = (SELECT who FROM given_me)), 0)`
    return String(this.spec.ones.find((o) => o.name === v.named)!.id)
  }
  /** SQLite's NULL is nothing, but comparing with it gives NULL again, so a comparison that could says 0 instead. */
  expr(e: Expr, names: Record<string, (field: string) => string>): string {
    const say = (x: Expr) => this.expr(x, names)
    const maybe = (x: Expr): boolean => 'find' in x || ('var' in x && x.var === 'me') || ('get' in x && maybe(x.of)) || ('op' in x && ['plus', 'minus', 'times'].includes(x.op) && x.of.some(maybe))
    if ('lit' in e) return lit(e.lit)
    if ('get' in e) {
      if ('var' in e.of) return e.of.var === 'me' ? `(SELECT given_my.${q(e.get)} FROM ${this.users()} AS given_my WHERE given_my.id = (SELECT who FROM given_me))` : names[e.of.var]!(e.get)
      if ('find' in e.of) { const as = `given_of_${this.deep++}`; const id = say(e.of.id); this.deep--; return `(SELECT ${as}.${q(e.get)} FROM ${this.set(e.of.find)} AS ${as} WHERE ${as}.id = ${id})` }
    }
    if ('some' in e || 'count' in e) {
      const as = `given_${e.as}`
      const all = 'op' in e.where && e.where.op === 'and' && !e.where.of.length
      const from = `FROM ${this.set('some' in e ? e.some : e.count)} AS ${as}${all ? '' : ` WHERE ${this.expr(e.where, { ...names, [e.as]: (f) => `${as}.${q(f)}` })}`}`
      return 'some' in e ? `EXISTS (SELECT 1 ${from})` : `(SELECT count(*) ${from})`
    }
    if (!('op' in e)) throw new Error('a whole thing has no value of its own')
    if (e.op === 'and') return e.of.map(say).join(' AND ')
    if (e.op === 'not') return `NOT ${say(e.of[0])}`
    // % would first drop the part after the point
    if (e.op === 'divides') { const a = say(e.of[0]); const test = `(${a}) = ${e.by} * CAST((${a}) / ${e.by} AS INTEGER)`; return maybe(e.of[0]) ? `coalesce(${test}, 0)` : test }
    const [a, b] = e.of
    if (e.op === 'plus' || e.op === 'minus' || e.op === 'times') return `(${say(a)} ${{ plus: '+', minus: '-', times: '*' }[e.op]} ${say(b)})`
    const test = `${say(a)} ${OPS[e.op]} ${say(b)}`
    return maybe(a) || maybe(b) ? `coalesce(${test}, 0)` : test
  }
  private deep = 1
  private users(): string { return q(this.table(this.spec.things.get(this.spec.me!.thing)!)) }
  pred(p: Pred, row: (field: string) => string, it: (field: string) => string): string {
    if (p.op === 'me') return `EXISTS (SELECT 1 FROM ${this.users()} AS given_my WHERE given_my.id = (SELECT who FROM given_me)${p.is ? ` AND ${this.pred(p.is, (f) => `given_my.${q(f)}`, it)}` : ''})`
    if (p.op === 'is') return this.expr(p.test, { row, it })
    if (p.op === 'any') return `(${p.of.map((x) => this.pred(x, row, it)).join(' OR ')})`
    if (p.op === 'none') return `NOT EXISTS (SELECT 1 FROM ${this.set(p.set)})`
    if (p.op === 'in' || p.op === 'notin') return `${row(p.field)} ${p.op === 'in' ? 'IN' : 'NOT IN'} (SELECT ${q(p.by ?? 'id')} FROM ${this.set(p.set)})`
    const test = `${row(p.field)} ${OPS[p.op]} ${'calc' in p.value ? this.expr(p.value.calc, { it, row }) : this.value(p.value, it)}`
    if ('calc' in p.value) return `coalesce(${test}, 0)`
    return isMe(p.value) ? `(${test} AND ${this.value(p.value, it)} <> 0)` : test
  }
  where(s: Some, it?: (field: string) => string): string {
    // Looking through another table as well, each field says whose it is.
    const row = canonical(s.where).match(/"(test|calc)":/) ? (f: string) => `${this.set(s.from)}.${q(f)}` : q
    return s.where.length ? ` WHERE ${s.where.map((p) => this.pred(p, row, it ?? row)).join(' AND ')}` : ''
  }
  some(s: Some, columns = '*', it?: (field: string) => string): string { return `SELECT ${columns} FROM ${this.set(s.from)}${this.where(s, it)}` }

  effect(e: Effect, it: (field: string) => string): string {
    if (e.do === 'add') {
      const t = this.spec.things.get(e.thing)!
      const withs = Object.entries(e.with)
      if (e.each) { // every row is worked out first, and then put in one at a time, so that each gets its own id
        const from = this.set(e.each)
        const row = (f: string) => `${from}.${q(f)}`
        return `INSERT INTO ${q(`given_add_${this.table(t)}`)} (${withs.map(([f]) => q(f)).join(', ') || 'id'}) SELECT ${withs.map(([, v]) => ('calc' in v ? this.expr(v.calc, { it, row }) : this.value(v, it))).join(', ') || 'NULL'} FROM ${from} ORDER BY ${row('id')};`
      }
      return `INSERT INTO ${q(this.table(t))} (${['id', ...withs.map(([f]) => f)].map(q).join(', ')}) VALUES (${[`(SELECT id FROM ${q(`given_next_${this.table(t)}`)})`, ...withs.map(([f, v]) => ('calc' in v ? `coalesce(${this.value(v, it)}, ${lit(blankOf(t.fields.find((x) => x.name === f)!))})` : this.value(v, it)))].join(', ')});`
    }
    const t = q(this.table(thingOf(this.spec, e.which.from)))
    const where = this.spec.views.has(e.which.from) ? ` WHERE id IN (${this.some(e.which, 'id', it)})` : this.where(e.which, it)
    if (e.do === 'remove') return `DELETE FROM ${t}${where};`
    if ('calc' in e.value) { // worked out for every row before any of them changes
      const from = this.set(e.which.from)
      const v = this.expr(e.value.calc, { it, row: (f) => `${from}.${q(f)}` })
      return `UPDATE ${t} SET ${q(e.field)} = ${e.how ? `${t}.${q(e.field)} ${e.how === 'up' ? '+' : '-'} ` : ''}given_new.value FROM (${this.some(e.which, `${from}.id, ${v} AS value`, it)}) AS given_new WHERE given_new.id = ${t}.id AND given_new.value IS NOT NULL;`
    }
    const v = this.value(e.value, it)
    const next = e.how ? `${q(e.field)} ${e.how === 'up' ? '+' : '-'} ${v}` : v
    return `UPDATE ${t} SET ${q(e.field)} = ${next}${where};`
  }

  offenders(l: Limit): string {
    if (l.kind === 'never') return this.some(l.which, 'id')
    if (!l.per) return `SELECT id FROM (${this.some(l.of)}) WHERE (SELECT count(*) FROM (${this.some(l.of)})) > ${l.max}`
    return `SELECT id FROM (${this.some(l.of)}) AS x WHERE (SELECT count(*) FROM (${this.some(l.of)}) AS y WHERE y.${q(l.per)} = x.${q(l.per)}) > ${l.max}`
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

/** A list kept the same as what `now` selects. `due`: whoever joins or leaves is written down, to be acted on after. */
type Watch = { list: string; now: string; tables: Thing[]; copies: string[]; alone: boolean; due: boolean }

/** What happens after a row of this table changes: every list is brought up to date, and only then does anything act. */
function after(w: SqlWriter, t: Thing, watches: Watch[]): string {
  const mine = watches.filter((x) => x.tables.includes(t))
  const table = w.table(t)
  return ['INSERT', 'UPDATE', 'DELETE'].map((on) => {
    const sync = mine.map(({ list, now, copies, alone }) => {
      const cols = ['id', ...copies].map(q).join(', ')
      const id = alone && copies.length ? `id = ${on === 'DELETE' ? 'OLD' : 'NEW'}.id AND ` : ''
      return `  DELETE FROM ${q(list)} WHERE ${id}id NOT IN (SELECT id FROM (${now}));\n` +
        `  INSERT INTO ${q(list)} (${cols}) SELECT ${cols} FROM (${now}) WHERE ${id}id NOT IN (SELECT id FROM ${q(list)});\n` +
        (copies.length ? `  UPDATE ${q(list)} SET ${copies.map((c) => `${q(c)} = x.${q(c)}`).join(', ')} FROM (${now}) AS x WHERE ${id ? id.replace('id', `${q(list)}.id`) : ''}x.id = ${q(list)}.id;\n` : '')
    }).join('')
    const act = mine.filter((x) => x.due).map((x) => `  DELETE FROM ${q(`${x.list}_due`)};\n`).join('')
    return `CREATE TRIGGER ${q(`given_after_${table}_${on.toLowerCase()}`)} AFTER ${on} ON ${q(table)} BEGIN\n${sync}${act}END;\n`
  }).join('')
}

/** What the triggers share. SQLite leaves off two settings they need, and a trigger may not read settings, so it tries them out. */
const OWN = `-- A table that is always empty, so that anything pointing into it cannot be kept.
CREATE TABLE given_never (id INTEGER PRIMARY KEY);

-- These sentences are applied by triggers, which need two settings that SQLite leaves off. Each change
-- first tries both out: counting to 3 only works with one, and tidying up after an owner with the other.
CREATE TABLE given_count (n INTEGER PRIMARY KEY);
CREATE TRIGGER given_counts AFTER INSERT ON given_count WHEN NEW.n < 3 BEGIN INSERT INTO given_count VALUES (NEW.n + 1); END;
CREATE TABLE given_owner (id INTEGER PRIMARY KEY);
CREATE TABLE given_owned (id INTEGER PRIMARY KEY REFERENCES given_owner (id) ON DELETE CASCADE);
CREATE TABLE given_ready (id INTEGER PRIMARY KEY);
CREATE TRIGGER given_ready_tries AFTER INSERT ON given_ready BEGIN
  INSERT INTO given_count VALUES (1);
  INSERT INTO given_owner VALUES (1);
  INSERT INTO given_owned VALUES (1);
  DELETE FROM given_owner;
  SELECT RAISE(ABORT, 'Run "PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;" first. This database applies its own rules, and they need both.')
    WHERE (SELECT count(*) FROM given_count) < 3 OR EXISTS (SELECT 1 FROM given_owned);
  DELETE FROM given_count;
  DELETE FROM given_ready;
END;
`

/** Leaving someone signed in would let whoever comes next act as them, so SQLite is made to refuse to keep it. */
const ASKED = 'Say who is asking and make the change in one transaction, and set "who" back to NULL before COMMIT.'
const ME = `
-- Whoever is asking for a change, or NULL for nobody:
--   BEGIN; UPDATE given_me SET who = 4; ...the change...; UPDATE given_me SET who = NULL; COMMIT;
-- It points into the table that is always empty, so a transaction that leaves it set cannot be kept.
CREATE TABLE given_me (one INTEGER PRIMARY KEY CHECK (one = 1), who INTEGER, never INTEGER GENERATED ALWAYS AS (who) STORED REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
INSERT INTO given_me (one) VALUES (1);
CREATE TRIGGER given_me_ready BEFORE UPDATE ON given_me BEGIN INSERT INTO given_ready VALUES (1); END;
`

const doc = (spec: Spec, m: Meaning) => `-- ${sayerOf(spec).say(m)}\n`

function units(spec: Spec): Unit[] {
  const out: Unit[] = []
  const w = new SqlWriter(spec)
  const things = [...spec.things.values()]
  const place = (m: unknown) => [asks(spec, m) ? w.table(spec.things.get(spec.me!.thing)!) : 0, things.filter((t) => canonical(m).includes(`"${t.plural}"`) || canonical(m).includes(`"${t.name}"`)).map((t) => [t.name, w.table(t)])]
  const put = (path: string, from: unknown, text: () => string) => out.push({ path, from, text })
  const reacts = spec.rules.length + spec.guards.length + spec.refuses.length > 0

  const own = OWN + (spec.me ? ME : '')
  put('tables/_given.sql', own, () => own)
  for (const t of things) {
    const table = w.table(t)
    put(`tables/${table}.sql`, [table, t.fields, t.fields.map((f) => (f.type === 'ref' ? w.table(spec.things.get(f.to)!) : 0)), t.single ?? null], () =>
      w.create(t) +
      `-- The id the next one gets. Ids are never used twice.\nCREATE VIEW ${q(`given_next_${table}`)} AS SELECT max(coalesce((SELECT max(id) FROM ${q(table)}), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = ${lit(table)}), 0)) + 1 AS id;\n` +
      (t.single ? `INSERT INTO ${q(table)} (${['id', ...Object.keys(t.single)].map(q).join(', ')}) VALUES (${['1', ...Object.values(t.single).map(lit)].join(', ')});\n` : ''))
  }
  // "Add … for each …" goes through here.
  const many = new Set([...spec.rules, ...spec.everys, ...spec.buttons].flatMap((m) => m.do.flatMap((e) => (e.do === 'add' && e.each ? [e.thing] : []))))
  for (const t of things.filter((x) => many.has(x.name))) {
    const table = w.table(t)
    put(`tables/${table}_add.sql`, [table, t.fields], () =>
      `-- Anything put in here is added to ${table} with an id of its own.\nCREATE VIEW ${q(`given_add_${table}`)} AS SELECT * FROM ${q(table)};\n` +
      `CREATE TRIGGER ${q(`given_adds_${table}`)} INSTEAD OF INSERT ON ${q(`given_add_${table}`)} BEGIN\n  INSERT INTO ${q(table)} (${['id', ...t.fields.map((f) => f.name)].map(q).join(', ')}) VALUES (${[`(SELECT id FROM ${q(`given_next_${table}`)})`, ...t.fields.map((f) => `coalesce(NEW.${q(f.name)}, ${lit(blankOf(f))})`)].join(', ')});\nEND;\n`)
  }
  for (const { n: _n, ...v } of spec.views.values()) put(`sets/${snake(v.name)}.sql`, [v, namesUsed(spec, v), place(v)], () => `${doc(spec, v)}CREATE VIEW ${q(snake(v.name))} AS ${w.some(v.of)};\n`)
  for (const { n: _n, ...v } of spec.numbers.values())
    put(`sets/${snake(v.name)}.sql`, [v, namesUsed(spec, v), place(v)], () => `${doc(spec, v)}CREATE VIEW ${q(snake(v.name))} AS SELECT ${v.sum ? `coalesce(sum(${v.sum.map(q).join(' * ')}), 0)` : 'count(*)'} AS value FROM ${w.set(v.of.from)}${w.where(v.of)};\n`)

  if (reacts)
    for (const t of things) {
      const table = w.table(t)
      put(`rules/_${table}.sql`, [table, !!t.single], () =>
        ['INSERT', 'UPDATE', 'DELETE'].map((on) => `CREATE TRIGGER ${q(`given_ready_${table}_${on.toLowerCase()}`)} BEFORE ${on} ON ${q(table)} BEGIN\n  INSERT INTO given_ready VALUES (1);\nEND;\n`).join('') +
        (t.single ? ['INSERT', 'DELETE'].map((on) => `CREATE TRIGGER ${q(`given_one_${table}_${on.toLowerCase()}`)} BEFORE ${on} ON ${q(table)} BEGIN\n  SELECT RAISE(ABORT, 'There is always exactly one ${t.name}.');\nEND;\n`).join('') : ''))
    }

  const watches = statementFiles([...spec.guards, ...spec.refuses, ...spec.rules]).flatMap(({ m, k }): Watch[] => {
    if (m.kind !== 'rule' && m.kind !== 'refuse') return []
    const of = m.kind === 'rule' ? m.set : m.what.kind === 'never' ? m.what.which : m.what.of
    const list = `given_${slug(m.n as N).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
    return [m.kind === 'rule' ? { list, now: w.some(m.set), tables: [...w.tables(of)], copies: thingOf(spec, of.from).fields.map((f) => f.name), alone: w.alone(of), due: true } : { list, now: w.offenders(m.what), tables: [...w.tables(of)], copies: [], alone: false, due: false }]
  })
  // Guards come first, so that nothing has reacted to a change that is about to be refused.
  for (const { m: { n, ...m }, k } of statementFiles([...spec.guards, ...spec.refuses, ...spec.rules])) {
    const name = `given_${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`
    put(`rules/${slug(n)}${k > 1 ? `-${k}` : ''}.sql`, [name, m, namesUsed(spec, m), place(m), [...spec.views.values()].filter((v) => canonical(m).includes(v.name)), m.kind === 'rule' ? thingOf(spec, m.set.from).fields : m.kind === 'guard' && m.act === 'change' ? spec.things.get(m.thing)!.fields : 0], () => {
      const say = lit(sayerOf(spec).say(m))
      if (m.kind === 'guard') {
        const t = spec.things.get(m.thing)!
        const [on, row] = m.act === 'add' ? ['INSERT', 'NEW'] : m.act === 'remove' ? ['DELETE', 'OLD'] : ['UPDATE', 'OLD']
        const changes = m.act === 'change' ? `(${(m.field ? [m.field] : t.fields.map((f) => f.name)).map((f) => `OLD.${q(f)} IS NOT NEW.${q(f)}`).join(' OR ') || '0'}) AND ` : ''
        return `${doc(spec, m)}CREATE TRIGGER ${q(name)} BEFORE ${on} ON ${q(w.table(t))}\nWHEN ${changes}NOT (${m.when.map((p) => w.pred(p, (f) => `${row}.${q(f)}`, (f) => `${row}.${q(f)}`)).join(' AND ')}) BEGIN\n  SELECT RAISE(ABORT, ${say});\nEND;\n`
      }
      if (m.kind === 'refuse') {
        const l = m.what
        const now = w.offenders(l)
        return `${doc(spec, m)}-- Whatever breaks this is listed here, pointing into a table that is always empty. So a change can pass\n-- through a broken state, but cannot be kept while it is in one.\n` +
          `CREATE TABLE ${q(name)} (id INTEGER PRIMARY KEY, why TEXT NOT NULL DEFAULT ${say}, never INTEGER DEFAULT 1 REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);\n` +
          `INSERT INTO ${q(name)} (id, never) SELECT id, NULL FROM (${now});\n` // what was already wrong is let be
      }
      const t = thingOf(spec, m.set.from)
      const copies = t.fields.map((f) => f.name)
      const now = w.some(m.set)
      const [on, row] = m.on === 'added' ? ['INSERT', 'NEW'] : ['DELETE', 'OLD']
      const it = (f: string) => `OLD.${q(f)}`
      const cols = ['id', ...copies].map(q).join(', ')
      return `${doc(spec, m)}CREATE TABLE ${q(name)} (${['id INTEGER PRIMARY KEY', ...copies.map(q)].join(', ')});\n` +
        `INSERT INTO ${q(name)} SELECT ${cols} FROM (${now});\n` +
        `-- Whoever has been ${m.on}, until it is acted on. Taking them off this list is what does it.\n` +
        `CREATE TABLE ${q(`${name}_due`)} (${['turn INTEGER PRIMARY KEY', 'id INTEGER', ...copies.map(q)].join(', ')});\n` +
        `CREATE TRIGGER ${q(`${name}_notes`)} AFTER ${on} ON ${q(name)} BEGIN\n  INSERT INTO ${q(`${name}_due`)} (${cols}) VALUES (${['id', ...copies].map((c) => `${row}.${q(c)}`).join(', ')});\nEND;\n` +
        `CREATE TRIGGER ${q(`${name}_happens`)} AFTER DELETE ON ${q(`${name}_due`)}${m.if.length ? ` WHEN ${m.if.map((p) => w.pred(p, it, it)).join(' AND ')}` : ''} BEGIN\n${m.do.map((e) => `  ${w.effect(e, it)}\n`).join('')}END;\n`
    })
  }

  for (const t of things.filter((x) => watches.some((y) => y.tables.includes(x)))) {
    const text = `-- After any change to ${w.table(t)}: see who that adds to or takes from anything a sentence is about, then act on it.\n${after(w, t, watches)}`
    put(`rules/after-${w.table(t)}.sql`, text, () => text)
  }

  const why = spec.refuses.length || spec.me ? `-- After a change is refused as it is being kept: which sentence said no.\nCREATE VIEW given_refused AS ${[...statementFiles([...spec.guards, ...spec.refuses]).filter(({ m }) => m.kind === 'refuse').map(({ m, k }) => `SELECT why FROM ${q(`given_${slug(m.n as N).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`)} WHERE never IS NOT NULL`), ...(spec.me ? [`SELECT ${lit(ASKED)} AS why FROM given_me WHERE who IS NOT NULL`] : [])].join(' UNION ')};\n` : ''
  if (why) put('rules/zz_refused.sql', why, () => why)

  const change = (path: string, m: { kind: 'every' | 'button'; do: Effect[]; set?: string } & Meaning, note: string) =>
    put(`changes/${path}.sql`, [m, namesUsed(spec, m), place(m)], () => `${doc(spec, m)}-- ${note}\n${m.do.map((e) => w.effect(e, (f) => `:${f}`)).join('\n')}\n`)
  for (const { n: _n, ...b } of spec.buttons) change(buttonName(spec, { ...b, n: _n }), b, b.set ? `Run as one transaction, with the values of the one in ${w.set(b.set)} it is for.` : 'Run as one transaction.')
  for (const { m: { n, ...e }, k } of statementFiles(spec.everys)) change(`${slug(n)}${k > 1 ? `-${k}` : ''}`, e, 'SQLite has no clock, so something else has to run this on time, as one transaction.')

  for (const { n: _n, ...m } of spec.outsides) {
    const table = w.table(spec.things.get(m.thing)!)
    const fields = [...m.gives.map((f) => f.name), 'answer']
    put(`changes/${answerFile(table)}.sql`, [table, m], () => `${doc(spec, m)}-- SQLite can't ask anyone, so something else has to. What is still waiting for an answer:\n--   SELECT * FROM ${q(table)} WHERE answer = 'waiting'\nUPDATE ${q(table)} SET ${fields.map((f) => `${q(f)} = :${f}`).join(', ')} WHERE id = :id;\n`)
  }

  const all = out.filter((u) => !u.path.startsWith('changes/')).map((u) => u.text()).join('\n')
  put('schema.sql', all, () => `-- Everything at once: sqlite3 app.db < schema.sql\n\nBEGIN;\n\n${all}\nCOMMIT;\n`)
  return out
}

export const sqlite: Target = { name: 'sqlite', version: 6, units, tries: async (...a) => (await import('./sqlite.try')).trySqlite(...a) }
export const answerFile = (table: string) => `answer-${table}`
/** The parts of a schema, in the order they have to be run. */
export const schemaParts = (spec: Spec) => {
  const all = units(spec)
  const of = (folder: string) => all.filter((u) => u.path.startsWith(`${folder}/`)).map((u) => ({ path: u.path, sql: u.text() }))
  return { tables: of('tables'), sets: of('sets'), rules: of('rules') }
}

// SQLite as a target: the database applies the sentences itself, so no program that uses it can skip
// one. A named set is a view. "Whenever" is a pair of triggers: one keeps a list of who is in the set,
// and the other acts when that list gains or loses someone.

import { blankOf, saidOf, slug, snake, thingOf, type Effect, type Lit, type Meaning, type N, type Spec, type Thing } from '../ir'
import { sameId, sayerOf } from '../say'
import { SqlWriter } from './sql'
import type { Target, Unit } from './target'
import { buttonName, statementFiles } from './typescript'

const q = (name: string) => `"${name.replaceAll('"', '""')}"`
const lit = (v: Lit): string => (typeof v === 'boolean' ? String(Number(v)) : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`)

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
  const put = (path: string, text: () => string) => out.push({ path, text })
  const reacts = spec.rules.length + saidOf(spec.guards).length + spec.refuses.length > 0

  const own = OWN + (spec.me ? ME : '')
  put('tables/_given.sql', () => own)
  for (const t of things) {
    const table = w.table(t)
    put(`tables/${table}.sql`, () =>
      w.create(t) +
      `CREATE TRIGGER ${q(`given_id_${table}`)} BEFORE UPDATE OF id ON ${q(table)} WHEN NEW.id IS NOT OLD.id BEGIN\n  SELECT RAISE(ABORT, ${lit(sameId(t.name))});\nEND;\n` +
      `-- The id the next one gets. Ids are never used twice.\nCREATE VIEW ${q(`given_next_${table}`)} AS SELECT max(coalesce((SELECT max(id) FROM ${q(table)}), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = ${lit(table)}), 0)) + 1 AS id;\n` +
      (t.single ? `INSERT INTO ${q(table)} (${['id', ...Object.keys(t.single)].map(q).join(', ')}) VALUES (${['1', ...Object.values(t.single).map(lit)].join(', ')});\n` : ''))
  }
  // "Add … for each …" goes through here.
  const many = new Set([...spec.rules, ...spec.everys, ...spec.buttons].flatMap((m) => m.do.flatMap((e) => (e.do === 'add' && e.each ? [e.thing] : []))))
  for (const t of things.filter((x) => many.has(x.name))) {
    const table = w.table(t)
    put(`tables/${table}_add.sql`, () =>
      `-- Anything put in here is added to ${table} with an id of its own.\nCREATE VIEW ${q(`given_add_${table}`)} AS SELECT * FROM ${q(table)};\n` +
      `CREATE TRIGGER ${q(`given_adds_${table}`)} INSTEAD OF INSERT ON ${q(`given_add_${table}`)} BEGIN\n  INSERT INTO ${q(table)} (${['id', ...t.fields.map((f) => f.name)].map(q).join(', ')}) VALUES (${[`(SELECT id FROM ${q(`given_next_${table}`)})`, ...t.fields.map((f) => `coalesce(NEW.${q(f.name)}, ${lit(blankOf(f))})`)].join(', ')});\nEND;\n`)
  }
  for (const { n: _n, ...v } of spec.views.values()) put(`sets/${snake(v.name)}.sql`, () => `${doc(spec, v)}CREATE VIEW ${q(snake(v.name))} AS ${w.some(v.of)};\n`)
  for (const { n: _n, ...v } of spec.numbers.values())
    put(`sets/${snake(v.name)}.sql`, () => `${doc(spec, v)}CREATE VIEW ${q(snake(v.name))} AS SELECT ${v.sum ? `coalesce(sum(${v.sum.map(q).join(' * ')}), 0)` : 'count(*)'} AS value FROM ${w.set(v.of.from)}${w.where(v.of)};\n`)

  if (reacts)
    for (const t of things) {
      const table = w.table(t)
      put(`rules/_${table}.sql`, () =>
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
    put(`rules/${slug(n)}${k > 1 ? `-${k}` : ''}.sql`, () => {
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
    put(`rules/after-${w.table(t)}.sql`, () => text)
  }

  const why = spec.refuses.length || spec.me ? `-- After a change is refused as it is being kept: which sentence said no.\nCREATE VIEW given_refused AS ${[...statementFiles([...spec.guards, ...spec.refuses]).filter(({ m }) => m.kind === 'refuse').map(({ m, k }) => `SELECT why FROM ${q(`given_${slug(m.n as N).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`)} WHERE never IS NOT NULL`), ...(spec.me ? [`SELECT ${lit(ASKED)} AS why FROM given_me WHERE who IS NOT NULL`] : [])].join(' UNION ')};\n` : ''
  if (why) put('rules/zz_refused.sql', () => why)

  const change = (path: string, m: { kind: 'every' | 'button'; do: Effect[]; set?: string } & Meaning, note: string) =>
    put(`changes/${path}.sql`, () => `${doc(spec, m)}-- ${note}\n${m.do.map((e) => w.effect(e, (f) => `:${snake(f)}`)).join('\n')}\n`)
  for (const b of spec.buttons) {
    const { n: _n, ...m } = b
    change(buttonName(spec, b), m, b.set ? `Run as one transaction, with the values of the one in ${w.set(b.set)} it is for.` : 'Run as one transaction.')
  }
  for (const { m: { n, ...e }, k } of statementFiles(spec.everys)) change(`${slug(n)}${k > 1 ? `-${k}` : ''}`, e, 'SQLite has no clock, so something else has to run this on time, as one transaction.')

  for (const { n: _n, ...m } of spec.outsides) {
    const table = w.table(spec.things.get(m.thing)!)
    const fields = [...m.gives.map((f) => f.name), 'answer']
    put(`changes/${answerFile(table)}.sql`, () => `${doc(spec, m)}-- SQLite can't ask anyone, so something else has to. What is still waiting for an answer:\n--   SELECT * FROM ${q(table)} WHERE answer = 'waiting'\nUPDATE ${q(table)} SET ${fields.map((f) => `${q(f)} = :${snake(f)}`).join(', ')} WHERE id = :id;\n`)
  }

  const all = out.filter((u) => !u.path.startsWith('changes/')).map((u) => u.text()).join('\n')
  put('schema.sql', () => `-- Everything at once: sqlite3 app.db < schema.sql\n\nBEGIN;\n\n${all}\nCOMMIT;\n`)
  return out
}

export const sqlite: Target = { name: 'sqlite', units, tries: async (...a) => (await import('./sqlite.try')).trySqlite(...a) }
export const answerFile = (table: string) => `answer-${table}`
/** The parts of a schema, in the order they have to be run. */
export const schemaParts = (spec: Spec) => {
  const all = units(spec)
  const of = (folder: string) => all.filter((u) => u.path.startsWith(`${folder}/`)).map((u) => ({ path: u.path, sql: u.text() }))
  return { tables: of('tables'), sets: of('sets'), rules: of('rules') }
}

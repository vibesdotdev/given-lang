import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { answerFields, blankOf, snake, thingOf, type Lit, type Spec } from '../ir'
import { MysqlWriter, mysqlParts } from './mysql'
import { postgresParts, PostgresWriter } from './postgres'
import { answer, buttonRoutine, every } from './server'
import { Untried, type Target, type Tried } from './target'
import { statementFiles } from './typescript'

const HARNESS = { postgres: 'try.postgres.sql', mysql: 'try.mysql.sql' }
const harness = (kind: keyof typeof HARNESS) => readFileSync(new URL(HARNESS[kind], import.meta.url), 'utf8')

/** `psql` and `mysql` find the database the way they always do, and this makes one of its own there for as long as it needs it. */
const CLIENTS = {
  postgres: { name: 'Postgres', run: (db: string) => ['psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', db], first: 'postgres', how: 'psql -d postgres', q: '"' },
  mysql: { name: 'MySQL', run: (db: string) => ['mysql', '--default-character-set=utf8mb4', '--batch', '--raw', '--skip-column-names', '--max-allowed-packet=64M', ...(db ? [db] : [])], first: '', how: 'mysql', q: '`' },
}
function inOne(kind: keyof typeof CLIENTS, script: string): string[] {
  const c = CLIENTS[kind]
  const run = (db: string, input: string) => {
    const [name, ...args] = c.run(db)
    const r = spawnSync(name!, args, { input, encoding: 'utf8', maxBuffer: 1 << 30, env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } })
    return { ok: r.status === 0, out: r.stdout ?? '', err: (r.error ? `${name} can't be run` : r.stderr).trim().split('\n').slice(0, 4).join('\n') }
  }
  const db = `given_try_${process.pid}_${Math.random().toString(36).slice(2, 8)}`
  const made = run(c.first, `CREATE DATABASE ${c.q}${db}${c.q};`)
  if (!made.ok) throw new Untried(`Trying what was generated needs a ${c.name} where "${c.how}" may make a database. It makes one of its own, and drops it after. ${made.err.replace(/\.?$/, '.')}`)
  try {
    const r = run(db, script)
    if (!r.ok) throw new Error(`${c.name} says: ${r.err}`)
    return r.out.split('\n').filter((x) => x)
  } finally {
    run(c.first, `DROP DATABASE ${c.q}${db}${c.q};`)
  }
}
/** What was written, read back from disk, as all of it is what is on trial. */
const loaded = (dir: string, parts: { path: string }[][]) => parts.flat().map((u) => readFileSync(join(dir, u.path), 'utf8')).join('\n')

const routines = (spec: Spec) => ({
  buttons: spec.buttons.map((b) => buttonRoutine(spec, b)),
  everys: statementFiles(spec.everys).map(({ m, k }) => every(m.n, k)),
})
const blanks = (spec: Spec, set: string): Record<string, Lit> => Object.fromEntries(answerFields(spec.outsides.find((o) => o.thing === thingOf(spec, set).name)!).map((f) => [f.name, blankOf(f)]))

export const tryPostgres: Target['tries'] = async (spec, dir, cases) => {
  const w = new PostgresWriter(spec)
  const p = postgresParts(spec)
  const asked = spec.outsides.map((o) => spec.things.get(o.thing)!)
  const names = {
    tables: Object.fromEntries([...spec.things.values()].map((t) => [t.plural, w.table(t)])),
    sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, snake(s)])),
    numbers: Object.fromEntries([...spec.numbers.keys()].map((s) => [s, snake(s)])),
    answers: Object.fromEntries(asked.map((t) => [t.plural, answer(w.table(t))])),
    blanks: Object.fromEntries(asked.map((t) => [t.plural, blanks(spec, t.plural)])),
    ...routines(spec),
  }
  const json = (x: unknown) => `'${JSON.stringify(x).replaceAll("'", "''")}'`
  let last = ''
  const script = cases.map(({ world, me, change }) => {
    const now = json(world)
    const load = now === last ? '' : `DO $$ BEGIN PERFORM given_try_world((SELECT names FROM given_names), ${now}); END $$;\n`
    last = now
    return `${load}SELECT given_try((SELECT names FROM given_names), ${me}, ${json(change)});\n`
  }).join('')
  const out = inOne('postgres', `${loaded(dir, [p.tables, p.sets, p.rules, p.changes]).replace(/^SELECT (.*);$/gm, 'DO $$$$ BEGIN PERFORM $1; END $$$$;')}\n${harness('postgres')}\nCREATE TABLE given_names AS SELECT ${json(names)}::jsonb AS names;\n${script}`)
  return { results: out.map((x) => JSON.parse(x) as Tried) }
}

export const tryMysql: Target['tries'] = async (spec, dir, cases) => {
  const p = mysqlParts(spec)
  const w = new MysqlWriter(spec, true)
  const { buttons, everys } = routines(spec)
  const things = [...spec.things.values()]
  const text = (x: string) => w.lit(x)
  const json = (x: unknown) => text(JSON.stringify(x))
  const lit = (v: Lit) => (typeof v === 'number' ? String(v) : w.lit(v))
  const names = {
    start: loaded(dir, [p.tables]).includes('PROCEDURE given_start(') ? `CALL given_start(${spec.me ? '?' : ''})` : '',
    learns: loaded(dir, [p.rules]).includes('PROCEDURE `given_learn`('),
    empty: things.map((t) => `DELETE FROM ${w.q(w.table(t))}`),
    fill: things.map((t) => {
      const of = [{ name: 'id', type: 'ref' as const, to: '' }, ...t.fields]
      const path = (f: string) => text(`$."${f}"`)
      return `INSERT INTO ${w.q(w.table(t))} (${of.map((f) => w.q(f.name)).join(', ')}) SELECT * FROM JSON_TABLE(@given_world, ${text(`$."${t.plural}"[*]`)} COLUMNS (${of.map((f) => `${w.q(f.name)} ${w.text(f)} PATH ${path(f.name)}`).join(', ')})) AS x`
    }),
    see: [
      ...things.map((t) => `SELECT JSON_SET(@given_out, ${text(`$.world."${t.plural}"`)}, CAST(CONCAT('[', coalesce(GROUP_CONCAT(JSON_OBJECT('id', id${t.fields.map((f) => `, ${text(f.name)}, ${f.type === 'flag' ? `CAST(IF(${w.q(f.name)}, 'true', 'false') AS JSON)` : w.q(f.name)}`).join('')}) ORDER BY id SEPARATOR ','), ''), ']') AS JSON)) INTO @given_out FROM ${w.q(w.table(t))}`),
      ...[...spec.views.keys()].map((s) => `SELECT JSON_SET(@given_out, ${text(`$.sets."${s}"`)}, CAST(CONCAT('[', coalesce(GROUP_CONCAT(id ORDER BY id SEPARATOR ','), ''), ']') AS JSON)) INTO @given_out FROM ${w.set(s)}`),
      ...[...spec.numbers.keys()].map((s) => `SELECT JSON_SET(@given_out, ${text(`$.numbers."${s}"`)}, value) INTO @given_out FROM ${w.set(s)}`),
    ],
  }
  const table = (set: string) => w.q(w.table(thingOf(spec, set)))
  const run = (a: (typeof cases)[number]['change']): string => {
    if (a.do === 'add') return `INSERT INTO ${table(a.set)} (${Object.keys(a.row).map((f) => w.q(f)).join(', ')}) VALUES (${Object.values(a.row).map(lit).join(', ')})`
    if (a.do === 'remove') return `DELETE FROM ${table(a.set)} WHERE id = ${a.id}`
    if (a.do === 'set') return `UPDATE ${table(a.set)} SET ${Object.entries(a.with).map(([f, v]) => `${w.q(f)} = ${lit(v)}`).join(', ')} WHERE id = ${a.id}`
    if (a.do === 'tick') return `CALL ${w.q(everys[a.every]!)}()`
    if (a.do === 'press') return `CALL ${w.q(buttons[a.button]!)}(${a.id ?? ''})`
    const t = thingOf(spec, a.set)
    const o = spec.outsides.find((x) => x.thing === t.name)!
    const all = { ...blanks(spec, a.set), ...a.with }
    return `CALL ${w.q(answer(w.table(t)))}(${[a.id, ...[...o.gives.map((f) => f.name), 'answer'].map((f) => lit(all[f]!))].join(', ')})`
  }
  // The rules stand aside while a situation is put there, and new things get the lowest id that is free.
  const aside = loaded(dir, [p.tables, p.sets, p.rules, p.changes]).replaceAll('FOR EACH ROW\nBEGIN\n', 'FOR EACH ROW\ngiven: BEGIN\n  IF @given_trying THEN LEAVE given; END IF;\n').replaceAll('  IF @given_undoes THEN LEAVE given;', '  IF @given_undoes OR @given_trying THEN LEAVE given;')
  const ids = things.map((t) => `CREATE TRIGGER ${w.q(`given_try_${w.table(t)}`)} BEFORE INSERT ON ${w.q(w.table(t))} FOR EACH ROW given: BEGIN\n  IF @given_trying THEN LEAVE given; END IF;\n  IF @given_adding = ${text(t.plural)} THEN SET @given_adding = ''; LEAVE given; END IF;\n  SET NEW.id = (SELECT min(n) FROM (SELECT 1 AS n UNION SELECT id + 1 FROM ${w.q(w.table(t))}) AS x WHERE n NOT IN (SELECT id FROM ${w.q(w.table(t))}));\nEND //\n`).join('')
  const out = inOne('mysql', `${aside}\nDELIMITER //\n${ids}DELIMITER ;\n${harness('mysql')}\nSET autocommit = 0;\nSET @names = ${json(names)};\n${cases.map((c) => `CALL given_try(@names, ${json(c.world)}, ${c.me}, ${json(c.change)}, ${text(run(c.change))});\n`).join('')}`)
  return { results: out.map((x) => JSON.parse(x) as Tried) }
}

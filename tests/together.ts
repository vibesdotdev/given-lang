// Many clients at once change the same few things in a real database, each doing whatever comes to mind. Afterwards everything that
// was kept is done again, one change after another in the order it was kept, by the interpreter that says what sentences
// mean. If that ends the same way, nothing that happened side by side made a difference, and so no promise was broken by it.
import { spawn, spawnSync } from 'bun'
import type { Field, Lit, Spec, Thing } from '../src/ir'
import { mysql, MysqlWriter } from '../src/targets/mysql'
import { postgres, PostgresWriter } from '../src/targets/postgres'
import { Machine, type Action, type Row, type World } from '../src/world'

export type Kind = 'postgres' | 'mysql'
export const client = (kind: Kind, db: string) => (kind === 'postgres' ? ['psql', '-XqAt', '-d', db || 'postgres'] : ['mysql', '--batch', '--raw', '--skip-column-names', '--force', '--unbuffered', '--default-character-set=utf8mb4', ...(db ? [db] : [])])
let made = 0
/** A database of its own with these sentences in it, and gone after. */
export async function within<T>(kind: Kind, spec: Spec, work: (db: string, ask: (sql: string) => string) => Promise<T>, change = (schema: string) => schema): Promise<T> {
  const db = `given_together_${process.pid}_${++made}`
  const run = (on: string, sql: string) => { const r = spawnSync(client(kind, on), { stdin: Buffer.from(sql) }); const err = r.stderr.toString(); if (/ERROR/.test(err)) throw new Error(err.slice(0, 600)); return r.stdout.toString().trim() }
  run('', `CREATE DATABASE ${db};`)
  try {
    run(db, change((kind === 'postgres' ? postgres : mysql).units(spec).at(-1)!.text()))
    return await work(db, (sql) => run(db, sql))
  } finally { run('', `DROP DATABASE ${db};`) }
}

const LEVELS = ['READ COMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']
/** Numbers that look random and are the same every time. */
export const dice = (seed: number) => { let x = seed * 2654435761 + 1; return (n: number) => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (x >>> 8) % n } }

/** `few`: how many of each thing they fight over. `more`: up to so many changes in one transaction, some of several rows in one statement. `forgets`: now and then a COMMIT, or something that does the same, instead of given_finish. */
export type Fight = { clients: number; each: number; few: number; seed: number; levels?: string[]; slow?: boolean; more?: number; forgets?: boolean; change?: (schema: string) => string }
type Left = { left: string; id: number; was: Row | null; now: Row | null; seen: Row | null }
export type Fought = { kept: number; refused: number; again: number; stuck: number; odd: string[]; wrong?: string; left?: { done: number; undone: number } }

export async function fight(kind: Kind, spec: Spec, how: Fight): Promise<Fought> {
  const w = kind === 'postgres' ? new PostgresWriter(spec) : new MysqlWriter(spec, true)
  const things = [...spec.things.values()].filter((t) => !t.single)
  const lit = (v: Lit) => (typeof v === 'number' ? String(v) : w.lit(v))
  const table = (t: Thing) => w.q(w.table(t))
  const outside = (t: Thing) => spec.outsides.find((o) => o.thing === t.name)
  const some = (f: Field, roll: (n: number) => number): Lit =>
    f.type === 'flag' ? roll(2) === 1 : f.type === 'number' ? roll(4) : f.type === 'ref' ? 1 + roll(how.few) : f.type === 'choice' ? f.options[roll(f.options.length)]! : f.type === 'date' ? `2026-01-0${1 + roll(4)}` : ['', 'x', 'y'][roll(3)]!
  const action = (roll: (n: number) => number): Action => {
    const t = things[roll(things.length)]!
    const id = 1 + roll(how.few * (t.fields.some((f) => f.type === 'ref') ? 3 : 1))
    const o = outside(t)
    const own = t.fields.filter((f) => !o || (f.name !== 'answer' && !o.gives.some((g) => g.name === f.name)))
    const does = roll(own.length ? 5 : 3)
    if (does < 2) return { do: 'add', set: t.plural, row: { id, ...Object.fromEntries(t.fields.map((f) => [f.name, own.includes(f) ? some(f, roll) : f.type === 'choice' ? f.options[0]! : f.type === 'number' ? 0 : f.type === 'flag' ? false : ''])) } }
    if (does === 2) return { do: 'remove', set: t.plural, id }
    const f = t.fields[roll(t.fields.length)]!
    return { do: 'change', set: t.plural, id, with: { [f.name]: some(f, roll) } }
  }
  const sql = (a: Action, many: number[] = []): string => {
    const t = things.find((x) => x.plural === (a as { set: string }).set)!
    if (a.do === 'add') return `INSERT INTO ${table(t)} (${Object.keys(a.row).map((f) => w.q(f)).join(', ')}) VALUES (${Object.values(a.row).map(lit).join(', ')})`
    if (a.do === 'remove') return `DELETE FROM ${table(t)} WHERE id ${many.length ? `IN (${[a.id, ...many].join(', ')})` : `= ${a.id}`}`
    if (a.do === 'change') return `UPDATE ${table(t)} SET ${Object.entries(a.with).map(([f, v]) => `${w.q(f)} = ${lit(v)}`).join(', ')} WHERE id ${many.length ? `IN (${[a.id, ...many].join(', ')})` : `= ${a.id}`}`
    throw new Error(a.do)
  }
  return within(kind, spec, async (db, ask) => {
    const pg = kind === 'postgres'
    // What the sentences add by themselves gets numbers out of the way of the ones fought over.
    for (const t of things) ask(pg ? `ALTER TABLE ${table(t)} ALTER id RESTART WITH 1000;` : `ALTER TABLE ${table(t)} AUTO_INCREMENT = 1000;`)
    ask(pg ? 'CREATE TABLE done (n integer PRIMARY KEY, what jsonb, me integer, hit jsonb);' : 'CREATE TABLE done (at BIGINT PRIMARY KEY AUTO_INCREMENT, n INTEGER, what JSON, me INTEGER, hit INTEGER);\nCREATE TABLE beside (n INTEGER);\nDELIMITER //\nCREATE PROCEDURE forget(how INTEGER)\nBEGIN\n  DECLARE noted INTEGER;\n  SELECT count(*) INTO noted FROM given_changed WHERE whose = CONNECTION_ID();\n  IF noted = 0 THEN CALL given_finish(); ELSEIF how THEN COMMIT; ELSE TRUNCATE beside; END IF;\nEND //\nDELIMITER ;')
    const said = await Promise.all(Array.from({ length: how.clients }, async (_, c) => {
      const roll = dice(how.seed * 1000 + c)
      const script = Array.from({ length: how.each }, (_, i) => {
        const all = Array.from({ length: how.more ? 1 + roll(how.more) : 1 }, () => action(roll))
        const me = spec.me ? roll(how.few + 1) : 0
        const n = (k: number) => (c * 1000 + i) * 10 + k
        if (pg) {
          const level = (how.levels ?? LEVELS)[roll((how.levels ?? LEVELS).length)]!
          const look = roll(3) ? '' : `SELECT count(*) FROM ${table(things[0]!)} \\g /dev/null\n`
          return `BEGIN ISOLATION LEVEL ${level};\n${look}${spec.me ? `SET LOCAL given.me = ${me};\n` : ''}${all.map((a, k) => `WITH x AS (${sql(a, how.more && a.do !== 'add' && !roll(3) ? [1 + roll(how.few), 1 + roll(how.few)] : [])} RETURNING id) INSERT INTO done SELECT ${n(k)}, ${w.lit(JSON.stringify(a))}, ${me}, coalesce(json_agg(id), '[]') FROM x;\n`).join('')}${how.slow && !roll(4) ? 'SELECT pg_sleep(0.002) \\g /dev/null\n' : ''}COMMIT;\n`
        }
        return `CALL given_start(${spec.me ? me || 'NULL' : ''});\n${all.map((a, k) => `${k ? 'CALL given_next();\n' : ''}SET @n = ${n(k)}, @what = ${w.lit(JSON.stringify(a))}, @me = ${me}, @hit = 0;\n${sql(a)};\nSET @hit = ROW_COUNT();\n`).join('')}${how.forgets && !roll(4) ? `CALL forget(${roll(2)})` : 'CALL given_finish()'};\nROLLBACK;\n`
      }).join('')
      const p = spawn(client(kind, db), { stdin: Buffer.from(`${pg ? "SET deadlock_timeout = '20ms';\n" : ''}${script}`), stdout: 'ignore', stderr: 'pipe' })
      return new Response(p.stderr).text()
    }))
    const errors = said.join('\n').split('\n').filter((x) => /ERROR/.test(x)).map((x) => x.replace(/.*ERROR[^:]*:\s*/, ''))
    const count = (re: RegExp) => errors.filter((x) => re.test(x)).length
    const known = /current transaction is aborted|[Dd]eadlock|could not serialize|try it again|^(Only|Never|Refuse|These sentences|There (is|are) (always|never)|Make this change between|Only one row is changed at a time)|settled when|tuple to be updated was already modified|tuple to be deleted was already modified|foreign key|has to be one there is|duplicate key|Duplicate entry/
    const out: Fought = { kept: 0, refused: count(/^(Only|Never|Refuse|There (is|are) never)/), again: count(/could not serialize|try it again/), stuck: count(/deadlock/i), odd: errors.filter((x) => !known.test(x)).slice(0, 5) }
    if (how.forgets) ask(`CALL given_start(${spec.me ? 'NULL' : ''}); SET @n = 0, @what = '{}', @me = 0, @hit = 0; CALL given_finish();`)
    const done = JSON.parse(ask(pg ? `SELECT coalesce(json_agg(json_build_object('n', n, 'what', what, 'me', me, 'hit', hit) ORDER BY pg_xact_commit_timestamp(xmin), n), '[]') FROM done;` : `SET SESSION group_concat_max_len = 100000000; SELECT CAST(CONCAT('[', coalesce(GROUP_CONCAT(JSON_OBJECT('n', n, 'what', what, 'me', me, 'hit', hit) ORDER BY at SEPARATOR ','), ''), ']') AS CHAR) FROM done;`)) as { n: number; what: Action; me: number; hit: number | number[] }[]
    out.kept = done.length
    // Once more, one at a time.
    const all = [...spec.things.values()]
    const ids = Object.fromEntries(all.map((t) => [t.plural, Array.from({ length: 100000 }, (_, i) => i + 1000)]))
    const m = new Machine(spec, ids, Object.fromEntries(all.map((t) => [t.plural, new Set(t.fields.map((f) => f.name))])), spec, Infinity, !!spec.me)
    const flat = (world: World) => Object.fromEntries(all.map((t) => [t.plural, (world[t.plural] ?? []).map((r) => JSON.stringify(Object.fromEntries([['id', r.id < 1000 ? r.id : 'new'], ...t.fields.map((f) => [f.name, r[f.name]])]))).sort()]))
    if (how.forgets) out.left = { done: done.filter((x) => 'left' in x.what).length, undone: +ask('SELECT count(*) FROM given_undone;') }
    let world = m.empty()
    // What was left is done by whoever finds it, who only knows what the row was and is.
    const again = (l: Left): Action => {
      const t = all.find((y) => w.table(y) === l.left)!
      const row = (r: Row) => Object.fromEntries(t.fields.map((f) => [f.name, f.type === 'flag' ? !!r[f.name] : r[f.name]!])) as Record<string, Lit>
      if (!l.now) return { do: 'remove', set: t.plural, id: l.id }
      if (!l.was) return { do: 'add', set: t.plural, row: { id: l.id, ...row(l.seen!) } }
      const [was, now] = [row(l.was), row(l.now)]
      return { do: 'change', set: t.plural, id: l.id, with: Object.fromEntries(Object.entries(now).filter(([f, v]) => was[f] !== v)) }
    }
    // Every row that a statement changed is a change of its own, in the order that they were changed.
    for (const x of done.flatMap((d) => (Array.isArray(d.hit) ? d.hit.map((id) => ({ ...d, hit: 1, what: d.what.do === 'add' ? d.what : ({ ...d.what, id } as Action) })) : [{ ...d, hit: d.hit }]))) {
      if (spec.me) world = { ...world, me: x.me ? [{ id: x.me }] : [] }
      const a = 'left' in x.what ? again(x.what as unknown as Left) : x.what
      if (x.hit < 1) continue // there was nothing to change
      if (a.do !== 'add' && !world[(a as { set: string }).set]!.some((r) => r.id === (a as { id: number }).id)) return { ...out, wrong: `${JSON.stringify(a)} was kept, but that was not there` }
      if (a.do === 'add' && world[a.set]!.some((r) => r.id === a.row.id)) return { ...out, wrong: `${JSON.stringify(a)} was kept, but that was there already` }
      const r = m.step(world, a)
      if (r.end !== 'ok') return { ...out, wrong: `${JSON.stringify(a)} by ${x.me} was kept, but one at a time it is ${r.end}${r.end === 'refused' ? ` by ${r.by}` : ''}: ${JSON.stringify(world)}` }
      world = r.world
    }
    const rows = (t: Thing): Row[] => {
      const value = (f: Field) => (f.type === 'flag' && !pg ? `CAST(IF(${w.q(f.name)}, 'true', 'false') AS JSON)` : f.type === 'number' && !pg ? `CAST(${w.q(f.name)} AS SIGNED)` : w.q(f.name))
      const pairs = [{ name: 'id', type: 'number' as const }, ...t.fields].map((f) => `${w.lit(f.name)}, ${value(f)}`).join(', ')
      return JSON.parse(ask(pg ? `SELECT coalesce(json_agg(json_build_object(${pairs})), '[]') FROM ${table(t)};` : `SET SESSION group_concat_max_len = 10000000; SELECT CONCAT('[', coalesce(GROUP_CONCAT(JSON_OBJECT(${pairs}) SEPARATOR ','), ''), ']') FROM ${table(t)};`)) as Row[]
    }
    const [is, should] = [flat(Object.fromEntries(all.map((t) => [t.plural, rows(t)]))), flat(world)]
    for (const t of all) if (JSON.stringify(is[t.plural]) !== JSON.stringify(should[t.plural])) return { ...out, wrong: `${t.plural} are ${is[t.plural]!.join(' ')}\nbut one at a time they would be ${should[t.plural]!.join(' ')}` }
    const notes = !pg || ask("SELECT to_regclass('given_changed') IS NOT NULL;") === 't'
    const left = notes ? ask('SELECT (SELECT count(*) FROM given_changed) + (SELECT count(*) FROM given_due);') : '0'
    if (left !== '0') return { ...out, wrong: `${left} notes were left behind` }
    return out
    // MySQL doesn't say when things were kept. This does, while everything that was waited for is still held.
  }, (all, schema = how.change?.(all) ?? all) => (kind === 'mysql' ? schema.replace(/  UPDATE given_turn [^;]*SET changed = FALSE, within = FALSE/, '  INSERT INTO done (n, what, me, hit) VALUES (@n, @what, @me, @hit);\n$&').replace('  SAVEPOINT given_redo;', "$&\n  SELECT -n, JSON_OBJECT('left', kind, 'id', id, 'was', was, 'now', now, 'seen', seen), coalesce(who, 0), 1 INTO @n, @what, @me, @hit FROM given_undone WHERE n = at_n;") : schema))
}

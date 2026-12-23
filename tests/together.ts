// Many clients at once change the same few things in a real database, each doing whatever comes to mind. Afterwards everything that
// was kept is done again, one change after another in the order it was kept, by `given` itself, which says what sentences mean. If that ends the same way, nothing that happened side by side made a difference, and so no promise was broken by it.
import { spawn, spawnSync } from 'bun'
import { attempt, units, type Field, type Lit, type Row, type Spec, type Thing, type World } from './given'

export type Kind = 'postgres' | 'mysql'
export const client = (kind: Kind, db: string) => (kind === 'postgres' ? ['psql', '-XqAt', '-d', db || 'postgres'] : ['mysql', '--batch', '--raw', '--skip-column-names', '--force', '--unbuffered', '--default-character-set=utf8mb4', ...(db ? [db] : [])])
/** Names and values as this database has them. */
export const writer = (kind: Kind) => {
  const pg = kind === 'postgres'
  return {
    q: (name: string) => (pg ? `"${name}"` : `\`${name}\``),
    lit: (v: Lit) => (typeof v === 'boolean' ? String(v).toUpperCase() : typeof v === 'number' ? String(v) : `'${(pg ? v : v.replaceAll('\\', '\\\\')).replaceAll("'", "''")}'`),
    table: (t: Thing) => t.from?.split('.').at(-1) ?? t.set.replace(/[ -]+/g, '_'),
  }
}
let made = 0
/** A database of its own with these sentences in it, and gone after. */
export async function within<T>(kind: Kind, spec: Spec, work: (db: string, ask: (sql: string) => string) => Promise<T>, change = (schema: string) => schema): Promise<T> {
  const db = `given_together_${process.pid}_${++made}`
  const run = (on: string, sql: string) => { const r = spawnSync(client(kind, on), { stdin: Buffer.from(sql) }); const err = r.stderr.toString(); if (/ERROR/.test(err)) throw new Error(err.slice(0, 600)); return r.stdout.toString().trim() }
  run('', `CREATE DATABASE ${db};`)
  try {
    run(db, change(units(spec, kind).find((u) => u.path === 'schema.sql')!.text))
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

type Act = { do: 'add'; set: string; row: Row } | { do: 'remove'; set: string; id: number } | { do: 'set'; set: string; id: number; with: Record<string, Lit> }
export async function fight(kind: Kind, spec: Spec, how: Fight): Promise<Fought> {
  const { program } = spec
  const w = writer(kind)
  const things = program.things.filter((t) => !t.start)
  const asks = !!program.me
  const table = (t: Thing) => w.q(w.table(t))
  const some = (f: Field, roll: (n: number) => number): Lit =>
    f.type === 'flag' ? roll(2) === 1 : f.type === 'number' ? roll(4) : f.type === 'ref' ? 1 + roll(how.few) : f.type === 'choice' ? f.options![roll(f.options!.length)]! : f.type === 'date' ? `2026-01-0${1 + roll(4)}` : ['', 'x', 'y'][roll(3)]!
  const action = (roll: (n: number) => number): Act => {
    const t = things[roll(things.length)]!
    const id = 1 + roll(how.few * (t.fields.some((f) => f.type === 'ref') ? 3 : 1))
    const o = program.outsides.find((x: { set: string }) => x.set === t.set)
    const own = t.fields.filter((f) => !o || (f.name !== 'answer' && !o.gives?.includes(f.name)))
    const does = roll(own.length ? 5 : 3)
    if (does < 2) return { do: 'add', set: t.set, row: { id, ...Object.fromEntries(t.fields.map((f) => [f.name, own.includes(f) ? some(f, roll) : f.blank])) } }
    if (does === 2) return { do: 'remove', set: t.set, id }
    const f = t.fields[roll(t.fields.length)]!
    return { do: 'set', set: t.set, id, with: { [f.name]: some(f, roll) } }
  }
  const sql = (a: Act, many: number[] = []): string => {
    const t = things.find((x) => x.set === a.set)!
    if (a.do === 'add') return `INSERT INTO ${table(t)} (${Object.keys(a.row).map((f) => w.q(f)).join(', ')}) VALUES (${Object.values(a.row).map(w.lit).join(', ')})`
    if (a.do === 'remove') return `DELETE FROM ${table(t)} WHERE id ${many.length ? `IN (${[a.id, ...many].join(', ')})` : `= ${a.id}`}`
    return `UPDATE ${table(t)} SET ${Object.entries(a.with).map(([f, v]) => `${w.q(f)} = ${w.lit(v)}`).join(', ')} WHERE id ${many.length ? `IN (${[a.id, ...many].join(', ')})` : `= ${a.id}`}`
  }
  return within(kind, spec, async (db, ask) => {
    const pg = kind === 'postgres'
    // What the sentences add by themselves gets numbers out of the way of the ones fought over.
    for (const t of things) ask(pg ? `ALTER TABLE ${table(t)} ALTER id RESTART WITH 1000;` : `ALTER TABLE ${table(t)} AUTO_INCREMENT = 1000;`)
    // The order they were kept in is drawn as each is kept, while it still holds all it waited for. Times wouldn't do: a clock can be set back.
    ask(pg ? 'CREATE TABLE done (n integer PRIMARY KEY, what jsonb, me integer, hit jsonb, at bigint);\nCREATE SEQUENCE kept;\nCREATE FUNCTION is_kept() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE done SET at = nextval(\'kept\') WHERE n = NEW.n; RETURN NULL; END $$;\nCREATE CONSTRAINT TRIGGER is_kept AFTER INSERT ON done DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION is_kept();' : 'CREATE TABLE done (at BIGINT PRIMARY KEY AUTO_INCREMENT, n INTEGER, what JSON, me INTEGER, hit INTEGER);\nCREATE TABLE beside (n INTEGER);\nDELIMITER //\nCREATE PROCEDURE forget(how INTEGER)\nBEGIN\n  DECLARE noted INTEGER;\n  SELECT count(*) INTO noted FROM given_changed WHERE whose = CONNECTION_ID();\n  IF noted = 0 THEN CALL given_finish(); ELSEIF how THEN COMMIT; ELSE TRUNCATE beside; END IF;\nEND //\nDELIMITER ;')
    const said = await Promise.all(Array.from({ length: how.clients }, async (_, c) => {
      const roll = dice(how.seed * 1000 + c)
      const script = Array.from({ length: how.each }, (_, i) => {
        const all = Array.from({ length: how.more ? 1 + roll(how.more) : 1 }, () => action(roll))
        const me = asks ? roll(how.few + 1) : 0
        const n = (k: number) => (c * 1000 + i) * 10 + k
        if (pg) {
          const level = (how.levels ?? LEVELS)[roll((how.levels ?? LEVELS).length)]!
          const look = roll(3) ? '' : `SELECT count(*) FROM ${table(things[0]!)} \\g /dev/null\n`
          return `BEGIN ISOLATION LEVEL ${level};\n${look}${asks ? `SET LOCAL given.me = ${me};\n` : ''}${all.map((a, k) => `WITH x AS (${sql(a, how.more && a.do !== 'add' && !roll(3) ? [1 + roll(how.few), 1 + roll(how.few)] : [])} RETURNING id) INSERT INTO done (n, what, me, hit) SELECT ${n(k)}, ${w.lit(JSON.stringify(a))}, ${me}, coalesce(json_agg(id), '[]') FROM x;\n`).join('')}${how.slow && !roll(4) ? 'SELECT pg_sleep(0.002) \\g /dev/null\n' : ''}COMMIT;\n`
        }
        return `CALL given_start(${asks ? me || 'NULL' : ''});\n${all.map((a, k) => `${k ? 'CALL given_next();\n' : ''}SET @n = ${n(k)}, @what = ${w.lit(JSON.stringify(a))}, @me = ${me}, @hit = 0;\n${sql(a)};\nSET @hit = ROW_COUNT();\n`).join('')}${how.forgets && !roll(4) ? `CALL forget(${roll(2)})` : 'CALL given_finish()'};\nROLLBACK;\n`
      }).join('')
      const p = spawn(client(kind, db), { stdin: Buffer.from(`${pg ? "SET deadlock_timeout = '20ms';\n" : ''}${script}`), stdout: 'ignore', stderr: 'pipe' })
      return new Response(p.stderr).text()
    }))
    const errors = said.join('\n').split('\n').filter((x) => /ERROR/.test(x)).map((x) => x.replace(/.*ERROR[^:]*:\s*/, ''))
    const count = (re: RegExp) => errors.filter((x) => re.test(x)).length
    // What the program tells whoever is refused, as far as MySQL always lets it be read.
    const told = [...program.guards, ...program.refuses, ...program.promises.filter((x: { implied?: boolean }) => x.implied)].map((x: { tells: string }) => x.tells.slice(0, 120))
    const no = (x: string) => told.some((y) => x.startsWith(y))
    const known = /current transaction is aborted|[Dd]eadlock|could not serialize|try it again|^(These sentences|There is always|Make this change between|Only one row is changed at a time)|settled when|tuple to be updated was already modified|tuple to be deleted was already modified|foreign key|duplicate key|Duplicate entry/
    const out: Fought = { kept: 0, refused: errors.filter(no).length, again: count(/could not serialize|try it again/), stuck: count(/deadlock/i), odd: errors.filter((x) => !known.test(x) && !no(x)).slice(0, 5) }
    if (how.forgets) ask(`CALL given_start(${asks ? 'NULL' : ''}); SET @n = 0, @what = '{}', @me = 0, @hit = 0; CALL given_finish();`)
    const done = JSON.parse(ask(pg ? `SELECT coalesce(json_agg(json_build_object('n', n, 'what', what, 'me', me, 'hit', hit) ORDER BY at), '[]') FROM done;` : `SET SESSION group_concat_max_len = 100000000; SELECT CAST(CONCAT('[', coalesce(GROUP_CONCAT(JSON_OBJECT('n', n, 'what', what, 'me', me, 'hit', hit) ORDER BY at SEPARATOR ','), ''), ']') AS CHAR) FROM done;`)) as { n: number; what: Act | Left; me: number; hit: number | number[] }[]
    out.kept = done.length
    // Once more, one at a time. Every row that a statement changed is a change of its own, in the order that they were changed.
    const all = program.things
    const flat = (world: World) => Object.fromEntries(all.map((t) => [t.set, (world[t.set] ?? []).map((r) => JSON.stringify(Object.fromEntries([['id', r.id < 1000 ? r.id : 'new'], ...t.fields.map((f) => [f.name, r[f.name]])]))).sort()]))
    if (how.forgets) out.left = { done: done.filter((x) => 'left' in x.what).length, undone: +ask('SELECT count(*) FROM given_undone;') }
    // What was left is done by whoever finds it, who only knows what the row was and is.
    const again_of = (l: Left): Act => {
      const t = all.find((y) => w.table(y) === l.left)!
      const row = (r: Row) => Object.fromEntries(t.fields.map((f) => [f.name, f.type === 'flag' ? !!r[f.name] : r[f.name]!])) as Record<string, Lit>
      if (!l.now) return { do: 'remove', set: t.set, id: l.id }
      if (!l.was) return { do: 'add', set: t.set, row: { id: l.id, ...row(l.seen!) } }
      const [was, now] = [row(l.was), row(l.now)]
      return { do: 'set', set: t.set, id: l.id, with: Object.fromEntries(Object.entries(now).filter(([f, v]) => was[f] !== v)) }
    }
    const kept = done.map((d) => ({ ...d, what: 'left' in d.what ? again_of(d.what) : d.what }))
      .flatMap((d) => (Array.isArray(d.hit) ? d.hit.map((id) => ({ me: d.me, what: d.what.do === 'add' ? d.what : { ...d.what, id } })) : d.hit < 1 ? [] : [{ me: d.me, what: d.what }])) // where nothing was hit there was nothing to change
    const again = attempt(program, kept.map((x) => ({ me: x.me, change: x.what })), 1000)
    let world: World = Object.fromEntries(all.map((t) => [t.set, []]))
    for (const [i, { me, what: a }] of kept.entries()) {
      const id = a.do === 'add' ? a.row.id : a.id, there = world[a.set]!.some((r) => r.id === id), r = again[i]!
      if (there === (a.do === 'add')) return { ...out, wrong: `${JSON.stringify(a)} was kept, but that was ${there ? 'there already' : 'not there'}` }
      if (r.refused) return { ...out, wrong: `${JSON.stringify(a)} by ${me} was kept, but one at a time it is refused: ${r.refused} ${JSON.stringify(world)}` }
      world = r.world
    }
    const rows = (t: Thing): Row[] => {
      const value = (f: Pick<Field, 'name' | 'type'>) => (f.type === 'flag' && !pg ? `CAST(IF(${w.q(f.name)}, 'true', 'false') AS JSON)` : f.type === 'number' && !pg ? `CAST(${w.q(f.name)} AS SIGNED)` : w.q(f.name))
      const pairs = [{ name: 'id', type: 'number' as const }, ...t.fields].map((f) => `${w.lit(f.name)}, ${value(f)}`).join(', ')
      return JSON.parse(ask(pg ? `SELECT coalesce(json_agg(json_build_object(${pairs})), '[]') FROM ${table(t)};` : `SET SESSION group_concat_max_len = 10000000; SELECT CONCAT('[', coalesce(GROUP_CONCAT(JSON_OBJECT(${pairs}) SEPARATOR ','), ''), ']') FROM ${table(t)};`)) as Row[]
    }
    const [is, should] = [flat(Object.fromEntries(all.map((t) => [t.set, rows(t)]))), flat(world)]
    for (const t of all) if (JSON.stringify(is[t.set]) !== JSON.stringify(should[t.set])) return { ...out, wrong: `${t.set} are ${is[t.set]!.join(' ')}\nbut one at a time they would be ${should[t.set]!.join(' ')}` }
    const notes = !pg || ask("SELECT to_regclass('given_changed') IS NOT NULL;") === 't'
    const left = notes ? ask('SELECT (SELECT count(*) FROM given_changed) + (SELECT count(*) FROM given_due);') : '0'
    if (left !== '0') return { ...out, wrong: `${left} notes were left behind` }
    return out
    // MySQL doesn't say when things were kept. This does, while everything that was waited for is still held.
  }, (all, schema = how.change?.(all) ?? all) => (kind === 'mysql' ? schema.replace(/  UPDATE given_turn [^;]*SET changed = FALSE, within = FALSE/, '  INSERT INTO done (n, what, me, hit) VALUES (@n, @what, @me, @hit);\n$&').replace('  SAVEPOINT given_redo;', "$&\n  SELECT -n, JSON_OBJECT('left', kind, 'id', id, 'was', was, 'now', now, 'seen', seen), coalesce(who, 0), 1 INTO @n, @what, @me, @hit FROM given_undone WHERE n = at_n;") : schema))
}

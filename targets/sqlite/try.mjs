// Tries what was written for SQLite: a database is put in each situation, changed as any program would change it, and read back. It is plain
// JavaScript for Node, Bun or Deno, which each have SQLite inside them, and try.sh does the same with sqlite3. It answers "try", as build.blood says it.

import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const q = (name) => `"${name.replaceAll('"', '""')}"`
const lit = (v) => v === true ? '1' : v === false ? '0' : typeof v === 'number' ? String(v) : `'${String(v ?? '').replaceAll("'", "''")}'`
const snake = (name) => name.toLowerCase().split(/[ -]+/).filter(Boolean).join('_')
const put = (t, row) => `INSERT INTO ${q(t.table)} (${Object.keys(row).map(q).join(', ')}) VALUES (${Object.values(row).map(lit).join(', ')})`

/** The statements in a file, without what is said about them, and with each `:name` filled in from this row. */
const statements = (text, row) => {
  const by = Object.fromEntries(Object.entries(row).map(([k, v]) => [snake(k), v]))
  const bare = text.split('\n').filter((l) => !l.startsWith('--')).join('\n')
  return bare.split(';\n').filter((x) => x.trim()).map((x) => x.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|:(\w+)/g, (all, name) => name ? (name in by ? lit(by[name]) : 'NULL') : all))
}

/** `names` is what the pattern try-names writes. */
export function tryAll(Database, dir, folder, { names, me, cases }) {
  const made = (path) => readFileSync(join(dir, `${path}.sql`), 'utf8')
  const run = (db, sql) => { if (sql.trim()) db.exec(sql) } // Bun minds being given nothing
  const quick = 'PRAGMA synchronous = OFF; PRAGMA journal_mode = MEMORY; PRAGMA foreign_keys = OFF;'
  const [bare, start, now] = ['bare.db', 'start.db', 'now.db'].map((x) => join(folder, x))
  const make = (at, sql) => { const db = new Database(at); try { run(db, quick); run(db, sql) } finally { db.close() } }
  // New things get the lowest id that nobody has, or had since the change began, as they do for Given.
  const lowest = names.things.map((t) => {
    const [own, next, kind] = [q(t.table), q(`given_next_${t.table}`), lit(t.list)]
    return `DELETE FROM ${own};
DROP VIEW ${next};
CREATE VIEW ${next} AS SELECT min(n) AS id FROM (SELECT 1 AS n UNION SELECT id + 1 FROM ${own} UNION SELECT id + 1 FROM given_try_gone WHERE kind = ${kind}) WHERE n NOT IN (SELECT id FROM ${own} UNION ALL SELECT id FROM given_try_gone WHERE kind = ${kind});
CREATE TRIGGER ${q(`given_try_gone_${t.table}`)} BEFORE DELETE ON ${own} BEGIN INSERT INTO given_try_gone VALUES (${kind}, OLD.id); END;
`
  })
  make(bare, [...names.files.map(made), 'CREATE TABLE given_try_gone (kind TEXT, id INTEGER);\n', ...lowest, ...Object.values(names.sets).map((s) => made(`sets/${s}`)), ...Object.values(names.numbers).map((s) => made(`sets/${s}`))].join('\n'))
  const rules = names.rules.filter(Boolean).map(made).join('\n') // after what is there already, as when an existing database gets them
  if (!cases.length) make(start, made('schema')) // at least see that it is accepted
  let db, was
  const results = cases.map(({ world, me: who, change: a }) => {
    const situation = names.things.flatMap((t) => world[t.list].map((row) => `${put(t, row)};\n`)).join('')
    if (situation !== was) {
      copyFileSync(bare, start)
      make(start, `${situation}\n${rules}`)
      was = situation
      if (db) db = void db.close()
    }
    if (!db) {
      copyFileSync(start, now)
      db = new Database(now)
      db.exec(`${quick} PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;`)
    }
    const rows = (sql) => db.prepare(sql).all()
    const t = names.things.find((x) => x.list === a.set)
    const button = a.do === 'press' ? names.buttons[a.button] : undefined
    const does =
      a.do === 'add' ? [put(t, a.row)]
      : a.do === 'remove' ? [`DELETE FROM ${q(t.table)} WHERE id = ${a.id}`]
      : a.do === 'set' ? [`UPDATE ${q(t.table)} SET ${Object.entries(a.with).map(([f, v]) => `${q(f)} = ${lit(v)}`).join(', ')} WHERE id = ${a.id}`]
      : a.do === 'answer' ? statements(made(`changes/answer-${t.table}`), { ...Object.fromEntries(t.fields.map((f) => [f.name, f.blank])), ...a.with, id: a.id })
      : a.do === 'tick' ? statements(made(`changes/${names.everys[a.every]}`), {})
      : statements(made(`changes/${button.file}`), button.list ? world[button.list].find((r) => r.id === a.id) ?? {} : {})
    const asks = `UPDATE given_me SET who = ${who}`
    const out = {}
    try { for (const sql of ['BEGIN', 'DELETE FROM given_try_gone', ...(me ? [asks] : []), ...does, ...(me ? ['UPDATE given_me SET who = NULL'] : []), 'COMMIT']) db.exec(sql) } catch (e) {
      // SQLite says no more than that when something is refused as it is being kept.
      out.refused = e.message.includes('FOREIGN KEY') ? rows('SELECT why FROM given_refused')[0]?.why ?? e.message : e.message
      try { db.exec('ROLLBACK') } catch {} // SQLite may have done so itself
    }
    out.world = Object.fromEntries(names.things.map((x) => [x.list, rows(`SELECT * FROM ${q(x.table)} ORDER BY id`).map((r) => { for (const f of x.fields) if (f.flag) r[f.name] = !!r[f.name]; return r })]))
    if (me) { db.exec('BEGIN'); db.exec(asks) } // what "my notes" are depends on who is looking
    out.sets = Object.fromEntries(Object.entries(names.sets).map(([s, v]) => [s, rows(`SELECT id FROM ${q(v)} ORDER BY id`).map((r) => r.id)]))
    out.numbers = Object.fromEntries(Object.entries(names.numbers).map(([n, v]) => [n, rows(`SELECT value FROM ${q(v)}`)[0].value]))
    if (me) db.exec('ROLLBACK')
    if (!out.refused) db = void db.close() // what was refused left everything as it was, so only what was kept needs a new copy
    return out
  })
  if (db) db.close()
  return { results }
}

let text = ''
for await (const part of process.stdin.setEncoding('utf8')) text += part
const { dir, told, program, cases } = JSON.parse(text)
const Database = globalThis.Bun ? (await import('bun:sqlite')).Database : (await import('node:sqlite')).DatabaseSync
const folder = mkdtempSync(join(tmpdir(), 'given-sqlite-'))
try { process.stdout.write(JSON.stringify(tryAll(Database, dir, folder, { names: JSON.parse(told), me: 'me' in program, cases }))) } catch (e) {
  console.error(e.code === 'ERR_SQLITE_ERROR' || e.name === 'SQLiteError' ? `SQLite says: ${e.message.split('\n')[0]}` : e) // such as what was changed by hand. Deno says all of it after that
  process.exitCode = 1
} finally { rmSync(folder, { recursive: true, force: true }) }

import { Database } from 'bun:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { answerFields, blankOf, slug, snake, thingOf, type Lit } from '../ir'
import type { World } from '../world'
import { SqlWriter } from './sql'
import { answerFile, schemaParts } from './sqlite'
import type { Target, Tried } from './target'
import { buttonName, statementFiles } from './typescript'

/** The database is put in each situation, changed as any program would change it, and read back. */
export const trySqlite: Target['tries'] = async (spec, dir, cases) => {
  const w = new SqlWriter(spec)
  const parts = schemaParts(spec) // which files there are and their order; what they say is read from disk
  const text = (path: string) => readFileSync(join(dir, path), 'utf8')
  const q = (s: string) => `"${s}"`
  const things = [...spec.things.values()]
  const cell = (v: Lit | undefined) => (typeof v === 'boolean' ? Number(v) : v)
  const insert = (db: Database, set: string, row: Record<string, Lit>) =>
    db.prepare(`INSERT INTO ${q(w.table(thingOf(spec, set)))} (${Object.keys(row).map(q).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).run(...Object.values(row).map((v) => cell(v)!))
  /** Tables and sets first, then what is already there, then the rules, as when an existing database gets them. */
  const situation = (world: World): Uint8Array => {
    const db = new Database(':memory:')
    for (const p of parts.tables) db.exec(text(p.path))
    for (const t of things) {
      const table = w.table(t)
      db.exec(`DELETE FROM ${q(table)}; DROP VIEW ${q(`given_next_${table}`)}; CREATE VIEW ${q(`given_next_${table}`)} AS SELECT min(n) AS id FROM (SELECT 1 AS n UNION SELECT id + 1 FROM ${q(table)}) WHERE n NOT IN (SELECT id FROM ${q(table)});`)
    }
    for (const p of parts.sets) db.exec(text(p.path))
    for (const t of things) for (const r of world[t.plural]!) insert(db, t.plural, r)
    for (const p of parts.rules) db.exec(text(p.path))
    const bytes = db.serialize()
    db.close()
    return bytes
  }
  const ask = (db: Database, who: number | null) => { if (spec.me) db.prepare('UPDATE given_me SET who = ?').run(who) }
  let last = ''
  let start: Uint8Array = new Uint8Array()
  if (!cases.length) situation(Object.fromEntries(things.map((t) => [t.plural, []]))) // at least see that it is accepted
  const results = cases.map(({ world, me, change: a }): Tried => {
    const key = JSON.stringify(world)
    if (key !== last) { start = situation(world); last = key }
    const db = Database.deserialize(start)
    db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON')
    let refused: string | undefined
    const run = (file: string, of: Record<string, Lit> = {}) => {
      const row = Object.fromEntries(Object.entries(of).map(([f, v]) => [snake(f), v]))
      for (const sql of text(`changes/${file}.sql`).replace(/^--.*$/gm, '').split(/;\n/).filter((x) => x.trim())) {
        const names = [...new Set([...sql.replace(/'[^']*'/g, '').matchAll(/:(\w+)/g)].map((m) => m[1]!))]
        db.prepare(sql).run(Object.fromEntries(names.map((n) => [`:${n}`, cell(row[n])!])))
      }
    }
    try {
      db.exec('BEGIN')
      ask(db, me)
      if (a.do === 'add') insert(db, a.set, a.row)
      else if (a.do === 'remove') db.prepare(`DELETE FROM ${q(w.table(thingOf(spec, a.set)))} WHERE id = ?`).run(a.id)
      else if (a.do === 'set') db.prepare(`UPDATE ${q(w.table(thingOf(spec, a.set)))} SET ${Object.keys(a.with).map((f) => `${q(f)} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(a.with).map((v) => cell(v)!), a.id)
      else if (a.do === 'answer') {
        const t = thingOf(spec, a.set)
        const blank = Object.fromEntries(answerFields(spec.outsides.find((o) => o.thing === t.name)!).map((f) => [f.name, blankOf(f)]))
        run(answerFile(w.table(t)), { ...blank, ...a.with, id: a.id })
      } else if (a.do === 'press') {
        const b = spec.buttons[a.button]!
        run(buttonName(spec, b), b.set ? world[thingOf(spec, b.set).plural]!.find((r) => r.id === a.id) : {})
      } else {
        const { m, k } = statementFiles(spec.everys)[a.every]!
        run(`${slug(m.n)}${k > 1 ? `-${k}` : ''}`)
      }
      ask(db, null)
      db.exec('COMMIT')
    } catch (e) {
      const said = String((e as Error).message)
      refused = (/FOREIGN KEY/.test(said) && spec.refuses.length ? (db.prepare('SELECT why FROM given_refused').get() as { why: string } | null)?.why : undefined) ?? said
      if (db.inTransaction) db.exec('ROLLBACK')
    }
    const now = Object.fromEntries(things.map((t) => {
      const flags = t.fields.filter((f) => f.type === 'flag').map((f) => f.name)
      const rows = db.prepare(`SELECT * FROM ${q(w.table(t))} ORDER BY id`).all() as Record<string, Lit>[]
      return [t.plural, rows.map((r) => ({ ...r, ...Object.fromEntries(flags.map((f) => [f, r[f] === 1])) }))]
    }))
    if (spec.me) { db.exec('BEGIN'); ask(db, me) } // what "my notes" are depends on who is looking
    const out = {
      ...(refused === undefined ? {} : { refused }), world: now,
      sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, (db.prepare(`SELECT id FROM ${q(snake(s))} ORDER BY id`).all() as { id: number }[]).map((r) => r.id)])),
      numbers: Object.fromEntries([...spec.numbers.keys()].map((n) => [n, (db.prepare(`SELECT value FROM ${q(snake(n))}`).get() as { value: number }).value])),
    }
    db.close()
    return out
  })
  return { results }
}

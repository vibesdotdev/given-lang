// Holds generated code to the checker: put it in every situation the checker reached, make every
// change the checker made, and compare what comes out.

import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Database } from 'bun:sqlite'
import { answerFields, blankOf, camel, slug, snake, thingOf, type Lit, type Spec } from './ir'
import { transitions } from './check'
import { sayerOf } from './say'
import { bloodConformance } from './targets/blood'
import { answerFile, schemaParts, SqlWriter } from './targets/sqlite'
import { answerName, buttonName, statementFiles } from './targets/typescript'
import type { World } from './world'

export type Conformance = { cases: number; wrong?: string }

export async function conformTypescript(spec: Spec, dir: string, scope: number, limit?: number): Promise<Conformance> {
  const { fields, cases } = transitions(spec, scope, limit)
  // A fresh copy each time: an import that is already loaded would be compared instead of the new code.
  const fresh = mkdtempSync(join(tmpdir(), 'given-conform-'))
  cpSync(dir, fresh, { recursive: true })
  try {
    const code = await import(join(fresh, 'index.ts'))
    const sets = Object.keys(fields)
    const slim = (w: Record<string, any[]>): string =>
      JSON.stringify(sets.map((s) => w[s]!.map((r) => [r.id, ...[...fields[s]!].sort().map((f) => r[f])])))
    code.ids.next = (rows: { id: number }[]) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
    const tables = Object.fromEntries(sets.map((s) => [s, code[camel(s)]]))
    for (const c of cases) {
      for (const s of sets) tables[s].rows = c.world[s]!.map((r) => ({ ...tables[s].blank, ...r }))
      if (spec.me) code.me.signIn(c.world.me?.[0]?.id ?? 0)
      const a = c.action
      const ok =
        a.do === 'add' ? code.change(() => tables[a.set].add(a.row))
        : a.do === 'remove' ? code.change(() => tables[a.set].remove((r: { id: number }) => r.id === a.id))
        : a.do === 'change' ? code.change(() => tables[a.set].set((r: { id: number }) => r.id === a.id, { [a.field]: a.value }))
        : a.do === 'answer' ? code[answerName(thingOf(spec, a.set))](a.id, a.with)
        : a.do === 'tick' ? code.clock[a.every].run()
        : a.do === 'press' ? code[buttonName(spec, spec.buttons[a.button]!)](a.id)
        : undefined
      const got = ok ? slim(Object.fromEntries(sets.map((s) => [s, tables[s].rows]))) : 'refused'
      const want = c.result ? slim(c.result) : 'refused'
      const wrong = (g: string, w: string) => ({ cases: cases.length, wrong: `${JSON.stringify(c.world)} then ${JSON.stringify(a)}: expected ${w}, got ${g}` })
      if (got !== want) return wrong(got, want)
      for (const [name, ids] of Object.entries(c.sets)) {
        const got = code[camel(name)].rows.map((r: { id: number }) => r.id)
        if (String(got) !== String(ids)) return wrong(`${name} ${got}`, String(ids))
      }
      for (const [name, n] of Object.entries(c.numbers)) if (code[camel(name)].value !== n) return wrong(`${name} ${code[camel(name)].value}`, String(n))
    }
    const main = join(fresh, 'main.ts')
    if (existsSync(main)) {
      const said = Bun.spawnSync([process.execPath, main]).stdout.toString()
      const want = spec.page.flatMap((p) => (p.kind === 'text' ? [`${p.text}\n`] : [])).join('')
      if (said !== want) return { cases: cases.length, wrong: `running it says ${JSON.stringify(said)}, not ${JSON.stringify(want)}` }
    }
    return { cases: cases.length }
  } finally {
    rmSync(fresh, { recursive: true, force: true })
  }
}

const blankAnswer = (spec: Spec, thing: string) => Object.fromEntries(answerFields(spec.outsides.find((o) => o.thing === thing)!).map((f) => [f.name, blankOf(f)]))

/** The database is put in each situation, changed as any program would change it, and read back. */
export async function conformSqlite(spec: Spec, dir: string, scope: number, limit?: number): Promise<Conformance> {
  const { fields, cases } = transitions(spec, scope, limit)
  const w = new SqlWriter(spec)
  const parts = schemaParts(spec) // which files there are and their order; what they say is read from disk
  const text = (path: string) => readFileSync(join(dir, path), 'utf8')
  const q = (s: string) => `"${s}"`
  const sets = Object.keys(fields)
  const cell = (v: Lit | undefined) => (typeof v === 'boolean' ? Number(v) : v)
  const slim = (world: Record<string, any[]>) => JSON.stringify(sets.map((s) => world[s]!.map((r) => [r.id, ...[...fields[s]!].sort().map((f) => cell(r[f]))])))
  const insert = (db: Database, set: string, row: Record<string, Lit>) =>
    db.prepare(`INSERT INTO ${q(w.table(thingOf(spec, set)))} (${Object.keys(row).map(q).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).run(...Object.values(row).map((v) => cell(v)!))
  /** Tables and sets first, then what is already there, then the rules, as when an existing database gets them. */
  const situation = (world: World): Uint8Array => {
    const db = new Database(':memory:')
    for (const p of parts.tables) db.exec(text(p.path))
    for (const s of spec.things.values()) {
      const table = w.table(s)
      db.exec(`DELETE FROM ${q(table)}; DROP VIEW ${q(`given_next_${table}`)}; CREATE VIEW ${q(`given_next_${table}`)} AS SELECT min(n) AS id FROM (SELECT 1 AS n UNION SELECT id + 1 FROM ${q(table)}) WHERE n NOT IN (SELECT id FROM ${q(table)});`)
    }
    for (const p of parts.sets) db.exec(text(p.path))
    for (const s of sets) for (const r of world[s]!) insert(db, s, r)
    for (const p of parts.rules) db.exec(text(p.path))
    const bytes = db.serialize()
    db.close()
    return bytes
  }
  const ask = (db: Database, world: World | null) => { if (spec.me) db.prepare('UPDATE given_me SET who = ?').run(world?.me?.[0]?.id ?? null) }
  const sentences = new Set([...spec.guards, ...spec.refuses].map((m) => sayerOf(spec).say(m)))
  let last = ''
  let start: Uint8Array = new Uint8Array()
  for (const c of cases) {
    const key = JSON.stringify(c.world)
    if (key !== last) { start = situation(c.world); last = key }
    const db = Database.deserialize(start)
    db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON')
    const a = c.action
    let refused = ''
    const run = (file: string, row: Record<string, Lit> = {}) => {
      for (const sql of text(`changes/${file}.sql`).replace(/^--.*$/gm, '').split(/;\n/).filter((x) => x.trim())) {
        const names = [...new Set([...sql.replace(/'[^']*'/g, '').matchAll(/:(\w+)/g)].map((m) => m[1]!))]
        db.prepare(sql).run(Object.fromEntries(names.map((n) => [`:${n}`, cell(row[n])!])))
      }
    }
    try {
      db.exec('BEGIN')
      ask(db, c.world)
      if (a.do === 'add') insert(db, a.set, a.row)
      else if (a.do === 'remove') db.prepare(`DELETE FROM ${q(w.table(thingOf(spec, a.set)))} WHERE id = ?`).run(a.id)
      else if (a.do === 'change') db.prepare(`UPDATE ${q(w.table(thingOf(spec, a.set)))} SET ${q(a.field)} = ? WHERE id = ?`).run(cell(a.value)!, a.id)
      else if (a.do === 'answer') { const t = thingOf(spec, a.set); run(answerFile(w.table(t)), { ...blankAnswer(spec, t.name), ...a.with, id: a.id }) }
      else if (a.do === 'press') {
        const b = spec.buttons[a.button]!
        run(buttonName(spec, b), b.set ? c.world[thingOf(spec, b.set).plural]!.find((r) => r.id === a.id) : {})
      } else if (a.do === 'tick') {
        const { m, k } = statementFiles(spec.everys)[a.every]!
        run(`${slug(m.n)}${k > 1 ? `-${k}` : ''}`)
      }
      ask(db, null)
      db.exec('COMMIT')
    } catch (e) {
      refused = String((e as Error).message)
      // It has to be a sentence that said no, and not some other trouble.
      const why = /FOREIGN KEY/.test(refused) && spec.refuses.length ? (db.prepare('SELECT why FROM given_refused').get() as { why: string } | null)?.why : refused
      if (!sentences.has(why ?? '')) return { cases: cases.length, wrong: `${key} then ${JSON.stringify(a)}: ${refused}` }
    }
    const now = Object.fromEntries(sets.map((s) => [s, db.prepare(`SELECT * FROM ${q(w.table(thingOf(spec, s)))} ORDER BY id`).all()]))
    const got = refused ? 'refused' : slim(now)
    const want = c.result ? slim(c.result) : 'refused'
    if (spec.me && !refused) { db.exec('BEGIN'); ask(db, c.result) } // what "my notes" are depends on who is looking
    const other = refused ? undefined : Object.entries(c.sets).find(([name, ids]) => String((db.prepare(`SELECT id FROM ${q(snake(name))} ORDER BY id`).all() as { id: number }[]).map((r) => r.id)) !== String(ids)) ?? Object.entries(c.numbers).find(([name, n]) => (db.prepare(`SELECT value FROM ${q(snake(name))}`).get() as { value: number }).value !== n)
    db.close()
    if (got !== want || other) return { cases: cases.length, wrong: `${key} then ${JSON.stringify(a)}: expected ${other ? `${other[0]} to be ${other[1]}` : want}, got ${got}${refused ? ` (${refused})` : ''}` }
  }
  if (!cases.length) situation(Object.fromEntries(sets.map((s) => [s, []]))) // at least see that it is accepted
  return { cases: cases.length }
}

export const bloodPath = () => Bun.which('blood') ?? (`${process.env.HOME}/.blood/bin/blood`)

export async function conformBlood(spec: Spec, dir: string, scope: number): Promise<Conformance> {
  const { fields, cases } = transitions(spec, scope, 1500)
  await Bun.write(`${dir}/conform_tests.blood`, bloodConformance(spec, fields, cases))
  const run = (...args: string[]) => {
    const p = Bun.spawnSync([bloodPath(), ...args], { cwd: dir, stdout: 'pipe', stderr: 'pipe' })
    return { ok: p.exitCode === 0, said: p.stdout.toString(), all: (p.stdout.toString() + p.stderr.toString()).trim() }
  }
  const test = run('test')
  if (!test.ok) return { cases: cases.length, wrong: test.all.slice(0, 4000) }
  const want = spec.page.flatMap((p) => (p.kind === 'text' ? [`${p.text}\n`] : [])).join('')
  if (want) {
    const main = run('run', 'main.blood')
    if (!main.ok || main.said !== want) return { cases: cases.length, wrong: `running it says ${JSON.stringify(main.all.slice(0, 1000))}, not ${JSON.stringify(want)}` }
  }
  return { cases: cases.length }
}
export type { World }

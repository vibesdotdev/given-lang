// A spec and a real database. Preparing one only ever adds: tables, columns and, if asked, the triggers
// that apply the sentences. What is already in it is checked against every promise.

import type { Database } from 'bun:sqlite'
import { blankOf, kept, singular, snake, thingOf, type Field, type Lit, type Meaning, type Spec, type Thing } from './ir'
import { Teller, describe, implied } from './check'
import { Machine, type Row, type World } from './world'
import { sayerOf } from './say'
import { ReadError, read } from './read'
import { SqlWriter } from './targets/sql'
import { schemaParts } from './targets/sqlite'

export type Plan = {
  sql: { why: string; run: string }[]
  problems: string[] // the database and the sentences disagree about what something is
  wrong: string[] // things already in the database that break a promise
}

type Column = { name: string; type: string; notnull: number; pk: number }
const q = (name: string) => `"${name.replaceAll('"', '""')}"`
const columns = (db: Database, table: string) => db.query(`PRAGMA table_info(${q(table)})`).all() as Column[]
const find = (cs: Column[], f: string) => [f, snake(f), `${snake(f)}_id`, `is_${snake(f)}`, `has_${snake(f)}`].map((x) => cs.find((c) => c.name.toLowerCase() === x.toLowerCase())).find((x) => x)
const isFlag = (c: Column) => /bool/i.test(c.type)
const isNumber = (c: Column) => /int|real|num|dec|float|doub/i.test(c.type) && !isFlag(c)

function fits(f: Field, c: Column): boolean {
  if (f.type === 'text' || f.type === 'date' || f.type === 'choice') return !isNumber(c) && !isFlag(c)
  if (f.type === 'flag') return isFlag(c) || /int/i.test(c.type)
  return isNumber(c)
}

/** `rules`: have the database apply the sentences itself, instead of the programs that use it. */
export function plan(spec: Spec, db: Database, rules: boolean): Plan {
  const out: Plan = { sql: [], problems: [], wrong: [] }
  const w = new SqlWriter(spec)
  const things = [...spec.things.values()].filter((t) => rules || kept(spec, t.name))
  const world: World = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, []]))
  const derived = db.query("SELECT type, name FROM sqlite_master WHERE name LIKE 'given\\_%' ESCAPE '\\' AND type IN ('trigger', 'table', 'view') AND name NOT LIKE 'given\\_next\\_%' ESCAPE '\\'").all() as { type: string; name: string }[]
  const ours = derived.some((d) => d.type === 'trigger')
  if (ours && !rules) out.problems.push('This database applies the sentences itself. Say --rules to keep it that way.')

  for (const t of things) {
    const table = w.table(t)
    const has = columns(db, table)
    if (!has.length) {
      out.sql.push({ why: `${t.plural} have nowhere to go yet`, run: w.create(t).trim() })
      if (t.single) out.sql.push({ why: `there is always one ${t.name}`, run: `INSERT INTO ${q(table)} (${['id', ...Object.keys(t.single)].map(q).join(', ')}) VALUES (${[1, ...Object.values(t.single).map((v) => (typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : Number(v)))].join(', ')});` })
      continue
    }
    if (!has.some((c) => c.name === 'id' && c.pk)) { out.problems.push(`The table "${table}" has no "id" that tells its rows apart.`); continue }
    const id = has.find((c) => c.name === 'id')!
    if (!isNumber(id)) out.problems.push(`The "id" in "${table}" is ${id.type || 'untyped'}, and here an id is a whole number.`)
    const names: [Field, string][] = []
    for (const f of t.fields) {
      const c = find(has, f.name)
      if (!c) out.sql.push({ why: `a ${t.name} has a ${f.name} now`, run: `ALTER TABLE ${q(table)} ADD COLUMN ${w.column(f).replace(' NOT NULL DEFAULT 0 REFERENCES', ' DEFAULT NULL REFERENCES')};` })
      else if (!fits(f, c)) out.problems.push(`A ${t.name}'s ${f.name} is a ${f.type} in the sentences, but "${table}.${c.name}" is ${c.type || 'untyped'}.`)
      else if (rules && c.name !== f.name) out.problems.push(`The rules need a column called "${f.name}", but "${table}" calls it "${c.name}".`)
      else names.push([f, c.name])
    }
    // Columns nobody mentions are left alone, but one that must be filled in would stop anything being added.
    for (const c of has) if (c.notnull && !c.pk && !names.some(([, n]) => n === c.name) && !(db.query(`SELECT dflt_value FROM pragma_table_info(?) WHERE name = ?`).get(table, c.name) as { dflt_value: unknown } | null)?.dflt_value)
      out.problems.push(`"${table}.${c.name}" has to be filled in, and no sentence says what with. Append "A ${t.name} has a ${c.name}."`)
    world[t.plural] = (db.query(`SELECT * FROM ${q(table)} ORDER BY id`).all() as Record<string, unknown>[]).map((r) => {
      const row: Row = { id: Number.isNaN(Number(r.id)) ? (r.id as number) : Number(r.id) }
      for (const f of t.fields) {
        const v = names.find(([x]) => x === f)?.[1]
        const raw = v === undefined ? null : r[v]
        row[f.name] = raw === null || raw === undefined ? blankOf(f) : f.type === 'flag' ? !!raw : f.type === 'number' || f.type === 'ref' ? (raw as Lit) : String(raw)
      }
      return row
    })
  }

  // The promises were checked for a world that starts empty. This one does not.
  const all = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, new Set(t.fields.map((f) => f.name))]))
  const m = new Machine(spec, {}, all)
  const tell = new Teller(spec)
  for (const t of spec.things.values()) if (!things.includes(t) && t.single) world[t.plural] = m.empty()[t.plural]!
  const limits = [...spec.promises, ...spec.refuses.map((r) => ({ ...r.what, n: r.n })), ...implied(spec)]
  for (const p of limits) {
    const set = thingOf(spec, p.kind === 'never' ? p.which.from : p.of.from).plural
    if (p.kind === 'never' && p.which.where.some((x) => x.op === 'notin' && !things.includes(thingOf(spec, x.set)))) continue // what they belong to isn't kept, so it can't be there
    const bad = m.offenders(world, p)
    if (bad.length) out.wrong.push(`${describe(spec, p)}, but ${tell.rows(set, bad.slice(0, 3))}${bad.length > 3 ? ` and ${bad.length - 3} more` : ''} already break${bad.length === 1 ? 's' : ''} it.`)
  }

  if (rules && !out.problems.length) {
    // What the sentences add to a database only repeats what is in its tables, so it can be made again.
    const views = new Set((db.query("SELECT name FROM sqlite_master WHERE type = 'view'").all() as { name: string }[]).map((v) => v.name))
    const parts = schemaParts(spec)
    const drop = [...derived.filter((d) => d.type === 'trigger'), ...derived.filter((d) => d.type !== 'trigger')].map((d) => `DROP ${d.type.toUpperCase()} ${q(d.name)};`)
    const mine = [...views].filter((v) => /^given_next_/.test(v)).map((v) => `DROP VIEW ${q(v)};`)
    const sets = [...spec.views.keys(), ...spec.numbers.keys()].map((n) => w.set(n)).filter((n) => views.has(n.slice(1, -1))).map((n) => `DROP VIEW ${n};`)
    if (drop.length + mine.length + sets.length) out.sql.push({ why: 'the rules it had are about to be made again', run: [...drop, ...sets.reverse(), ...mine].join('\n') })
    const nexts = parts.tables.map((p) => (p.path === 'tables/_given.sql' || p.sql.startsWith('-- Anything put in here') ? p.sql : (p.sql.match(/^CREATE VIEW "given_next_.*$/gm)?.join('\n') ?? ''))).filter((x) => x)
    out.sql.push({ why: 'the database applies the sentences itself', run: [...nexts, ...parts.sets.map((p) => p.sql), ...parts.rules.map((p) => p.sql)].join('\n').trim() })
  }
  return out
}

/** All of the plan or none of it. */
export function apply(db: Database, p: Plan) {
  db.exec('PRAGMA foreign_keys = OFF')
  try { db.transaction(() => { for (const { run } of p.sql) db.exec(run) })() } catch (e) { throw new Error(`Nothing was changed, because this went wrong: ${(e as Error).message}`) }
}

// ---- a database back to sentences

const thingNamed = (table: string) => singular(table.toLowerCase())
const readable = (text: string) => { try { read(text); return true } catch { return false } }

export function liftDatabase(db: Database, name = 'db'): { sentences: string[]; unknown: string[]; text: string } {
  const unknown: string[] = []
  const tables = (db.query("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE 'given\\_%' ESCAPE '\\' ORDER BY rowid").all() as { name: string; sql: string }[])
    .filter((t) => {
      const why = !columns(db, t.name).some((c) => c.name === 'id' && c.pk) ? 'its rows have no "id" of their own' : !/^[a-z][\w-]*$/i.test(t.name) || !readable(`A ${thingNamed(t.name)} has a name.`) ? 'no sentence can use that name' : ''
      if (why) unknown.push(`table ${t.name}: ${why}`)
      return !why
    })
  const meanings: Meaning[] = []
  for (const t of tables) {
    const refs = db.query(`PRAGMA foreign_key_list(${q(t.name)})`).all() as { from: string; table: string }[]
    const fields: Field[] = []
    for (const c of columns(db, t.name)) {
      if (c.name === 'id') continue
      const lower = c.name.toLowerCase()
      const field = (f: Field) => {
        // Such as "first name", or a word that means something else in a sentence.
        if (/^[a-z][\w-]*$/i.test(f.name) && readable(sayerOf({ things: new Map(), views: new Map(), buttons: [] }).say({ kind: 'thing', name: thingNamed(t.name), fields: [f] }))) fields.push(f)
        else unknown.push(`${t.name}.${c.name}: no sentence can use that name`)
      }
      const ref = refs.find((r) => r.from === c.name) ?? (lower.endsWith('_id') && tables.some((x) => thingNamed(x.name) === lower.slice(0, -3)) ? { table: tables.find((x) => thingNamed(x.name) === lower.slice(0, -3))!.name } : undefined)
      const options = new RegExp(`CHECK\\s*\\(\\s*["\`\\[]?${c.name}["\`\\]]?\\s+IN\\s*\\(([^)]*)\\)`, 'i').exec(t.sql)?.[1]?.split(',').map((x) => x.trim())
      if (ref && tables.some((x) => x.name === ref.table)) field({ name: lower.replace(/_id$/, ''), type: 'ref', to: thingNamed(ref.table) })
      else if (isFlag(c) || options?.join() === '0,1') field({ name: lower.replace(/^(is|has)_/, ''), type: 'flag' })
      else if (options?.length && options.every((o) => /^'[a-z][\w-]*'$/i.test(o))) field({ name: lower, type: 'choice', options: options.map((o) => o.slice(1, -1).toLowerCase()) })
      else if (isNumber(c)) field({ name: lower, type: 'number' })
      else if (/char|text|clob|date|time|^$/i.test(c.type)) field({ name: lower, type: 'text' })
      else unknown.push(`${t.name}.${c.name}: ${c.type}`)
    }
    meanings.push({ kind: 'thing', name: thingNamed(t.name), fields })
  }
  for (const t of tables) meanings.push({ kind: 'source', thing: thingNamed(t.name), name: t.name.toLowerCase(), from: `@${name}.${t.name}` })
  for (const t of db.query("SELECT type, name FROM sqlite_master WHERE type IN ('trigger', 'view') AND name NOT LIKE 'given\\_%' ESCAPE '\\'").all() as { type: string; name: string }[]) unknown.push(`${t.type} ${t.name}`)
  const spec = { things: new Map(meanings.flatMap((m) => (m.kind === 'thing' ? [[m.name, { ...m, plural: tables.find((t) => thingNamed(t.name) === m.name)!.name, inferred: false, at: {} } as Thing]] : []))), views: new Map(), buttons: [] }
  const sentences = meanings.map((m) => sayerOf(spec).say(m))
  try { read(sentences.join('\n')) } catch (e) { // a draft that can't be read back would be useless
    throw e instanceof ReadError ? new Error(`The sentences for this can't be read back, so they are no use. Sentence ${e.n}: ${e.message}.`) : e
  }
  const text = `# Drafted from the shape of @${name}. It says what is kept, and not yet what should happen.\n\n${sentences.join('\n')}\n${unknown.length ? `\n# Not understood, so not included:\n${unknown.map((u) => `#   ${u}`).join('\n')}\n` : ''}`
  return { sentences, unknown, text }
}

// Places to keep things. Each one is a Store: read a table, and write a whole change or none of it.

import { Stale, type Row, type Store } from './given'

/** What this needs from a database. Both `bun:sqlite` and `node:sqlite` have it. */
type Sqlite = { exec(sql: string): unknown; prepare(sql: string): { all(...values: any[]): unknown[]; run(...values: any[]): unknown } }

const q = (name: string) => `"${name.replaceAll('"', '""')}"`

/** A SQLite file. Several programs can use it at once: a change made on old data is noticed and redone. */
export function sqlite(db: Sqlite): Store {
  const version = () => Object.values(db.prepare('PRAGMA data_version').all()[0] as object)[0] as number
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'given\\_%' ESCAPE '\\'").all().length)
    throw new Error('This database already applies the sentences itself, so it can be used directly. Applying them here too would do everything twice.')
  let seen = version()
  // An existing table may call them something else: a session's user is often in "user_id".
  const columns = new Map<string, Map<string, string>>()
  const column = (table: string, name: string) => columns.get(table)!.get(name)!
  const learn = (table: string, names: string[]) => {
    const has = (db.prepare(`PRAGMA table_info(${q(table)})`).all() as { name: string }[]).map((c) => c.name)
    if (!has.length) throw new Error(`There is no table "${table}". "given data" can make it.`)
    columns.set(table, new Map(names.map((n) => {
      const apart = (by: string) => n.replace(/[A-Z]/g, (c) => by + c.toLowerCase()) // lastName, last-name or last_name
      const found = [n, apart('-'), ...['', '_id'].map((x) => apart('_') + x), `is_${apart('_')}`, `has_${apart('_')}`].map((x) => has.find((c) => c.toLowerCase() === x.toLowerCase())).find((x) => x)
      if (!found) throw new Error(`The table "${table}" has no "${n}". "given data" can add it.`)
      return [n, found]
    })))
  }
  return {
    load(table, blank) {
      seen = version()
      const names = Object.keys(blank)
      learn(table, ['id', ...names])
      const rows = (db.prepare(`SELECT ${['id', ...names].map((n) => `${q(column(table, n))} AS ${q(n)}`).join(', ')} FROM ${q(table)}`).all() as Record<string, unknown>[]).map((r) => {
        const row: Record<string, unknown> = { id: Number(r.id) }
        for (const n of names) row[n] = r[n] === null ? blank[n] : typeof blank[n] === 'boolean' ? !!r[n] : r[n]
        return row as Row
      })
      const counted = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'sqlite_sequence'").all().length ? (db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?').all(table)[0] as { seq: number } | undefined) : undefined
      return { rows, last: rows.reduce((most, r) => Math.max(most, r.id), Number(counted?.seq ?? 0)) }
    },
    save(writes) {
      db.exec('BEGIN IMMEDIATE')
      try {
        if (version() !== seen) throw new Stale()
        // Deleting what belongs to something before the thing itself, and adding it after, keeps references whole.
        db.exec('PRAGMA defer_foreign_keys = ON')
        for (const w of writes) {
          if ('drop' in w) {
            db.prepare(`DELETE FROM ${q(w.table)} WHERE id = ?`).run(w.drop)
            continue
          }
          const entries = Object.entries(w.put).map(([n, v]) => [column(w.table, n), v] as const)
          const rest = entries.slice(1).map(([n]) => `${q(n)} = excluded.${q(n)}`)
          db.prepare(`INSERT INTO ${q(w.table)} (${entries.map(([n]) => q(n)).join(', ')}) VALUES (${entries.map(() => '?').join(', ')}) ON CONFLICT (id) DO ${rest.length ? `UPDATE SET ${rest.join(', ')}` : 'NOTHING'}`)
            .run(...entries.map(([, v]) => (typeof v === 'boolean' ? Number(v) : v)))
        }
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    stale: () => version() !== seen,
    days: true,
  }
}

/** The browser's own storage, shared by every tab on the same site. */
export function browser(name: string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Store {
  type Saved = Record<string, { rows: Row[]; last: number }>
  const read = () => storage.getItem(`given:${name}`) ?? '{}'
  let seen = ''
  return {
    load(table, blank) {
      seen = read()
      const { rows, last } = (JSON.parse(seen) as Saved)[table] ?? { rows: [], last: 0 }
      return { rows: rows.map((r) => ({ ...blank, ...r })), last }
    },
    save(writes) {
      if (read() !== seen) throw new Stale()
      const all = JSON.parse(seen) as Saved
      for (const w of writes) {
        const id = 'drop' in w ? w.drop : w.put.id
        const t = (all[w.table] ??= { rows: [], last: 0 })
        t.rows = t.rows.filter((r) => r.id !== id)
        if ('put' in w) t.rows.push(w.put)
        t.last = Math.max(t.last, id)
      }
      storage.setItem(`given:${name}`, (seen = JSON.stringify(all)))
    },
    stale: () => read() !== seen,
    days: true,
  }
}

// Signing in. Who is asking is said by a cookie, and only a link that somebody made gets one: the first link of all, which the server says in its
// own window, or one that somebody who may invite got by a button. Nothing secret is kept, only a hash of it, and nothing of this is in what
// pages are sent, but for what is meant for that one person. What it is held to is in design/signing-in/README.md of Given.

import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { LOOKS, PAGE } from './enter'
import { change, never, refusal, view, type Row } from './given'
import { as, seen, signing, type Field } from './seam'
import type { Around, Signs } from './sign-in'

const HOUR = 3_600_000, DAY = 24 * HOUR
const SESSIONS = 20, NOTICES = 20
const { table, by, called, days } = signing
const hashed = (secret: string) => createHash('sha256').update(secret).digest('base64url')
const secret = () => randomBytes(32).toString('base64url')
/** When two are the same: `Ada@Example.com` and ` ada@example.com `. There is no other rule for it anywhere. */
export const same = (x: string) => x.trim().normalize('NFC').toLowerCase().normalize('NFC')

let looked: readonly Row[] | undefined
let twice = new Set<number>()
/** Those that have what another one before them has. */
function doubled(): Set<number> {
  if (looked === table.rows) return twice
  const had = new Set<string>()
  twice = new Set()
  for (const r of table.rows as any[]) { const x = same(r[by.as]); if (x && had.has(x)) twice.add(r.id); had.add(x) }
  looked = table.rows
  return twice
}
never(view(table, (r: any) => doubled().has(r.id)), signing.twice, signing.statement)

const name = (r: any): string => (r && (r[called.as] || r[by.as])) || ''
const person = (id: number) => table.get(id) as any
/** What `by` may call them: what is hidden from one person isn't told by way of a link either. */
const called_by = (by: number, id: number): string => as(by, () => name(seen(table).get(id)))

export function signs(app: string) {
  return ({ db, say, body, values, changed }: Around): Signs => {
    db.exec(`CREATE TABLE IF NOT EXISTS given_app (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS given_sessions (hash TEXT PRIMARY KEY, person INTEGER NOT NULL, since INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS given_links (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, person INTEGER NOT NULL, by_whom TEXT NOT NULL, made INTEGER NOT NULL, until INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, known INTEGER NOT NULL DEFAULT 0, maker INTEGER NOT NULL DEFAULT 0)`)
    const all = <T>(sql: string, ...x: unknown[]) => db.prepare(sql).all(...x) as T[]
    const run = (sql: string, ...x: unknown[]) => Number((db.prepare(sql).run(...x) as { changes: number | bigint }).changes)
    const mine = (key: string, make: () => string) => { run('INSERT OR IGNORE INTO given_app VALUES (?, ?)', key, make()); return all<{ value: string }>('SELECT value FROM given_app WHERE name = ?', key)[0]!.value }
    // Cookies of this computer go to every port, so each app has a name of its own for them.
    const cookie = `given-${app.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${mine('cookie', () => randomBytes(3).toString('hex'))}`

    const had = [...doubled()].map((id) => `${signing.name} ${id}`)
    if (had.length) throw new Error(`Two of what is kept have the same ${by.name}, which is what they sign in with: ${had.join(', ')} ${had.length === 1 ? 'has' : 'have'} what another one has. Change that first.`)
    const asked = () => table.rows.filter((r: any) => r[signing.asked])
    const done = () => { if (asked().length && !as(0, () => change(() => table.set((r: any) => r[signing.asked], { [signing.asked]: false } as any)))) throw new Error(refusal.value) }
    if (signing.asked) done() // which were asked for when this stopped, and nobody is waiting for those now

    const tidy = (values: Record<string, unknown>) => { if (typeof values[by.as] === 'string') values[by.as] = (values[by.as] as string).trim() }
    const token = (request: IncomingMessage) => {
      for (const part of (request.headers.cookie ?? '').split(';')) { const at = part.indexOf('='); if (part.slice(0, at).trim() === cookie) return part.slice(at + 1).trim() }
      return ''
    }
    const who = (request: IncomingMessage) => {
      const said = token(request)
      if (!said) return 0
      const session = all<{ person: number; until: number }>('SELECT person, until FROM given_sessions WHERE hash = ?', hashed(said))[0]
      return session && session.until > Date.now() && person(session.person) ? session.person : 0
    }
    const set = (value: string, seconds: number) => ({ 'set-cookie': `${cookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}` })
    /** A new one at every sign-in, so nobody can have known it before. */
    function comes(id: number, request: IncomingMessage) {
      const now = Date.now(), said = secret()
      run('DELETE FROM given_sessions WHERE hash = ? OR until <= ?', hashed(token(request)), now)
      run('INSERT INTO given_sessions VALUES (?, ?, ?, ?)', hashed(said), id, now, now + days * DAY)
      run('DELETE FROM given_sessions WHERE person = ? AND hash NOT IN (SELECT hash FROM given_sessions WHERE person = ? ORDER BY since DESC, rowid DESC LIMIT ?)', id, id, SESSIONS)
      return set(said, days * DAY / 1000)
    }
    /** One for each at most: a new one ends the last. What was made and used stays until whoever it was for knows of it. `maker`: who hears that it was
     * used, until they know that, and 0 when that is nobody. */
    function link(id: number, byWhom: string, known: boolean, lasts: number, maker = 0): string {
      const now = Date.now(), said = secret()
      run('UPDATE given_links SET until = 0 WHERE person = ?', id)
      run('INSERT INTO given_links (hash, person, by_whom, made, until, known, maker) VALUES (?, ?, ?, ?, ?, ?, ?)', hashed(said), id, byWhom, now, now + lasts, Number(known), maker)
      run('DELETE FROM given_links WHERE known = 1 AND (used = 0 AND until <= ? OR used > 0 AND maker = 0)', now)
      run('DELETE FROM given_links WHERE person = ? AND id NOT IN (SELECT id FROM given_links WHERE person = ? ORDER BY id DESC LIMIT ?)', id, id, NOTICES)
      return said
    }
    run('DELETE FROM given_links WHERE person = 0')

    const GONE = JSON.stringify({ cannot: 'This link is of no use any more. A link works once, and not for long. Whoever gave it to you can make a new one.' })
    const asks = ({ name, type, options }: Field) => ({ name, type, options })
    async function enters(request: IncomingMessage, to: ServerResponse) {
      const said = await body(request)
      const key = typeof said?.link === 'string' && said.link.length <= 100 ? hashed(said.link) : ''
      const found = all<{ person: number; until: number; used: number }>('SELECT person, until, used FROM given_links WHERE hash = ?', key)[0]
      const none = !table.rows.length
      const up = signing.open && !none && !said?.link // nobody gave them a link, so they add themselves
      if (!up && (!found || found.used || found.until <= Date.now() || (found.person ? !person(found.person) : !none))) return say(to, 410, GONE)
      if (said.look === true) return say(to, 200, JSON.stringify(up ? { up: signing.fields.map(asks) } : found!.person ? { name: name(person(found!.person)) } : { first: signing.fields.map(asks) }))
      let id = up ? 0 : found!.person
      let start: Record<string, unknown> = {}
      if (!id) {
        const all = values(said.with ?? {}, signing.fields)
        if (typeof all === 'string') return say(to, 400, JSON.stringify({ cannot: all }))
        tidy(all)
        if (!all[by.as]) return say(to, 409, JSON.stringify({ refused: `Say the ${by.name}, as that is what you sign in with.` }))
        start = up ? all : { ...all, ...signing.first }
      }
      if (!up && run('UPDATE given_links SET used = ? WHERE hash = ? AND used = 0', Date.now(), key) !== 1) return say(to, 410, GONE) // somebody was faster
      if (!id) {
        if (!as(0, () => change(() => table.add(start as any)))) { run('UPDATE given_links SET used = 0 WHERE hash = ?', key); return say(to, 409, JSON.stringify({ refused: refusal.value })) }
        id = Math.max(...table.rows.map((r) => r.id))
      }
      const more = comes(id, request)
      changed()
      say(to, 200, '{"done":true}', more)
    }
    async function leaves(request: IncomingMessage, to: ServerResponse) {
      const id = who(request), said = await body(request)
      run('DELETE FROM given_sessions WHERE hash = ?', hashed(token(request)))
      if (id && said?.everywhere === true) { run('DELETE FROM given_sessions WHERE person = ?', id); run('UPDATE given_links SET until = 0 WHERE person = ? AND used = 0', id) }
      changed()
      say(to, 200, '{"done":true}', set('', 0))
    }
    async function knows(request: IncomingMessage, to: ServerResponse) {
      const id = who(request), said = await body(request)
      if (id && Number.isSafeInteger(said?.id)) { run('UPDATE given_links SET known = 1 WHERE id = ? AND person = ?', said.id, id); run('UPDATE given_links SET maker = 0 WHERE id = ? AND maker = ? AND used > 0', said.id, id) }
      changed()
      say(to, 200, '{"done":true}')
    }
    const posts: Record<string, typeof enters> = { '/given/enter': enters, '/given/leave': leaves, '/given/known': knows }
    return {
      who,
      async answers(request, to, path) {
        const post = request.method === 'POST' ? posts[path] : undefined
        if (post) {
          if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) say(to, 415, '{"cannot":"Send JSON."}')
          else await post(request, to)
          return true
        }
        if (request.method !== 'GET' || (path !== '/given/enter' && path !== '/given/enter.js')) return false
        const page = path === '/given/enter'
        say(to, 200, page ? PAGE : LOOKS, { 'content-type': `text/${page ? 'html' : 'javascript'}; charset=utf-8`, 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" })
        return true
      },
      news: (id) => ({
        in: id > 0, name: name(id && person(id)), anyone: table.rows.length > 0, open: signing.open,
        notices: id ? all<{ id: number; by_whom: string; made: number; used: number }>('SELECT id, by_whom, made, used FROM given_links WHERE person = ? AND known = 0 ORDER BY id', id).map((x) => ({ id: x.id, by: x.by_whom, made: new Date(x.made).toISOString(), used: x.used > 0 })) : [],
        came: id ? all<{ id: number; person: number; used: number }>('SELECT id, person, used FROM given_links WHERE maker = ? AND used > 0 ORDER BY id', id).filter((x) => person(x.person)).map((x) => ({ id: x.id, name: called_by(id, x.person) || 'Somebody', at: new Date(x.used).toISOString() })) : [],
      }),
      shut: (id, ask: any) => (id || (signing.open && ask?.do === 'add' && ask.set === signing.name) ? undefined : signing.only),
      made(id) {
        if (!signing.asked) return []
        const out = asked().map((r) => ({ id: r.id, name: called_by(id, r.id) || 'them', link: link(r.id, called_by(r.id, id) || 'Somebody who may invite', r.id === id, 7 * DAY, r.id === id ? 0 : id) }))
        if (out.length) { done(); changed() }
        return out
      },
      early: (ask: any) => (ask?.do === 'add' && ask.set === signing.name && !table.rows.length ? 'Nobody is here yet. The first one comes in by the link that the server says in its own window.' : ''),
      tidy(set, values) { if (set === signing.name) tidy(values) },
      first: () => (table.rows.length ? '' : link(0, '', true, HOUR)),
    }
  }
}

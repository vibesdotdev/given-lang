// Signing in. Who is asking is said by a cookie. A link that somebody made gets one: the first link of all, which the server says in its own window,
// or one that somebody who may invite got by a button. And so does whatever way there is for people to say who they are, such as a password, which is
// a plugin's and is in a file of its own. Nothing secret is kept, only a hash of it, and nothing of this is in what pages are sent, but for what is
// meant for that one person. What it is held to is in design/signing-in/README.md of Given.

import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { LOOKS, PAGE } from './enter'
import { change, never, refusal, view, type Row } from './given'
import { Guesses, place } from './guess'
import { proofs } from './proofs'
import { as, seen, signing, type Field } from './seam'
import { Busy, type Around, type Proof, type Signs } from './sign-in'

const HOUR = 3_600_000, DAY = 24 * HOUR
const SESSIONS = 20, NOTICES = 20
/** Tries that nobody waits for. Several people can be at one place. After `STOP` wrong ones in a row from browsers that someone never used, theirs is all that does. */
const FREE = 5, FREE_HERE = 20, STOP = 100
const LONGEST = 320 // letters of an email
const YEAR = 365 * DAY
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
      CREATE TABLE IF NOT EXISTS given_links (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, person INTEGER NOT NULL, by_whom TEXT NOT NULL, made INTEGER NOT NULL, until INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, known INTEGER NOT NULL DEFAULT 0, maker INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS given_proofs (person INTEGER NOT NULL, way TEXT NOT NULL, kept TEXT NOT NULL, since INTEGER NOT NULL, wrong INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (person, way));
      CREATE TABLE IF NOT EXISTS given_marks (hash TEXT PRIMARY KEY, person INTEGER NOT NULL, until INTEGER NOT NULL)`)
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
    const token = (request: IncomingMessage, name = cookie) => {
      for (const part of (request.headers.cookie ?? '').split(';')) { const at = part.indexOf('='); if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim() }
      return ''
    }
    const who = (request: IncomingMessage) => {
      const said = token(request)
      if (!said) return 0
      const session = all<{ person: number; until: number }>('SELECT person, until FROM given_sessions WHERE hash = ?', hashed(said))[0]
      return session && session.until > Date.now() && person(session.person) ? session.person : 0
    }
    const cooked = (name: string, value: string, seconds: number) => `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}`
    // A browser that someone came in with before has a mark. It lets nobody in, but guesses that come from elsewhere don't make it wait.
    const mark = `${cookie}-knows`
    const marked = (request: IncomingMessage, id: number) => { const said = token(request, mark); return !!said && all('SELECT 1 AS one FROM given_marks WHERE hash = ? AND person = ? AND until > ?', hashed(said), id, Date.now()).length > 0 }
    function marks(id: number, request: IncomingMessage): string[] {
      if (!proofs.length || marked(request, id)) return []
      const said = secret()
      run('DELETE FROM given_marks WHERE until <= ?', Date.now())
      run('INSERT INTO given_marks VALUES (?, ?, ?)', hashed(said), id, Date.now() + YEAR)
      run('DELETE FROM given_marks WHERE person = ? AND hash NOT IN (SELECT hash FROM given_marks WHERE person = ? ORDER BY until DESC, rowid DESC LIMIT ?)', id, id, SESSIONS)
      return [cooked(mark, said, YEAR / 1000)]
    }
    /** A new one at every sign-in, so nobody can have known it before. */
    function comes(id: number, request: IncomingMessage) {
      const now = Date.now(), said = secret()
      clears()
      run('DELETE FROM given_sessions WHERE hash = ? OR until <= ?', hashed(token(request)), now)
      run('INSERT INTO given_sessions VALUES (?, ?, ?, ?)', hashed(said), id, now, now + days * DAY)
      run('DELETE FROM given_sessions WHERE person = ? AND hash NOT IN (SELECT hash FROM given_sessions WHERE person = ? ORDER BY since DESC, rowid DESC LIMIT ?)', id, id, SESSIONS)
      return { 'set-cookie': [cooked(cookie, said, days * DAY / 1000), ...marks(id, request)] }
    }
    /** One for each at most: a new one ends the last. What was made and used stays until whoever it was for knows of it. `maker`: who hears that it was
     * used, until they know that, and 0 when that is nobody. */
    function link(id: number, byWhom: string, known: boolean, lasts: number, maker = 0): string {
      const now = Date.now(), said = secret()
      run('UPDATE given_links SET until = 0 WHERE person = ?', id)
      run('INSERT INTO given_links (hash, person, by_whom, made, until, known, maker) VALUES (?, ?, ?, ?, ?, ?, ?)', hashed(said), id, byWhom, now, now + lasts, Number(known), maker)
      run('DELETE FROM given_links WHERE known = 1 AND (used = 0 AND until <= ? OR used > 0 AND maker <= 0)', now)
      run('DELETE FROM given_links WHERE person = ? AND id NOT IN (SELECT id FROM given_links WHERE person = ? ORDER BY id DESC LIMIT ?)', id, id, NOTICES)
      return said
    }
    run('DELETE FROM given_links WHERE person = 0')

    const GONE = JSON.stringify({ cannot: 'This link is of no use any more. A link works once, and not for long. Whoever gave it to you can make a new one.' })
    const asks = (f: Field) => ({ name: f.name, type: f.type, options: f.options, ...(f.name === by.name && { fills: 'username' }) })

    // ---- saying who you are, by whatever way there is
    /** What is kept of those who left goes, at the start and whenever somebody comes in. Nobody could come in with it, as a number is never given again. */
    function clears() {
      const here = new Set((table.rows as any[]).map((r) => r.id))
      for (const { person: id } of all<{ person: number }>('SELECT DISTINCT person FROM given_proofs')) if (!here.has(id)) run('DELETE FROM given_proofs WHERE person = ?', id)
    }
    clears()
    const kept = (id: number, way: string) => all<{ kept: string; wrong: number }>('SELECT kept, wrong FROM given_proofs WHERE person = ? AND way = ?', id, way)[0]
    const has = (id: number) => proofs.some((p) => kept(id, p.name))
    const guesses = new Guesses(), places = new Guesses()
    const NOT = JSON.stringify({ refused: 'That isn\u2019t right.' }) // which of the two isn't, is not said
    const texts = (said: unknown, fields: { name: string }[]): Record<string, string> => Object.fromEntries(fields.map(({ name }) => { const x = (said as any)?.[name]; return [name, typeof x === 'string' ? x : ''] }))
    /** Which way was used, and what was said for it. */
    const used = (said: any, which: 'asks' | 'chooses'): { way: Proof; said: Record<string, string> } | undefined => { const way = proofs.find((p) => p.name === said?.way); return way && { way, said: texts(said, way[which]) } }
    const shows = (which: 'asks' | 'chooses') => proofs.map((p) => ({ way: p.name, asks: p[which] }))
    /** Asks a plugin whether this is right, when it isn't too soon. `as`: whom it is counted for. An answer of its own for "no" would tell who is known. */
    async function right(request: IncomingMessage, to: ServerResponse, said: any, id: number, as: string): Promise<boolean> {
      const it = used(said, 'asks')
      if (!it) { say(to, 400, '{"cannot":"There is no such way to sign in."}'); return false }
      const mine = id > 0 && marked(request, id)
      const key = mine ? `mark ${token(request, mark)}` : as, here = place(request.socket.remoteAddress)
      const wait = Math.max(guesses.wait(key, FREE), mine ? 0 : places.wait(here, FREE_HERE))
      if (wait) { say(to, 429, JSON.stringify({ cannot: `That was tried too often. Try again in ${wait < 90_000 ? `${Math.ceil(wait / 1000)} seconds` : `${Math.ceil(wait / 60_000)} minutes`}.` }), { 'retry-after': String(Math.ceil(wait / 1000)) }); return false }
      guesses.tries(key)
      if (!mine) places.tries(here)
      const was = id ? kept(id, it.way.name) : undefined
      let is: boolean | string
      try { is = await it.way.goes(it.said, was?.kept) } catch (e) {
        guesses.right(key, false)
        if (!mine) places.right(here, false)
        if (!(e instanceof Busy)) throw e
        say(to, 503, JSON.stringify({ cannot: e.message }))
        return false
      }
      // Somebody may have been removed, or have chosen another one, while this was worked out.
      const now = id && person(id) ? kept(id, it.way.name) : undefined
      if (is === false || !was || now?.kept !== was.kept || (!mine && now.wrong >= STOP)) {
        say(to, 409, NOT) // before it is counted, as writing that down takes a moment that only someone who is known would cost
        if (id && !mine) run('UPDATE given_proofs SET wrong = wrong + 1 WHERE person = ? AND way = ?', id, it.way.name)
        return false
      }
      guesses.right(key, true)
      if (!mine) places.right(here, false)
      run('UPDATE given_proofs SET kept = ?, wrong = 0 WHERE person = ? AND way = ?', typeof is === 'string' ? is : was.kept, id, it.way.name)
      return true
    }
    /** What to keep of what somebody chose, or an answer that says why not. */
    async function chosen(to: ServerResponse, said: any, about: string[]): Promise<{ way: string; keeps: string } | undefined> {
      const it = used(said, 'chooses')
      if (!it) { say(to, 400, '{"cannot":"There is no such way to sign in."}'); return }
      const wrong = it.way.wrong(it.said, about)
      if (wrong) { say(to, 409, JSON.stringify({ refused: wrong })); return }
      try { return { way: it.way.name, keeps: await it.way.keep(it.said) } } catch (e) { if (!(e instanceof Busy)) throw e; say(to, 503, JSON.stringify({ cannot: e.message })) }
    }
    /** From now on this is what someone shows. Whoever came in by another one before, or has a link, is out. */
    function keeps(id: number, { way, keeps }: { way: string; keeps: string }) {
      if (has(id)) ends(id)
      run('INSERT INTO given_proofs VALUES (?, ?, ?, ?, 0) ON CONFLICT (person, way) DO UPDATE SET kept = excluded.kept, since = excluded.since, wrong = 0', id, way, keeps, Date.now())
    }
    function ends(id: number) {
      run('DELETE FROM given_sessions WHERE person = ?', id)
      run('DELETE FROM given_marks WHERE person = ?', id)
      run('UPDATE given_links SET until = 0 WHERE person = ? AND used = 0', id)
    }
    const known = (what: string) => { const x = same(what); return x ? ((table.rows as any[]).find((r) => same(r[by.as]) === x)?.id ?? 0) as number : 0 }
    async function returns(request: IncomingMessage, to: ServerResponse, said: any) {
      const what = typeof said.who === 'string' && said.who.length <= LONGEST ? said.who : ''
      const id = known(what)
      if (!(await right(request, to, said.proof, id, `who ${same(what)}`))) return
      const more = comes(id, request)
      changed()
      say(to, 200, '{"done":true}', more)
    }
    /** Somebody who is signed in chooses another one, or their first. Who sits down at an open page doesn't know the one there was. */
    async function another(request: IncomingMessage, to: ServerResponse) {
      const id = who(request), said = await body(request)
      if (!id || !proofs.length) return say(to, 409, JSON.stringify({ refused: 'You have to be signed in for that.' }))
      if (has(id) && !(await right(request, to, said?.old, id, `another ${id}`))) return
      const is = await chosen(to, said?.proof, about(person(id)))
      if (!is) return
      if (who(request) !== id) return say(to, 409, JSON.stringify({ refused: 'You have to be signed in for that.' })) // signed out, or removed, while that was worked out
      keeps(id, is)
      const more = comes(id, request)
      changed()
      say(to, 200, '{"done":true}', more)
    }
    const about = (values: any): string[] => signing.fields.concat(by, called).map((f) => values?.[f.as]).filter((x) => typeof x === 'string').concat(app)
    async function enters(request: IncomingMessage, to: ServerResponse) {
      const said = await body(request)
      if (proofs.length && !said?.link && typeof said?.who === 'string') return returns(request, to, said)
      const key = typeof said?.link === 'string' && said.link.length <= 100 ? hashed(said.link) : ''
      const found = all<{ person: number; until: number; used: number; maker: number }>('SELECT person, until, used, maker FROM given_links WHERE hash = ?', key)[0]
      const none = !table.rows.length
      const up = signing.open && !none && !said?.link // nobody gave them a link, so they add themselves
      const me = who(request)
      if (proofs.length && !said?.link && said?.look === true && (me || !none)) {
        return say(to, 200, JSON.stringify(me ? { another: shows('chooses'), old: has(me) ? shows('asks') : undefined, name: name(person(me)) } : { in: { ...asks(by) }, asks: shows('asks'), ...(signing.open && { up: signing.fields.map(asks), chooses: shows('chooses') }) }))
      }
      if (!up && (!found || found.used || found.until <= Date.now() || (found.person ? !person(found.person) : !none))) return say(to, 410, GONE)
      // Who has a way to come back needn't choose another. "given run" makes links to try an app with, and those ask nothing.
      const had = !!found?.person && has(found.person), must = proofs.length > 0 && !had && found?.maker !== -1
      if (said.look === true) return say(to, 200, JSON.stringify({ ...(up ? { up: signing.fields.map(asks) } : found!.person ? { name: name(person(found!.person)) } : { first: signing.fields.map(asks) }), ...(proofs.length && found?.maker !== -1 && { chooses: shows('chooses'), must }) }))
      let id = up ? 0 : found!.person
      let start: Record<string, unknown> = {}
      if (!id) {
        const all = values(said.with ?? {}, signing.fields)
        if (typeof all === 'string') return say(to, 400, JSON.stringify({ cannot: all }))
        tidy(all)
        if (!all[by.as]) return say(to, 409, JSON.stringify({ refused: `Say the ${by.name}, as that is what you sign in with.` }))
        start = up ? all : { ...all, ...signing.first }
      }
      // This takes a moment, and all that is looked at below is as it is after it.
      const is = said.proof || must ? await chosen(to, said.proof, about(id ? person(id) : start)) : undefined
      if ((said.proof || must) && !is) return
      if (id && !person(id)) return say(to, 410, GONE)
      if (up ? !table.rows.length : !id && table.rows.length) return say(to, 410, GONE)
      if (!up && run('UPDATE given_links SET used = ? WHERE hash = ? AND used = 0', Date.now(), key) !== 1) return say(to, 410, GONE) // somebody was faster
      if (!id) {
        if (!as(0, () => change(() => table.add(start as any)))) { run('UPDATE given_links SET used = 0 WHERE hash = ?', key); return say(to, 409, JSON.stringify({ refused: refusal.value })) }
        id = Math.max(...table.rows.map((r) => r.id))
      }
      if (is) keeps(id, is)
      else run('UPDATE given_proofs SET wrong = 0 WHERE person = ?', id)
      const more = comes(id, request)
      changed()
      say(to, 200, '{"done":true}', more)
    }
    async function leaves(request: IncomingMessage, to: ServerResponse) {
      const id = who(request), said = await body(request)
      run('DELETE FROM given_sessions WHERE hash = ?', hashed(token(request)))
      if (id && said?.everywhere === true) ends(id)
      changed()
      say(to, 200, '{"done":true}', { 'set-cookie': cooked(cookie, '', 0) })
    }
    async function knows(request: IncomingMessage, to: ServerResponse) {
      const id = who(request), said = await body(request)
      if (id && Number.isSafeInteger(said?.id)) { run('UPDATE given_links SET known = 1 WHERE id = ? AND person = ?', said.id, id); run('UPDATE given_links SET maker = 0 WHERE id = ? AND maker = ? AND used > 0', said.id, id) }
      changed()
      say(to, 200, '{"done":true}')
    }
    const posts: Record<string, typeof enters> = { '/given/enter': enters, '/given/leave': leaves, '/given/known': knows, '/given/another': another }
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
        in: id > 0, name: name(id && person(id)), anyone: table.rows.length > 0, open: signing.open, proves: proofs.length > 0, has: id > 0 && has(id),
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

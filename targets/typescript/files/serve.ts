// The server. It has the rules, keeps everything in one SQLite file, tells each page what it shows, and makes the changes that pages ask for.
// How they talk is in design/targets/server.md of Given. It only answers this computer. Who is asking is said by sign.ts, where
// people sign in, and is nobody otherwise.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import './index'
import { broken, change, connect, keep, refusal, removedHere, startClock, unkept, would, type Row, type Store } from './given'
import { adds, as, changes, kept, presses, words, type Field } from './seam'
import { sqlite } from './store'
import type { Around, Link, Signs } from './sign-in'
import { among, looks, NOTHING, reaches, sees, there, type Look } from './who'

// ---- keeping things

type Database = Parameters<typeof sqlite>[0]
async function opened(file: string): Promise<Database> {
  if ('Bun' in globalThis) { const { Database } = await import('bun:sqlite' as string); return new Database(file) }
  const warn = process.emitWarning // Node says each time that its SQLite is new
  process.emitWarning = () => {}
  try { const { DatabaseSync } = await import('node:sqlite'); return new DatabaseSync(file) as unknown as Database } finally { process.emitWarning = warn }
}
const q = (name: string) => `"${name.replaceAll('"', '""')}"`
const column = (f: Field) => f.as.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const value = (x: unknown) => (typeof x === 'string' ? `'${x.replaceAll("'", "''")}'` : String(Number(x)))
const OURS: Record<Field['type'], string> = { flag: 'boolean', number: 'number', ref: 'number', text: 'string', date: 'string', choice: 'string' }
/** Makes the tables that aren't there, and the columns that a new sentence asks for. AUTOINCREMENT is what keeps an id from being used twice. */
function made(db: Database) {
  for (const { name, table, fields, single } of kept) {
    const has = (db.prepare(`PRAGMA table_info(${q(name)})`).all() as { name: string }[]).map((c) => c.name)
    const columns = fields.map((f) => [column(f), `${q(column(f))} ${OURS[f.type] === 'string' ? 'TEXT' : 'INTEGER'} NOT NULL DEFAULT ${value((table.blank as any)[f.as])}`] as const)
    if (!has.length) {
      db.exec(`CREATE TABLE ${q(name)} (${['id INTEGER PRIMARY KEY AUTOINCREMENT', ...columns.map(([, c]) => c)].join(', ')})`)
      if (single) for (const row of table.start as any[]) db.exec(`INSERT INTO ${q(name)} (${['id', ...columns.map(([c]) => q(c))].join(', ')}) VALUES (${[row.id, ...fields.map((f) => value(row[f.as]))].join(', ')})`)
    } else for (const [c, how] of columns) if (!has.includes(c)) db.exec(`ALTER TABLE ${q(name)} ADD COLUMN ${how}`)
  }
}
async function keeping(db: Database, file: string): Promise<Store> {
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = FULL')
  db.exec('PRAGMA busy_timeout = 5000')
  made(db)
  const store = sqlite(db)
  for (const k of kept) keep('given', k.table, k.name) // in one place, so that a change is there as a whole or not at all
  connect('given', store)
  // What was kept under other sentences can be of another kind by now, and nothing here could go by that.
  for (const { name, table, fields } of kept) for (const f of fields) {
    const odd = table.rows.find((r: any) => typeof r[f.as] !== OURS[f.type] || (f.options && !f.options.includes(r[f.as]))) as any
    if (odd) throw new Error(`${file} has "${f.name}" of ${name} ${odd.id} as ${JSON.stringify(odd[f.as])}, and the sentences say now that it is a ${f.options ? `choice of ${f.options.join(', ')}` : f.type}. Change it there, or start with another file.`)
  }
  for (const b of broken()) console.error(`${b.n} of what is in ${file} already break${b.n === 1 ? 's' : ''} statement ${b.statement}: ${b.why}`)
  return store
}

// ---- what a page asks for

type Values = Record<string, unknown>
type Asked = { do?: unknown; set?: unknown; id?: unknown; with?: unknown; button?: unknown }
type Answer = { done: true; removed?: { set: string; id: number }[]; links?: Link[] } | { refused: string; statement: string } | { gone: string } | { over: string } | { cannot: string } | { failed: string }
const isDay = (x: string) => x === '' || (/^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x))
const fits = (f: Field, x: unknown) =>
  typeof x === OURS[f.type] && (f.type === 'ref' ? Number.isSafeInteger(x) && (x as number) >= 0 : f.type === 'date' ? isDay(x as string) : f.type === 'choice' ? f.options!.includes(x as string) : true)
const isObject = (x: unknown): x is Values => typeof x === 'object' && x !== null && !Array.isArray(x)

let signs: Signs | undefined

/** What was said, as the code here calls it, or what is wrong with it. What they can't see is a link to nothing, as it is after that was removed. */
function values(by: number, said: unknown, fields: Field[]): Values | string {
  if (!isObject(said)) return '"with" has to say what each field is.'
  const out: Values = {}
  for (const [name, x] of Object.entries(said)) {
    const f = fields.find((y) => y.name === name)
    if (!f) return `${JSON.stringify(name)} can't be said here.`
    if (f.type === 'number' && unkept(x)) return unkept(x)
    if (!fits(f, x)) return `${JSON.stringify(name)} can't be ${JSON.stringify(x)?.slice(0, 60)}.`
    out[f.as] = f.to && !reaches(by, f.to, x as number) ? 0 : x
  }
  return out
}
/** Does it, or with `dry` only finds out what would come of it. Of what goes away, only what they could see is said. */
function went(by: number, dry: boolean, work: () => void): Answer {
  const before = sees(by)
  const gone = as(by, () => (dry ? would(work) : change(work) && removedHere))
  if (!gone) return { refused: refusal.value, statement: refusal.statement }
  const removed = before.flatMap(({ list, ids }) => ids.filter((id) => gone(list.table, id)).map((id) => ({ set: list.name, id })))
  return { done: true, ...(removed.length && { removed }) }
}
/** Only what the page has a form, a box or a button for can be asked for, by whoever can see what it is about. */
function answered(by: number, ask: unknown, dry: boolean): Answer {
  if (!isObject(ask)) return { cannot: 'Nothing was asked.' }
  const { do: what, set, id, with: said, button } = ask as Asked
  const forms = adds.filter((a) => a.name === set)
  if (what === 'add' && forms.length) {
    const all = values(by, said, forms.flatMap((f) => f.fields))
    if (typeof all !== 'string') signs?.tidy(set as string, all)
    return typeof all === 'string' ? { cannot: all } : went(by, dry, () => forms[0]!.table.add(all as any))
  }
  const boxes = changes.filter((c) => c.name === set)
  if (what === 'set' && boxes.length) {
    const all = values(by, said, boxes.map((b) => b.field))
    if (typeof all === 'string') return { cannot: all }
    signs?.tidy(set as string, all)
    if (!reaches(by, set as string, id as number)) return { gone: words.gone }
    for (const field of Object.keys(all)) { const its = boxes.filter((b) => b.field.as === field); if (!its.some((b) => !b.only || among(by, b.only, id as number))) return { over: its[0]!.over! } }
    return went(by, dry, () => boxes[0]!.table.set((r) => r.id === id, all as any))
  }
  const b = what === 'press' ? presses.find((p) => p.name === button) : undefined
  if (!b) return { cannot: 'The page has nothing that asks for this.' }
  if (b.set && !reaches(by, b.list, id as number)) return { gone: words.gone }
  if (b.set && !among(by, b.set, id as number)) return { over: b.over ?? words.gone }
  return went(by, dry, () => void b.press(id as number))
}

// ---- telling pages

type News = { text: string; turn: number }
/** What each person was last sent, for each thing they look at. It has a name and a number of its own for each of them: one number for everybody would tell that
 * something hidden has changed, and a page has to know that somebody else's news isn't older because its number is lower. */
const seen = new Map<number, { run: string; turn: number; of: Map<string, News> }>()
const LOOKS = 20 // how many of those are remembered. One that isn't gets a later number, which does no harm
function news(id: number, look: Look): News {
  const shut = signs?.shut(id) // whatever they look for, they are told the same
  const text = JSON.stringify({ ...(shut ? { me: 0, world: {}, sets: {}, numbers: {} } : there(id, look)), ...(signs && { signing: signs.news(id) }) }), key = shut ? '' : JSON.stringify(look)
  const mine = seen.get(id) ?? { run: crypto.randomUUID(), turn: 0, of: new Map() }
  seen.set(id, mine)
  const was = mine.of.get(key)
  const now = was?.text === text ? was : { text, turn: ++mine.turn }
  mine.of.delete(key) // so that the ones asked for last are at the end
  mine.of.set(key, now)
  if (mine.of.size > LOOKS) mine.of.delete(mine.of.keys().next().value!)
  return now
}
const said = (id: number, n: News) => `"run":"${seen.get(id)!.run}","turn":${n.turn},"view":${n.text}`
const latest = (id: number, look: Look) => said(id, news(id, look))

type Follower = { id: number; look: Look; from: IncomingMessage; to: ServerResponse; text: string }
const followers = new Set<Follower>()
const MOST = 1000
/** Who signed out or was removed, or whose time is up, is told so. The page asks again, as nobody. */
const left = (f: Follower) => who(f.from) !== f.id && !!f.to.end('event: over\ndata: \n\n')
/** `had`: what was worked out for others who look at the same. */
function told(f: Follower, had = new Map<string, News>()) {
  if (left(f)) return
  if (f.to.writableNeedDrain) return // it reads slower than things change, so it only gets the last of them, from "drain"
  const key = `${f.id} ${JSON.stringify(f.look)}`
  const n = had.get(key) ?? news(f.id, f.look)
  had.set(key, n)
  if (n.text === f.text) return
  f.text = n.text
  f.to.write(`data: {${said(f.id, n)}}\n\n`)
}
let due = false
function changed() {
  if (due) return
  due = true
  setImmediate(() => { due = false; const had = new Map<string, News>(); for (const f of followers) told(f, had) })
}
/** The id of who is asking, or 0 for nobody. It never goes by an id that a browser sent. */
let who: (request: IncomingMessage) => number = () => 0

// ---- over HTTP

/** All that is here and not of the app, however somebody writes it. */
function beside(path: string): boolean {
  try { path = decodeURIComponent(path) } catch { /* then as it stands */ }
  return /^[\\/]*given([\\/]|$)/i.test(path)
}
/** The pages among it that a link from elsewhere may open, written exactly like this. Such a page is the same for everybody, and opening it changes nothing. */
const OPENS = ['/given/enter']
/** Only this computer, and only a page that came from here: another site that is open in the same browser can send requests too. It may have a link to a
 * page of this, though. `opens`: this asks for no more than that, which is the same for everybody and changes nothing. */
function stranger(request: IncomingMessage, opens: boolean): string {
  const { host = '', origin } = request.headers
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return 'This only answers this computer.'
  if (origin !== undefined && origin !== `http://${host}`) return 'This was asked by another site.'
  if (opens && request.headers['sec-fetch-mode'] === 'navigate' && request.headers['sec-fetch-dest'] === 'document') return ''
  const from = request.headers['sec-fetch-site']
  return from && from !== 'same-origin' && from !== 'none' ? 'This was asked by another site.' : ''
}
const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
const say = (to: ServerResponse, code: number, text: string, more: Record<string, string> = {}) => { to.writeHead(code, { ...HEADERS, 'content-type': 'application/json; charset=utf-8', ...more }).end(text) }
const BIGGEST = 1 << 20
/** What was sent, when it is JSON and not too much. What is too much is still taken in, and forgotten, up to a point: whoever sends it wouldn't hear why
 * if this hung up first. */
export async function body(request: IncomingMessage): Promise<any> {
  let text = '', size = 0
  request.setEncoding('utf8')
  for await (const part of request) { size += (part as string).length; if (size > 16 * BIGGEST) break; if (size > BIGGEST) text = ''; else text += part }
  if (size > BIGGEST) throw new Unread(413, 'That is too much at once.')
  try { return JSON.parse(text) } catch { throw new Unread(400, 'That is not JSON.') }
}
/** Something that nobody's page sends, which is no fault of this server. */
class Unread extends Error {
  code: number
  constructor(code: number, why: string) { super(why); this.code = code }
}
const lookSaid = (text: string | null) => { try { return text === null ? NOTHING : looks(JSON.parse(text)) } catch { return undefined } }
const NO_LOOK = { cannot: 'The page has nothing to look for like this.' }
/** What was answered to what was asked with the same `once`, for whoever asks again because the answer never came. */
const before = new Map<string, Answer>()
async function asked(request: IncomingMessage, to: ServerResponse, by: number) {
  if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) return say(to, 415, '{"cannot":"Send JSON."}')
  const said = await body(request)
  const dry = said?.dry === true
  const once = !dry && typeof said?.once === 'string' && said.once.length <= 100 ? `${by} ${said.once}` : ''
  const look = looks(said?.look)
  if (!look) return say(to, 400, JSON.stringify(NO_LOOK))
  let answer = once ? before.get(once) : undefined
  if (!answer) {
    try {
      const early = signs?.early(said?.ask)
      const shut = signs?.shut(by, said?.ask) // asked once, of whoever asks: what follows from it is asked by nobody
      answer = early ? { over: early } : shut ? { refused: shut.why, statement: shut.statement } : answered(by, said?.ask, dry)
      if (once) { before.set(once, answer); if (before.size > 1000) before.delete(before.keys().next().value!) } // without the links, which nothing keeps
      const links = !dry && 'done' in answer ? signs?.made(by) : undefined
      if (links?.length) answer = { ...(answer as { done: true }), links }
    } catch (e) { before.delete(once); console.error(e); answer = { failed: words.failed } } // what went wrong is for whoever runs this
  }
  say(to, 'done' in answer ? 200 : 'cannot' in answer ? 400 : 'failed' in answer ? 500 : 409, `{${JSON.stringify(answer).slice(1, -1)},${latest(who(request), look)}}`) // who may have removed themselves by it
}
function follows(from: IncomingMessage, to: ServerResponse, id: number, look: Look) {
  if (followers.size >= MOST) return say(to, 503, '{"cannot":"Too many pages are open."}')
  to.writeHead(200, { ...HEADERS, 'content-type': 'text/event-stream', connection: 'keep-alive', 'x-accel-buffering': 'no' })
  const f = { id, look, from, to, text: '' }
  followers.add(f)
  to.on('close', () => followers.delete(f)).on('drain', () => told(f)).on('error', () => followers.delete(f))
  told(f)
}
const KINDS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }
/** No other site can put it in a frame, where somebody could be made to press a button that they don't see. */
const PAGE = { 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" }
/** `asks`: whoever asks wants a page, and not a picture or a script that is missing. */
function file(folder: string, path: string, asks: boolean, to: ServerResponse) {
  const top = resolve(folder)
  try {
    let at = join(top, decodeURIComponent(path))
    if (!(at + sep).startsWith(top + sep)) throw new Error()
    if (!existsSync(at) || statSync(at).isDirectory()) { if (path !== '/' && !asks) throw new Error(); at = join(top, 'index.html') } // each address of the app is the same page, which knows what is there
    to.writeHead(200, { ...HEADERS, ...PAGE, 'content-type': KINDS[extname(at)] ?? 'application/octet-stream' }).end(readFileSync(at))
  } catch { say(to, 404, '{"cannot":"There is nothing here."}') }
}

export type Settings = {
  port: number
  /** The SQLite file, which is made when it isn't there. */
  file: string
  /** A folder with the page as it was built, when this hands that out too. */
  page?: string
  /** How people sign in: sign.ts. Without it everyone is nobody. */
  signs?: (around: Around) => Signs
  /** Who is asking, for a program that tries this one. It is never what a browser says. */
  who?: (request: IncomingMessage) => number
  /** Anything else to answer, before the rest. Says whether it did. */
  more?: (request: IncomingMessage, to: ServerResponse, path: string) => Promise<boolean>
}
/** Starts it. `clock`: whether things happen by themselves as time passes. */
export async function serve({ port, file: keeps, page, signs: signing, who: says, more }: Settings, clock = true): Promise<{ store: Store; kept: { name: string; table: { rows: Row[] } }[]; signs?: Signs }> {
  const db = await opened(keeps)
  const store = await keeping(db, keeps)
  signs = signing?.({ db, say, body, values: (said, fields) => values(0, said, fields), changed })
  who = says ?? signs?.who ?? who
  const server = createServer((request, to) => {
    void (async () => {
      const { pathname: path, searchParams } = new URL((request.url ?? '/').replace(/^\/+/, '/'), 'http://x')
      const mine = beside(path)
      const opens = request.method === 'GET' && (mine ? OPENS.includes(request.url!) : !!page)
      const no = stranger(request, opens)
      if (no) return say(to, 403, JSON.stringify({ cannot: no }))
      if (more && (await more(request, to, path))) return
      if (signs && (await signs.answers(request, to, path))) return
      const how = `${request.method} ${path}`
      const by = who(request)
      if (how === 'POST /given/ask') return asked(request, to, by)
      if (how === 'GET /given/view' || how === 'GET /given/changes') {
        const look = lookSaid(searchParams.get('look'))
        if (!look) return say(to, 400, JSON.stringify(NO_LOOK))
        return how === 'GET /given/view' ? say(to, 200, `{${latest(by, look)}}`) : follows(request, to, by, look)
      }
      if (page && request.method === 'GET' && !mine) return file(page, path, (request.headers.accept ?? '').includes('text/html'), to)
      say(to, 404, '{"cannot":"There is nothing here."}')
    })().catch((e) => { if (e instanceof Unread && !to.headersSent) return say(to, e.code, JSON.stringify({ cannot: e.message }), { connection: 'close' }); if (request.readableAborted) return; console.error(e); if (!to.headersSent) say(to, 500, JSON.stringify({ failed: words.failed })); else to.destroy() })
  })
  server.headersTimeout = 10_000
  server.requestTimeout = 30_000 // nobody holds a place by never finishing what they ask
  setInterval(() => { for (const f of followers) if (!left(f) && !f.to.writableNeedDrain) f.to.write('event: still\ndata: \n\n') }, 15_000).unref()
  refusal.subscribe(changed) // which hears of every change, whoever made it
  if (clock) startClock()
  await new Promise<void>((ready, fail) => server.once('error', fail).listen(port, '127.0.0.1', ready))
  return { store, kept, signs }
}

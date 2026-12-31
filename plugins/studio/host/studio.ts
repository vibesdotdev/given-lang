// given-studio [folder|file]: shows the app that Given made, lets you pick or create a project, set up AI, design a new app, and turn comments into changes.
//
// This server can have an AI write code that then runs, so it is careful about who asks:
// - it only listens on this computer, and only answers to its own name (another name could be a page from elsewhere)
// - every request to the API has the secret of this start, which only the person's own tab gets
// - the app is at another address (another origin), so its pages can't read the studio's page or the secret
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import type { Place, State } from './state.ts'
import { Given } from './work.ts'
import { openDesktop } from './desktop.ts'
import { PORTS } from './ports.mjs'
import { isHere, Proxy } from './proxy.ts'

const USAGE = `given-studio [folder|file] see the app in this folder (or pick/create one), and say what should be different

With no folder, opens a project picker to select or create a Given project.
If no AI is configured yet, sets up your AI/ACP integration first.
If the folder has no main.given, runs the interactive design flow.
It opens in Vibes Desktop, and installs that when you have Vibes and not the desktop.

--browser                  only show the address, for your browser
--port 4680                the same, at this port; the app is shown at the one after it
GIVEN_PROGRAM              the given to use, when it isn't simply "given"`

const words = process.argv.slice(2)
const taken = (name: string) => { const i = words.indexOf(name); return i < 0 ? '' : (words.splice(i, 2)[1] ?? '') }
if (words.includes('--help') || words.includes('-h')) { console.log(USAGE); process.exit(0) }
const wanted = Number(taken('--port')) || 0
const inBrowser = words.includes('--browser') || !!wanted
if (words.includes('--browser')) words.splice(words.indexOf('--browser'), 1)
if (words.length > 1 || words[0]?.startsWith('-')) { console.error(USAGE); process.exit(2) }

const startDir = realpathSync(process.cwd())
let initialFolder = ''
let initialFile = ''
if (words[0]) {
  const target = resolve(words[0])
  if (existsSync(target) && statSync(target).isFile()) {
    initialFolder = realpathSync(dirname(target))
    initialFile = basename(target)
  } else if (target.endsWith('.given') && !existsSync(target)) {
    const parent = dirname(target)
    if (!existsSync(parent)) mkdirSync(parent, { recursive: true })
    initialFolder = realpathSync(parent)
    initialFile = basename(target)
  } else {
    if (!existsSync(target)) mkdirSync(target, { recursive: true })
    initialFolder = realpathSync(target)
  }
}

const dist = import.meta.dirname
const hashed = createHash('sha256').update(initialFolder || startDir).digest()
const secret = randomBytes(32).toString('base64url')
let origin = ''
/** The desktop's own page. Its address is another one at every start, so it is known once that page has shown the secret. */
const guests = new Set<string>()
const mayAsk = () => [origin, ...guests]
const canBeGuest = (from: string) => !inBrowser && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(from) && from !== proxy.origin && !given.state.app.places.some((p) => URL.canParse(p.at) && new URL(p.at).port === new URL(from).port)

const stateDir = join(process.env.XDG_STATE_HOME || join(homedir(), '.local/state'), 'given-studio')
const proxy = new Proxy(readFileSync(join(dist, 'point.js'), 'utf8'), mayAsk)
const given: Given = new Given(initialFolder, startDir, process.env.GIVEN_PROGRAM || 'given', changed, async (places) => {
  const all: Place[] = await Promise.all(places.map(async (p) => ({ ...p, page: await isPage(p.at) })))
  // The same one as before, when it is still there. Otherwise where people start.
  const was = given.state.app.look
  const look = (all.find((p) => p.page && p.name === was) ?? all.find((p) => p.page && p.opens) ?? all.find((p) => p.page))?.name ?? ''
  return { places: all, look, url: show(all, look) }
}, stateDir, initialFile)

/** Points the proxy at one of the places. Its address in the studio, or nothing when there is no page. */
function show(places: Place[], name: string): string {
  const p = places.find((x) => x.page && x.name === name)
  if (!p) { proxy.app = null; return '' }
  const u = new URL(p.at)
  proxy.app = u
  return `${proxy.origin}${u.pathname}${u.search}${u.hash}`
}
/** Given only says where the app is, so whether that is a page is found out by looking. */
async function isPage(at: string): Promise<boolean> {
  if (!URL.canParse(at) || !isHere(new URL(at))) return false
  if (at.startsWith('https:')) return true
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(at, { headers: { accept: 'text/html' }, redirect: 'manual', signal: AbortSignal.timeout(5000) })
      await r.body?.cancel()
      return (r.status >= 300 && r.status < 400) || !!r.headers.get('content-type')?.includes('text/html')
    } catch { await new Promise((next) => setTimeout(next, 250)) }
  }
  return false
}

// Everybody who looks gets everything whenever something is different. It is small, and nobody can miss a part of it.
const watching = new Set<ServerResponse>()
let soon: NodeJS.Timeout | null = null
function changed() { soon ??= setTimeout(() => { soon = null; const line = `${JSON.stringify(given.state)}\n`; for (const w of watching) w.write(line) }, 30) }
setInterval(() => { for (const w of watching) w.write('\n') }, 15000).unref()

const FILES: Record<string, string> = { '/': 'page.html', '/page.js': 'page.js', '/page.css': 'page.css', '/fonts/inter.woff2': 'fonts/inter.woff2', '/fonts/newsreader.woff2': 'fonts/newsreader.woff2', '/fonts/jetbrains-mono.woff2': 'fonts/jetbrains-mono.woff2' }
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' }

const right = Buffer.from(`Bearer ${secret}`)
const knows = (q: IncomingMessage) => { const said = Buffer.from(q.headers.authorization ?? ''); return said.length === right.length && timingSafeEqual(said, right) }

function browse(rawDir: string) {
  const dir = resolve(rawDir || startDir || homedir())
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return { error: `There is no folder ${dir}.` }
  let real = dir
  try { real = realpathSync(dir) } catch { /* keep */ }
  const parent = dirname(real)
  const dirs: { name: string; path: string; hasProject: boolean }[] = []
  const files: string[] = []
  try {
    for (const e of readdirSync(real, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue
      if (e.isDirectory()) {
        const full = join(real, e.name)
        dirs.push({ name: e.name, path: full, hasProject: existsSync(join(full, 'main.given')) })
      } else if (e.isFile() && e.name.endsWith('.given')) {
        files.push(e.name)
      }
    }
  } catch (e) { return { error: `I can't read ${real}: ${(e as Error).message}` } }
  dirs.sort((a, b) => Number(b.hasProject) - Number(a.hasProject) || a.name.localeCompare(b.name))
  files.sort((a, b) => (a === 'main.given' ? -1 : b === 'main.given' ? 1 : a.localeCompare(b)))
  return { dir: real, parent: parent !== real ? parent : '', hasProject: existsSync(join(real, 'main.given')), dirs, files }
}

const server = http.createServer(async (q, a) => {
  const say = (code: number, o: unknown) => a.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o))
  a.setHeader('x-content-type-options', 'nosniff')
  a.setHeader('referrer-policy', 'no-referrer')
  a.setHeader('cross-origin-resource-policy', 'same-origin')
  a.setHeader('cache-control', 'no-store')
  if (`http://${q.headers.host}` !== origin) return say(421, { why: `The studio is only at ${origin}` })
  const from = q.headers.origin
  const url = new URL(q.url!, origin)

  if (!url.pathname.startsWith('/api/')) {
    const file = q.method === 'GET' ? FILES[url.pathname] : undefined
    if (!file || !existsSync(join(dist, file))) return say(404, { why: 'There is nothing here.' })
    a.setHeader('content-security-policy', `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: data:; connect-src 'self'; frame-src ${proxy.origin}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`)
    a.setHeader('x-frame-options', 'DENY')
    a.setHeader('cross-origin-opener-policy', 'same-origin')
    return a.writeHead(200, { 'content-type': TYPES[extname(file)] }).end(readFileSync(join(dist, file)))
  }

  // A browser says where a request comes from. The app's own pages are somewhere else, and get no further than this.
  if (from ? !mayAsk().includes(from) && !canBeGuest(from) : /^(cross-site|same-site)$/.test(String(q.headers['sec-fetch-site'] ?? ''))) return say(403, { why: 'This may only be asked from the studio.' })
  if (from && from !== origin) {
    a.setHeader('access-control-allow-origin', from)
    a.setHeader('vary', 'origin')
    a.setHeader('cross-origin-resource-policy', 'cross-origin')
    if (q.method === 'OPTIONS') return a.writeHead(204, { 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST', ...(q.headers['access-control-request-private-network'] ? { 'access-control-allow-private-network': 'true' } : {}) }).end()
  }
  if (!knows(q)) return say(401, { why: 'This is from an earlier start of the studio.' })
  if (from && from !== origin) guests.add(from)

  if (q.method === 'GET' && url.pathname === '/api/events') {
    a.writeHead(200, { 'content-type': 'application/x-ndjson' }).write(`${JSON.stringify(given.state)}\n`)
    watching.add(a)
    return a.on('close', () => watching.delete(a))
  }
  if (q.method === 'GET' && url.pathname === '/api/shot') return shot(url.searchParams.get('of') ?? '', a, say)
  if (q.method !== 'POST' || !q.headers['content-type']?.startsWith('application/json')) return say(405, { why: 'The studio doesn’t know this.' })

  const o = await body(q)
  if (!o) return say(400, { why: 'That is too long, or can’t be read.' })
  const text = (x: unknown, most: number) => String(x ?? '').replace(/[\0-\x08\x0b-\x1f\x7f]/g, '').trim().slice(0, most)
  switch (url.pathname) {
    case '/api/ai': {
      const mode = o.mode === 'acp' ? 'acp' : 'command'
      const cmd = text(o.command, 1000)
      const model = text(o.model, 200)
      const why = await given.saveAi(mode, cmd, model)
      if (why) return say(400, { why })
      break
    }
    case '/api/browse': {
      const res = browse(text(o.dir, 2000))
      if ('error' in res) return say(400, { why: res.error })
      return say(200, res)
    }
    case '/api/project': {
      const raw = text(o.path, 2000)
      if (!raw) return say(400, { why: 'Enter a folder path.' })
      const resolved = resolve(startDir, raw.replace(/^~(?=\/|$)/, homedir()))
      let dir = resolved
      let file = text(o.file, 500)
      if (existsSync(resolved) && statSync(resolved).isFile()) {
        dir = dirname(resolved)
        file = basename(resolved)
      }
      proxy.app = null
      const why = await given.openFolder(dir, o.create === true, file)
      if (why) return say(400, { why })
      break
    }
    case '/api/init': {
      const description = text(o.description, 8000)
      if (!description) return say(400, { why: 'Describe what you want to build.' })
      void given.init(description)
      break
    }
    case '/api/select-file': {
      given.selectFile(text(o.file, 500))
      break
    }
    case '/api/comment': {
      const said = text(o.words, 4000)
      if (!said) return say(400, { why: 'Write what should be different.' })
      given.comment(said, text(o.about, 20000)); break
    }
    case '/api/answer': if (!given.answer(Number(o.id), o.yes === true, text(o.words, 5000))) return say(409, { why: 'That was answered already.' }); break
    case '/api/reply': void given.reply(Array.isArray(o.answers) ? o.answers.map((x) => text(x, 4000)) : []); break
    case '/api/forget': given.forget(Number(o.id)); break
    case '/api/again': void given.again(); break
    case '/api/leave': given.leave(); break
    case '/api/stop': given.stop(); break
    case '/api/start': void given.start(); break
    case '/api/build': void given.build(); break
    case '/api/look': { const app = given.state.app; const name = String(o.name); app.url = show(app.places, name); app.look = app.url && name; changed(); break }
    default: return say(404, { why: 'The studio doesn’t know this.' })
  }
  say(200, {})
})

/** A picture that goes with a check that isn't right. Only the ones that Given named, and only in the app's folder. */
function shot(of: string, a: ServerResponse, say: (code: number, o: unknown) => unknown) {
  const folder = given.currentFolder()
  const named = (given.state as State).work?.checks?.wrong.some((x) => x.shot === of)
  if (!folder || !named) return say(404, { why: 'There is no such picture.' })
  const root = realpathSync(folder)
  const path = resolve(root, of)
  const type = ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' } as Record<string, string>)[extname(path)]
  if (!type || !existsSync(path) || !realpathSync(path).startsWith(root + sep)) return say(404, { why: 'There is no such picture.' })
  a.writeHead(200, { 'content-type': type }).end(readFileSync(path))
}

async function body(q: IncomingMessage): Promise<Record<string, unknown> | null> {
  let s = ''
  for await (const x of q.setEncoding('utf8')) { s += x; if (s.length > 100_000) return null }
  try { return Object(JSON.parse(s || '{}')) } catch { return null }
}

const listen = (s: Server, port: number) => new Promise<number>((ok, no) => { s.once('error', no); s.listen(port, '127.0.0.1', () => { s.off('error', no); ok((s.address() as { port: number }).port) }) })
async function open(port: number) {
  origin = `http://127.0.0.1:${await listen(server, port)}`
  try { proxy.origin = `http://127.0.0.1:${await listen(proxy.server, port && port + 1)}` } catch (e) { await new Promise((ok) => server.close(ok)); throw e }
}
if (wanted) {
  try { await open(wanted) } catch { console.error(`Another program uses port ${wanted} or ${wanted + 1}.`); process.exit(1) }
} else if (!inBrowser) {
  // A folder has the same one of these, unless another studio is there.
  const first = hashed.readUInt32BE() % PORTS.length
  for (const port of [...PORTS.slice(first), ...PORTS.slice(0, first)]) if (await open(port).then(() => true, () => false)) break
  if (!proxy.origin) { console.error(`There are ${PORTS.length} studios open already, or other programs use their ports (${PORTS[0]} to ${PORTS.at(-1)! + 1}). Close one, or use: given-studio --browser`); process.exit(1) }
} else {
  // A folder has the same address every time, because what an app keeps in the browser belongs to one address.
  const own = 20000 + (hashed.readUInt32BE() % 6000) * 2
  await open(own).catch(() => open(0))
}

console.log(`Given Studio is at ${origin}/#${secret}\nOnly somebody with this whole address can use it. To stop it: Ctrl-C`)
void given.boot()
if (!inBrowser) void openDesktop(dist, `${origin}/#${secret}`).then((wrong) => { if (wrong) console.error(`\n${wrong}\n\nThe studio is there without the desktop too: open the address above in your browser.`) })

for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => {
  given.quit()
  console.log(given.state.app.started ? '\nThe studio is closed. The app is still running. To stop it: given stop' : '\nThe studio is closed.')
  process.exit(0)
})

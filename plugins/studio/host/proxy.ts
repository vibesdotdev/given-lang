// The running app at an address of the studio's own. Everything goes through as it is, except what would stop the app from being
// shown in the studio, and one small script in its pages, for pointing at things.
import http, { type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'
import { randomBytes } from 'node:crypto'
import { Transform, type Duplex } from 'node:stream'
import zlib from 'node:zlib'

const SCRIPT = '/.given-studio/point.js'

/** Only this computer: Given says where the app is, and the app's own commands had a say in that. */
export const isHere = (u: URL) => /^https?:$/.test(u.protocol) && (u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || /^127\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname === '[::1]' || u.hostname === '0.0.0.0')

export class Proxy {
  /** The address of the app itself, such as http://127.0.0.1:4310. */
  app: URL | null = null
  origin = ''
  server = http.createServer((q, a) => this.request(q, a))
  constructor(private script: string, /** Who may show the app in a frame, and may ask the script something. */ private hosts: () => string[]) {
    this.server.on('upgrade', (q, socket, head) => this.upgrade(q, socket, head))
    this.server.requestTimeout = 0 // long uploads and streams are the app's business
  }

  private headers(q: IncomingMessage, app: URL): IncomingHttpHeaders {
    const h = { ...q.headers, host: app.host }
    // Cookies don't belong to a port, so the browser also sends those of the desktop, which is on this computer as well. They open it.
    if (h.cookie?.includes('vessel_')) h.cookie = h.cookie.split(/;\s*/).filter((c) => !c.startsWith('vessel_')).join('; ')
    if (!h.cookie) delete h.cookie
    // The app sees its own address, so that its own checks of where something comes from still hold. Other origins stay as they are.
    if (h.origin === this.origin) h.origin = app.origin
    if (h.referer?.startsWith(`${this.origin}/`)) h.referer = app.origin + h.referer.slice(this.origin.length)
    return h
  }
  /** Another name for this address would let a page from elsewhere in. */
  private wrongHost = (q: IncomingMessage) => `http://${q.headers.host}` !== this.origin
  /** The app's own address in something it says, by whatever name it uses for this computer. */
  private readdress(s: string, app: URL): string {
    const names = new Set([app.host, `127.0.0.1:${app.port}`, `localhost:${app.port}`])
    for (const n of names) for (const [a, b] of [['http:', 'http:'], ['https:', 'http:'], ['ws:', 'ws:'], ['wss:', 'ws:']]) s = s.replaceAll(new RegExp(`${a}//${n.replace(/[.[\]]/g, '\\$&')}(?!\\d)`, 'g'), `${b}//${this.origin.slice(7)}`)
    return s
  }

  private request(q: IncomingMessage, a: ServerResponse) {
    if (this.wrongHost(q)) return void a.writeHead(421, { 'content-type': 'text/plain' }).end('This is not an address of the studio.')
    if (q.url === SCRIPT) return void a.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(`var givenStudio=${JSON.stringify(this.hosts())};${this.script}`)
    const app = this.app
    if (!app) return this.sorry(a)
    const headers = this.headers(q, app)
    delete headers.connection
    const dest = q.headers['sec-fetch-dest']
    const page = q.method === 'GET' && (dest ? dest === 'document' || dest === 'iframe' : !!q.headers.accept?.includes('text/html')) || (q.method === 'POST' && dest === 'iframe')
    if (page) {
      headers['accept-encoding'] = 'identity'
      // "Not changed" would leave the browser with a page that has an old script in it.
      delete headers['if-none-match']; delete headers['if-modified-since']
    }
    const up = (app.protocol === 'https:' ? https : http).request({ protocol: app.protocol, hostname: app.hostname.replace(/^\[|\]$/g, ''), port: app.port, method: q.method, path: q.url, headers, rejectUnauthorized: false } as https.RequestOptions, (r) => {
      const h = { ...r.headers }
      delete h.connection; delete h['keep-alive']
      if (h.location) h.location = this.readdress(h.location, app)
      if (h['set-cookie']) h['set-cookie'] = h['set-cookie'].map((c) => c.replace(/;\s*domain=[^;]*/i, ''))
      const html = page && /^\s*text\/html\b/i.test(h['content-type'] ?? '') && !/utf-16/i.test(h['content-type'] ?? '')
      if (page) {
        delete h['x-frame-options']
        const nonce = randomBytes(12).toString('base64')
        for (const n of ['content-security-policy', 'content-security-policy-report-only']) {
          const was = h[n] as string | undefined
          if (was) h[n] = this.readdress(was, app).split(',').map((p) => policy(p, this.origin + SCRIPT, nonce, this.hosts())).join(', ')
        }
        const decode = html ? decoder(h['content-encoding']) : null
        if (decode) {
          delete h['content-length']; delete h['content-encoding']; delete h.etag
          a.writeHead(r.statusCode!, r.statusMessage, h)
          r.on('error', () => a.destroy())
          const out = decode === 'plain' ? r : r.pipe(decode).on('error', () => a.destroy())
          out.pipe(withScript(`<script src="${SCRIPT}" nonce="${nonce}"></script>`)).pipe(a)
          return
        }
      }
      a.writeHead(r.statusCode!, r.statusMessage, h)
      a.flushHeaders()
      r.on('error', () => a.destroy())
      r.pipe(a)
    })
    up.on('error', () => (a.headersSent ? a.destroy() : this.sorry(a)))
    a.on('close', () => up.destroy())
    q.pipe(up)
  }

  private upgrade(q: IncomingMessage, socket: Duplex, head: Buffer) {
    socket.on('error', () => {})
    const app = this.app
    if (this.wrongHost(q) || !app) return void socket.end('HTTP/1.1 421 Misdirected Request\r\n\r\n')
    const to = { host: app.hostname.replace(/^\[|\]$/g, ''), port: Number(app.port) || (app.protocol === 'https:' ? 443 : 80), rejectUnauthorized: false }
    const up = app.protocol === 'https:' ? tls.connect(to) : net.connect(to)
    const h = this.headers(q, app)
    up.write(`${q.method} ${q.url} HTTP/1.1\r\n${Object.entries(h).flatMap(([k, v]) => [v].flat().map((x) => `${k}: ${x}\r\n`)).join('')}\r\n`)
    if (head.length) up.write(head)
    up.pipe(socket).pipe(up)
    up.on('error', () => socket.destroy())
    up.on('close', () => socket.destroy())
    socket.on('close', () => up.destroy())
  }

  private sorry(a: ServerResponse) {
    a.writeHead(502, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; frame-ancestors ${this.hosts().join(' ')}` })
      .end(`<!doctype html><title>No answer</title><script src="${SCRIPT}"></script><style>:root{color-scheme:light dark}body{font:1rem/1.6 system-ui;display:grid;place-content:center;min-height:90vh;margin:0 2rem;text-align:center}</style><p>The app doesn’t answer now.</p>`)
  }
}

/** Lets the app's own rules stand, and adds two things: our script may run, and the studio may show the page. */
export function policy(p: string, script: string, nonce: string, hosts: string[]): string {
  const all = p.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const [name, ...rest] = d.split(/\s+/); return { name: name.toLowerCase(), rest } })
  if (!all.length) return p
  const out = all.filter((d) => d.name !== 'frame-ancestors')
  const now = ['script-src-elem', 'script-src', 'default-src'].map((n) => all.find((d) => d.name === n)).find(Boolean)
  if (now) {
    const rest = now.rest.filter((s) => s !== "'none'")
    // With 'strict-dynamic' an address counts for nothing. And next to 'unsafe-inline' a nonce would switch that off.
    rest.push(rest.includes("'strict-dynamic'") ? `'nonce-${nonce}'` : script)
    if (now.name === 'script-src-elem') now.rest = rest
    else out.push({ name: 'script-src-elem', rest })
  }
  out.push({ name: 'frame-ancestors', rest: hosts })
  return out.map((d) => [d.name, ...d.rest].join(' ')).join('; ')
}

function decoder(encoding = ''): Transform | 'plain' | null {
  switch (encoding.trim().toLowerCase()) {
    case '': case 'identity': return 'plain'
    case 'gzip': case 'x-gzip': return zlib.createGunzip()
    case 'deflate': return zlib.createInflate()
    case 'br': return zlib.createBrotliDecompress()
    case 'zstd': return zlib.createZstdDecompress?.() ?? null
    default: return null
  }
}

const GAP = '(?:\\s|<!--[^]*?-->)*'
const BEGINNING = new RegExp(`^(?:\\xef\\xbb\\xbf)?${GAP}(?:<!doctype[^>]*>)?${GAP}(?:<html(?:\\s[^>]*)?>)?${GAP}(?:<head(?:\\s[^>]*)?>)?`, 'i')
/** Puts the script first in the head, before a policy that the page itself may have there. The rest is passed on as it comes. */
export function withScript(tag: string): Transform {
  let held: string | null = ''
  const put = (s: string) => { const n = BEGINNING.exec(s)![0].length; return Buffer.from(s.slice(0, n) + tag + s.slice(n), 'latin1') }
  return new Transform({
    transform(chunk, _, done) {
      if (held === null) return done(null, chunk)
      held += chunk.toString('latin1') // byte for byte, whatever the page is written in
      const rest = held.slice(BEGINNING.exec(held)![0].length)
      // Not sure yet that the head doesn't come: wait for the next tag or word.
      const known = rest.startsWith('<!--') || rest === '' ? false : rest[0] !== '<' || rest.includes('>')
      if (!known && held.length < 65536) return done()
      const all = put(held)
      held = null
      done(null, all)
    },
    flush(done) { if (held) this.push(put(held)); done() },
  })
}

// The small app behind the stand-in for given. Its pages are as hard to show as an app's can be: a strict policy, no frames, gzip.
import http from 'node:http'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

const port = Number(process.argv[2]), own = `http://127.0.0.1:${port}`
const button = () => /The button says "([^"]*)"/.exec(readFileSync('main.given', 'utf8'))[1]
const names = ['Ana', 'Ben']
const STYLE = `:root{color-scheme:light}body{margin:0;font:18px/1.6 Georgia,serif;background:#f7efe4;color:#3b2a20;padding:3rem 1.5rem}main{max-width:32rem;margin:auto}h1{font-size:3rem;margin:0}h2{margin:2rem 0 .5rem}ul{padding:0;list-style:none}li{padding:.5rem 0;border-top:1px solid #dcc9b3}input,button{font:inherit;padding:.5rem 1rem;border:1px solid #a4623d;border-radius:8px}button{background:#a4623d;color:#fff}form{display:flex;gap:.5rem;align-items:end}label{display:grid}`
const page = () => `<!doctype html>
<!-- > a comment that is <no> tag -->
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="content-security-policy" content="script-src 'nonce-own'"><title>Dinner</title><style nonce="own">${STYLE}</style></head>
<body><main><h1>Dinner</h1><p>Friday, at eight.</p>
<h2>Who is coming</h2><ul aria-label="Who is coming">${names.map((n) => `<li>${n}</li>`).join('')}</ul>
<form><label>Your name<input name="name" value="typed by somebody"></label><button type="submit"><span>${button()}</span></button></form>
<button id="open" type="button" hidden>x</button>
<p id="clicks">Not clicked</p>
<dialog aria-label="Sorry"><p>The table is full.</p></dialog></main>
<script nonce="own">document.querySelector('form').onsubmit = (e) => { e.preventDefault(); document.querySelector('#clicks').textContent = 'Clicked' }
if (location.search === '?modal') document.querySelector('dialog').showModal()</script></body></html>`

const STRICT = `default-src 'none'; script-src 'strict-dynamic' 'nonce-own'; style-src 'nonce-own'; connect-src 'self' ${own} ws://127.0.0.1:${port}; frame-ancestors 'none'`
http.createServer((q, a) => {
  const path = q.url.split('?')[0]
  if (path === '/') return a.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': STRICT, 'x-frame-options': 'DENY', 'content-encoding': 'gzip', etag: '"1"' }).end(gzipSync(page()))
  if (path === '/old') return a.writeHead(302, { location: `${own}/me` }).end()
  if (path === '/enter') return a.writeHead(200, { 'content-type': 'text/plain', 'set-cookie': [`who=Ana; Path=/; HttpOnly; SameSite=Strict; Domain=127.0.0.1`, 'two=2; Path=/'] }).end('Come in')
  if (path === '/me') return a.end(JSON.stringify({ cookie: q.headers.cookie ?? '', host: q.headers.host, origin: q.headers.origin ?? '', referer: q.headers.referer ?? '' }))
  if (path === '/data') return a.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }).end(gzipSync('{"some":"data"}'))
  if (path === '/slow') { a.writeHead(200, { 'content-type': 'text/html' }); a.write('<!doctype html><title>Slow</title><p>First</p>'); return void setTimeout(() => a.end('<p>Last</p>'), 1500) }
  if (path === '/plain') return a.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "script-src 'unsafe-inline'" }).end('<p>Hello</p><script>document.title = "ran"</script>')
  a.writeHead(404).end()
}).on('upgrade', (q, s) => {
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${q.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`)
  // Only short messages: takes the mask off, and says where the connection came from.
  s.on('data', (d) => { if ((d[0] & 15) !== 1) return s.end(); const n = d[1] & 127, m = d.subarray(2, 6), said = d.subarray(6, 6 + n).map((b, i) => b ^ m[i % 4]).toString(); const out = Buffer.from(`${said} from ${q.headers.origin}`); s.write(Buffer.concat([Buffer.from([129, out.length]), out])) })
  s.on('error', () => {})
}).listen(port, '127.0.0.1')

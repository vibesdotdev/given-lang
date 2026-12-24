// Shows a part that somebody drew to whoever has to say yes or no to it. It comes after look.mjs, in the same file. What is seen is the page that was
// tried, with buttons above it that fill it. Everything it shows is made up, and what is moved about in it is kept nowhere.

export async function show() {
  const { dir, start, address, port, worlds, what } = JSON.parse(readFileSync(join(dirname(process.argv[1]), 'show.json'), 'utf8'))
  const { createServer: serve } = await import('node:http')
  const { at, why } = start.length ? await started(dir, start, address) : { at: HERE }
  if (why) { console.error(why); process.exit(1) }
  const give = start.length ? undefined : handed(dir)
  // A part gets nothing from elsewhere here either, and sends nothing.
  const shut = { 'content-security-policy': "default-src 'self' 'unsafe-inline' data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'", 'cache-control': 'no-store' }
  const safe = (x) => JSON.stringify(x).replaceAll('<', '\\u003c')
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Yes or no?</title>
<style>:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif}body{margin:0;display:flex;flex-direction:column;height:100dvh}header{padding:.75rem 1rem;border-bottom:1px solid #8886}p{margin:0 0 .5rem}
button{font:inherit;min-height:44px;padding:0 .9rem;margin:0 .3rem .3rem 0;border:1px solid #8888;border-radius:.4rem;background:none;color:inherit}button[aria-pressed=true]{background:CanvasText;color:Canvas}iframe{flex:1;border:0;width:100%;margin:0 auto}</style>
<header><p></p><span id="worlds"></span><button id="narrow" aria-pressed="false">As on a phone</button></header><iframe title="The part" src="/given-part/?given-look"></iframe>
<script>
const worlds = ${safe(worlds)}
document.querySelector('p').textContent = ${safe(what)}
const frame = document.querySelector('iframe')
const buttons = worlds.map((w, i) => { const b = document.createElement('button'); b.textContent = w.name; b.onclick = () => fill(i); document.querySelector('#worlds').append(b); return b })
function fill(i) { buttons.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); frame.contentWindow.given.be(structuredClone(worlds[i].world), worlds[i].me) }
const narrow = document.querySelector('#narrow')
narrow.onclick = () => { const on = narrow.getAttribute('aria-pressed') !== 'true'; narrow.setAttribute('aria-pressed', on); frame.style.width = on ? '360px' : '' }
const ready = setInterval(() => { if (frame.contentWindow.given?.be) { clearInterval(ready); fill(1) } }, 50)
</script>`
  serve(async (q, a) => {
    // Only what is asked for by this name: another site could otherwise lead a browser here by one of its own.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host ?? '') || q.method !== 'GET') return a.writeHead(403).end()
    if (q.url === '/') return a.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...shut }).end(page)
    const url = new URL(q.url.replace(/^\/given-part\//, '/').replace(/^\/+/, '/'), at)
    if (url.origin !== new URL(at).origin) return a.writeHead(403).end()
    if (give) { const x = give(url.href); return x ? a.writeHead(200, { 'content-type': x.contentType, ...shut }).end(x.body) : a.writeHead(404).end() }
    try {
      const r = await fetch(url)
      a.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream', ...shut }).end(Buffer.from(await r.arrayBuffer()))
    } catch { a.writeHead(502).end() }
  }).listen(port, '127.0.0.1')
  // Whoever started this holds its input open for as long as it is wanted.
  process.stdin.resume().on('end', () => process.exit(0)).on('error', () => process.exit(0))
}

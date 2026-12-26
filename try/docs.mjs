// Makes the pages in site/docs/ from the text in docs/. Run it after a change there; CI looks if somebody forgot.
//   node try/docs.mjs && node try/paint.mjs /tmp/paint     (paint.mjs says what it needs)
//   node try/docs.mjs --check                              are the pages the ones that the text gives?
// It knows the few things of Markdown that these texts use: headings, paragraphs, lists, tables, code, links and bold.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const PAGES = [['index', 'Getting started'], ['writing', 'Writing Given files'], ['commands', 'The commands'], ['checks', 'What is checked'], ['your-code', 'Your code'], ['settings', 'Settings'], ['plugins', 'Plugins'], ['publishing', 'Give it to people'], ['studio', 'Given Studio'], ['mcp', 'Use it from your AI']]
const SITE = 'https://given.vibes.dev'
const at = (path) => new URL('../' + path, import.meta.url)
const safe = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'), attr = (s) => safe(s).replaceAll('"', '&quot;')
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '')
const id = (s) => plain(s).toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replaceAll(' ', '-')
/** What is in a line. Code first, so that nothing in it is taken for something else. */
const inline = (s) => s.split(/(`[^`]+`)/).map((x) => x[0] === '`' && x.length > 1 ? `<code>${safe(x.slice(1, -1))}</code>` : x).reduce((all, x) => all + x, '')
  .split(/(<code>.*?<\/code>)/).map((x) => x.startsWith('<code>') ? x : safe(x)).join('')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/\[(.+?)\]\((.+?)\)/g, (_, words, to) => `<a href="${to.startsWith('./') ? to.slice(2).replace(/^index\.md/, './').replace('.md', '.html') : to}">${words}</a>`)

const block = (name, text) => name.endsWith('.given')
  ? `<div class="window"><div class="bar"><b>${name}</b></div><ol class="given">${text.split('\n').map((l) => !l ? '<li class="gap" aria-hidden="true"></li>' : l.startsWith('# ') ? `<li class="h">${safe(l.slice(2))}</li>` : `<li>${safe(l)}</li>`).join('')}</ol></div>`
  : `<div class="window${/^[A-Z].* /.test(name) ? ' talk' : ''}"><div class="bar"><b>${name}</b></div><pre><code>${safe(text)}</code></pre></div>`

const read = (md) => {
  const out = [], heads = [], lines = md.trimEnd().split('\n')
  while (lines.length) {
    const l = lines.shift(), take = (is) => { const all = [l]; while (lines.length && is(lines[0])) all.push(lines.shift()); return all }
    if (!l) continue
    if (l.startsWith('```')) { const text = []; while (lines[0] !== '```') { if (!lines.length) throw new Error(`no end to ${l}`); text.push(lines.shift()) } lines.shift(); out.push(block(l.slice(3), text.join('\n'))) }
    else if (/^#+ /.test(l)) { const n = l.indexOf(' '), t = l.slice(n + 1); if (n === 2) heads.push(t); out.push(n === 1 ? `<h1>${inline(t)}</h1>` : `<h${n} id="${id(t)}">${inline(t)}</h${n}>`) }
    else if (l.startsWith('|')) {
      const rows = take((x) => x.startsWith('|')).map((r) => r.slice(1, -1).split(' | ').map((c) => c.replace(/^\||\|$/g, '').trim()))
      const [head, , ...rest] = rows
      out.push(`<div class="wide"><table>${head.some((c) => c && c !== '|') ? `<thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rest.map((r) => `<tr>${r.map((c, i) => i ? `<td>${inline(c)}</td>` : `<th scope="row">${inline(c)}</th>`).join('')}</tr>`).join('\n')}</tbody></table></div>`)
    }
    else if (/^(- |\d+\. )/.test(l)) { const kind = l[0] === '-' ? 'ul' : 'ol'; out.push(`<${kind}>${take((x) => /^(- |\d+\. )/.test(x)).map((x) => `<li>${inline(x.replace(/^(- |\d+\. )/, ''))}</li>`).join('\n')}</${kind}>`) }
    else out.push(`<p>${inline(take((x) => x && !/^(```|#|\||- |\d+\. )/.test(x)).join(' '))}</p>`)
  }
  return { html: out.join('\n'), heads }
}

const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.4"/><circle cx="5" cy="18" r="3.4"/><circle cx="19" cy="18" r="3.4"/></svg>'
const check = process.argv.includes('--check'), old = []
// Without the colours, which paint.mjs puts in later.
const words = (html) => html.replace(/<\/?span[^>]*>|<[^>]*class="line"[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&')
mkdirSync(at('site/docs'), { recursive: true })
PAGES.forEach(([name, called], i) => {
  const md = readFileSync(at(`docs/${name}.md`), 'utf8'), { html, heads } = read(md)
  const title = plain(md.split('\n')[0].slice(2)), about = plain(md.split('\n').slice(1).find((l) => l && !/^[#`|-]/.test(l))), url = `${SITE}/docs/${name === 'index' ? '' : name + '.html'}`
  const link = ([n, c]) => `<a href="${n === 'index' ? './' : n + '.html'}"${n === name ? ' aria-current="page"' : ''}>${c}</a>`
  const next = PAGES[i + 1]
  const page = `<!doctype html>
<html lang="en-US">
<!-- Made by try/docs.mjs from docs/${name}.md. Change it there. -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${safe(title)} | Given</title>
<meta name="description" content="${attr(about)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(about)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="article">
<meta property="og:image" content="${SITE}/share.png">
<meta property="og:image:alt" content="Say what you want. Get an app that does it.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="preload" href="../fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../site.css">
<link rel="stylesheet" href="../docs.css">
</head>
<body>
<header class="top night"><a class="name" href="/">${MARK}Given</a><nav aria-label="Site"><a href="/how.html">How it works</a><a href="/docs/" aria-current="page">Docs</a><a href="https://github.com/vibesdotdev/given-lang">GitHub</a></nav></header>
<div class="docs">
<details class="menu"><summary>${safe(called)}</summary><nav aria-label="Docs">${PAGES.map(link).join('')}</nav></details>
<main>
${html}
<p class="after">${next ? `Next: ${link(next)}` : `<a href="https://github.com/vibesdotdev/given-lang/issues">Something wrong or missing? Tell us.</a>`}</p>
</main>
${heads.length > 2 ? `<nav class="here" aria-label="On this page"><p>On this page</p>${heads.map((h) => `<a href="#${id(h)}">${inline(h)}</a>`).join('')}</nav>` : ''}
</div>
<footer class="band night foot"><p class="name">${MARK}Given</p><p>Open source, under the MIT license.</p><nav aria-label="More"><a href="https://github.com/vibesdotdev/given-lang">GitHub</a><a href="https://github.com/vibesdotdev/given-lang/blob/main/SPEC.md">The plan</a></nav></footer>
<script>const m = document.querySelector('.menu'), w = matchMedia('(min-width: 60rem)'), f = () => { m.open = w.matches }; f(); w.addEventListener('change', f)</script>
</body>
</html>
`, file = at(`site/docs/${name}.html`)
  if (!check) writeFileSync(file, page)
  else if (!existsSync(file) || words(readFileSync(file, 'utf8')) !== words(page)) old.push(`site/docs/${name}.html`)
})
if (old.length) { console.log(`Not what docs/ says now: ${old.join(', ')}. First: node try/docs.mjs, then try/paint.mjs`); process.exit(1) }

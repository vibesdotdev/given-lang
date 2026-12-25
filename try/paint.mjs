// Colours what stands on the page site/index.html: code by its language, Given files by what is a file, a text or a command in
// them, and terminals by what was typed. The page keeps the colours, so this is only for after a change:
//   npm i --prefix /tmp/paint shiki && node try/paint.mjs /tmp/paint
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const from = createRequire(process.argv[2] + '/package.json')
const { createCssVariablesTheme, createHighlighter } = await import(pathToFileURL(from.resolve('shiki')))
const LANGS = { ts: 'typescript', js: 'javascript', json: 'json', svelte: 'svelte', css: 'css', sql: 'sql', py: 'python' }
const theme = createCssVariablesTheme({ name: 'given', variablePrefix: '--c-', fontStyle: false })
const shiki = await createHighlighter({ themes: [theme], langs: Object.values(LANGS) })

const page = new URL('../site/index.html', import.meta.url)
const plain = (html) => html.replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&')
const code = (html, lang) => /<code>([^]*)<\/code>/.exec(shiki.codeToHtml(plain(html), { lang, theme: 'given' }))[1]
const words = (html) => html.replace(/<span class="(?:str|typ|key|prp)">([^]*?)<\/span>/g, '$1')
  .replace(/<code>([^<]*)<\/code>|<[^>]*>|[^<]+/g, (x, command) => command ? `<code><span class="prp">${command}</span></code>` : x[0] === '<' ? x
    : x.replace(/"[^"]*"|(?:\.\.?\/)?[\w./-]*\w\.given\b|^For example,/g, (y) => `<span class="${y[0] === '"' ? 'str' : y === 'For example,' ? 'key' : 'typ'}">${y}</span>`))
const terminal = (html) => html.replace(/<span class="key">([^]*?)<\/span>/g, '$1').replace(/^given [^]*?(?=\n\n|$)/, (x) => `<span class="key">${x}</span>`)

let text = readFileSync(page, 'utf8')
text = text.replace(/(<div class="bar"><b>([^<]*)<\/b>(?:<span>[^<]*<\/span>)?<\/div><pre><code>)([^]*?)(<\/code><\/pre>)/g, (all, a, name, inside, b) => {
  const lang = LANGS[name.split('.').pop()]
  return a + (lang ? code(inside, lang) : name === 'Terminal' ? terminal(inside) : inside) + b
})
text = text.replace(/<ol class="given">[^]*?<\/ol>/g, words)
writeFileSync(page, text)

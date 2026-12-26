// Colours what stands on the pages in site/: code by its language, Given files and terminals by what is in them. Given has no
// special words, so in its files the colours are only there to read by: files, texts, numbers, names, and when something holds.
// The page keeps the colours, so this is only for after a change:
//   npm i --prefix /tmp/paint shiki && node try/paint.mjs /tmp/paint
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const from = createRequire(process.argv[2] + '/package.json')
const { createCssVariablesTheme, createHighlighter } = await import(pathToFileURL(from.resolve('shiki')))
const LANGS = { ts: 'typescript', js: 'javascript', json: 'json', svelte: 'svelte', css: 'css', sql: 'sql', py: 'python', toml: 'toml' }
const theme = createCssVariablesTheme({ name: 'given', variablePrefix: '--c-', fontStyle: false })
const shiki = await createHighlighter({ themes: [theme], langs: Object.values(LANGS) })

const plain = (html) => html.replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&')
const code = (html, lang) => /<code>([^]*)<\/code>/.exec(shiki.codeToHtml(plain(html), { lang, theme: 'given' }))[1]
/** Colours the text between tags. Each kind is a class and what it looks like; the first that fits wins. What has colours of its own stays. */
const COLOURED = /<span class="(?:str|typ|key|prp|num|rem|good|bad)">([^<]*)<\/span>/g
const paint = (html, kinds) => {
  const all = new RegExp(kinds.map(([, x]) => `(${x.source})`).join('|'), 'gm')
  return html.replace(COLOURED, '$1').replace(/<span class="(?:add|took)">[^]*?<\/span>|<code>[^<]*<\/code>|<[^>]*>|[^<]+/g, (x) => x.startsWith('<code>') ? `<code><span class="prp">${x.slice(6, -7)}</span></code>` : x[0] === '<' ? x
    : x.replace(all, (y, ...groups) => {
      const kind = kinds[groups.findIndex((g) => g !== undefined)][0]
      return y.split('\n').map((l) => l.replace(/\S.*/, (z) => `<span class="${kind}">${z}</span>`)).join('\n')
    }))
}
const NUMBER = /\b(?:\d+(?:\.\d+)?|[Tt]wo|[Tt]hree|[Ff]our|five|six|seven|eight|nine|ten)\b|\bone(?= of\b)/
const FILE = /(?:\.\.?\/)?[\w./-]*\w\.(?:given|py|ts|json|html)\b(?::\d+)?/
const words = (html) => paint(html, [
  ['str', /"[^"]*"/], ['typ', FILE], ['key', /\b(?:For example|When|when|If|(?<!as )if|Only|Never|at most|at least)\b/],
  ['prp', /(?<=[a-z,] )[A-Z][\w]+(?: \d+)?/], ['num', NUMBER],
])
const terminal = (html) => paint(html, [
  ['good', /^Done\..*$/], ['bad', /^\d+ checks are right, and .*$/], ['key', /^given [a-z]+|^(?:claude|codex|gemini) mcp add|^(?:given-studio|curl|npm install|irm|diff)\b|^[A-Z][^\n]*:$/],
  ['str', /"[^"]*"|(?<= )'[^'\n]*'/], ['typ', FILE], ['rem', /^ +- /], ['num', NUMBER],
])
/** A terminal on a slide, in lines, because some of them get marked. */
const lines = (html) => terminal(html.replace(/<\/?span[^>]*>/g, '')).split('\n').map((l) => `<span class="line">${l}</span>`).join('\n')

const docs = readdirSync(new URL('../site/docs/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => 'docs/' + f)
for (const name of ['index.html', 'how.html', ...docs]) {
const page = new URL('../site/' + name, import.meta.url)
let text = readFileSync(page, 'utf8')
text = text.replace(/(<div class="bar"><b>([^<]*)<\/b>(?:<span>[^<]*<\/span>)?<\/div><pre><code>)([^]*?)(<\/code><\/pre>)/g, (all, a, name, inside, b) => {
  const lang = LANGS[name.split('.').pop()]
  return a + (lang ? code(inside, lang) : ['Terminal', 'PowerShell', 'Claude Code', 'What you see'].includes(name) ? terminal(inside) : inside) + b
})
text = text.replace(/<ol class="given">[^]*?<\/ol>|<ul class="words">[^]*?<\/ul>/g, words)
// On the slides: <pre data-code="py" data-marks="4@6"> marks line 4 from the 6th second on.
text = text.replace(/(<pre[^>]*data-code="(\w+)"[^>]*>)<code>([^]*?)<\/code>/g, (all, pre, lang, inside) => {
  const marks = new Map((/data-marks="([^"]*)"/.exec(pre)?.[1] ?? '').split(' ').filter(Boolean).map((x) => x.split('@')))
  let n = 0
  return `${pre}<code>${(LANGS[lang] ? code(inside, LANGS[lang]) : lines(inside)).replace(/<span class="line">/g, (x) => { const at = marks.get(String(++n)); return at ? `<span class="line mark" data-lit="${at}">` : x })}</code>`
})
writeFileSync(page, text)
}

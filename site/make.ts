// Makes the front page, index.html, and the app on it, site/app.html, from site/front.html and what `given` itself answers
// about site/library.given: bun site/make.ts. tests/site.test.ts holds the two to it, so the page can't say what isn't so.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { given } from '../tests/given'
import { pageOf } from '../tests/page'

const root = resolve(import.meta.dir, '..')
const read = (file: string) => readFileSync(join(root, file), 'utf8')
const safe = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** The rules a visitor can take out. */
const RULES = ['Only add a loan', 'Refuse anything', 'Whenever a book', 'Only remove a reader']

export async function make(): Promise<{ page: string; app: string }> {
  const at = mkdtempSync(join(tmpdir(), 'given-site-'))
  try {
    const all = read('site/library.given').split('\n')
    const sentences = all.filter((x) => x && !x.startsWith('#'))
    const ask = (words: string[], ends = [0]) => {
      const r = given(words, at)
      if (!ends.includes(r.code)) throw new Error(`given ${words.join(' ')} ended with ${r.code}: ${r.out}${r.err}`)
      return r.out
    }

    // What the checker says with every choice of rules.
    const verdicts: Record<string, string> = {}
    for (let n = 0; n < 2 ** RULES.length; n++) {
      const has = RULES.map((_, i) => !(n & (1 << i)))
      const file = `without-${n}.given`
      writeFileSync(join(at, file), sentences.filter((s) => RULES.every((r, i) => has[i] || !s.startsWith(r))).join('\n'))
      verdicts[has.map(Number).join('')] = verdict(ask(['check', file], [0, 1]))
    }

    writeFileSync(join(at, 'library.given'), all.join('\n'))
    // Postgres and MySQL are written without a server to try them on (2). Their own tests do try them.
    const make = (to: string, ends?: number[]) => ask(['build', 'library.given', '--to', to, '--out', to.split('/').at(-1)!], ends)
    cpSync(join(root, 'examples/targets/python'), join(at, 'to/python'), { recursive: true })
    const changes = /all (\d+) changes/.exec(make('typescript'))![1]!
    make('svelte'); make('blood'); make('sqlite'); make('postgres', [0, 2]); make('mysql', [0, 2]); make('./to/python')
    const rule = (dir: string) => {
      const file = readdirSync(join(at, dir, 'rules')).find((f) => readFileSync(join(at, dir, 'rules', f), 'utf8').includes('Only add a loan when'))!
      return { file: `rules/${file}`, code: readFileSync(join(at, dir, 'rules', file), 'utf8') }
    }
    const python = readFileSync(join(at, 'python/app.py'), 'utf8')
    const targets = [
      { name: 'TypeScript', ...rule('typescript') },
      { name: 'Blood', ...rule('blood') },
      { name: 'Svelte', file: 'AddLoan.svelte', code: readFileSync(join(at, 'svelte/AddLoan.svelte'), 'utf8'), note: 'the form that the rule is behind. Its logic is the TypeScript' },
      { name: 'SQLite', ...rule('sqlite') },
      { name: 'Postgres', ...rule('postgres') },
      { name: 'MySQL', ...rule('mysql') },
      { name: 'Python', file: 'app.py', code: /def \w+\(now, row\):\n +"Only add a loan[^]*?\n\n/.exec(python)![0], note: 'made by a target from outside, 190 lines that Given knows nothing about. Yours can do the same' },
    ]

    const loose = ['Deleting a user deletes all of their notes.', 'Only the author can delete a note.', 'A user can have at most 5 notes.', 'Titles can’t be empty.', 'Two users can’t have the same email.']
    const start = ['A user has a name and an email.', 'A note has a title and belongs to a user as author.', 'Given the signed-in user as me.']
    writeFileSync(join(at, 'loose.given'), [...start, ...loose.map((x) => x.replace('’', "'"))].join('\n'))
    const understood = said(ask(['read', 'loose.given'])).slice(start.length)
    if (understood.length !== loose.length) throw new Error(`one sentence each was expected: ${understood.join(' ')}`)

    cpSync(join(root, 'examples/lift/Members.svelte'), join(at, 'Members.svelte'))
    const lifted = ask(['lift', 'Members.svelte']).split('\n').filter((x) => x && !x.startsWith('#'))
    const members = /  const activeUsers[^]*?(?=\n  function exportCsv)/.exec(read('examples/lift/Members.svelte'))![0].replace(/^ {2}/gm, '').trimEnd()

    const parts: Record<string, string> = {
      program: sentences.filter((s) => !/^(The page|Given|Show|Each)/.test(s)).map((s) => {
        const i = RULES.findIndex((r) => s.startsWith(r))
        return i < 0 ? `<li>${safe(s)}</li>` : `<li class="rule"><label><input type="checkbox" id="rule-${i}" checked><span>${safe(s)}</span></label></li>`
      }).join('\n'),
      verdict: verdicts['1'.repeat(RULES.length)]!,
      verdicts: JSON.stringify(verdicts).replaceAll('<', '\\u003c'),
      tabs: targets.map((t, i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="made-${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${t.name}</button>`).join(''),
      panels: targets.map((t, i) => `<div role="tabpanel" id="made-${i}" aria-labelledby="tab-${i}"${i ? ' hidden' : ''}><p>${t.file}${'note' in t ? `, ${t.note}` : ''}</p><pre tabindex="0"><code>${code(t.code)}</code></pre></div>`).join('\n'),
      pairs: loose.map((x, i) => `<div><dt>${safe(x)}</dt><dd>${safe(understood[i]!)}</dd></div>`).join('\n'),
      members: code(members),
      lifted: lifted.map((x) => `<li>${/removed from|"Deactivate"/.test(x) ? `<mark>${safe(x)}</mark>` : safe(x)}</li>`).join('\n'),
      changes: Number(changes).toLocaleString('en-US'),
    }
    const page = read('site/front.html').replace(/\{\{(\w+)\}\}/g, (_, name: string) => parts[name] ?? (() => { throw new Error(`nothing is made for ${name}`) })())

    return { page, app: await app(join(at, 'svelte')) }
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
}

const said = (text: string) => text.split('\n').flatMap((x) => /^\s*\d+ {2}(.*)$/.exec(x)?.[1] ?? [])
/** Code with what is only said in it, and not run, held back. */
const code = (text: string) => safe(text.trimEnd()).replace(/^(\s*(?:\/\/|--).*|&lt;!--.*)$/gm, '<span class="rem">$1</span>')

/** What `given check` said, for a page: what breaks, how, and what would mend it; or all that holds. */
function verdict(text: string): string {
  const held: string[] = [], broken: string[] = []
  for (const part of text.split(/\n(?=\S)/)) {
    const [first, ...rest] = part.split('\n').map((x) => x.trim()).filter((x) => x)
    const breaks = /^BREAKS (.*)$/.exec(first ?? '')
    const holds = /^holds +(.*?\.) (\d+) situations?.*?: (.*)$/.exec(first ?? '')
    if (holds) held.push(`<li>${safe(holds[1]!)}<small>${holds[2]} situations tried, ${safe(holds[3]!)}</small></li>`)
    else if (breaks) {
      const steps = rest.flatMap((x) => /^\d+\. (.*)$/.exec(x)?.[1] ?? []).filter((x) => !x.startsWith('No statement says'))
      const at = rest.findIndex((x) => x.startsWith('Appending'))
      const fixes = at < 0 ? [] : rest.slice(at + 1).filter((x) => /^(Whenever|Only|Refuse|Instead|Forget)/.test(x))
      if (!steps.length || !fixes.length) throw new Error(`a story and a way out were expected: ${part}`)
      // Which book and which reader is in every step, and is said once.
      const short = (x: string) => safe(x.replace(/ \(belongs to [^)]*\)/g, ''))
      broken.push(`<article><p class="promise"><span class="no-line">${safe(breaks[1]!)}</span></p><ol>${steps.map((x, i) => `<li${i === steps.length - 1 ? ' class="end"' : ''}>${short(x)}</li>`).join('')}</ol><p class="fix">Given suggests adding<q>${fixes.map(safe).join('<br>')}</q></p></article>`)
    } else if (!/^(careful|ignored)/.test(first ?? '')) throw new Error(`not expected from given check: ${part}`)
  }
  return broken.length
    ? `<h2 class="no">${broken.length === 1 ? 'One promise breaks' : `${['', '', 'Two', 'Three', 'Four'][broken.length]} promises break`}</h2><p class="hint">Until ${broken.length === 1 ? 'it holds' : 'they hold'}, no code is written.</p>${broken.join('')}`
    : `<h2 class="yes">Every promise holds</h2><p class="hint">You wrote the first. The others go with every program.</p><ul class="holds">${held.join('')}</ul>`
}

/** The app as it was made, with something in the library, and in the fonts and colours of the page around it. */
async function app(dir: string): Promise<string> {
  const rows = (list: object[]) => ({ rows: list.map((x, i) => ({ id: i + 1, ...x })), last: list.length })
  const library = {
    books: rows(['Middlemarch', 'Kindred', 'Invisible Cities', 'Beloved', 'The Dispossessed'].map((title) => ({ title }))),
    readers: rows(['Ines', 'Tomasz', 'Wren'].map((name) => ({ name }))),
    loans: rows([{ book: 1, reader: 1 }, { book: 2, reader: 1 }]),
  }
  const start = `<link rel="stylesheet" href="app.css"><meta name="robots" content="noindex"><script>localStorage.getItem('given:db') ?? localStorage.setItem('given:db', ${JSON.stringify(JSON.stringify(library))})</script>`
  return (await pageOf(dir)).replace('<body>', () => `${start}<body>`)
}

if (import.meta.main) {
  const { page, app } = await make()
  writeFileSync(join(root, 'index.html'), page)
  writeFileSync(join(root, 'site/app.html'), app)
  console.log('wrote index.html and site/app.html')
}

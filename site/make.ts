// Makes the pages of given.vibes.dev that show Given at work, and the apps on them, from site/pages/ and what `given` itself
// answers about site/programs/ and samples/: bun site/make.ts. Nothing that Given is said to answer is written by hand.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { given } from '../tests/given'
import { pageOf } from '../tests/page'
import { story } from './story'

const root = resolve(import.meta.dir, '..')
const read = (file: string) => readFileSync(join(root, file), 'utf8')
export const safe = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** Straight quotes are for programs. On a page they are curly, except in code. */
const curly = (text: string) => safe(text).replace(/(\w)'(\w)/g, '$1’$2').replace(/"([^"]*)"/g, '“$1”')
const sentencesOf = (text: string) => text.split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))

/** The rules a visitor can take out of the sheet on the front page. The last one is missing when they arrive. */
export const RULES = ['Only add a signup', 'Whenever a workshop', 'Refuse anything']

type Seed = Record<string, object[]>
const EXAMPLES: { name: string; title: string; about: string; card: string; quote: string; try: string; seed: Seed; as?: number }[] = [
  { name: 'kanban', title: 'A board with a limit', card: 'Kanban board', about: 'Cards move from waiting to doing to finished, and no more than two can be in progress.', quote: 'Refuse anything that leaves more than 2 cards in progress.', try: 'Start a third card.',
    seed: { cards: [{ title: 'Order flour', stage: 'doing' }, { title: 'Fix the oven door', stage: 'doing' }, { title: 'Print the menus', stage: 'waiting' }, { title: 'Call the plumber', stage: 'finished' }] } },
  { name: 'repairs', title: 'A repair shop', card: 'Repair shop', about: 'A page with a header, two sections and lists side by side. Each repair moves across the bench until somebody collects it.', quote: 'Only remove a customer when it has no repairs.', try: 'Remove a customer whose bike is still in the shop.',
    seed: { customers: [{ name: 'Noor', phone: '555 0142' }, { name: 'Pim', phone: '555 0117' }, { name: 'Aiko', phone: '555 0163' }], repairs: [{ bike: 'Red city bike', problem: 'Flat tyre', stage: 'waiting', customer: 1 }, { bike: 'Cargo bike', problem: 'Slipping chain', stage: 'started', customer: 2 }] } },
  { name: 'todo', title: 'The to-do list', card: 'To-do list', about: 'The app every framework gets tried on. It counts what’s left, and won’t take a to-do without a title.', quote: 'Only add a todo when its title is not empty.', try: 'Add a to-do without typing anything.',
    seed: { todos: [{ title: 'Water the plants', done: false }, { title: 'Post the letter', done: true }, { title: 'Buy bread', done: false }] } },
  { name: 'team', title: 'Who may do what', card: 'Shared notes', about: 'Notes that several people read, but only the author or an admin can delete. You’re signed in as Sam, who isn’t an admin. Checking an earlier version showed that anyone could make themselves one.', quote: 'Only change admin of a user when I am an admin or there are no admins.', try: 'Make Sam an admin, or delete Lena’s note.', as: 2,
    seed: { users: [{ name: 'Lena', admin: true }, { name: 'Sam', admin: false }], notes: [{ body: 'The key is under the blue pot', author: 1 }, { body: 'Bring your own mug', author: 2 }] } },
  { name: 'poll', title: 'One vote each', card: 'Poll', about: 'Everyone gets one vote. Taking a choice away takes its votes with it.', quote: 'Refuse anything that leaves more than 1 vote per voter.', try: 'Vote twice as Bo.',
    seed: { choices: [{ name: 'Lake' }, { name: 'Museum' }, { name: 'Stay in' }], voters: [{ name: 'Bo' }, { name: 'Mai' }, { name: 'Lou' }], votes: [{ voter: 1, choice: 1 }] } },
  { name: 'flashcards', title: 'Flashcards', card: 'Flashcards', about: 'A card you get right goes up a level, and one you miss goes back to the start. A card can’t be added as already known.', quote: 'Only add a card when its level equals 0.', try: 'Press “Got it” three times on one card, and watch the count.',
    seed: { cards: [{ front: 'el pan', back: 'bread', level: 2 }, { front: 'la llave', back: 'key', level: 0 }] } },
]
const WORKSHOPS: Seed = {
  workshops: [{ title: 'Bread for beginners', places: 3 }, { title: 'Bike repair', places: 4 }, { title: 'Linocut', places: 2 }],
  signups: [{ name: 'Ines', workshop: 1 }, { name: 'Tomasz', workshop: 1 }, { name: 'Wren', workshop: 1 }, { name: 'Bo', workshop: 2 }],
}
const TOOLS: Seed = { tools: [{ name: 'Ladder' }, { name: 'Drill' }, { name: 'Wheelbarrow' }], neighbours: [{ name: 'Mai' }, { name: 'Lou' }], loans: [{ tool: 1, neighbour: 1 }] }

export async function make(): Promise<Record<string, string>> {
  const at = mkdtempSync(join(tmpdir(), 'given-site-'))
  let files = 0
  /** Asks given about this program, in a folder of its own. */
  const ask = (text: string, words: string[], ends = [0]) => {
    const dir = join(at, String(files++))
    mkdirSync(dir)
    writeFileSync(join(dir, 'app.given'), text)
    const r = given([words[0]!, 'app.given', ...words.slice(1)], dir)
    if (!ends.includes(r.code)) throw new Error(`given ${words.join(' ')} ended with ${r.code}: ${r.out}${r.err}`)
    return { out: r.out, dir }
  }
  const appOf = async (text: string, name: string, seed: Seed, as?: number) => app(await pageOf(join(ask(text, ['build', '--to', 'svelte', '--out', 'svelte']).dir, 'svelte')), name, seed, as)
  try {
    const made: Record<string, string> = {}
    const page = (name: string, parts: Record<string, string>) => { made[name] = whole(name, read(`site/pages/${name}`).replace(/\{\{(\w+)\}\}/g, (_, x: string) => parts[x] ?? (x === 'install' ? INSTALL : (() => { throw new Error(`nothing is made for ${x}`) })()))) }

    // The front page: the sheet with every choice of rules, and one rule in every target.
    const sheet = read('site/programs/workshops.given')
    const sentences = sentencesOf(sheet)
    const verdicts: Record<string, string> = {}
    for (let n = 0; n < 2 ** RULES.length; n++) {
      const has = RULES.map((_, i) => !(n & (1 << i)))
      const { out } = ask(sentences.filter((s) => !s.startsWith('When statement') && RULES.every((r, i) => has[i] || !s.startsWith(r))).join('\n'), ['check'], [0, 1])
      verdicts[has.map(Number).join('')] = verdict(out)
    }
    // Postgres and MySQL are written without a server to try them on (2). Their own tests do try them.
    const make = (to: string, ends?: number[]) => { const r = ask(sheet, ['build', '--to', to, '--out', 'made'], ends); return { ...r, dir: join(r.dir, 'made') } }
    const typescript = make('typescript')
    const rule = ({ dir }: { dir: string }) => {
      const file = readdirSync(join(dir, 'rules')).find((f) => readFileSync(join(dir, 'rules', f), 'utf8').includes('Only add a signup when'))!
      return { file: `rules/${file}`, code: readFileSync(join(dir, 'rules', file), 'utf8') }
    }
    const targets: { name: string; file: string; code: string; note?: string }[] = [
      { name: 'TypeScript', ...rule(typescript) },
      { name: 'Svelte', file: 'AddSignup.svelte', code: readFileSync(join(make('svelte').dir, 'AddSignup.svelte'), 'utf8'), note: 'The form. The rule behind it is the TypeScript one.' },
      { name: 'Blood', ...rule(make('blood')) },
      { name: 'SQLite', ...rule(make('sqlite')) },
      { name: 'Postgres', ...rule(make('postgres', [0, 2])) },
      { name: 'MySQL', ...rule(make('mysql', [0, 2])) },
      { name: 'Python', file: 'app.py', code: /def \w+\(now, row\):\n +"Only add a signup[^]*?\n\n/.exec(readFileSync(join(make(join(root, 'examples/targets/python')).dir, 'app.py'), 'utf8'))![0], note: 'From an add-on that Given knows nothing about.' },
    ]
    const loose = ['Deleting a user deletes all of their notes.', 'Only the author can delete a note.', 'A user can have at most 5 notes.', 'Titles can’t be empty.', 'Two users can’t have the same email.']
    const start = ['A user has a name and an email.', 'A note has a title and belongs to a user as author.', 'Given the signed-in user as me.']
    const understood = said(ask([...start, ...loose.map((x) => x.replace('’', "'"))].join('\n'), ['read']).out).slice(start.length)
    if (understood.length !== loose.length) throw new Error(`one sentence each was expected: ${understood.join(' ')}`)
    const lift = join(at, 'lift')
    mkdirSync(lift)
    cpSync(join(root, 'examples/lift/Members.svelte'), join(lift, 'Members.svelte'))
    const lifted = given(['lift', 'Members.svelte'], lift)
    if (lifted.code) throw new Error(lifted.err)
    const members = /  function removeUser[^]*?(?=\n  function signIn)/.exec(read('examples/lift/Members.svelte'))![0].replace(/^ {2}/gm, '').trimEnd()

    page('index.html', {
      program: sentences.filter((s) => !/^(The page|Given|Show|Each|When statement)/.test(s)).map((s) => {
        const i = RULES.findIndex((r) => s.startsWith(r)), last = i === RULES.length - 1
        return i < 0 ? `<li${s.startsWith('There') ? ' class="never"' : ''}>${curly(s)}</li>` : `<li class="rule${last ? ' forgotten' : ''}"><label><input type="checkbox" id="rule-${i}"${last ? '' : ' checked'}><span>${curly(s)}</span></label></li>`
      }).join('\n'),
      refuse: curly(sentences.find((s) => s.startsWith('Refuse'))!),
      verdict: verdicts['110']!,
      verdicts: JSON.stringify(verdicts).replaceAll('<', '\\u003c'),
      tabs: targets.map((t, i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="made-${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${t.name}</button>`).join(''),
      panels: targets.map((t, i) => `<div role="tabpanel" id="made-${i}" aria-labelledby="tab-${i}"${i ? ' hidden' : ''}><p>${t.file}${t.note ? `. ${t.note}` : ''}</p><pre tabindex="0"><code>${code(t.code)}</code></pre></div>`).join('\n'),
      pairs: loose.map((x, i) => `<div><dt>${safe(x)}</dt><dd>${curly(understood[i]!)}</dd></div>`).join('\n'),
      members: code(members),
      lifted: sentencesOf(lifted.out).filter((x) => !x.startsWith('Show')).map((x) => `<li>${/removed from|"Deactivate"/.test(x) ? `<mark>${curly(x)}</mark>` : curly(x)}</li>`).join('\n'),
      changes: Number(/all (\d+) changes/.exec(typescript.out)![1]).toLocaleString('en-US'),
      cards: EXAMPLES.map((x) => `<li><a href="examples.html#${x.name}"><h3>${x.card}</h3><p>${curly(x.quote)}</p></a></li>`).join('\n'),
    })
    made['site/apps/workshops.html'] = await appOf(sheet, 'workshops', WORKSHOPS)

    // The examples, each the sample of that name as it is.
    const shown: string[] = []
    for (const x of EXAMPLES) {
      const text = read(`samples/${x.name}.given`)
      if (!sentencesOf(text).includes(x.quote)) throw new Error(`samples/${x.name}.given doesn't say: ${x.quote}`)
      made[`site/apps/${x.name}.html`] = await appOf(text, x.name, x.seed, x.as)
      shown.push(`<section class="band example" id="${x.name}" aria-labelledby="${x.name}-h"><header><h2 id="${x.name}-h">${x.title}</h2><p>${x.about}</p><p class="try"><strong>Try it:</strong> ${x.try}</p></header>
<div class="beside"><div class="window"><iframe src="site/apps/${x.name}.html" title="${x.card}, running" loading="lazy"></iframe></div>
<div class="source">${program(text, x.quote)}<p><a href="https://github.com/vibesdotdev/given-lang/blob/main/samples/${x.name}.given">samples/${x.name}.given</a></p></div></div></section>`)
    }
    page('examples.html', { links: EXAMPLES.map((x) => `<a href="#${x.name}">${x.card}</a>`).join(''), examples: shown.join('\n') })

    // The tour, in which one program grows, and is asked about as it stands there.
    let grown = ''
    const parts: Promise<string>[] = []
    const tour = read('site/pages/tour.html').replace(/\{\{add\n([^]*?)\}\}/g, (_, added: string) => {
      const from = sentencesOf(grown).length
      grown += added
      const all = said(ask(grown, ['read']).out)
      if (all.length < sentencesOf(grown).length) throw new Error(`not all of this was read: ${added}`)
      return `<ol class="lines new" start="${from + 1}">${sentencesOf(added).map((x) => `<li>${curly(x)}</li>`).join('')}</ol><!--${grown.length}-->`
    }).replace(/<!--(\d+)-->([^]*?)(?=<!--\d|$)/g, (_, length: string, rest: string) => rest.replace(/\{\{check(?: only=([^}]*))?\}\}/g, (_, only?: string) => {
      const out = ask(grown.slice(0, Number(length)), ['check'], [0, 1]).out
      const said = out.split(/\n(?=\S)/).map((x) => x.replace(/\n +What holds was tried[^]*/, '')).filter((x) => /^(BREAKS|holds)/.test(x) && (!only || x.split('\n')[0]!.includes(only)))
      if (!said.length) throw new Error(`nothing is said about ${only}`)
      return terminal('given check tools.given', said.join('\n'))
    }).replace('{{now}}', () => {
      const out = ask(grown.slice(0, Number(length)), ['now']).out
      const allowed = /# What is allowed\n\n[^]*?(?=\n\n#)/.exec(out)![0]
      return terminal('given now tools.given', `…\n\n${allowed}\n\n…`)
    }).replace('{{app tools}}', () => {
      parts.push(appOf(grown.slice(0, Number(length)), 'tools', TOOLS))
      return '<div class="window"><iframe src="site/apps/tools.html" title="The app so far" loading="lazy"></iframe></div>'
    }))
    made['tour.html'] = whole('tour.html', tour.replace('{{install}}', INSTALL))
    made['site/apps/tools.html'] = (await Promise.all(parts))[0]!
    if (/\{\{/.test(made['tour.html'])) throw new Error('something in the tour was not made')
    return made
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
}

const said = (text: string) => text.split('\n').flatMap((x) => /^\s*\d+ {2}(.*)$/.exec(x)?.[1] ?? [])
/** Code with what is only said in it, and not run, held back. */
const code = (text: string) => safe(text.trimEnd()).replace(/^(\s*(?:\/\/|--).*|&lt;!--.*)$/gm, '<span class="rem">$1</span>')
const terminal = (asked: string, text: string) => `<pre class="terminal" tabindex="0"><code><b>$ ${asked}</b>\n${safe(text.trimEnd()).replace(/^BREAKS/gm, '<span class="no">BREAKS</span>').replace(/^holds/gm, '<span class="yes">holds</span>')}</code></pre>`
/** A whole program to read: its remarks as what they are, and the sentence that is spoken of marked. */
const program = (text: string, quote: string) => text.trim().split(/\n\n+/).map((part) => {
  const lines = part.split('\n').filter((x) => x)
  const remarks = lines.filter((x) => x.startsWith('#')).map((x) => `<p class="remark">${curly(x.replace(/^#\s*/, ''))}</p>`).join('')
  const rest = lines.filter((x) => !x.startsWith('#')).map((x) => `<li>${x === quote ? `<mark>${curly(x)}</mark>` : curly(x)}</li>`).join('')
  return remarks + (rest && `<ol class="lines">${rest}</ol>`)
}).join('')

/** What `given check` said, for a page: what goes wrong, in pictures, and what would mend it; or that nothing does. */
function verdict(text: string): string {
  let tried = '', broken = ''
  for (const part of text.split(/\n(?=\S)/)) {
    const [first, ...rest] = part.split('\n').map((x) => x.trim()).filter((x) => x)
    const holds = /^holds +(.*?\.) (\d+) situations/.exec(first ?? '')
    if (holds?.[1]!.startsWith('There are never workshops')) tried = holds[2]!
    if (!first?.startsWith('BREAKS')) continue
    const steps = rest.flatMap((x) => /^\d+\. (.*)$/.exec(x)?.[1] ?? []).filter((x) => !x.startsWith('No statement says'))
    const at = rest.findIndex((x) => x.startsWith('Appending'))
    const fix = at < 0 ? undefined : rest[at + 1]
    if (!steps.length || !fix) throw new Error(`a story and a way out were expected: ${part}`)
    const { title, frames } = story(steps)
    broken ||= `<h2 class="no">${title}</h2>${frames}<div class="fix"><p>Given suggests adding</p><q>${curly(fix)}</q><button type="button" data-add="${fix.startsWith('Whenever') ? 1 : 2}">Add it</button></div>`
    if (broken) break // one hole at a time
  }
  if (!broken && !tried) throw new Error(`given check was expected to say something: ${text}`)
  return broken || `<h2 class="yes">No way around the rules</h2><p>Given tried every change anyone could make, in ${tried} situations with up to 2 workshops and 2 signups. No workshop ever had more signups than places.</p>${story(['workshop 1 is added (places 1)', 'signup 1 is added (belongs to workshop 1)', "workshop 1's places stays"]).frames}<p>Only now will it write the app. Take any rule out to see what it’s there for.</p><p><a class="button" href="#app-section">See the app</a></p>`
}

/** The app as it was made, with something in it to start with, storage of its own, and the fonts and colours of the site. */
function app(html: string, name: string, seed: Seed, as?: number): string {
  const rows = Object.fromEntries(Object.entries(seed).map(([set, list]) => [set, { rows: list.map((x, i) => ({ id: i + 1, ...x })), last: list.length }]))
  const key = `given:${name}:db`
  const mine = html.replaceAll('`given:${', `\`given:${name}:\${`)
  if (mine === html) throw new Error('an app was expected to keep its things under given:')
  const start = `<link rel="stylesheet" href="../app.css"><meta name="robots" content="noindex"><script>
const fresh = () => localStorage.setItem('${key}', ${JSON.stringify(JSON.stringify(rows)).replaceAll('<', '\\u003c')})
localStorage.getItem('${key}') ?? fresh()
function startOver() { fresh(); location.reload() }${as ? `\nif (!location.search) history.replaceState(null, '', '?as=${as}')` : ''}
// The page around it gives it the height it needs.
addEventListener('load', () => new ResizeObserver(() => { if (frameElement) frameElement.style.height = document.body.scrollHeight + 'px' }).observe(document.body))
</script>`
  return mine.replace('<body>', () => `${start}<body>`)
}

const INSTALL = `<section class="band get" id="install" aria-labelledby="g-h"><div class="two">
<div><h2 id="g-h">Try it yourself</h2>
<p>One program, a 3 MB download, for Linux, and for macOS 15 or later on Apple silicon. On Windows, take the zip from the <a href="https://github.com/vibesdotdev/given-lang/releases">releases page</a>. It isn’t signed yet, so Windows and macOS may warn you if you download it with a browser.</p>
<p>To run what it writes, you’ll also need Node 22.18 or later, Bun or Deno.</p></div>
<pre tabindex="0"><code>curl -fsSL https://given.vibes.dev/install.sh | sh
curl -fsSO https://given.vibes.dev/site/programs/workshops.given

given check workshops.given
given build workshops.given --to svelte</code></pre>
</div></section>`

/** The page around it, with what it says about itself in its first two lines. */
function whole(name: string, body: string): string {
  const [, title, about] = /^<!-- title: (.*) -->\n<!-- about: (.*) -->\n/.exec(body) ?? []
  if (!title || !about) throw new Error(`${name} doesn't say what it is about`)
  const url = `https://given.vibes.dev/${name === 'index.html' ? '' : name}`
  const here = (to: string) => (to === name ? ' aria-current="page"' : '')
  return `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<meta name="description" content="${about}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Given">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:image" content="https://given.vibes.dev/site/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Write the rules in English. Find the one you forgot. A workshop with no places left, and somebody who signed up for it.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="site/icon.svg" type="image/svg+xml">
<link rel="preload" href="site/fonts/literata.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="site/site.css">
<link rel="stylesheet" href="site/front.css">
</head>
<body>
<header class="top"><a class="name" href="./">Given</a>
<nav aria-label="Site"><a href="tour.html"${here('tour.html')}>Tour</a><a href="examples.html"${here('examples.html')}>Examples</a><a href="README.html">Guide</a><a href="https://github.com/vibesdotdev/given-lang">GitHub</a></nav></header>
<main>
${body.replace(/^(<!--.*-->\n){2}/, '')}
</main>
<footer class="band foot"><p>Given is open source under the MIT license. The checks, the code and the apps on this page all come from running it.</p>
<nav aria-label="More"><a href="tour.html">Tour</a><a href="examples.html">Examples</a><a href="README.html">Guide</a><a href="DESIGN.html">How it works</a><a href="PRIOR-ART.html">Compared with others</a><a href="https://github.com/vibesdotdev/given-lang">GitHub</a></nav></footer>
</body>
</html>
`
}

if (import.meta.main) {
  for (const [file, text] of Object.entries(await make())) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
    console.log(`${file} ${Math.round(text.length / 1000)} kB`)
  }
}

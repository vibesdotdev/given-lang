// Makes the pages of given.vibes.dev that show Given at work, and the apps on them, from site/pages/ and what `given` itself
// answers about site/programs/ and samples/: bun site/make.ts. Nothing that Given is said to answer is written by hand.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { given } from '../tests/given'
import { pageOf } from '../tests/page'
import { answer, code, curly, ink, names, safe, sentencesOf, type Names } from './ink'
import { screen, SEED } from './screen'
import { story } from './story'

const root = resolve(import.meta.dir, '..')
const read = (file: string) => readFileSync(join(root, file), 'utf8')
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

/** A day is how many days ago it was, when somebody opens the page. */
const TRACKED: Seed = {
  habits: [{ name: 'Walk for half an hour', reason: 'It clears my head.', paused: false }, { name: 'Read before bed', reason: 'Better than a screen.', paused: false }, { name: 'Water the plants', reason: '', paused: false }, { name: 'Practise the piano', reason: 'For the concert in May.', paused: true }],
  checks: [[1, 9, 8, 6, 5, 4, 3, 2, 1], [2, 2, 1, 0], [3, 5, 3], [4, 20]].flatMap(([habit, ...days]) => days.map((n) => ({ habit, day: `${n} days ago` }))),
}

/** Enough issues for a second part of the list. The one who looks is Ada, so the private project is there for her. */
const ISSUES: Seed = {
  people: ['Ada', 'Bo', 'Mai', 'Noor'].map((name) => ({ name })),
  projects: [{ name: 'Website', description: 'The new site, and what is wrong with the old one', private: false, owner: 1 }, { name: 'Shop floor', description: 'What breaks, and what is running out', private: false, owner: 2 }, { name: 'Hiring', description: 'Who we talk to, and what we thought', private: true, owner: 1 }],
  memberships: [{ project: 1, person: 2 }, { project: 3, person: 3 }],
  issues: [['Photos load slowly on a phone', 1], ['Label printer is out of labels', 2], ['Newsletter form says nothing after sending', 1], ['Prices without tax on the product page', 1], ['The map shows the old address', 1], ['Heating is on at night', 2], ['Back door does not close', 2]]
    .flatMap(([title, project], i) => ['', ', again', ', since Monday'].map((x, j) => ({ title: title + x, description: '', due: (i + j) % 3 ? `${i + j - 6} days ago` : '', stage: ['closed', 'doing', 'open'][(i + 2 * j) % 3], priority: ['normal', 'high', 'low'][i % 3], project, reporter: 1 + (i % 4), assignee: 1 + ((i + j) % 4) })))
    .concat([{ title: 'Search finds nothing for "café"', description: 'With an e it does.', due: '', stage: 'doing', priority: 'normal', project: 1, reporter: 4, assignee: 3 }, { title: 'Talk to the two people from Friday', description: 'Both of them can start in March.', due: '0 days ago', stage: 'open', priority: 'high', project: 3, reporter: 1, assignee: 3 }, { title: 'Opening hours are wrong in the footer', description: '', due: '2 days ago', stage: 'open', priority: 'high', project: 1, reporter: 2, assignee: 1 }]),
  comments: [{ text: 'It is right on the contact page.', day: '1 days ago', issue: 24, author: 2 }, { text: 'Then the footer has its own copy. I take it out.', day: '0 days ago', issue: 24, author: 1 }],
}

/** Issues without its server, as it is on the site. What was settled about it is in site/programs/issues.given.lock, which `given build` with a solver makes. */
export const kept_here = (text: string) => text + Object.keys(ISSUES).map((x) => `Given ${x} from @browser.${x}.\n`).join('')

export async function make(): Promise<Record<string, string>> {
  const at = mkdtempSync(join(tmpdir(), 'given-site-'))
  let files = 0
  /** Asks given about this program, in a folder of its own. */
  const ask = (text: string, words: string[], ends = [0], lock?: string) => {
    const dir = join(at, String(files++))
    mkdirSync(dir)
    writeFileSync(join(dir, 'app.given'), text)
    if (lock) writeFileSync(join(dir, 'app.given.lock'), lock)
    const r = given([words[0]!, 'app.given', ...words.slice(1)], dir)
    if (!ends.includes(r.code)) throw new Error(`given ${words.join(' ')} ended with ${r.code}: ${r.out}${r.err}`)
    return { out: r.out, dir }
  }
  const appOf = async (text: string, name: string, seed: Seed, as?: number) => app(await pageOf(join(ask(text, ['build', '--to', 'svelte', '--out', 'svelte']).dir, 'svelte')), name, seed, { as })
  try {
    const made: Record<string, string> = {}
    const page = (name: string, parts: Record<string, string>) => { made[name] = whole(name, read(`site/pages/${name}`).replace(/\{\{(\w+)\}\}/g, (_, x: string) => parts[x] ?? (x === 'install' ? INSTALL : (() => { throw new Error(`nothing is made for ${x}`) })()))) }

    // The front page: the sheet with every choice of rules, and one rule in every target.
    const sheet = read('site/programs/workshops.given')
    const sentences = sentencesOf(sheet), known = names(sheet)
    const rule_of = (start: string) => ink(sentences.find((s) => s.startsWith(start))!, known)
    // The rules are in the sheet in words of its own. What is suggested has to be one of them.
    const read_as = said(ask(sheet, ['read']).out)
    const place = (fix: string) => { const i = RULES.findIndex((x) => read_as[sentences.findIndex((s) => s.startsWith(x))] === fix); if (i < 0) throw new Error(`the sheet has no rule that says: ${fix}`); return i }
    const verdicts: Record<string, string> = {}
    for (let n = 0; n < 2 ** RULES.length; n++) {
      const has = RULES.map((_, i) => !(n & (1 << i)))
      const { out } = ask(sentences.filter((s) => !s.startsWith('When statement') && RULES.every((r, i) => has[i] || !s.startsWith(r))).join('\n'), ['check'], [0, 1])
      verdicts[has.map(Number).join('')] = verdict(out, place)
    }
    // Postgres and MySQL are written without a server to try them on (2). Their own tests do try them.
    const make = (to: string, ends?: number[]) => { const r = ask(sheet, ['build', '--to', to, '--out', 'made'], ends); return { ...r, dir: join(r.dir, 'made') } }
    const typescript = make('typescript')
    const rule = ({ dir }: { dir: string }) => {
      const file = readdirSync(join(dir, 'rules')).find((f) => readFileSync(join(dir, 'rules', f), 'utf8').includes('Only add a signup when'))!
      return { file: `rules/${file}`, code: readFileSync(join(dir, 'rules', file), 'utf8') }
    }
    const targets: { name: string; lang: string; file: string; code: string; note?: string }[] = [
      { name: 'TypeScript', lang: 'typescript', ...rule(typescript) },
      { name: 'Svelte', lang: 'svelte', file: 'AddSignup.svelte', code: readFileSync(join(make('svelte').dir, 'AddSignup.svelte'), 'utf8'), note: 'The form. The rule behind it is the TypeScript one.' },
      { name: 'Blood', lang: 'blood', ...rule(make('blood')) },
      { name: 'SQLite', lang: 'sql', ...rule(make('sqlite')) },
      { name: 'Postgres', lang: 'sql', ...rule(make('postgres', [0, 2])) },
      { name: 'MySQL', lang: 'sql', ...rule(make('mysql', [0, 2])) },
      { name: 'Python', lang: 'python', file: 'app.py', code: /def \w+\(now, row\):\n +"Only add a signup[^]*?\n\n/.exec(readFileSync(join(make(join(root, 'examples/targets/python')).dir, 'app.py'), 'utf8'))![0], note: 'From an add-on that Given knows nothing about.' },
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
      program: front(sheet, known),
      full: rule_of('Only add a signup'), cut: rule_of('Refuse'), cancel: rule_of('Whenever a workshop'),
      verdict: verdicts['110']!,
      verdicts: JSON.stringify(verdicts).replaceAll('<', '\\u003c'),
      tabs: targets.map((t, i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="made-${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${t.name}</button>`).join(''),
      panels: targets.map((t, i) => `<div role="tabpanel" id="made-${i}" aria-labelledby="tab-${i}"${i ? ' hidden' : ''}><p><b>${t.file}</b>${t.note ? ` ${t.note}` : ''}</p><pre tabindex="0"><code>${code(t.code, t.lang)}</code></pre></div>`).join('\n'),
      pairs: loose.map((x, i) => `<div><dt>${safe(x)}</dt><dd>${ink(understood[i]!, names([...start, ...understood].join('\n')))}</dd></div>`).join('\n'),
      members: code(members, 'typescript'),
      lifted: sentencesOf(lifted.out).filter((x) => !x.startsWith('Show')).map((x, _, all) => `<li${/removed from|"Deactivate"/.test(x) ? ' class="on"' : ''}>${ink(x, names(all.join('\n')))}</li>`).join('\n'),
      changes: Number(/all (\d+) changes/.exec(typescript.out)![1]).toLocaleString('en-US'),
      cards: EXAMPLES.map((x) => `<li><a href="examples.html#${x.name}"><div class="small" aria-hidden="true"><iframe src="site/apps/${x.name}.html" title="" tabindex="-1" loading="lazy" inert></iframe></div><h3>${x.card}</h3><p>${curly(x.about.split('. ')[0]!.replace(/\.$/, ''))}.</p></a></li>`).join('\n'),
    })
    made['site/apps/workshops.html'] = await appOf(sheet, 'workshops', WORKSHOPS)

    // The examples, each the sample of that name as it is.
    const shown: string[] = []
    for (const x of EXAMPLES) {
      const text = read(`samples/${x.name}.given`)
      if (!sentencesOf(text).includes(x.quote)) throw new Error(`samples/${x.name}.given doesn't say: ${x.quote}`)
      made[`site/apps/${x.name}.html`] = await appOf(text, x.name, x.seed, x.as)
      shown.push(`<section class="band example" id="${x.name}" aria-labelledby="${x.name}-h"><header><h2 id="${x.name}-h">${x.title}</h2><p>${x.about}</p><p class="try"><strong>Try it:</strong> ${x.try}</p></header>
<div class="beside"><div><div class="window"><div class="bar"><b>${x.card}</b><span>Running</span></div><iframe src="site/apps/${x.name}.html" title="${x.card}, running" loading="lazy"></iframe></div></div>
<div class="window source"><div class="bar"><b>${x.name}.given</b><a href="https://github.com/vibesdotdev/given-lang/blob/main/samples/${x.name}.given">On GitHub</a></div>${program(text, x.quote)}</div></div></section>`)
    }
    page('examples.html', { links: EXAMPLES.map((x) => `<a href="#${x.name}">${x.card}</a>`).join(''), examples: shown.join('\n') })

    // A whole app of several pages, and what is said when one of two of its rules isn't there.
    const tracker = read('examples/tracker/tracker.given'), tracked = names(tracker)
    const [cascade, once] = ['Whenever a habit is removed', 'Refuse anything that leaves more than 1 check'].map((x) => sentencesOf(tracker).find((s) => s.startsWith(x))!)
    // What comes after it is still the statement it was.
    const without = (sentence: string) => given(['check', 'app.given'], ask(tracker.replace(sentence, 'Show "It is not here".').replace(/^When statement 9 .*$/m, (x) => (sentence === once ? 'Show "Nor is what it says".' : x)), ['read'], [0, 1]).dir)
    const broken = without(cascade!).out.split(/\n(?=\S)/).find((x) => x.startsWith('BREAKS')), refused = without(once!).err.trim()
    if (!broken || !refused.includes(once!)) throw new Error(`the tracker was expected to break without these: ${broken} ${refused}`)
    page('tracker.html', {
      program: program(tracker, once!), cascade: ink(cascade!, tracked), once: ink(once!, tracked),
      broken: terminal('given check tracker.given', broken), refused: terminal('given check tracker.given', refused.replaceAll('app.given', 'tracker.given')),
      run: code(['tracker.given', 'tracker.build.given'].map((x) => `curl -fsSO https://raw.githubusercontent.com/vibesdotdev/given-lang/main/examples/tracker/${x}`).join('\n') + '\ngiven add svelte\ngiven run tracker.given', 'sh')
    })
    made['site/apps/tracker.html'] = app(await pageOf(join(ask(tracker, ['build', '--to', 'svelte', '--out', 'svelte']).dir, 'svelte')), 'tracker', TRACKED, { pages: true, store: 'browser' })

    // Another, for several people at once. Checking it takes a minute, so what was settled is in its lock, and what is said without a rule in its README. Its own test holds both to what Given says.
    const issues = read('examples/issues/issues.given'), known_there = names(issues), said_in = read('examples/issues/README.md')
    const [emptied, told] = ['Only remove a project when it has', 'Everyone may know when'].map((x) => sentencesOf(issues).find((s) => s.startsWith(x))!)
    const [stranded, learned] = ['BREAKS', 'careful'].map((x) => said_in.split('\n```\n').find((y) => y.startsWith(x))!.trim())
    page('issues.html', {
      program: program(issues, sentencesOf(issues).find((s) => s.startsWith('Only show a project'))!), emptied: ink(emptied!, known_there), told: ink(told!, known_there),
      stranded: terminal('given check issues.given', stranded!), learned: terminal('given check issues.given', learned!),
      run: code(['issues.given', 'issues.build.given', 'issues.given.lock'].map((x) => `curl -fsSO https://raw.githubusercontent.com/vibesdotdev/given-lang/main/examples/issues/${x}`).join('\n') + '\ngiven add svelte\ngiven add typescript\ngiven run issues.given', 'sh'),
    })
    // A page alone has no server that keeps anything, so here the browser does.
    made['site/apps/issues.html'] = app(await pageOf(join(ask(kept_here(issues), ['build', '--to', 'svelte', '--out', 'svelte'], [0], read('site/programs/issues.given.lock')).dir, 'svelte')), 'issues', ISSUES, { pages: true, as: 1, store: 'browser' })

    // From sentence to screen: the repair shop in parts, and in three looks that keep their repairs in one place.
    const shop = await screen(at), shop_names = names(read('samples/repairs.given')), said_there = (x: string) => ink(x, shop_names)
    const lines = (text: string) => String(text.trim().split('\n').length)
    page('screen.html', {
      says: `<div class="bar" role="presentation"><b>repairs.given</b></div>${shop.parts.map((x, i) => `<button type="button" role="tab" id="say-${i}" aria-controls="piece-${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" style="order: ${2 * i}" data-place="${safe(x.place).replaceAll('"', '&quot;')}" data-where="${x.where}"${x.press ? ` data-press="${safe(x.press)}"` : ''}><small aria-hidden="true">${x.n}</small><span>${said_there(x.says)}</span></button>`).join('')}`,
      pieces: shop.parts.map((x, i) => `<div role="tabpanel" id="piece-${i}" aria-labelledby="say-${i}"${i ? ' hidden' : ''}>${x.pieces.map((p) => `<div class="bar"><b>${p.file}</b><span>${p.from === p.to ? `line ${p.from}` : `lines ${p.from} to ${p.to}`}</span></div><pre tabindex="0"><code>${code(p.text, p.lang)}</code></pre>`).join('')}</div>`).join('\n'),
      where: shop.parts[0]!.where, shown: ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][shop.parts.length]!, count: String(shop.count),
      puts: shop.puts.map((x) => `<li style="counter-set: line ${x.n}">${said_there(x.says)}</li>`).join(''),
      css: code(shop.mine.css.trim(), 'css'), css_lines: lines(shop.mine.css), svelte: code(shop.mine.svelte, 'svelte'), svelte_lines: lines(shop.mine.svelte),
      again: said_there(shop.again), rebuilt: terminal('given build repairs.given --to svelte --out app', shop.answer),
      run: code(RUN, 'sh'),
      // It is linked to from the moment it is there.
      going: existsSync(join(root, 'design/targets/README.md')) ? '<a href="https://github.com/vibesdotdev/given-lang/tree/main/design/targets">The design is written down</a>, and none of it works yet.' : 'None of this works yet.',
    })
    made['site/apps/shop-parts.html'] = app(shop.apps.plain, 'shop-parts', SEED, { fresh: true })
    for (const look of ['plain', 'css', 'board'] as const) made[`site/apps/shop-${look}.html`] = app(shop.apps[look], 'shop', SEED, { bare: true })

    // The tour, in which one program grows, and is asked about as it stands there.
    let grown = ''
    const parts: Promise<string>[] = []
    const tour = read('site/pages/tour.html').replace(/\{\{add\n([^]*?)\}\}/g, (_, added: string) => {
      const from = sentencesOf(grown).length
      grown += added
      const all = said(ask(grown, ['read']).out)
      if (all.length < sentencesOf(grown).length) throw new Error(`not all of this was read: ${added}`)
      return `<div class="window"><div class="bar"><b>tools.given</b></div><ol class="given" style="counter-reset: line ${from}">${sentencesOf(added).map((x) => `<li>${ink(x, names(grown))}</li>`).join('')}</ol></div><!--${grown.length}-->`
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
      return '<div class="window"><div class="bar"><b>Tools</b><span>Running</span></div><iframe src="site/apps/tools.html" title="The app so far" loading="lazy"></iframe></div>'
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
const terminal = (asked: string, text: string) => `<div class="window night"><div class="bar"><b>Terminal</b></div><pre tabindex="0"><code><span class="rem">$</span> <b>${asked}</b>\n${answer(text)}</code></pre></div>`
/** A whole program to read, with the sentence that is spoken of marked. */
function program(text: string, quote: string): string {
  const known = names(text)
  return `<ol class="given">${text.trim().split('\n').map((x) => (!x.trim() ? '<li class="gap"></li>' : x.startsWith('#') ? `<li class="note">${ink(x, known)}</li>` : `<li${x === quote ? ' class="on"' : ''}>${ink(x, known)}</li>`)).join('')}</ol>`
}
/** The sheet on the front page up to its page, where the rules can be switched off and the promise shows whether it holds. */
function front(text: string, known: Names): string {
  return `<ol class="given">${text.slice(0, text.indexOf('# The page')).trim().split('\n').map((s) => {
    if (!s) return '<li class="gap"></li>'
    if (s.startsWith('#')) return `<li class="note">${ink(s, known)}</li>`
    const i = RULES.findIndex((r) => s.startsWith(r)), last = i === RULES.length - 1
    if (i < 0) return `<li${s.startsWith('There') ? ' class="never"' : s.includes(' belongs to ') ? ' class="belongs"' : ''}><span>${ink(s, known)}</span></li>`
    return `<li class="rule${last ? ' ghost' : ''}"><label><input type="checkbox" id="rule-${i}"${last ? '' : ' checked'}><span>${ink(s, known)}</span></label></li>`
  }).join('')}</ol>`
}

/** What `given check` said, for a page: what goes wrong, in pictures, and what would mend it; or that nothing does. */
function verdict(text: string, place: (fix: string) => number): string {
  let tried = ''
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
    // The sentence that stopped being true is marked in the program.
    const line = first.includes('There are never') ? 'never' : first.includes('still exists') ? 'belongs' : undefined
    if (!line) throw new Error(`a promise that can be pointed at was expected: ${first}`)
    // One hole at a time.
    return `<p class="state bad" data-line="${line}">Found a way around your rules</p><h2>${title}</h2>${frames}<div class="fix"><p>Given also suggests a rule that prevents it.</p><button type="button" data-add="${place(fix)}">Add the missing rule</button></div>`
  }
  if (!tried) throw new Error(`given check was expected to say something: ${text}`)
  return `<p class="state good">No way around your rules</p><h2>Nobody loses their place</h2>${story(['workshop 1 is added (places 1)', 'signup 1 is added (belongs to workshop 1)', "workshop 1's places stays"]).frames}<div class="fix"><p>Given tried every change in ${tried} situations, with up to 2 workshops and 2 signups. Switch a rule off to see what it’s there for.</p><a class="button" href="#app-section">See the app it writes</a></div>`
}

/** The app as it was made, with something in it to start with, storage of its own, and the fonts and colours of the site unless it's `bare`. */
function app(html: string, name: string, seed: Seed, { as, bare, fresh, pages, store = 'db' }: { as?: number; bare?: true; fresh?: true; pages?: true; store?: string } = {}): string {
  const rows = Object.fromEntries(Object.entries(seed).map(([set, list]) => [set, { rows: list.map((x, i) => ({ id: i + 1, ...x })), last: list.length }]))
  const key = `given:${name}:${store}`
  const mine = html.replaceAll('`given:${', `\`given:${name}:\${`)
  if (mine === html) throw new Error('an app was expected to keep its things under given:')
  const start = `${bare ? '' : '<link rel="stylesheet" href="../app.css">'}<meta name="robots" content="noindex"><script>
const day = (_, n) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' })
const fresh = () => localStorage.setItem('${key}', ${JSON.stringify(JSON.stringify(rows)).replaceAll('<', '\\u003c')}.replace(/(-?\\d+) days ago/g, day))
${fresh ? 'fresh()' : `localStorage.getItem('${key}') ?? fresh()`}
${pages ? "// Its pages have addresses of their own, from \"/\" on.\nconst here = location.href\nhistory.replaceState(null, '', '/')\nfunction startOver() { fresh(); location.replace(here) }" : 'function startOver() { fresh(); location.reload() }'}${as ? `\nif (!location.search) history.replaceState(null, '', '?as=${as}')` : ''}
// The page around it gives it the height it needs, unless it is one to scroll in, as a window is.
addEventListener('load', () => new ResizeObserver(() => { if (frameElement && !frameElement.classList.contains('still')) frameElement.style.height = document.body.scrollHeight + 'px' }).observe(document.body))
</script>`
  return mine.replace('<body>', () => `${start}<body>`)
}

/** How to get from sentences to a page in a browser, as it was tried. */
const RUN = `# A Svelte project, without its example page
npm create vite@latest shop -- --template svelte-ts --no-interactive
cd shop && npm install && rm src/App.svelte

# The program, and the app
curl -fsSO https://given.vibes.dev/samples/repairs.given
given build repairs.given --to svelte --out src

# What starts it
cat > src/main.ts <<'END'
import { mount } from 'svelte'
import App from './App.svelte'
mount(App, { target: document.body })
END

npm run dev`

const INSTALL = `<section class="band night get" id="install" aria-labelledby="g-h"><div class="two">
<div><h2 id="g-h">Install Given</h2>
<p>One program, a 3 MB download, for Linux and for macOS 15 or later on Apple silicon. For Windows, take the zip from the <a href="https://github.com/vibesdotdev/given-lang/releases">releases page</a>. It isn’t signed yet, so Windows and macOS may warn you if you download it with a browser.</p>
<p>To run what it writes, you’ll also need Node 22.18 or later, Bun or Deno.</p></div>
<div class="window"><div class="bar"><b>Terminal</b></div><pre tabindex="0"><code>${code(`# Install it
curl -fsSL https://given.vibes.dev/install.sh | sh

# Get the workshops program from this site
curl -fsSO https://given.vibes.dev/site/programs/workshops.given

# Check it, and make the app
given check workshops.given
given build workshops.given --to svelte`, 'sh')}</code></pre></div>
</div></section>`

/** Three dots, as in "therefore": what follows from what is given. */
const LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.4"/><circle cx="5" cy="18" r="3.4"/><circle cx="19" cy="18" r="3.4"/></svg>'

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
<meta property="og:image:alt" content="Write the rules in English. Find the one you forgot. A program made of sentences, with one it calls out.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="site/icon.svg" type="image/svg+xml">
<link rel="preload" href="site/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="site/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="site/site.css">
<link rel="stylesheet" href="site/front.css">
</head>
<body>
<header class="top night"><a class="name" href="./">${LOGO}Given</a>
<nav aria-label="Site"><a href="tour.html"${here('tour.html')}>Tour</a><a href="screen.html"${here('screen.html')}>Sentence to screen</a><a href="examples.html"${here('examples.html')}>Examples</a><a href="README.html">Guide</a><a class="away" href="https://github.com/vibesdotdev/given-lang">GitHub</a></nav></header>
<main>
${body.replace(/^(<!--.*-->\n){2}/, '')}
</main>
<footer class="band night foot"><p class="name">${LOGO}Given</p><p>Given is open source under the MIT license. The checks, the code and the apps on this page all come from running it.</p>
<nav aria-label="More"><a href="tour.html">Tour</a><a href="screen.html">From sentence to screen</a><a href="examples.html">Examples</a><a href="tracker.html">A habit tracker</a><a href="issues.html">Issues</a><a href="README.html">Guide</a><a href="DESIGN.html">How it works</a><a href="PRIOR-ART.html">Compared with others</a><a href="https://github.com/vibesdotdev/given-lang">GitHub</a></nav></footer>
<script src="site/contents.js"></script><script src="site/copy.js"></script>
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

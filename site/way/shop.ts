// What inside.html shows: a project of two apps, site/programs/bike-shop, as somebody would see it in an editor. Every file and every answer here is what `given` made of it
// while the site was made, but for those in SKETCHES, which say on the page that they can't be done yet.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given, givenToo } from '../../tests/given'
import { pageOf } from '../../tests/page'
import { answer, code, curly, ink, names } from '../ink'

const root = resolve(import.meta.dir, '../programs/bike-shop')
const SENTENCES = ['shop.given', 'desk.given', 'desk.build.given', 'window.given', 'window.build.given']

/** What each kind of sentence causes, by how it starts. A sentence that nothing here is about stops the site. */
const CAUSES: [start: string, kind: string, does: string][] = [
  ['A customer has', 'A thing', 'Customers exist, and this is what’s known about each. It becomes a table in the database, and a type in the code.'],
  ['A repair has', 'A thing', 'Repairs exist. The stage can only ever be one of those three words. A repair always has a customer, so one without can’t be saved.'],
  ['Given customers from', 'Where it’s kept', 'Customers live in the app’s database, and are still there after a restart.'],
  ['Given repairs from', 'Where it’s kept', 'Repairs live in the app’s database, and are still there after a restart.'],
  ['Get repairs with stage equals started', 'A group', 'A list that keeps itself up to date. A repair is in it for as long as its stage is “started”.'],
  ['Get repairs with stage equals ready', 'A group', 'A list that keeps itself up to date. A repair is in it for as long as its stage is “ready”.'],
  ['Get repairs with stage equals waiting', 'A group', 'Only the desk needs this list, so it’s said here and not in shop.given.'],
  ['Refuse anything', 'A rule', 'Whatever would make a third is undone as a whole, whichever button, form or app it came from. Whoever did it is told why.'],
  ['Only remove a repair', 'A rule', 'A repair that isn’t ready can’t be removed, by anybody or anything.'],
  ['Whenever a customer', 'What follows', 'Removing a customer removes their repairs in the same step, or nothing at all.'],
  ['There are never', 'A promise', 'This makes no code. Given has to show that it’s always true, and stops the build if it isn’t.'],
  ['Use customers', 'Another file', 'Brings in those four from shop.given, with every rule there. An app can’t use the shop and leave out its rules.'],
  ['Use repairs', 'Another file', 'Brings in those two from shop.given, with every rule there.'],
  ['Show a form to add a customer', 'On the page', 'A form with those two boxes.'],
  ['Show a form to add a repair', 'On the page', 'A form with a box for each of those. A repair belongs to a customer, so that one is a list to choose from.'],
  ['Show waiting repairs', 'On the page', 'A list with a heading and a line for each repair.'],
  ['Show repairs in progress', 'On the page', 'A list with a heading and a line for each repair in that group.'],
  ['Show repairs to collect', 'On the page', 'A list with a heading and a line for each repair in that group.'],
  ['Each repair in waiting', 'A button', 'A button on each of those lines, and what it does. If a rule refuses, the repair stays where it was.'],
  ['Each repair in repairs in progress', 'A button', 'A button on each of those lines. It moves the repair to the next list.'],
  ['Each repair in repairs to collect', 'A button', 'A button on each of those lines. The rule in shop.given allows it, as these are all ready.'],
  ['Build the page', 'What it’s made of', 'The page is written in Svelte. Another word here gives another language, with the same rules.'],
  ['Build the server', 'What it’s made of', 'The server is written in TypeScript. It holds every rule again, so nobody gets round one by not using the page.'],
  ['Keep everything', 'What it’s made of', 'Which database it is. The sentences about customers and repairs don’t change with it.'],
]
/** Sentences whose code doesn't have them written above it. */
const MAKES: [start: string, files: string[]][] = [
  ['A customer has', ['things/customer.ts']], ['A repair has', ['things/repair.ts']], ['Given ', ['store.ts']], ['Build the page', ['svelte/App.svelte', 'svelte/page.css']], ['Build the server', ['typescript/serve.ts', 'typescript/seam.ts']], ['Keep everything', ['typescript/store.ts']],
]

const tight = (html: string) => html.replace(/<span class="line">([^]*?)<\/span>(?=\n<span class="line">|$)/g, '$1').replace(/<span style="color:var\(--c-([a-z-]+)\)">/g, (_, x: string) => (x === 'foreground' ? '<span>' : `<span class="c-${x.replace('token-', '')}">`)).replace(/<span>([^<]*)<\/span>/g, '$1')
const LANG: Record<string, string> = { ts: 'typescript', svelte: 'svelte', css: 'css', lock: 'json', md: 'json' }
const coloured = (file: string, text: string) => tight(code(text, LANG[file.split('.').pop()!] ?? 'typescript'))
/** The lines that are different from what was there, with what each was before. */
const beside = (file: string, now: string, was = now) => {
  const a = was.split('\n'), b = now.split('\n'), before = coloured(file, was).split('\n')
  return coloured(file, now).split('\n').map((x, i) => (a.length === b.length && a[i] !== b[i] ? `<del>${before[i]}</del><ins>${x}</ins>` : `${x}\n`)).join('')
}
const under = (dir: string, at = ''): string[] => readdirSync(join(dir, at), { withFileTypes: true }).filter((x) => !x.name.startsWith('.')).flatMap((x) => (x.isDirectory() ? under(dir, join(at, x.name)) : [join(at, x.name)])).sort()

export type Line = { n: number; html: string; statement?: number; read?: string; kind?: string; does?: string; files: string[]; holds: string[] }
export type Run = { command: string; out: string; lines: Record<string, Line[]>; files: Record<string, string>; marks: Record<string, 'new' | 'changed' | 'yours'>; sketch?: true }

/** The lines of a program, with what each was read as and which files have it. */
function linesOf(dir: string, file: string, made: Map<string, string>): Line[] {
  const text = readFileSync(join(dir, file), 'utf8'), known = names(SENTENCES.map((x) => readFileSync(join(dir, x), 'utf8')).join('\n')), base = file.replace('.given', '')
  const read = file.includes('.build.') ? [] : [...given(['read', file], dir).out.matchAll(/^ +(\d+) {2}(.*)$/gm)].map((x) => x[2]!)
  let n = 0
  return text.trimEnd().split('\n').map((raw, i) => {
    const html = raw ? ink(raw, known) : ''
    if (!raw || raw.startsWith('#')) return { n: i + 1, html, files: [], holds: [] }
    const cause = CAUSES.find(([start]) => raw.startsWith(start)), as = read[n++] ?? raw
    if (!cause) throw new Error(`inside.html has nothing to say about: ${raw}`)
    const extra = MAKES.filter(([start]) => raw.startsWith(start)).flatMap(([, x]) => x), app = file.startsWith('window') ? ['window'] : file.startsWith('desk') ? ['desk'] : ['desk', 'window']
    const files = [...made].filter(([at, x]) => app.some((a) => at.startsWith(`out/${a}/`)) && (extra.some((e) => at.endsWith(e)) || x.includes(as) || x.includes(`"${base} ${n}"`) && !at.includes('/svelte/'))).map(([at]) => at)
    return { n: i + 1, html, statement: n, ...(as !== raw && { read: ink(as, known) }), kind: cause[1], does: cause[2], files, holds: [] }
  })
}

const swap = (dir: string, file: string, from: string | RegExp, to: string) => {
  const at = join(dir, file), was = readFileSync(at, 'utf8'), now = was.replace(from, to)
  if (now === was) throw new Error(`${file} was expected to have ${from}`)
  writeFileSync(at, now)
}
const shown = (dir: string, out: string) => answer(out.replaceAll(`${dir}/`, '').replace(/\n +What holds was tried[^\n]*/, '').split('\n').filter((x) => !/^ {2}wrote/.test(x)).join('\n').trim())
const wrote = (out: string) => [...out.matchAll(/^ {2}wrote (.*)$/gm)].map((x) => `out/desk/${x[1]}`)

export async function shop(at: string) {
  const dir = join(at, 'bike-shop')
  cpSync(root, dir, { recursive: true })
  const must = (r: { code: number; out: string; err: string }, ends = 0) => { if (r.code !== ends) throw new Error(`the bike shop ended with ${r.code}, not ${ends}: ${r.out}${r.err}`); return r.out + (ends ? r.err : '') }
  const [desk] = await Promise.all([givenToo(['build', 'desk.given'], dir), givenToo(['build', 'window.given'], dir).then((r) => must(r))])
  const first = must(desk)
  const made = new Map(under(dir).filter((x) => x.startsWith('out/')).map((x) => [x, readFileSync(join(dir, x), 'utf8')]))
  const lines = Object.fromEntries(SENTENCES.map((f) => [f, linesOf(dir, f, made)]))
  for (const [, promise, , on] of first.matchAll(/^(?:holds|always) +(.*?\.) (.*?rests on shop (\d+).*)$/gm)) for (const l of lines['shop.given']!) if (l.statement === Number(on)) l.holds.push(curly(promise!))
  const all: Record<string, string> = Object.fromEntries([...made].map(([f, text]) => [f, coloured(f, text)]))
  all['desk.given.lock'] = coloured('x.lock', readFileSync(join(dir, 'desk.given.lock'), 'utf8').split('\n').slice(0, 60).join('\n') + '\n…')

  /** The same project with something changed in it, and what is answered then. */
  const after = async (name: string, change: (to: string) => void, words: string[], ends = 0): Promise<[string, Run]> => {
    const to = join(at, `shop-${name}`)
    cpSync(dir, to, { recursive: true })
    change(to)
    const out = must(await givenToo(words, to), ends), marks: Run['marks'] = {}, files: Run['files'] = {}
    for (const f of under(to)) {
      if (!f.startsWith('out/') || readFileSync(join(to, f), 'utf8') === made.get(f)) continue
      marks[f] = wrote(out).includes(f) ? 'changed' : 'yours'; files[f] = beside(f, readFileSync(join(to, f), 'utf8'), made.get(f))
    }
    const changed = SENTENCES.filter((f) => readFileSync(join(to, f), 'utf8') !== readFileSync(join(dir, f), 'utf8'))
    for (const f of changed) marks[f] = 'changed'
    return [name, { command: `given ${words.join(' ')}`, out: shown(to, out), lines: Object.fromEntries(changed.map((f) => [f, linesOf(to, f, made)])), files, marks }]
  }
  const cut = (start: RegExp) => (to: string) => swap(to, 'shop.given', start, '')
  const build = ['build', 'desk.given'], heading = 'out/desk/svelte/RepairsToCollect.svelte', button = 'out/desk/typescript/buttons/start-repair.ts'
  const runs = Object.fromEntries(await Promise.all([
    after('no-limit', cut(/^Refuse anything.*\n/m), ['check', 'shop.given'], 1),
    after('no-follow', cut(/^Whenever a customer.*\n/m), ['check', 'shop.given'], 1),
    after('again', () => {}, build),
    after('reworded', (to) => swap(to, 'shop.given', 'remove that customer\'s repairs', 'remove repairs with customer equals that customer'), build),
    after('three', (to) => { swap(to, 'shop.given', 'Refuse anything that leaves more than 2', 'Refuse anything that leaves more than 3'); swap(to, 'shop.given', 'never more than 2', 'never more than 3') }, build),
    after('edited', (to) => swap(to, heading, '>Repairs to collect</h2>', '>Ready for you</h2>'), build),
    after('broken', (to) => swap(to, button, 'stage: "started"', 'stage: "ready"'), build, 1),
  ])) as Record<string, Run>
  runs.first = { command: 'given build desk.given', out: shown(dir, first), lines: {}, files: {}, marks: {} }

  // The two apps as they run on the page, which has no server.
  const page = join(at, 'shop-pages')
  mkdirSync(page)
  for (const f of ['shop.given', 'desk.given', 'window.given']) cpSync(join(root, f), join(page, f))
  const apps = Object.fromEntries(await Promise.all(['desk', 'window'].map(async (a) => { must(await givenToo(['build', `${a}.given`, '--to', 'svelte', '--out', a], page)); return [a, await pageOf(join(page, a))] as const })))
  return { shows: { lines, files: all, runs: { ...runs, ...sketches(lines) }, count: wrote(first).length }, apps: apps as Record<'desk' | 'window', string> }
}
export type Shows = Awaited<ReturnType<typeof shop>>['shows']

const BOARD = `<!-- Show repairs on a board that I can drag between stages. -->
<script lang="ts">
  import { change } from './logic/given'
  import { repairs } from './logic/things/repair'
  const stages = ['waiting', 'started', 'ready'] as const

  // If a rule refuses, change() leaves the repair where it was.
  const drop = (e: DragEvent, stage: (typeof stages)[number]) => {
    const id = Number(e.dataTransfer!.getData('id'))
    return change(() => repairs.set((r) => r.id === id, { stage }))
  }
</script>

<div class="board">
  {#each stages as stage}
    <section ondragover={(e) => e.preventDefault()} ondrop={(e) => drop(e, stage)}>
      <h2>{stage}</h2>
      {#each $repairs.filter((r) => r.stage === stage) as r (r.id)}
        <article draggable="true" ondragstart={(e) => e.dataTransfer!.setData('id', String(r.id))}>{r.bike}</article>
      {/each}
    </section>
  {/each}
</div>`
const MINE = `<script lang="ts">
  // Yours. The data and the rules still come from ./logic.
  import { change } from './logic/given'
  import { repairs } from './logic/things/repair'
  import { Kanban } from '../../our-design-system'
</script>

<Kanban items={$repairs} column="stage" onmove={(id, stage) => change(() => repairs.set((r) => r.id === id, { stage }))} />`

const TOY = `<!-- A toy, to try how it feels. Nobody ships this. -->
<div draggable="true" style="transition: transform .15s"
  ondragstart="this.style.transform = 'rotate(3deg) scale(1.04)'"
  ondragend="this.style.transform = ''">Red city bike</div>`

/** What can't be done yet, as it might be. */
function sketches(lines: Record<string, Line[]>): Record<string, Run> {
  const known = names(readFileSync(join(root, 'shop.given'), 'utf8'))
  const more = (file: string, added: { text: string; kind: string; does: string; files?: string[]; deep?: true }[]): Record<string, Line[]> => {
    const was = lines[file] ?? [], from = was.length
    return { [file]: [...was, ...added.map((a, i) => ({ n: from + i + 1, html: (a.deep ? '  ' : '') + ink(a.text, known), statement: from + i + 1, kind: a.kind, does: a.does, files: a.files ?? [], holds: [] }))] }
  }
  const board = 'out/desk/svelte/RepairBoard.svelte', css = 'out/desk/svelte/look/start-button.css', says = { text: 'Show repairs on a board that I can drag between stages.', kind: 'Your AI writes this', files: [board], does: 'Given has no pattern for a board you can drag. It works out what must be true: each repair is on it once, under its stage; dropping one changes its stage and nothing else; a refused move goes back, and says why. Then your AI writes it.' }
  const tried = 'try 1  refused\n       Two repairs are started. A third is dropped on "started".\n       The rule in shop.given refuses it, but the board shows it there.\n       Sent back with these steps.'
  const sketch = (command: string, out: string, rest: Omit<Run, 'command' | 'out' | 'sketch'>): Run => ({ command, out: answer(out), sketch: true, ...rest })
  return {
    ai: sketch('given build desk.given', `1 sentence needs code that nobody has written yet.\nAsking your AI for RepairBoard.svelte\n\n${tried}\ntry 2  does all that the sentence says\n\nLook at it, and approve it: given run desk.given`, { lines: more('desk.given', [says]), files: { [board]: coloured(board, BOARD) }, marks: { 'desk.given': 'changed', [board]: 'new' } }),
    asked: sketch('you  The Start button is easy to miss.', 'Your AI suggests one new sentence in desk.given:\n  + The "Start" button is large and green.\nThe rules stay as they are. Yes, no, or say more?\n\nyou  Yes\n\n1 part is written again: the look of the "Start" button\nEverything else stays as you approved it.', {
      lines: more('desk.given', [{ text: 'The "Start" button is large and green.', kind: 'How it looks', does: 'Your AI wrote this sentence, not only code. So the next time anything is built, by whichever AI, the button is still large and green.', files: [css] }]),
      files: { [css]: `<span class="c-comment">/* The "Start" button is large and green. */</span>\n[data-button="start-repair"] { background: #0a6d53; color: #fff; padding: .75rem 1.5rem; font-size: 1.125rem; }` }, marks: { 'desk.given': 'changed', [css]: 'new' } }),
    refer: sketch('given build desk.given', 'What your AI has to go by for 1 part has changed.\nAsking your AI for RepairBoard.svelte, with 2 files:\n  reference/board.png        for how it looks\n  reference/try-drag.html    for how dragging feels\n\ntry 1  does all that the sentence says\n\nLook at it beside board.png, and approve it: given run desk.given', {
      lines: more('desk.given', [{ ...says, does: 'The lines under it point to files of yours. They tell the AI what you have in mind. What must be true still comes from the sentences.' }, { text: 'Make it look like reference/board.png.', kind: 'Something to go by', does: 'A drawing, a photo or a screenshot. Nobody can prove that two things look alike, so you’re shown both side by side.', files: ['reference/board.png'], deep: true }, { text: 'Make dragging work as in reference/try-drag.html.', kind: 'Something to go by', does: 'A toy version that you or your AI made. It’s read, not shipped. If the file changes, only this part is made again.', files: ['reference/try-drag.html'], deep: true }]),
      files: { [board]: coloured(board, BOARD), 'reference/try-drag.html': coloured('x.svelte', TOY), 'reference/board.png': '' }, marks: { 'desk.given': 'changed', 'reference/board.png': 'new', 'reference/try-drag.html': 'new', [board]: 'changed' } }),
    back: sketch('given versions "repairs on a board"', '3  now     as in reference/board.png\n2          no library for the dragging\n1          the first one you approved\n\n$ given back "repairs on a board" 1\nVersion 1 is back. No AI was asked: its code was kept, and so was its sentence.\n1 part changed, and everything else stays. Version 3 is kept too.', { lines: more('desk.given', [{ ...says, kind: 'Version 1 is back', does: 'Each part keeps its own versions: the sentence, the code, and what you approved. So one part can go back while the rest stays as it is now.' }]), files: { [board]: coloured(board, BOARD) }, marks: { 'desk.given': 'changed', [board]: 'changed' } }),
    how: sketch('given build desk.given', 'What must be true about 1 part has changed.\nAsking your AI for RepairBoard.svelte, with your 2 notes\n\ntry 1  does all that the sentence and the notes say\n\nLook at it, and approve it: given run desk.given', {
      lines: more('desk.given', [{ ...says, does: 'The lines under it say how. Your AI has to follow them, and they’re checked where they can be.' }, { text: 'Save when it is dropped, not while it moves.', kind: 'How, in your words', does: 'This can be checked: nothing may be saved before the drop.', files: [board], deep: true }, { text: 'Use no library for the dragging.', kind: 'How, in your words', does: 'This can be checked: the code may not bring in anything new.', files: [board], deep: true }]),
      files: { [board]: coloured(board, BOARD) }, marks: { 'desk.given': 'changed', [board]: 'changed' } }),
    mine: sketch('given build desk.given', '"repairs on a board" is built with RepairBoard.svelte, which is yours.\nNo AI was asked. It does all that the sentence says.', {
      lines: { ...more('desk.given', [{ ...says, kind: 'Your own file', does: 'Your file takes the place of whatever would have been written. It’s held to the same sentence.', files: ['RepairBoard.svelte'] }]), ...more('desk.build.given', [{ text: 'Build repairs on a board with RepairBoard.svelte.', kind: 'Your own file', does: 'This sentence works for lists today on a branch, and isn’t released.', files: ['RepairBoard.svelte'] }]) },
      files: { 'RepairBoard.svelte': coloured(board, MINE) }, marks: { 'desk.given': 'changed', 'desk.build.given': 'changed', 'RepairBoard.svelte': 'yours' } }),
    online: sketch('given deploy bike-shop.given', 'This would change:\n  + a Postgres database, used by both apps\n  + desk.example.com      from desk.given\n  + window.example.com    from window.given\n\nNothing is changed until you say yes.', {
      lines: more('bike-shop.given', [{ text: 'The desk is the app in desk.given, at desk.example.com.', kind: 'An app', does: 'Which apps there are, and where people find them.' }, { text: 'The window is the app in window.given, at window.example.com.', kind: 'An app', does: 'The second app. It has the same rules, because it uses the same shop.given.' }, { text: 'Both keep everything in one Postgres database.', kind: 'What they share', does: 'One database for the whole shop. Today each app says for itself where it keeps things.' }, { text: 'Only people who work here can open the desk.', kind: 'Who gets in', does: 'What you’d otherwise set up at a host by hand.' }]), files: {}, marks: { 'bike-shop.given': 'new' } }),
  }
}

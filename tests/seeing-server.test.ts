// What a server sends to someone who may not see everything: everything here reads what really goes over the connection, the first
// answer, each later change and the answers to what is asked. design/seeing/README.md says what should be in it.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { copied, given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const WHAT = `A person has a name and a phone.
A team has a name and a secret flag.
An issue has a title, a note, a points number and a private flag.
An issue belongs to a person as author.
An issue belongs to a team.
Whenever a person is removed, remove issues with author equals that person.
Whenever a team is removed, remove that team's issues.
Given the signed-in person as me.
Get issues with points more than 5 as big issues.
Get the total points of issues as work.
`
const HIDES = `Only show an issue when its private is false or its author is me.
Only show a team when its secret is false.
Only show the note of an issue when its author is me.
Only show the points of an issue when its author is me.
Only show the phone of a person when that person is me.
Everyone may know how many issues there are.
`
const PAGE = `Show the work.
Show people as a list with name and the number of issues.
Show teams as a list with name.
Show issues as a list with title, author and team.
Show big issues as a list with title.
Show a search box for issues by title and note.
Show a way to sort issues by title and points.
Show a search box for people by name and phone.
Show a form to add an issue with title, note, points, private, author and team.
Show a form to change an issue with title and note.
Each issue in big issues has a "Split" button to set points of that issue to 5.
Each issue has a "Remove" button to remove that issue.
Each person has a "Forget" button to remove that person.
Ask before removing an issue.
`
/** What the code calls everything, so that the test can say what there is. */
const its = (as: string, fields: string) => ({ as, fields: Object.fromEntries(fields.split(' ').map((f) => [f, f])) })
const TOLD = JSON.stringify({ things: { people: its('people', 'name phone'), teams: its('teams', 'name secret'), issues: its('issues', 'title note points private author team') }, sets: {}, numbers: {}, buttons: [] })
const SMALL = {
  'shelf/small/target.json': JSON.stringify({ name: 'small', version: '0.1.0', form: 4, can: ['rules', 'pages', 'finding', 'hiding'], on: { typescript: { version: '0.1', at: 'logic' } }, patterns: 'patterns', files: [{ write: 'page.txt', by: 'page' }], needs: [{ program: 'node', least: '18' }] }),
  'shelf/small/patterns/page.txt': '«each p in page.pieces»«p.label»\n«end»',
}
const put = (at: string, files: Record<string, string>) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) } }
function place(text: string, page = 'Small') {
  const at = dir()
  copied(resolve('targets/typescript'), join(at, 'shelf/typescript'))
  copied(resolve('targets/svelte'), join(at, 'shelf/svelte'))
  copied(resolve('targets/sqlite'), join(at, 'shelf/sqlite'))
  put(at, { 'app.given': text, 'app.build.given': `Build the page with ${page}.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n`, ...SMALL })
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: join(at, 'shelf') })
  return { at, says, add: () => { for (const t of ['typescript', 'sqlite', page.toLowerCase()]) expect(says('add', t).err).toBe('') } }
}
const free = () => new Promise<number>((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)) }) })
const until = async (what: string, done: () => unknown) => { for (const stop = Date.now() + 20_000; Date.now() < stop; await Bun.sleep(20)) if (await done()) return; throw new Error(`never: ${what}`) }

type Row = { id: number; [f: string]: unknown }
type Said = { done?: true; gone?: string; over?: string; refused?: string; removed?: { set: string; id: number }[]; turn: number; view: { me: number; world: Record<string, Row[]>; sets: Record<string, number[]>; numbers: Record<string, number>; counts?: Record<string, Record<string, Record<string, number>>> } }
const ADA = 1, BOB = 2, NOBODY = 0

describe('over the connection', () => {
  const { at, says, add } = place(WHAT + HIDES + PAGE)
  let p: Bun.Subprocess | undefined
  let url = ''
  let built: ReturnType<typeof says>
  /** The text as it was sent, before anything reads it. */
  const view = async (as: number) => (await fetch(`${url}/given/view?as=${as}`)).text()
  const ask = async (as: number, what: object, dry = false) => { const r = await fetch(`${url}/given/ask?as=${as}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what, once: crypto.randomUUID(), dry }) }); return { status: r.status, text: await r.text() } }
  const said = (x: { text: string }) => JSON.parse(x.text) as Said
  /** Everything there is now. Ids go on from what was there before. */
  const now = async (world: Record<string, Row[]>) => { const r = await fetch(`${url}/given/situation`, { method: 'POST', body: JSON.stringify({ world }) }); if (!r.ok) throw new Error(await r.text()) }
  const person = (id: number, name: string) => ({ id, name, phone: `phone-of-${name}` })
  const issue = (id: number, more: object = {}) => ({ id, title: `title-${id}`, note: `note-${id}`, points: 1, private: false, author: ADA, team: 1, ...more })
  const WORLD = { people: [person(ADA, 'Ada'), person(BOB, 'Bob')], teams: [{ id: 1, name: 'Open', secret: false }, { id: 2, name: 'Moles', secret: true }], issues: [issue(1, { points: 4711 }), issue(2, { private: true }), issue(3, { author: BOB, points: 7 }), issue(4, { team: 2 })] }

  beforeAll(async () => {
    add()
    built = says('build', 'app.given')
    if (built.code) throw new Error(built.err)
    const port = await free()
    writeFileSync(join(at, 'told.json'), TOLD)
    p = Bun.spawn(['node', resolve('targets/typescript/try.mjs'), 'serve', join(at, 'out/app/typescript'), String(port), join(at, 'told.json')], { stdin: 'pipe', stdout: 'ignore', stderr: 'inherit' })
    url = `http://127.0.0.1:${port}`
    await until('a server', () => fetch(url).then(() => true, () => false))
  }, 900_000)
  afterAll(async () => { p?.kill(9); await p?.exited })

  test('it is built, and page and server together do what the sentences say', () => {
    expect(built.err).toBe('')
    expect(built.out).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
    expect(built.out).toMatch(/no sentence says how anyone signs in/)
  })

  test('both are TypeScript without a mistake', () => {
    put(at, { 'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'esnext', module: 'preserve', strict: true, noUncheckedIndexedAccess: true, noUnusedLocals: true, lib: ['esnext', 'dom', 'dom.iterable'], types: ['node'], typeRoots: [resolve('node_modules/@types')], noEmit: true }, include: ['out/app/typescript/**/*.ts', 'out/app/small/logic/**/*.ts'] }) })
    const p = Bun.spawnSync([process.execPath, 'x', '--package', 'typescript@6.0.3', 'tsc', '-p', at])
    expect(p.stdout.toString()).toBe('')
  }, 900_000)

  test('the first answer has nothing of a thing that someone may not see, and not the field that they may not', async () => {
    await now(WORLD)
    const bob = await view(BOB)
    expect(bob).not.toMatch(/title-2|note-1|note-2|note-4|4711|Moles|phone-of-Ada|private|secret/)
    const { view: v } = JSON.parse(bob) as Said
    expect(v.world.issues).toEqual([{ id: 1, title: 'title-1', author: ADA, team: 1 }, { id: 3, title: 'title-3', note: 'note-3', points: 7, author: BOB, team: 1 }, { id: 4, title: 'title-4', author: ADA }]) // and the third isn't said to be in a team that is hidden
    expect(v.sets['big issues']).toEqual([3])
    expect(v.numbers).toEqual({ work: 7 })
    expect(v.world.people).toEqual([{ id: ADA, name: 'Ada' }, person(BOB, 'Bob')])
    const ada = await view(ADA)
    expect(ada).toMatch(/title-2.*note-2/)
    expect(ada).not.toMatch(/note-3|phone-of-Bob|Moles/)
    expect(JSON.parse(ada).view.sets['big issues']).toEqual([1])
    const nobody = await view(NOBODY)
    expect(nobody).not.toMatch(/note|points|phone|title-2|Moles/)
  })

  test('how many there are is told where everyone may know it, and only of what they see', async () => {
    await now(WORLD)
    expect((JSON.parse(await view(BOB)) as Said).view.counts).toEqual({ issues: { author: { 1: 3, 2: 1 } } }) // with the private one, as a sentence says
  })

  test('two worlds that differ only in what is hidden are sent as the same', async () => {
    const all = async (issues: Row[], phone: string) => { await now({ ...WORLD, people: [{ ...person(ADA, 'Ada'), phone }, person(BOB, 'Bob')], issues }); return JSON.parse(await view(BOB)).view }
    expect(await all([issue(1, { note: 'x', points: 9 }), issue(2, { private: true })], '1')).toEqual(await all([issue(1, { note: 'y', points: 2 }), issue(2, { private: true, title: 'other', note: 'z' })], '2'))
  })

  test('each later change says nothing of what is hidden, and nothing at all when only that changed', async () => {
    await now(WORLD)
    const stop = new AbortController()
    const heard: Record<number, string> = { [ADA]: '', [BOB]: '' }
    for (const as of [ADA, BOB]) void (async () => { for await (const part of (await fetch(`${url}/given/changes?as=${as}`, { signal: stop.signal })).body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) heard[as] += part })().catch(() => {})
    await until('what there is', () => heard[ADA]!.includes('view') && heard[BOB]!.includes('view'))
    const before = heard[BOB]!
    expect(said(await ask(ADA, { do: 'set', set: 'issues', id: 1, with: { note: 'a-new-note' } })).done).toBe(true)
    expect(said(await ask(ADA, { do: 'set', set: 'issues', id: 2, with: { title: 'a-new-title' } })).done).toBe(true)
    await until('the change, for whoever may see it', () => heard[ADA]!.includes('a-new-title'))
    await Bun.sleep(300)
    expect(heard[BOB]).toBe(before) // not even that something changed
    await ask(ADA, { do: 'set', set: 'issues', id: 1, with: { title: 'for-all', note: 'for-none' } })
    await until('what everyone may see', () => heard[BOB]!.includes('for-all'))
    expect(heard[BOB]).not.toMatch(/for-none|a-new|note-[124]|title-2|4711|Moles|phone-of-Ada/)
    stop.abort()
  })

  test('what is hidden is answered as what was never there', async () => {
    await now(WORLD)
    const same = async (one: object, other: object) => { const a = await ask(BOB, one), b = await ask(BOB, other); expect(a).toEqual(b); return a }
    expect(said(await same({ do: 'set', set: 'issues', id: 2, with: { title: 'x' } }, { do: 'set', set: 'issues', id: 99, with: { title: 'x' } })).gone).toBe('That is no longer there.')
    await same({ do: 'press', button: 'remove issue', id: 2 }, { do: 'press', button: 'remove issue', id: 99 })
    const add = (team: number) => ({ do: 'add', set: 'issues', with: { title: 'new', note: '', points: 0, private: false, author: BOB, team } })
    await same(add(2), add(99))
    expect(said(await ask(ADA, { do: 'press', button: 'remove issue', id: 2 }, true)).removed).toEqual([{ set: 'issues', id: 2 }])
  })

  test('a button that only some have gives away nothing about the others', async () => {
    const press = async (points: number) => { await now({ ...WORLD, issues: [issue(1, { points })] }); const { over, done } = said(await ask(BOB, { do: 'press', button: 'split issue', id: 1 })); return { over, done } }
    expect(await press(9)).toEqual(await press(2))
    await now(WORLD)
    expect(said(await ask(BOB, { do: 'press', button: 'split issue', id: 3 })).done).toBe(true)
  })

  test('what a removal would take along is only said of what someone may see', async () => {
    await now(WORLD)
    const bob = await ask(BOB, { do: 'press', button: 'forget person', id: ADA }, true)
    expect(said(bob).removed).toEqual([{ set: 'people', id: 1 }, { set: 'issues', id: 1 }, { set: 'issues', id: 4 }])
    expect(bob.text).not.toMatch(/title-2|4711|phone-of-Ada/)
    const done = await ask(BOB, { do: 'press', button: 'forget person', id: ADA })
    expect(said(done).removed).toEqual(said(bob).removed!)
  })
})

describe('what would give it away', () => {
  const FEW = `A person has a name.
A note has a text and belongs to a person.
Whenever a person is removed, remove that person's notes.
Given the signed-in person as me.
Only show the text of a note when its person is me.
Show people as a list with name.
Show notes as a list with text and person.
Show a form to add a note with text and person.
`
  const ASKED = `A person has a name.
A note has a text and belongs to a person.
A comment has a text and belongs to a note.
Whenever a person is removed, remove that person's notes.
Whenever a note is removed, remove that note's comments.
Given the signed-in person as me.
Only show a note when its person is me.
Only remove a note when its person is me.
Show people as a list with name.
Show notes as a list with text and person.
Show comments as a list with text.
Show a form to add a comment with text and note.
Each note has an input for text.
Each note has a "Remove" button to remove that note.
`
  // By what it answers when somebody asks for a hidden one by its id, which no page would do.
  const GONE = 'if (b.set && !reaches(by, b.list, id as number)) return { gone: words.gone }', NOT = 'if (!reaches(by, set as string, id as number)) return { gone: words.gone }'
  for (const [what, file, from, to, says] of [
    ['answers otherwise about a hidden one', 'who.ts', 'rows(l).some(', 'l.table.rows.some(', 'gives away'],
    ['lets a hidden one be linked to', 'serve.ts', '!reaches(by, f.to, x as number) ? 0 : x', 'false ? 0 : x', 'gives away'],
    ['has a rule refuse what is hidden', 'serve.ts', GONE, 'if (b.set && !b.set.has(id as number)) return { gone: words.gone }\n  if (b.set) return went(by, dry, () => void b.press(id as number))', 'gives away'],
    ['answers otherwise when only asked what would come of it', 'serve.ts', GONE, `if (dry && b.set) return went(by, dry, () => void b.press(id as number))\n  ${GONE}`, 'gives away'],
    ['changes it, and says that it is gone', 'serve.ts', NOT, `if (!dry && !reaches(by, set as string, id as number)) change(() => boxes[0]!.table.set((r) => r.id === id, all as any))\n    ${NOT}`, 'changes something that is hidden'],
  ] as const) test(`a server that ${what} is found out`, () => {
    const x = place(ASKED)
    const path = join(x.at, 'shelf/typescript/files', file)
    const text = readFileSync(path, 'utf8')
    expect(text.split(from).length).toBe(2)
    writeFileSync(path, text.replace(from, () => to))
    x.add()
    const r = x.says('build', 'app.given', '--even-if-unsure')
    expect(r).toMatchObject({ code: 1, err: expect.stringContaining(`The server ${says}`) })
    expect(existsSync(join(x.at, 'out/app/typescript'))).toBe(false)
  }, 900_000)

  test('a server that sends it is found out, and nothing is written', () => {
    const x = place(FEW), who = join(x.at, 'shelf/typescript/files/who.ts'), text = readFileSync(who, 'utf8')
    expect(text).toContain('=> seen(set).rows')
    writeFileSync(who, text.replace('=> seen(set).rows', '=> set.rows'))
    x.add()
    const r = x.says('build', 'app.given')
    expect(r.err).toMatch(/should see .* and is shown/)
    expect([r.code, existsSync(join(x.at, 'out/app/typescript'))]).toEqual([1, false])
  }, 900_000)
  test('a page or a server that knows nothing of it is refused', () => {
    for (const target of ['small', 'typescript']) {
      const x = place(FEW), at = join(x.at, 'shelf', target, 'target.json')
      writeFileSync(at, readFileSync(at, 'utf8').replace(/,\s*"hiding"/, ''))
      x.add()
      expect(x.says('build', 'app.given').err).toMatch(new RegExp(`because ${target} can't keep anything from anyone yet, and would show what these hide`))
      expect(existsSync(join(x.at, 'out'))).toBe(false)
    }
  }, 60_000)
  test('"given check" says that what can be looked for can be read, shown or not', () => {
    const x = place(WHAT + HIDES.replace(/Everyone.*\n/, '') + PAGE)
    const { out } = x.says('check', 'app.given', '--upto', '1') // as this is read off the sentences, and trying two of each takes 20 seconds of work
    expect(out).not.toContain('nothing on the page shows the note') // which the form to change one does
    expect(out).toContain('The issues can be sorted by points, and nothing on the page shows the points of an issue.')
    expect(out).toContain('The people can be searched by phone, and nothing on the page shows the phone of a person. It can be read all the same')
  }, 60_000)
})

// Nobody can sign in yet. So only here, whoever has the cookie as=2 is person 2.
describe('a page in Svelte, for two people', () => {
  const { at, says, add } = place(WHAT + HIDES + PAGE, 'Svelte')
  let p: Bun.Subprocess | undefined, open: Awaited<ReturnType<typeof browser>>, url = ''
  beforeAll(async () => {
    add()
    const r = says('build', 'app.given')
    if (r.code) throw new Error(r.out + r.err)
    open = await browser()
    if (!open) return
    const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(join(at, 'out/app/svelte')))!
    put(at, { 'dist/index.html': `${before} src="/app.js">${after}`, 'dist/app.js': script!.replaceAll('<\\/script', '</script'), 'start.mjs': `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
await serve({ port: Number(process.argv[2]), file: ':memory:', page: 'dist', who: (request) => Number(/as=(\\d+)/.exec(request.headers.cookie ?? '')?.[1] ?? 0) })
const { change, people, teams, issues } = await import('./out/app/typescript/index.ts')
if (!change(() => {
  for (const name of ['Ada', 'Bob']) people.add({ name, phone: 'phone-of-' + name })
  for (const name of ['Open', 'Moles']) teams.add({ name, secret: name === 'Moles' })
  for (const [k, author, team, hidden, points] of [[1, 1, 1, false, 4711], [2, 1, 1, true, 1], [3, 2, 1, false, 7], [4, 1, 2, false, 1]]) issues.add({ title: 'title-' + k, note: 'note-' + k, points, private: hidden, author, team })
})) throw new Error('nothing is there')
` })
    const port = await free()
    url = `http://127.0.0.1:${port}`
    p = Bun.spawn(['node', 'start.mjs', String(port)], { cwd: at, stdout: 'ignore', stderr: 'inherit' })
    await until('a server', () => fetch(url).then((r) => r.ok, () => false))
  }, 900_000) // building it is 35 seconds of work, and five times that on a computer that is busy. This only ends what would never end
  afterAll(async () => { p?.kill(9); await open?.close() }, 60_000)

  test('has none of what decides who may see what', () => {
    const all = [...new Bun.Glob('**/*.{ts,svelte}').scanSync(join(at, 'out/app/svelte'))]
    expect(all.filter((f) => /seen|who-sees|shown|rules/.test(f))).toEqual([])
    expect(all.map((f) => readFileSync(join(at, 'out/app/svelte', f), 'utf8')).join('')).not.toContain('protects nothing')
  })
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('shows each of them what is theirs to see', async () => {
    if (!open) return
    const wrong: string[] = [], came: string[] = []
    const as = async (id: number) => { const tab = await open!.newPage({ extraHTTPHeaders: { cookie: `as=${id}` } } as object); tab.on('pageerror', (e) => wrong.push(e.message)); if (id === BOB) tab.on('response' as never, ((r: any) => { if (!/changes/.test(r.url())) void r.text().then((t: string) => came.push(t), () => {}) }) as never); await tab.goto(url); return tab }
    const ada = await as(ADA), bob = await as(BOB)
    const text = (tab: Tab) => tab.evaluate(() => document.body.innerText)
    const has = (tab: Tab, what: string) => until(what, async () => (await text(tab)).includes(what))
    await has(ada, 'title-2'); await has(bob, 'title-3')
    expect(await text(bob)).not.toMatch(/title-2|Moles|phone-of-Ada|4711/)
    expect(await text(bob)).toContain('Not shown') // the team of issue 4
    expect(await text(bob)).toMatch(/Ada\s+Issues\s+3/) // which everyone may know
    const issues = async (tab: Tab) => (await text(tab)).match(/title-\d(?=\nAuthor)/g) ?? []
    const search = async (tab: Tab, what: string) => { await tab.getByRole('searchbox').nth(1).fill(what); await Bun.sleep(500); return issues(tab) }
    expect([await search(bob, 'note-1'), await search(bob, 'note-3'), await search(ada, 'note-1')]).toEqual([[], ['title-3'], ['title-1']])
    await search(bob, ''); await search(ada, '')
    await bob.getByRole('combobox').nth(0).selectOption({ label: 'Highest points first' })
    await until('the order', async () => String(await issues(bob)) === 'title-3,title-1,title-4') // his own, and then the ones that he can't see the points of, as they were added

    // Something that is hidden from him changes, and nothing on his page does, nor is anything sent.
    await bob.evaluate(() => { const w = window as any; w.changes = 0; new MutationObserver((all) => { w.changes += all.length }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true }) })
    const change = async (tab: Tab, title: string) => { await tab.locator('li, article, tr').filter({ hasText: title }).getByRole('button', { name: 'Change' }).nth(0).click(); return tab.getByRole('dialog') }
    const hers = await change(ada, 'title-1')
    await hers.locator('input').nth(1).fill('only-hers')
    await hers.getByRole('button', { name: 'Save' }).click()
    await until('it is kept', async () => (await search(ada, 'only-hers')).length === 1)
    await Bun.sleep(300)
    expect(await bob.evaluate(() => (window as any).changes)).toBe(0)

    // He gives it another title. What he wasn't shown stays as it is.
    const his = await change(bob, 'title-1')
    expect(await his.locator('input').nth(1).inputValue()).toBe('')
    await his.locator('input').nth(0).fill('title-9')
    await his.getByRole('button', { name: 'Save' }).click()
    await has(ada, 'title-9') // while she still looks for "only-hers"
    expect(await issues(ada)).toEqual(['title-9'])
    expect(wrong).toEqual([])
    expect(came.join('')).not.toMatch(/title-2|note-[124]|only-hers|Moles|phone-of-Ada|4711/)
  }, 90_000)
})

// A long list beside a server: the server finds, counts and orders, and only sends what is on the screen. design/find/README.md and
// design/targets/server.md say what each side promises. Search has to mean the same as on a page that has no server.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { copied, given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const LOGIC = `A person has a name.
An issue has a title, a note, a due date, a points number, an urgent flag and a stage of open, doing or closed and belongs to a person.
A comment has a text and belongs to an issue.
Whenever an issue is removed, remove comments with issue equals that issue.
Whenever a person is removed, remove issues with person equals that person.
`
const FIND = `Show a search box for issues by title, note and person.
Show a filter for issues by stage, urgent and person.
Show a way to sort issues by title, due, stage, person and points.
Show 3 issues at a time.
`
const APP = `${LOGIC}The page is called "Tracker".
Show a page called "People" at "/people".
Each issue has a page at "/issues/" followed by its id.
Show issues as a list with title, person and the number of comments, newest first.
Show people as a list with name.
Show comments as a list with text.
${FIND}Show a form to add an issue with title, stage and person.
Show the stage of each issue on its page.
Each issue has a "Remove" button to remove that issue.
Show a "Clear closed" button to remove issues with stage equals closed.
Show links to the pages.
Put people on the page "People".
Put its comments on the page of each issue.
Ask before removing an issue.
`
const MADE = 'Build the page with Svelte.\nBuild the server with TypeScript.\n'
const open = await browser()
const at = dir(), alone = dir()
type View = { world: Record<string, { id: number; [f: string]: unknown }[]>; parts?: Record<string, { ids: number[]; found: number }> }
type Look = { parts?: Record<string, object>; ones?: Record<string, string>; in?: string }
const running: ReturnType<typeof Bun.spawn>[] = []

const made = (at: string, text: string, made: string, shelf = resolve('targets'), ...more: string[]) => {
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  writeFileSync(join(at, 'app.build.given'), made)
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: shelf })
  for (const t of ['typescript', 'svelte']) expect(says('add', t).err).toBe('')
  return says('build', 'app.given', ...more)
}
/** Text that is hard to compare: capitals that have none or two, letters made of two parts, and what means something to a database. */
const PIECES = ['é', 'e\u0301', 'É', 'ß', 'ss', 'SS', 'ẞ', 'İ', 'i', 'I', 'ı', 'Æ', 'æ', 'ø', 'Ł', 'ﬁ', 'fi', 'Σ', 'ς', 'σ', 'ǅ', 'Å', 'ö', 'o', 'ñ', 'n', 'a', 'A', 'z', 'Z', '1', '2', '%', '_', '\\', "'", '"', '-', '日本', '👍']
let seed = 7
const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n
const one = <T>(all: readonly T[]) => all[any(all.length)]!
const word = () => Array.from({ length: 1 + any(4) }, () => one(PIECES)).join('')
const text = () => Array.from({ length: any(4) }, word).join(one([' ', '  ', '\u00a0']))
const PEOPLE = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, name: i ? word() : '' }))
const ISSUES = Array.from({ length: 160 }, (_, i) => ({ id: i + 1, title: text(), note: text(), stage: one(['open', 'doing', 'closed']), urgent: !any(3), due: one(['', '2026-01-02', '2026-03-04', '2025-12-31']), points: any(5) - 2, person: 1 + any(9) }))

const start = async (at: string, rows = true) => {
  writeFileSync(join(at, 'start.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
const { store, kept } = await serve({ port: Number(process.argv[2]), file: ':memory:', page: 'dist' })
const rows = JSON.parse(process.argv[3])
store.save(Object.entries(rows).flatMap(([table, all]) => all.map((put) => ({ table, put }))))
for (const k of kept) if (rows[k.name]) k.table.rows = store.load(k.name, k.table.blank).rows
`)
  const port = 20000 + Math.floor(Math.random() * 20000)
  running.push(Bun.spawn(['node', 'start.mjs', String(port), JSON.stringify(rows ? { people: PEOPLE, issues: ISSUES, comments: [1, 2, 160].map((id) => ({ id, text: `Remark ${id}`, issue: id })) } : {})], { cwd: at, stdout: 'ignore', stderr: 'inherit' }))
  const url = `http://127.0.0.1:${port}`
  for (let i = 0; i < 400 && !(await fetch(`${url}/given/view`).then((r) => r.ok, () => false)); i++) await Bun.sleep(50)
  const view = async (look?: Look) => { const r = await fetch(`${url}/given/view${look ? `?look=${encodeURIComponent(JSON.stringify(look))}` : ''}`); const text = await r.text(); return { status: r.status, text, view: (JSON.parse(text) as { view: View }).view } }
  const ask = async (ask: object, look?: Look) => { const r = await fetch(`${url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask, look }) }); return { status: r.status, ...((await r.json()) as { view: View; removed?: object[]; gone?: string }) } }
  return { url, view, ask }
}
let server: Awaited<ReturnType<typeof start>>
beforeAll(async () => {
  const built = made(at, APP, MADE)
  expect(built.out + built.err).toMatch(/together they behave as the sentences say/)
  const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(join(at, 'out/app/svelte')))! // the server lets the page run no other script
  mkdirSync(join(at, 'dist'))
  writeFileSync(join(at, 'dist/index.html'), `${before} src="/app.js">${after}`)
  writeFileSync(join(at, 'dist/app.js'), script!.replaceAll('<\\/script', '</script'))
  server = await start(at)
}, 900_000)
afterAll(async () => { for (const p of running) p.kill(9); await open?.close() }, 60_000)

const part = (q: object = {}) => ({ issues: { search: '', by: {}, sort: '', shown: 3, ...q } })
const ids = (rows: { id: number }[]) => rows.map((r) => r.id)
const button = (tab: Tab, name: string) => tab.getByRole('button', { name, exact: true })
const until = async (what: string, is: () => Promise<boolean>) => { for (let i = 0; i < 400; i++) { if (await is()) return; await Bun.sleep(25) } throw new Error(`never: ${what}`) }
const shown = (tab: Tab) => tab.evaluate(() => [...document.querySelectorAll('[id^="issues_"]')].map((x) => Number(x.id.slice(7))))
const says = (tab: Tab) => tab.evaluate(() => document.querySelector('.found')?.textContent ?? '')
const it = test.skipIf(!open)

test('only what is on the screen is sent, with what belongs there, and how many there are', async () => {
  expect((await server.view()).view).toMatchObject({ world: { issues: [], comments: [] }, parts: {} })
  const { view, text } = await server.view({ parts: part() })
  expect(view.parts).toEqual({ issues: { ids: [160, 159, 158], found: 160 } })
  expect(ids(view.world.issues!)).toEqual([158, 159, 160])
  expect(view.world.comments).toEqual([{ id: 160, issue: 160, text: 'Remark 160' }]) // which is counted beside it
  // "note" and "urgent" are only looked for, and no sentence shows them.
  expect(Object.keys(view.world.issues![0]!)).toEqual(['id', 'title', 'stage', 'person'])
  expect(text).not.toMatch(/"note"|"urgent"|"points"/)
  // The page of one, which is on no screen of the list.
  const its = (await server.view({ ones: { issues: '2' } })).view
  expect([ids(its.world.issues!), ids(its.world.comments!)]).toEqual([[2], [2]])
  expect((await server.view({ ones: { issues: '999' } })).view.world.issues).toEqual([])
}, 60_000)

test('nothing can be looked for that no sentence says', async () => {
  for (const look of [
    { parts: { people: part().issues } }, { parts: part({ by: { title: 'x' } }) }, { parts: part({ by: { stage: 'gone' } }) }, { parts: part({ by: { person: '1 or 1' } }) }, { parts: part({ by: { constructor: '1' } }) },
    { parts: part({ sort: 'note' }) }, { parts: part({ shown: 0 }) }, { parts: part({ shown: 1e99 }) }, { parts: part({ search: { $ne: '' } }) }, { parts: part({ of: 1 }) }, { ones: { people: '1' } }, { ones: { issues: 1 } }, { in: 7 }, { parts: 'issues' }, [1],
  ] as Look[]) {
    expect([look, (await server.view(look)).status]).toEqual([look, 400])
    expect([look, (await server.ask({ do: 'press', button: 'remove issue', id: 1 }, look)).status]).toEqual([look, 400])
  }
  expect((await fetch(`${server.url}/given/view?look={`)).status).toBe(400)
  expect((await server.view({ parts: part({ search: '' }), ones: { issues: '1' } })).view.world.issues!.some((r) => r.id === 1)).toBe(true) // and nothing was removed
}, 60_000)

// The same page without a server looks for the same things in the browser. What comes out, in which order and how many has to be the same.
it('looking means the same on the server as on a page alone, for letters of every kind', async () => {
  const built = made(alone, APP, 'Build the page with Svelte.\n')
  expect(built.out + built.err).toMatch(/as the sentences say/)
  const html = await pageOf(join(alone, 'out/app/svelte'))
  const tab = await open!.newPage({ locale: 'de-DE' })
  await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }))
  await tab.goto('http://app.test/')
  const cases = Array.from({ length: 500 }, (_, i) => ({
    // Part of what is there, as whole texts of their own would hardly ever be found.
    search: !any(4) ? '' : Array.from({ length: 1 + any(2) }, () => { const all = [...(any(3) ? one(ISSUES).title : any(2) ? one(PEOPLE).name : word())], from = any(all.length || 1); const x = all.slice(from, from + 1 + any(3)).join(''); return [x, x.toLowerCase(), x.toUpperCase()][any(3)] }).join(' '),
    by: { ...(!any(3) && { stage: one(['open', 'doing', 'closed']) }), ...(!any(4) && { urgent: one(['yes', 'no']) }), ...(!any(4) && { person: String(1 + any(10)) }) },
    sort: one(['', '', 'title', '-title', 'due', '-due', 'stage', '-stage', 'person', '-person', 'points', '-points']), shown: i % 5 ? 200 : 3 * (1 + any(9)),
  }))
  const here = await tab.evaluate(async ([people, issues, cases]) => {
    const { logic, again } = window as any
    // The rows as they are, as no sentence is about how they got there.
    logic.change(() => { logic.people.add(...(people as object[])); logic.issues.add(...(issues as object[])) })
    const out: { ids: number[]; found: number }[] = []
    for (const q of cases as { search: string; by: Record<string, string>; sort: string; shown: number }[]) {
      history.replaceState(null, '', `/?${new URLSearchParams({ ...(q.search && { 'issues.search': q.search }), ...Object.fromEntries(Object.entries(q.by).map(([k, x]) => [`issues.${k}`, x])), ...(q.sort && { 'issues.sort': q.sort }), 'issues.shown': String(q.shown) })}`)
      again()
      await new Promise((r) => setTimeout(r))
      out.push({ ids: [...document.querySelectorAll('[id^="issues_"]')].map((x) => Number(x.id.slice(7))), found: Number(/^(?:Showing \d+ of )?(\d+|No)/.exec(document.querySelector('.found')!.textContent!)?.[1]?.replace('No', '0') ?? 0) })
    }
    return out
  }, [PEOPLE, ISSUES, cases] as const)
  const language = await tab.evaluate(() => navigator.language)
  const there: { ids: number[]; found: number }[] = []
  for (const q of cases) there.push((await server.view({ parts: { issues: q }, in: language })).view.parts!.issues!)
  cases.forEach((q, i) => expect([q, there[i]!]).toEqual([q, here[i]!]))
  expect(there.filter((x, i) => cases[i]!.search && x.found && x.found < 160).length).toBeGreaterThan(100) // so that something was tried
  await tab.close()
}, 900_000)

it('a page asks as someone types, and Back, a reload and "Show more" keep what was asked', async () => {
  const s = await start(at)
  await s.ask({ do: 'press', button: 'remove issue', id: 160 })
  const tab = await open!.newPage({})
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  await tab.goto(s.url)
  await until('the first three', async () => (await shown(tab)).join() === '159,158,157')
  expect(await says(tab)).toBe('Showing 3 of 159 issues')
  await button(tab, 'Show 3 more').click()
  await until('six', async () => (await shown(tab)).length === 6)
  expect(await tab.evaluate(() => [...document.activeElement!.parentElement!.children].indexOf(document.activeElement!))).toBe(3) // the keyboard goes on from the first of the new ones
  const find = async (q: object) => (await s.view({ parts: part(q) })).view.parts!.issues!
  await tab.getByRole('searchbox').pressSequentially('strasse ss')
  await tab.getByRole('searchbox').fill('ss')
  const ss = await find({ search: 'ss' })
  expect(ss.found).toBeGreaterThan(3)
  await until('those with ss', async () => (await shown(tab)).join() === ss.ids.join() && (await says(tab)) === `Showing 3 of ${ss.found} issues found`)
  await tab.locator('.find select').nth(0).selectOption('open')
  const both = await find({ search: 'ss', by: { stage: 'open' } })
  await until('the open ones among them', async () => (await shown(tab)).join() === both.ids.join())
  await until('it in the address', async () => (await tab.evaluate(() => location.search)).includes('issues.stage=open'))
  await tab.reload()
  await until('the same after a reload', async () => (await shown(tab)).join() === both.ids.join())
  await tab.goBack()
  await until('the step before', async () => (await shown(tab)).join() === ss.ids.join())
  // To the page of one and back again.
  await tab.locator('#issues_' + ss.ids[1] + ' a').click()
  await until('its page', async () => (await tab.evaluate(() => location.pathname)) === `/issues/${ss.ids[1]}` && !(await tab.evaluate(() => document.body.innerText)).includes('There is no'))
  await tab.goBack()
  await until('the list as it was', async () => (await shown(tab)).join() === ss.ids.join())
  expect(await tab.getByRole('searchbox').inputValue()).toBe('ss')
  expect(wrong).toEqual([])
  await tab.close()
}, 900_000)

it('what others change comes when it matches, and only then', async () => {
  const s = await start(at)
  const tab = await open!.newPage({})
  await tab.goto(`${s.url}/?issues.search=stra%C3%9Fe`)
  await until('nothing', async () => (await says(tab)) === 'No issues found')
  const heard: string[] = []
  const stop = new AbortController()
  void (async () => { for await (const x of (await fetch(`${s.url}/given/changes?look=${encodeURIComponent(JSON.stringify({ parts: part({ search: 'strasse' }) }))}`, { signal: stop.signal })).body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) heard.push(x) })().catch(() => {})
  await until('the first news', async () => heard.length === 1)
  await s.ask({ do: 'press', button: 'remove issue', id: 5 })
  await Bun.sleep(300)
  expect(heard).toHaveLength(1) // it is not on this screen and doesn't match, so not even that something changed is said
  const add = (title: string) => s.ask({ do: 'add', set: 'issues', with: { title, stage: 'open', person: 2 } })
  await add('Wide road')
  await Bun.sleep(300)
  expect([heard.length, await says(tab)]).toEqual([1, 'No issues found'])
  await add('Hauptstrasse')
  await until('the one that matches', async () => (await says(tab)) === '1 issue found' && (await shown(tab)).join() === '162')
  await until('news of it', async () => heard.length === 2)
  const gone = await s.ask({ do: 'press', button: 'remove issue', id: 1 }, { parts: part() }) // which is on no screen, and is done and said all the same
  expect(gone).toMatchObject({ status: 200, removed: [{ set: 'issues', id: 1 }, { set: 'comments', id: 1 }] })
  expect(await s.ask({ do: 'press', button: 'remove issue', id: 1 })).toMatchObject({ status: 409 })
  stop.abort()
  await tab.close()
}, 900_000)

it('before something is removed, all of it is said, also what is not on the screen', async () => {
  const s = await start(at)
  const tab = await open!.newPage({})
  await tab.goto(s.url)
  await until('the button', async () => (await button(tab, 'Clear closed').count()) === 1)
  await button(tab, 'Clear closed').click()
  const asks = () => tab.evaluate(() => document.querySelector('dialog')?.textContent ?? '')
  await until('the question', async () => (await asks()).includes(`Remove ${ISSUES.filter((x) => x.stage === 'closed').length} issues?`))
  await tab.close()
}, 60_000)


const LITTLE = `A person has a name.
An issue has a title and a stage of open or closed and belongs to a person.
Only remove a person when it has no issues.
Only add an issue when its person is in people.
Get issues with stage equals open as open issues.
Show open issues as a list with title and person, newest first.
Show a search box for open issues by title and person.
Show 2 open issues at a time.
Each issue in open issues has a "Close" button to mark that issue as closed.
Show a form to add a person with name.
`
const rows = { people: ['Ana', 'Ben', 'Cas', 'Dee'].map((name, i) => ({ id: i + 1, name })), issues: [1, 2, 3, 4, 5, 6].map((id) => ({ id, title: `Road ${id}`, stage: id === 6 ? 'closed' : 'open', person: id === 5 ? 1 : 1 + (id % 4) })) }
/** What the server says of these, with something of its code changed. */
const asked = (at: string, looks: Look[], from = '', to = '') => {
  const d = dir()
  cpSync(join(at, 'out/app/typescript'), d, { recursive: true })
  if (from) { const f = join(d, 'who.ts'), text = readFileSync(f, 'utf8'); expect(text).toContain(from); writeFileSync(f, text.replace(from, to)) }
  writeFileSync(join(d, 'try.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { people, issues } = await import('./index.ts'), { there, looks } = await import('./who.ts')
people.rows = ${JSON.stringify(rows.people)}; issues.rows = ${JSON.stringify(rows.issues)}
console.log(JSON.stringify(${JSON.stringify(looks)}.map((l) => there(0, looks(l)))))
`)
  const p = Bun.spawnSync(['node', 'try.mjs'], { cwd: d })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString()) as View[]
}
const some = (q: object = {}) => ({ parts: { 'open issues': { shown: 2, ...q } } })

test('with a name goes only who is on the screen, and what is hidden is in no count, order or search', () => {
  const at = dir()
  expect(made(at, LITTLE, MADE).err).toBe('')
  const looks = [some(), some({ search: 'ana' }), some({ search: 'road' })]
  const [all, ana] = asked(at, looks)
  expect(all).toMatchObject({ parts: { 'open issues': { ids: [5, 4], found: 5 } }, world: { people: [{ id: 1, name: 'Ana' }] } })
  expect(ana!.parts).toEqual({ 'open issues': { ids: [5, 4], found: 2 } })
  // Whoever decides who may see what has one place to do it in, and all of this goes by it: here nobody may see issue 5, nor that there is an Ana.
  const [less, noAna, road] = asked(at, looks, 'const rows = (l: List): Any[] => {', 'const rows = (l: List): Any[] => every(l).filter((r) => (l.name === "people" ? r.id !== 1 : r.id !== 5))\nconst every = (l: List): Any[] => {')
  expect(less).toMatchObject({ parts: { 'open issues': { ids: [4, 3], found: 4 } }, world: { people: [{ id: 4, name: 'Dee' }] } })
  expect(noAna).toMatchObject({ parts: { 'open issues': { ids: [], found: 0 } }, world: { people: [], issues: [] } })
  expect(road!.parts!['open issues']!.found).toBe(4)
}, 900_000)

test('with a server that can not look for anything the page gets whole lists, and looks itself', () => {
  const at = dir(), shelf = dir()
  for (const t of ['typescript', 'svelte']) copied(resolve('targets', t), join(shelf, t))
  const json = join(shelf, 'typescript/target.json')
  writeFileSync(json, readFileSync(json, 'utf8').replace('"finding", ', ''))
  const built = made(at, LITTLE, MADE, shelf)
  expect(built.out + built.err).toMatch(/together they behave as the sentences say/)
  expect(asked(at, [{}])[0]).toMatchObject({ world: { issues: [1, 2, 3, 4, 5].map((id) => ({ id })) } })
  expect(readFileSync(join(at, 'out/app/svelte/OpenIssues.svelte'), 'utf8')).toMatch(/\bhas\(typed/)
}, 900_000)

test('a server that counts what is not there is found, and nothing is written', () => {
  const at = dir(), shelf = dir()
  for (const t of ['typescript', 'svelte']) copied(resolve('targets', t), join(shelf, t))
  const f = join(shelf, 'typescript/files/match.ts')
  writeFileSync(f, readFileSync(f, 'utf8').replace('found: all.length }', 'found: rows.length + 1 }'))
  expect(made(at, LITTLE, MADE, shelf).err).toMatch(/the server found \d+ open issues and sent \d+/)
  expect(existsSync(join(at, 'out/app/svelte'))).toBe(false)
}, 900_000)

// ---- where not everyone may see everything

const SHY = `A person has a name and a shy flag.
A team has a name and a secret flag.
An issue has a title, a note, a points number, a private flag and a stage of open or closed.
An issue belongs to a person as author.
An issue belongs to a team.
Whenever a person is removed, remove issues with author equals that person.
Whenever a team is removed, remove that team's issues.
Given the signed-in person as me.
Only show an issue when its private is false or its author is me.
Only show a team when its secret is false.
Only show the name of a person when its shy is false.
Only show the note of an issue when its author is me.
Only show the points of an issue when its author is me.
Only show the stage of an issue when its author is me.
Show issues as a list with title, author and team.
Show a search box for issues by title, note, author and team.
Show a filter for issues by stage and team.
Show a way to sort issues by points, author, team and title.
Show 2 issues at a time.
Each issue has a "Close" button to mark that issue as closed.
`
/** Less of the same, so that there is less to try. */
const LESS = `A person has a name and a shy flag.
An issue has a title, a note and a private flag and belongs to a person as author.
Whenever a person is removed, remove issues with author equals that person.
Given the signed-in person as me.
Only show an issue when its private is false or its author is me.
Only show the name of a person when its shy is false.
Only show the note of an issue when its author is me.
Show issues as a list with title and author.
Show a search box for issues by note and author.
Show a way to sort issues by author.
Show 1 issue at a time.
`
/** Ana, who is 1, looks. She sees all of her own issues, 1 and 5. 3 is private and Bo's, team 2 is secret, and Bo is shy. `other`: all that she may not see is different. */
const situation = (other: boolean) => {
  const by = <T,>(a: T, b: T) => (other ? b : a)
  const issue = (id: number, title: string, author: number, team: number, note: string, points: number, stage: string, hidden = false) => ({ id, title, author, team, note, points, stage, private: hidden })
  return {
    people: [{ id: 1, name: 'Mia', shy: false }, { id: 2, name: by('Abe', 'Zoe'), shy: true }, { id: 3, name: 'Oli', shy: false }, { id: 4, name: by('Yan', 'Bea'), shy: true }],
    teams: [{ id: 1, name: 'Web', secret: false }, { id: 2, name: by('Acquire', 'Zap'), secret: true }],
    issues: [issue(1, 'One', 1, 1, 'mine', 5, 'open'), issue(2, 'Two', 2, 1, by('zebra', 'yak'), by(9, 1), by('open', 'closed')), issue(3, by('Merger', 'Layoffs'), 2, 1, by('zebra', 'mine'), by(7, 3), 'open', true), issue(4, 'Four', 4, 2, by('yak', 'mine'), by(1, 9), by('closed', 'open')),
      issue(5, 'Five', 1, 1, 'mine too', 3, 'closed'), issue(6, 'Six', 3, 1, '', by(2, 8), by('open', 'closed')), ...(other ? [] : [issue(7, 'Raise', 2, 1, 'zebra', 6, 'closed', true)])],
  }
}
const ASKS = ['', 'mine', 'zebra', 'yak', 'abe', 'zoe', 'acquire', 'merger', 'raise', 'e'].flatMap((search) => [2, 9].map((n) => ({ search, shown: n })))
const LOOKS: { search?: string; by?: Record<string, string>; sort?: string; shown: number }[] = [...ASKS, ...[['stage', 'open'], ['stage', 'closed'], ['team', '1'], ['team', '2']].map(([f, x]) => ({ by: { [f!]: x! }, shown: 9 })), ...['points', 'author', 'team', 'title'].flatMap((s) => [s, `-${s}`]).flatMap((sort) => [2, 3, 9].map((shown) => ({ sort, shown })))]
/** What Ana is sent for each of these, in the one situation and in the other. */
const told = (at: string, file = '', from = '', to = '') => {
  const d = dir()
  cpSync(join(at, 'out/app/typescript'), d, { recursive: true })
  if (file) { const f = join(d, file), text = readFileSync(f, 'utf8'); expect(text.split(from)).toHaveLength(2); writeFileSync(f, text.replace(from, () => to)) }
  writeFileSync(join(d, 'try.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const code = await import('./index.ts'), { there, looks, reaches } = await import('./who.ts')
console.log(JSON.stringify(${JSON.stringify([situation(false), situation(true)])}.map((world) => {
  for (const [name, rows] of Object.entries(world)) code[name].rows = rows
  return ${JSON.stringify(LOOKS)}.map((q) => there(1, looks({ parts: { issues: q } })))
})))
`)
  const p = Bun.spawnSync(['node', 'try.mjs'], { cwd: d })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString()) as [View[], View[]]
}
/** The looks that show Ana something else when only what is hidden from her is something else. */
const tells = ([one, two]: [View[], View[]]) => LOOKS.filter((_, i) => JSON.stringify(one[i]) !== JSON.stringify(two[i]))

/** Each of these is a way to tell what is hidden, with nothing of it in any row that is sent. */
const FAULTS = [
  ['how many there are', 'who.ts', 'screen[p.name] = found(within(p.list, p.set), p, q, called, look.in)', 'screen[p.name] = { ...found(within(p.list, p.set), p, q, called, look.in), found: p.set.rows.length }'],
  ['how many are found', 'who.ts', 'screen[p.name] = found(within(p.list, p.set), p, q, called, look.in)', 'screen[p.name] = { ...found(within(p.list, p.set), p, q, called, look.in), found: found(p.set.rows, p, q, called, look.in).found }'],
  ['which part of the list something is in', 'who.ts', 'screen[p.name] = found(within(p.list, p.set), p, q, called, look.in)', 'screen[p.name] = ((all) => ({ found: within(p.list, p.set).length, ids: found(p.set.rows, p, q, called, look.in).ids.filter((id) => all.some((r) => r.id === id)) }))(within(p.list, p.set))'],
  ['the order, and what a search or a filter finds', 'who.ts', 'found(within(p.list, p.set), p,', 'found(((all) => p.set.rows.filter((r) => all.some((x) => x.id === r.id)))(within(p.list, p.set)), p,'],
  ['the order of hidden names, and what a search finds by them', 'who.ts', 'may(to).map((r) => [r.id, r[p.names[to]!]])', 'lists.find((l) => l.name === to)!.table.rows.map((r) => [r.id, r[p.names[to]!]])'],
] as const

test('what someone may not see is in no count, no order, no part and no search', () => {
  const at = dir()
  expect(made(at, SHY, MADE, undefined, '--even-if-unsure').err).toBe('') // there is more to try of this than there is room for
  const both = told(at)
  expect(tells(both)).toEqual([])
  const its = (q: object) => { const i = LOOKS.findIndex((x) => JSON.stringify(x) === JSON.stringify(q)); expect(i).toBeGreaterThanOrEqual(0); return both[0][i]!.parts!.issues! }
  expect(its({ search: '', shown: 2 })).toEqual({ ids: [1, 2], found: 5 })
  expect(its({ search: 'mine', shown: 9 })).toEqual({ ids: [1, 5], found: 2 })
  for (const search of ['zebra', 'yak', 'abe', 'acquire', 'merger']) expect([search, its({ search, shown: 9 })]).toEqual([search, { ids: [], found: 0 }])
  expect(its({ by: { stage: 'open' }, shown: 9 })).toEqual({ ids: [1], found: 1 })
  expect(its({ by: { team: '2' }, shown: 9 })).toEqual({ ids: [], found: 0 })
  // What is hidden comes last whichever way the order goes, and in no order but its age.
  expect([its({ sort: 'points', shown: 9 }).ids, its({ sort: '-points', shown: 9 }).ids]).toEqual([[5, 1, 2, 4, 6], [1, 5, 2, 4, 6]])
  expect([its({ sort: 'author', shown: 9 }).ids, its({ sort: '-author', shown: 9 }).ids]).toEqual([[1, 5, 6, 2, 4], [6, 1, 5, 2, 4]]) // Bo and whoever wrote 4 are there, and their names aren't
  expect([its({ sort: 'team', shown: 9 }).ids.at(-1), its({ sort: '-team', shown: 9 }).ids.at(-1)]).toEqual([4, 4])
  for (const [what, file, from, to] of FAULTS) expect([what, tells(told(at, file, from, to)).length > 0]).toEqual([what, true])
  // Hidden names first would tell that they are there, and not that nobody is.
  const first = told(at, 'match.ts', "(by.hides ? undefined : '')", "''")[0]
  expect(first[LOOKS.findIndex((x) => x.sort === 'author' && x.shown === 9)]!.parts!.issues!.ids).not.toEqual(its({ sort: 'author', shown: 9 }).ids)
}, 900_000)

for (const [what, file, from, to] of FAULTS) test(`a server that tells by ${what} is found when it is built, and nothing is written`, () => {
  const at = dir(), shelf = dir()
  for (const t of ['typescript', 'svelte']) copied(resolve('targets', t), join(shelf, t))
  const f = join(shelf, 'typescript/files', file), text = readFileSync(f, 'utf8')
  expect(text.split(from)).toHaveLength(2)
  writeFileSync(f, text.replace(from, () => to))
  const built = made(at, LESS, MADE, shelf, '--even-if-unsure')
  expect(built.err).toMatch(/gives away that something hidden is there|the server found/)
  expect(existsSync(join(at, 'out/app/svelte'))).toBe(false)
}, 900_000)

test('a count on the page of one is of what belongs to it, and of all there is where everyone may know that', () => {
  const its = (more: string) => {
    const at = dir()
    const text = LOGIC + more + `Show a page called "People" at "/people".
Each issue has a page at "/issues/" followed by its id.
Show issues as a list with title.
Show 2 issues at a time.
Show people as a list with name.
Put people on the page "People".
Show the number of comments of each issue on its page.
`
    expect(made(at, text, MADE, undefined, '--even-if-unsure').err).toBe('')
    const d = join(at, 'out/app/typescript')
    writeFileSync(join(d, 'try.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { issues, comments } = await import('./index.ts'), { there, looks } = await import('./who.ts')
issues.rows = [1, 2, 3].map((id) => ({ ...issues.blank, id, title: 'x' })); comments.rows = [1, 1, 2, 3].map((issue, i) => ({ id: i + 1, text: 'y', issue }))
console.log(JSON.stringify(there(0, looks({ ones: { issues: '1' } }))))
`)
    const p = Bun.spawnSync(['node', 'try.mjs'], { cwd: d })
    return JSON.parse(p.stdout.toString()) as View & { counts?: object }
  }
  expect(its('')).toMatchObject({ world: { issues: [{ id: 1 }], comments: [{ id: 1, issue: 1 }, { id: 2, issue: 1 }] } })
  const known = its('Everyone may know how many comments there are.\nOnly show a comment when its text is empty.\n')
  expect(known.counts).toEqual({ comments: { issue: { 1: 2 } } })
  expect(JSON.stringify(known.world)).not.toContain('"y"')
}, 900_000)

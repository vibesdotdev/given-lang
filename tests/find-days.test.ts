// Midnight while somebody looks for something in a long list that a server keeps: what is late comes to where it belongs, for whoever may see
// it, and nothing that somebody typed or opened goes away. The clock is tests/clock.mjs.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { given, TARGETS } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const APP = `A user has a name.
A bill has a title, a due date, a private flag and a stage of open or paid and belongs to a user as owner.
A note has a text and belongs to a bill.
Today is the day in "Europe/Amsterdam".
Whenever a user is removed, remove bills with owner equals that user.
Whenever a bill is removed, remove that bill's notes.
Given the signed-in user as me.
Only show a bill when its private is false or its owner is me.
Get bills whose due is before today as overdue bills.
Get the number of overdue bills as late in all.
Show a page called "Users" at "/users".
Each user has a page at "/users/" followed by its id.
Show late in all.
Show overdue bills as a list with title, due and owner, newest first.
Show a search box for overdue bills by title and owner.
Show a filter for overdue bills by stage and owner.
Show a way to sort overdue bills by due and title.
Show 2 overdue bills at a time.
Show users as a list with name.
Put users on the page "Users".
Show a form to add a bill with title, due, stage, private and owner.
`
const at = dir()
const open = await browser()
const running: { kill(signal?: number): void; exited: Promise<number> }[] = []
beforeAll(async () => {
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), APP)
  writeFileSync(join(at, 'app.build.given'), 'Build the page with Svelte.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n')
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS })
  for (const t of ['typescript', 'svelte']) expect(says('add', t).err).toBe('')
  const built = says('build', 'app.given', '--even-if-unsure')
  expect(built.out + built.err).toMatch(/together they behave as the sentences say/)
  const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(join(at, 'out/app/svelte')))!
  mkdirSync(join(at, 'dist'))
  writeFileSync(join(at, 'dist/index.html'), `${before} src="/app.js">${after}`)
  writeFileSync(join(at, 'dist/app.js'), script!.replaceAll('<\\/script', '</script'))
}, 240_000)
afterAll(async () => { for (const p of running) { p.kill(9); await p.exited } await open?.close() }, 60_000)

type View = { parts: Record<string, { ids: number[]; found: number }>; numbers: Record<string, number>; world: Record<string, { id: number; title: string }[]> }
const until = async (what: string, done: () => unknown) => { for (const stop = Date.now() + 20_000; Date.now() < stop; await Bun.sleep(20)) if (await done()) return; throw new Error(`never: ${what}`) }
const ANA = 1, BO = 2
let many = 0
/** The server, with four bills late and more that will be, at half past eleven at night. `from`, `to`: something of it that is wrong. */
async function started(from = '', to = '') {
  const clock = join(at, `clock${++many}`), is = (when: string) => writeFileSync(clock, when)
  let code = join(at, 'out/app/typescript')
  if (from) {
    cpSync(code, (code = join(at, `typescript${many}`)), { recursive: true })
    const f = join(code, 'who.ts'), text = readFileSync(f, 'utf8')
    expect(text.split(from)).toHaveLength(2)
    writeFileSync(f, text.replace(from, () => to))
  }
  is('2028-02-28T22:30:00Z')
  const start = join(at, `start${many}.mjs`)
  writeFileSync(start, `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import(${JSON.stringify(join(code, 'serve.ts'))})
await serve({ port: Number(process.argv[2]), file: ':memory:', page: 'dist', pretend: true, more: async (request) => { const as = /as=(\\d+)/.exec(request.headers.cookie ?? ''); if (as) request.url += (request.url.includes('?') ? '&' : '?') + 'as=' + as[1]; return false } })
const { change, users, bills } = await import(${JSON.stringify(join(code, 'index.ts'))})
if (!change(() => {
  for (const name of ['Ana', 'Bo']) users.add({ name })
  for (const [title, day, owner, hidden] of [['Rent one', 1, 1], ['Gas one', 2, 2], ['Rent two', 3, 2], ['Gas two', 4, 1], ['Rent of today', 28, 2], ['Gas of today', 28, 1], ['Rent of tomorrow', 29, 2, true]]) bills.add({ title, due: '2028-02-' + String(day).padStart(2, '0'), owner, private: !!hidden })
})) throw new Error('nothing is there')
`)
  const port = await new Promise<number>((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)) }) })
  running.push(Bun.spawn(['node', '--import', resolve('tests/clock.mjs'), start, String(port)], { cwd: at, stdout: 'ignore', stderr: 'inherit', env: { ...process.env, GIVEN_CLOCK: clock } }))
  const url = `http://127.0.0.1:${port}`
  const view = async (as: number) => ((await (await fetch(`${url}/given/view?as=${as}`)).json()) as { view: View }).view
  await until('a server', () => view(ANA).then((v) => v.numbers['late in all'] === 4, () => false))
  /** All that a page of this person is told, the last of it last, while it looks for this. */
  const follows = async (as: number, q: object = {}) => {
    const told: View[] = [], look = JSON.stringify({ parts: { 'overdue bills': { search: '', by: {}, sort: '', shown: 2, ...q } } })
    void (async () => {
      let text = ''
      for await (const part of (await fetch(`${url}/given/changes?as=${as}&look=${encodeURIComponent(look)}`)).body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) {
        const all = (text + part).split('\n\n')
        text = all.pop()!
        for (const x of all) if (x.startsWith('data: {')) told.push(JSON.parse(x.slice(6)).view)
      }
    })().catch(() => {})
    await until('the first of it', () => told.length)
    return told
  }
  return { url, is, follows }
}
const part = (told: View[]) => told.at(-1)!.parts['overdue bills']!
const LOOKS: object[] = [{}, { shown: 4 }, { shown: 100 }, { search: 'rent' }, { search: 'tomorrow' }, { by: { owner: '2' } }, { by: { stage: 'open' }, sort: '-due' }, { sort: 'title', shown: 3 }]

test('what is late at midnight is in what someone looks for, in its place and counted', async () => {
  const s = await started()
  const [all, rent, his, late] = [await s.follows(ANA), await s.follows(ANA, { search: 'rent' }), await s.follows(ANA, { by: { owner: '2' }, shown: 9 }), await s.follows(ANA, { sort: '-due', shown: 3 })]
  expect([all, rent, his, late].map(part)).toEqual([{ ids: [4, 3], found: 4 }, { ids: [3, 1], found: 2 }, { ids: [3, 2], found: 2 }, { ids: [4, 3, 2], found: 4 }])
  s.is('2028-02-28T23:00:00Z')
  await until('midnight', () => [all, rent, his, late].every((x) => x.length > 1))
  expect([all, rent, his, late].map(part)).toEqual([{ ids: [6, 5], found: 6 }, { ids: [5, 3], found: 3 }, { ids: [5, 3, 2], found: 3 }, { ids: [5, 6, 4], found: 6 }])
  expect([all, rent, his, late].map((x) => x.length)).toEqual([2, 2, 2, 2]) // one midnight is one change
}, 60_000)

/** Then only Bo's private one becomes late. What Ana is told of that, whatever she looks for, and what Bo is. */
async function secondMidnight(from = '', to = '') {
  const s = await started(from, to)
  s.is('2028-02-28T23:00:00Z')
  const probe = await s.follows(ANA)
  await until('the first midnight', () => part(probe).found >= 6)
  const ana = await Promise.all(LOOKS.map((q) => s.follows(ANA, q))), bo = await Promise.all(LOOKS.map((q) => s.follows(BO, q)))
  s.is('2028-02-29T23:00:00Z')
  await until('the second midnight, for Bo', () => part(bo[0]!).ids[0] === 7)
  await Bun.sleep(500)
  return { told: ana.filter((x) => x.length > 1).length, ana, bo }
}
test('something hidden that becomes late is in no count, no order and no part, and not even news', async () => {
  const { told, ana, bo } = await secondMidnight()
  expect(told).toBe(0)
  expect(JSON.stringify(ana)).not.toMatch(/tomorrow|2028-02-29/)
  expect(ana.map((x) => [part(x).found, x.at(-1)!.numbers['late in all']])).toEqual([[6, 6], [6, 6], [6, 6], [3, 6], [0, 6], [3, 6], [6, 6], [6, 6]])
  expect(bo.map((x) => part(x).found)).toEqual([7, 7, 7, 4, 1, 4, 7, 7])
}, 60_000)
for (const [what, from, to] of [
  ['how many', 'found(within(p.list, p.set), p, q, called, look.in)', '{ ...found(within(p.list, p.set), p, q, called, look.in), found: found(p.set.rows, p, q, called, look.in).found }'],
  ['which part', 'found(within(p.list, p.set), p, q, called, look.in)', '((all) => ({ found: all.length, ids: found(p.set.rows, p, q, called, look.in).ids.filter((id) => all.some((r) => r.id === id)) }))(within(p.list, p.set))'],
  ['the number of them', 'seenNumber(n).value', 'n.value'],
] as const) test(`a server that tells it by ${what} is seen by this`, async () => { expect((await secondMidnight(from, to)).told).toBeGreaterThan(0) }, 60_000)

test.skipIf(!open)('in a browser it comes while someone searches, and while someone is further down, and takes nothing away', async () => {
  const s = await started()
  const wrong: string[] = []
  const page = async (as: number, path = '/') => { const tab = await open!.newPage({ extraHTTPHeaders: { cookie: `as=${as}` } } as object); tab.on('pageerror', (e) => wrong.push(e.message)); await tab.goto(s.url + path); return tab }
  const shown = (tab: Tab) => tab.evaluate(() => [...document.querySelectorAll('[id^="overdue-bills_"], [id^="bills_"]')].map((x) => Number(x.id.replace(/.*_/, ''))).join())
  const says = (tab: Tab) => tab.evaluate(() => document.querySelector('.found')?.textContent ?? '')
  const typing = await page(ANA), further = await page(BO)
  await until('the lists', async () => (await shown(typing)) === '4,3' && (await shown(further)) === '4,3')
  await typing.getByRole('searchbox').pressSequentially('rent')
  await until('those with rent', async () => (await shown(typing)) === '3,1')
  await further.getByRole('button', { name: 'Show 2 more', exact: true }).click()
  await until('the next two', async () => (await shown(further)) === '4,3,2,1')
  const place = (tab: Tab) => tab.evaluate(() => { const x = document.activeElement as HTMLInputElement; return [x.tagName, x.value ?? '', x.selectionStart ?? 0, location.search] })
  await typing.evaluate(() => (document.activeElement as HTMLInputElement).setSelectionRange(3, 3))
  await Bun.sleep(700) // until what was typed is in the address
  const before = await place(typing)
  expect(before).toEqual(['INPUT', 'rent', 3, '?overdue-bills.search=rent'])
  s.is('2028-02-28T23:00:00Z')
  await until('midnight', async () => (await shown(typing)) === '5,3' && (await shown(further)) === '6,5,4,3')
  expect([await says(typing), await says(further)]).toEqual(['Showing 2 of 3 overdue bills found', 'Showing 4 of 6 overdue bills'])
  expect(await place(typing)).toEqual(before)
  s.is('2028-02-29T23:00:00Z') // Bo's own private one
  await until('his', async () => (await shown(further)) === '7,6,5,4')
  await Bun.sleep(300)
  expect([await shown(typing), await says(typing)]).toEqual(['5,3', 'Showing 2 of 3 overdue bills found'])
  expect(wrong).toEqual([])
  await typing.close(); await further.close()
}, 100_000)

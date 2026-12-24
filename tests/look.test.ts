// Pages in a real browser: every sample shows and does what its sentences say, and a page that doesn't is caught.
// Where there is no Playwright these are skipped, and the test run says so.
import { afterAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, delimiter, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Glob } from 'bun'
import { compile } from 'svelte/compiler'
import { copied, given, givenToo } from './given'
import { dir, KINDS, LAID } from './helpers'
import { pageOf } from './page'

// What this uses of Playwright, which is not among the packages here.
type Tab = {
  evaluate<R>(run: () => R): Promise<R>
  keyboard: { press(key: string): Promise<void> }
  route(url: string, run: (r: { fulfill(with_: object): Promise<void> }) => Promise<void>): Promise<unknown>
  goto(url: string): Promise<unknown>
}
type Browser = { newContext(o: object): Promise<{ newPage(): Promise<Tab>; close(): Promise<void> }>; close(): Promise<void> }
/** Bun's tests don't look where NODE_PATH says, so it is asked for by its place. */
async function browser(): Promise<Browser | undefined> {
  const places = [process.cwd(), ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p).map((p) => join(p, 'playwright'))]
  const path = places.flatMap((p) => { try { return [Bun.resolveSync('playwright', p)] } catch { return existsSync(join(p, 'package.json')) && basename(p) === 'playwright' ? [join(p, 'index.js')] : [] } })[0]
  const at = path && (await import(path))
  return (at?.chromium ?? at?.default.chromium)?.launch()
}
const NO_BROWSER = 'Looking at a page needs Playwright and a browser: npm install playwright && npx playwright install chromium'
const open = await browser().catch(() => undefined)
if (!open && process.env.CI) throw new Error(NO_BROWSER) // there it has to be, or nobody would notice
if (!open) console.warn(`Pages are not compared with their sentences. ${NO_BROWSER}`)
afterAll(async () => void (await open?.close()), 60_000)

const NOT_YET = /fizzbuzz|tictactoe/ // what these ask for can't be said yet
const samples = [...new Glob('samples/**/*.given').scanSync('.')].filter((f) => !NOT_YET.test(f)).sort()
const LOOK = ['--to', 'svelte', '--out', 'out', '--look']
const before = new Map<string, { at: string; cases: number; byHand: number }>()
/** The page for these sentences, looked at, in a folder of its own with app.given and out/ in it. The same sentences are looked at once, and copied for each test. */
function looked(text: string): { at: string; cases: number; byHand: number } {
  const known = before.get(text)
  if (known) return { ...known, at: copied(known.at, dir()) }
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  const r = given(['build', 'app.given', ...LOOK, '--even-if-unsure'], at)
  expect(r).toMatchObject({ code: 0, err: '' })
  const [, cases, byHand] = /shows what the sentences say in a browser, after all (\d+) changes tried, (\d+) of them by hand/.exec(r.out)!.map(Number)
  before.set(text, { at: copied(at, dir()), cases: cases!, byHand: byHand! })
  return { at, cases: cases!, byHand: byHand! }
}

async function opened(text: string, viewport: { width: number; height: number }, use: (tab: Tab) => Promise<void>, colorScheme = 'light') {
  const context = await open!.newContext({ viewport, colorScheme, hasTouch: true })
  const tab = await context.newPage()
  const html = await pageOf(join(looked(text).at, 'out'))
  await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
  await tab.goto('http://page.test/')
  await use(tab)
  await context.close()
}

/** What people call things, and the written code calls something of its own as well. */
const CLASH = `A map has a name.
An x has a price number, a values, a day date and an open flag.
An x belongs to a map.
Get the total price of xes as total.
Get xes with price more than 1 as open.
Get xes with price less than 1 as change.
Get maps with name not empty as string.
Get the number of open as count.
Show the total.
Show the count.
Show open as a list with values, price and map, lowest price first.
Show change as a list with price and open.
Show string as a list with name and the number of xes.
Show a form to add an x with values, price and map.
Show a form to add a map with name.
Each x in open has a "Remove" button to remove that x.
Each x in change has a checkbox for open.
Each map has a "Drop" button to remove that map.
Whenever a map is removed, remove xes with map equals that map.
Show a search box for open by values.
Show a way to sort open by price and values.
`
const HIDING = `A user has a name, an admin flag and a salary number.
A team has a title.
An issue has a title and a cost number and a done flag and belongs to a user as author and belongs to a team.
A charge has a card and belongs to a user.
Each charge is answered by @bank.charge with paid or failed.
Given the signed-in user as me.
Only show an issue when its author is me or I am an admin.
Only show the salary of a user when it is me or I am an admin.
Only show a charge when its user is me.
Never show the card of a charge.
Get issues with done equals false as open issues.
Get issues with author's salary more than 1 as dear issues.
Get issues with author's salary is not 1 as odd issues.
Get the number of open issues as open count.
Get the total salary of users as payroll.
Everyone may know open count.
Everyone may know dear issues.
Everyone may know the number of issues.
Show users as a list with name and salary, highest salary first.
Show issues as a list with title, author and cost.
Show teams as a list with title and the number of issues.
Show payroll.
Show open count.
Each user has an input for salary.
Show a form to add an issue with title, author and team.
@bank.charge may know the card of a charge.
Whenever a user is removed from users, remove issues with author equals that user.
Whenever a user is removed from users, remove charges with user equals that user.
Whenever a team is removed from teams, remove issues with team equals that team.
Only change admin of a user when I am admin.
Only add a user when its admin equals false or I am admin.
A setting has a code and a loud flag.
There is one setting with code equals "a".
Only show the code of a setting when I am an admin.
Only show loud of a setting when I am an admin.
Show the code of the setting.
Show loud of the setting.
Get users with salary more than 0 as all users.
Show all users as a list with name.
`

describe.skipIf(!open)('in a browser', () => {
  for (const name of samples)
    test(`${name} shows and does what it says`, () => {
      const root = copied('samples', dir())
      const r = given(['build', name.replace('samples/', ''), ...LOOK], root)
      expect(r).toMatchObject({ code: 0, err: '' })
      expect(r.out).toContain('shows what the sentences say in a browser')
    }, 60_000)

  // Checking all of this is more than 20 seconds of work before a browser opens, so those that do it get more time.
  test('so does a page with everything on it', () => {
    const { cases, byHand } = looked(KINDS)
    expect(cases).toBeGreaterThan(150)
    expect(byHand).toBeGreaterThan(90)
  }, 180_000)

  test('and one where everything is called the same as something of ours', () => {
    expect(looked(CLASH).byHand).toBeGreaterThan(30)
  }, 100_000)

  test('a page that is not open in time was not looked at, which is not the same as wrong', async () => {
    const serves = `const { createServer } = require('node:http')
      createServer((q, r) => { if (q.url !== '/never.js') r.setHeader('content-type', 'text/html').end('<script src="/never.js"></script>') }).listen(+process.argv[1])`
    const p = Bun.spawn([Bun.which('node') ?? process.execPath, '-e', `import(${JSON.stringify(pathToFileURL(resolve('blood/files/look.mjs')).href)}).then((x) => x.main())`], { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' })
    p.stdin.write(JSON.stringify({ dir: process.cwd(), start: ['node', '-e', serves, '«port»'], address: 'http://127.0.0.1:«port»/', steps: [] }))
    p.stdin.end()
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
    expect(err).toBe('')
    expect(JSON.parse(out).needs).toStartWith('The browser had not opened the page after 30 seconds, so the page was not looked at, and nothing is known to be wrong with it.')
  }, 100_000)

  test('and one that hides things, for each person and with nobody signed in', () => {
    const { cases, byHand } = looked(HIDING)
    expect(cases).toBeGreaterThan(100)
    expect(byHand).toBeGreaterThan(10)
    // the same page, with the lines that hide taken out, has to be noticed
    const { at } = looked(HIDING)
    const made = join(at, 'out/logic/who-sees.ts')
    writeFileSync(made, readFileSync(made, 'utf8').replace(/^onlyShow\(.*\n/gm, ''))
    const r = given(['build', 'app.given', ...LOOK, '--even-if-unsure'], at)
    expect(r).toMatchObject({ code: 1, err: expect.stringContaining('should see') })
  }, 90_000)
  for (const way of ['cards', 'a table']) test(`and one with every list as ${way}`, () => {
    expect(looked(KINDS.replaceAll('as a list', `as ${way}`)).byHand).toBeGreaterThan(90)
    expect(looked(LAID.replaceAll('as a list', `as ${way}`)).byHand).toBeGreaterThan(30)
  }, 180_000)

  test('and one with everything in its place, with and without its style', () => {
    const { at, byHand } = looked(LAID)
    expect(byHand).toBeGreaterThan(30)
    writeFileSync(join(at, 'out/page.css'), '')
    expect(given(['build', 'app.given', ...LOOK, '--even-if-unsure'], at)).toMatchObject({ code: 0, err: '' })
  }, 180_000)

  test('and one without its style, or with a style of someone\'s own', async () => {
    const { at } = looked(KINDS)
    writeFileSync(join(at, 'out/page.css'), '')
    expect(given(['build', 'app.given', ...LOOK, '--even-if-unsure'], at)).toMatchObject({ code: 0, err: '' })
    await opened(KINDS, { width: 800, height: 600 }, async (tab) => {
      const color = () => tab.evaluate(() => getComputedStyle(document.querySelector('form button')!).color)
      expect(await color()).not.toBe('rgb(1, 2, 3)')
      await tab.evaluate(() => void document.head.appendChild(Object.assign(document.createElement('style'), { textContent: 'button { color: rgb(1, 2, 3) }' })))
      expect(await color()).toBe('rgb(1, 2, 3)')
    })
  }, 900_000)

  for (const colorScheme of ['light', 'dark'])
    test(`can be read and used by anyone, on a small phone, in the ${colorScheme}`, () => opened(KINDS, { width: 320, height: 640 }, async (tab) => {
      await tab.evaluate(() => {
        const { teams, people, badges } = (window as any).logic
        teams.add({ name: 'Averyveryverylongnamewithoutanyspacesinitatall' })
        people.add({ lastName: 'Lovelace', birthday: '1815-12-10', age: 36, role: 'owner', admin: true, team: 1 }, { lastName: 'Bo', team: 1 })
        badges.add({ person: 1 })
        people.set(() => true, { admin: true }) // refused, so that there is something to say
      })
      const found = await tab.evaluate(() => {
        const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        const rgb = (c: string) => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); return [...paint.getImageData(0, 0, 1, 1).data] }
        const light = (c: string) => rgb(c).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0)
        const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
        const under = (e: Element | null): string => (!e ? 'white' : rgb(getComputedStyle(e).backgroundColor)[3] ? getComputedStyle(e).backgroundColor : under(e.parentElement))
        const name = (e: Element) => `${e.tagName} ${e.textContent!.trim().slice(0, 20)}`
        const all = [...document.querySelectorAll('main *')]
        const controls = [...document.querySelectorAll<HTMLElement>('button, input, select')]
        return {
          faint: all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && contrast(getComputedStyle(e).color, under(e)) < 4.5).map(name),
          faintEdges: controls.filter((e) => e.getAttribute('type') !== 'checkbox' && contrast(getComputedStyle(e).borderTopColor, under(e.parentElement)) < 3).map(name),
          small: controls.map((e) => (e.getAttribute('type') === 'checkbox' ? e.closest('label')! : e)).filter((e) => e.getBoundingClientRect().height < 40).map(name),
          unnamed: controls.filter((e) => !(e.textContent || (e as HTMLInputElement).labels?.[0]?.textContent?.trim())).map(name),
          aboutNothing: [...document.querySelectorAll('[aria-describedby], [aria-labelledby]')].filter((e) => !document.getElementById((e.getAttribute('aria-describedby') ?? e.getAttribute('aria-labelledby'))!)).map(name),
          sameId: [...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, i, ids) => ids.indexOf(id) !== i),
          sideways: document.documentElement.scrollWidth - innerWidth,
          texts: all.length,
          controls: controls.length,
          said: document.querySelector('[role=alert]')!.textContent,
        }
      })
      expect(found).toMatchObject({ faint: [], faintEdges: [], small: [], unnamed: [], aboutNothing: [], sameId: [], sideways: 0, said: "There can't be more than 1 admin." })
      expect(found.controls).toBeGreaterThan(20)
      // The Tab key goes to every one of them, in the order they are read, and shows where it is.
      const visited: number[] = []
      const date = 2 // the parts of a date are stops of their own
      for (let i = 0; i < found.controls * (1 + date) && !visited.includes(found.controls - 1); i++) {
        await tab.keyboard.press('Tab')
        const at = await tab.evaluate(() => { const e = document.activeElement!; return { what: e.outerHTML.slice(0, 150), at: [...document.querySelectorAll('button, input, select')].indexOf(e), ring: getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) >= 2 } })
        expect([at.what, at.ring]).toEqual([at.what, true])
        if (visited.at(-1) !== at.at) visited.push(at.at)
      }
      expect(visited).toEqual(Array.from({ length: found.controls }, (_, i) => i))
      // Being refused twice for the same reason is said twice.
      expect(await tab.evaluate(async () => {
        const place = document.querySelector('[role=alert]')!
        let times = 0
        new MutationObserver(() => times++).observe(place, { childList: true })
        for (let i = 0; i < 2; i++) { (window as any).logic.people.set(() => true, { admin: true }); await new Promise((r) => setTimeout(r)) }
        return times
      })).toBe(2)
    }, colorScheme), 900_000)

  test('a number that is not a whole one, or is too big, is refused by what is underneath, and it says which', () => opened(KINDS, { width: 800, height: 600 }, async (tab) => {
    expect(await tab.evaluate(async () => {
      const { settings } = (window as any).logic
      const said: [string, number][] = []
      for (const size of [1.5, 2 ** 53, 7]) {
        settings.set(() => true, { size })
        await new Promise((r) => setTimeout(r))
        said.push([document.querySelector('[role=alert]')!.textContent!.trim(), settings.rows[0].size])
      }
      return said
    })).toEqual([['Numbers here are whole, such as 1 or 2.', 3], ['That makes a number too big to go on with.', 3], ['', 7]])
  }))

  // Each of these is a mistake that still compiles, and that comparing the logic underneath can't see.
  const mistakes: [string, string, string | RegExp, string][] = [
    ['shows another field', 'People.svelte', '{person.birthday}</dd>', '{person.role}</dd>'],
    ['calls a column something else', 'People.svelte', '<dt>Birthday</dt>', '<dt>Role</dt>'],
    ['leaves a column out', 'People.svelte', /<div><dt>Team.*\n/, ''],
    ['counts all of them', 'Teams.svelte', /\.filter\(\(x\) => x\.team === team\.id\)/, ''],
    ['sorts the other way', 'People.svelte', 'a.lastName.localeCompare(b.lastName)', 'b.lastName.localeCompare(a.lastName)'],
    ['forgets to sort', 'People2.svelte', '.toSorted((a, b) => b.age - a.age)', ''],
    ['lists all of them', 'Admins.svelte', '$admins as', '$people as'],
    ['shows a button to those it is not for', 'People.svelte', /\{#if \$owners[^}]*\}(<button.*)\{\/if\}/, '$1'],
    ['has a button for something else', 'People.svelte', /removePerson\(person\.id\)/, 'demotePerson(person.id)'],
    ['has a button that does nothing', 'App.svelte', '() => pressBigger()', '() => pressBigger'],
    ['is about another row', 'People.svelte', 'removePerson(person.id)', 'removePerson($people[0]!.id)'],
    ['shows yes for no', 'App.svelte', "? 'yes' : 'no'", "? 'no' : 'yes'"],
    ['keeps showing a tick that was refused', 'People.svelte', /box\.checked = people[^}]*/, ''],
    ['keeps showing a choice that was refused', 'People.svelte', /box\.value = String\(people\.get\(person\.id\)\?\.role \?\? ''\)/, ''],
    ['saves another field', 'People.svelte', '{ age: Number(box.value) }', '{ age: person.age }'],
    ['takes 1.5 for a number', 'AddPerson.svelte', 'type="number"', 'type="number" step="any"'],
    ['cuts 1.5 down to a whole number', 'AddPerson.svelte', /\{ \.\.\.values \}([^]*)type="number"/, '{ ...values, age: Math.trunc(values.age) }$1type="number" step="any"'],
    ['takes nothing for a number', 'AddPerson.svelte', 'type="number" required', 'type="number"'],
    ['takes 1.5 for a number in a list', 'People.svelte', 'if (box.reportValidity()) ', ''],
    ['lets nothing be chosen', 'AddBadge.svelte', ' required', ''],
    ['leaves a form filled in', 'AddTeam.svelte', ') values = blank()', ') {}'],
    ['empties a form that was refused', 'AddPerson.svelte', /if \((change.*)\) values = blank\(\)/, '$1; values = blank()'],
    ['leaves a choice out', 'AddPerson.svelte', '<option>member</option>', ''],
    ['forgets a field that was filled in', 'AddPerson.svelte', '{ ...values }', "{ ...values, birthday: '' }"],
    ['says nothing when it refuses', 'App.svelte', '<p role="alert" {@attach why}></p>', ''],
    ['has a label for nothing', 'AddTeam.svelte', /<label>Name (<input.*?\/>)<\/label>/, '<label>Name</label> $1'],
    ['hides a list', 'page.css', /$/, '\nsection:nth-of-type(2) { visibility: hidden }'],
    ['covers a button', 'page.css', /$/, '\nmain::after { content: ""; position: fixed; inset: 0 }'],
    ['shows text too small to see', 'page.css', /$/, '\ndd { display: none }'],
    ['does not follow what changes', 'Admins.svelte', '$admins as', 'admins.rows as'],
    ['does not save what matters to no sentence', 'People.svelte', '{ birthday: box.value }', '{}'],
    ['is stuck when time goes by', 'App.svelte', '$effect(startClock)', ''],
    ['loses the place of whoever uses a keyboard', 'App.svelte', ' {@attach keepPlace}', ''],
  ]
  // And these are about where things are, whether they can be read, and whether the keyboard gets there.
  const misplaced: [string, string, string | RegExp, string, RegExp][] = [
    ['has no header', 'App.svelte', /<header (.*)>([^]*)<\/header>/, '<div $1>$2</div>', /header/],
    ['has the header at the bottom', 'App.svelte', /(<header [^]*<\/header>)\n(<main[^]*<\/main>)/, '$2\n$1', /header|first heading/],
    ['has something above the header', 'App.svelte', '<header ', '<p>Sale</p><header ', /not at the top/],
    ['has a header that is not from side to side', 'page.css', /$/, '\nbody > header { width: 50% }', /one side of the screen to the other/],
    ['has something beside the header', 'page.css', /$/, '\nbody > header { height: 1rem }', /beside the header|not in the header|on top of/],
    ['lets a header scroll away', 'App.svelte', ' class="stays"', '', /doesn't stay|shows through/],
    ['lets a header scroll away where it is kept', 'layout.css', 'position: sticky', 'position: relative', /doesn't stay/],
    ['lets things scroll over the header', 'page.css', /$/, '\nmain { position: relative; z-index: 2; background: Canvas }', /doesn't stay/],
    ['shows what is under the header through it', 'page.css', /$/, '\nbody > header { background: transparent }', /shows through/],
    ['fills a phone with the header', 'page.css', /$/, '\nbody > header { padding-block: 6rem }', /takes \d+ of the/],
    ['hides what the keyboard is on under the header', 'App.svelte', ' {@attach keepClear}', '', /can't be seen/],
    ['leaves something out of the header', 'App.svelte', /  <p>Books out.*\n/, '', /Books out/],
    ['puts what is in the header somewhere else', 'App.svelte', /(  <p>Books out.*\n)([^]*<main.*\n)/, '$2$1', /Books out/],
    ['has the header the other way around', 'page.css', /$/, '\nbody > header { flex-direction: row-reverse; flex-wrap: nowrap }', /should come after|out of turn/],
    ['has a link that goes elsewhere', 'App.svelte', 'https://example.com/help', 'https://example.com/', /example\.com/],
    ['has a link to no section', 'App.svelte', 'href="#members-2"', 'href="#people"', /goes to nothing/],
    ['has links the wrong way around', 'App.svelte', /href="#loans(.*)">Loans([^]*?)href="#members(.*)">Members/, 'href="#members$3">Loans$2href="#loans$1">Members', /the link to "Loans" goes to "Members"/],
    ['leaves a section out of the links', 'App.svelte', /      <li><a href="#members.*\n/, '', /Members/],
    ['calls a section something else', 'App.svelte', /(<h2 .*>)Members/, '$1People', /People/],
    ['has a section without a name', 'App.svelte', / aria-labelledby="members[^"]*"/, '', /Members|named/],
    ['puts something in another section', 'App.svelte', /(    <AddMember class.*|    <AddMember.*)\n([^]*?)(<\/main>)/, '$2$1\n$3', /Add member/],
    ['has the wrong heading first', 'App.svelte', /<h1>(.*)<\/h1>/, '<h2>$1</h2>', /Shelf/],
    ['jumps over a heading', 'Loans.svelte', /h3/g, 'h4', /from level 2 to level 4/],
    ['has two main parts', 'App.svelte', /<\/main>/, '</main>\n<main></main>', /one main part/],
    ['puts below what should be beside', 'layout.css', /\.beside \{ display: grid;[^}]*\}/, '', /should be beside/],
    ['puts them beside each other the wrong way around', 'page.css', /$/, '\n.beside { direction: rtl }', /should be beside|cut off/],
    ['has no room on a phone', 'layout.css', 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))', '1fr 1fr', /no room beside|cut off|on top of/],
    ['puts beside what should be below', 'page.css', /$/, '\n@media (min-width: 45rem) { .group:last-of-type { grid-template-columns: 1fr 1fr !important } .group:last-of-type > * { grid-column: auto !important } .group:last-of-type > h2 { grid-column: 1 / -1 !important } }', /should be below/],
    ['puts above what should be below', 'page.css', /$/, '\nmain > .below { order: -1 }', /should come after|should be below/],
    ['cuts off a long name', 'page.css', /$/, '\n.group section { overflow: hidden; overflow-wrap: normal; white-space: nowrap }', /cut off/],
    ['is wider than a phone', 'page.css', /$/, '\nform { min-width: 30rem }', /cut off|wider/],
    ['puts something on top of a text', 'page.css', /$/, '\nform { margin-top: -4rem !important }', /on top of|should/],
    ['takes a button from the keyboard', 'Loans.svelte', '<button ', '<button tabindex="-1" ', /Tab key/],
    ['goes through the page in another order', 'AddMember.svelte', '<input ', '<input tabindex="1" ', /out of turn/],
    ['keeps the keyboard in one place', 'AddLoan.svelte', '<input ', '<input onkeydown={(e) => e.key === \'Tab\' && e.preventDefault()} ', /Tab key/],
  ]
  for (const [name, text, wrong] of [['a page that is wrong', `${KINDS}\nEvery 5 minutes, increase the size of the setting by 1.`, mistakes], ['a page with things in the wrong place', LAID, misplaced]] as const) test(`${name} is caught`, async () => {
    const missed: string[] = []
    const { at } = looked(text)
    const left: [string, string, string | RegExp, string, RegExp?][] = [...wrong]
    const next = async () => {
      for (let m = left.shift(); m; m = left.shift()) {
        const [what, file, from, to, says] = m
        const d = copied(at, dir())
        const path = join(d, 'out', file)
        const was = readFileSync(path, 'utf8')
        const now = was.replace(from, to)
        if (now === was) { missed.push(`${what}: nothing in ${file} to change`); continue }
        if (file.endsWith('.svelte')) compile(now, { filename: file })
        writeFileSync(path, now)
        const r = await givenToo(['build', 'app.given', ...LOOK, '--even-if-unsure'], d)
        if (!r.err.startsWith('The page does not show or do what the sentences say:\n') || (says && !says.test(r.err))) missed.push(`${what}: ${r.out.slice(-200)}${r.err}`)
        else if (process.env.SHOW) console.log(`${what}: ${r.err.trim().slice(-260)}`)
      }
    }
    await Promise.all([next(), next(), next()])
    expect(missed).toEqual([])
  }, 900_000) // a busy machine takes its time
})

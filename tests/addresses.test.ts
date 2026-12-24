// Several pages, as Given writes them for Svelte from design/pages/issues: what someone sees at each address, and what happens as they
// go from one to another, in a real browser.
import { afterAll, describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { now, read, says, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const HERE = join(import.meta.dir, '../design/pages/issues')
const SAID = readFileSync(join(HERE, 'issues.given'), 'utf8')
const AT = dir()
write(read(SAID), 'svelte', AT)

test('the sample is read, and is said back the same', () => {
  const s = read(SAID)
  expect(says(read(now(s))).sort()).toEqual(says(s).sort())
})
test('compiles without a warning', () => {
  for (const f of readdirSync(AT).filter((f) => f.endsWith('.svelte'))) for (const generate of ['client', 'server'] as const) expect([f, compile(readFileSync(join(AT, f), 'utf8'), { filename: f, generate }).warnings.map((w) => w.message)]).toEqual([f, []])
})

// Other ways to put an app together. Each has to be made into a page, and without a warning.
const THINGS = SAID.split('\n').filter((l) => /^(A |An |Whenever|Only|Get)/.test(l)).join('\n')
const LISTS = 'Show issues as a list with title and person.\nShow a form to add an issue with title and person.\nShow people as a list with name.\nShow a form to add a person with name.\nEach issue has a "Remove" button to remove that issue.\n'
const OTHERS: Record<string, string> = {
  'one page, with a form behind a button and asking first': `${THINGS}\n${LISTS}Put the form to add an issue behind a "New issue" button.\nAsk before removing an issue.\n`,
  'pages without a title, a header or links': `${THINGS}\n${LISTS}Show a page called "People" at "/people".\nPut people on the page "People".\n`,
  'a first page with a name, and sections on both': `${THINGS}\nThe page is called "Tracker".\nThe page is at "https://example.com/".\n${LISTS}Show a page called "Issues" at "/".\nShow a page called "People" at "/people".\nPut issues in a section called "All of them".\nPut people in a section called "Everyone".\nPut the section "Everyone" on the page "People".\nShow links to the sections.\nShow links to the pages.\nShow a header that stays at the top.\nPut the links to the pages and the links to the sections in the header.\n`,
  'a form to change only some, on their page': `${THINGS}\n${LISTS}Each issue has a page at "/issues/" followed by its id.\nEach person has a page at "/people/" followed by its id.\nShow the person of each issue on its page.\nShow a form to change an open issue with title and person.\n`,
}
for (const [what, text] of Object.entries(OTHERS)) test(`${what}: is made into a page, without a warning`, async () => {
  const at = dir()
  write(read(text), 'svelte', at)
  for (const f of readdirSync(at).filter((f) => f.endsWith('.svelte'))) expect([f, compile(readFileSync(join(at, f), 'utf8'), { filename: f, generate: 'client' }).warnings.map((w) => w.message)]).toEqual([f, []])
  const html = await pageOf(at)
  const tab = await open?.newPage({ viewport: { width: 1000, height: 800 } })
  if (!tab) return
  const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html' } }) })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.goto(site.url.href)
    await seed(tab)
    if (text.includes('example.com')) expect(await tab.evaluate(() => document.querySelector('link[rel=canonical]')?.getAttribute('href'))).toBe('https://example.com/')
    if (process.env.SHOW) console.log(what, await tab.evaluate(() => `${document.title} | ${document.body.innerText.replace(/\s+/g, ' ')}`))
    expect(await tab.locator('main li').count()).toBeGreaterThan(1)
    const links = await tab.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')!).filter((x) => x.startsWith('/')))
    for (const x of links) { await tab.goto(new URL(x, site.url).href); await seed(tab); expect([x, (await h1(tab)).filter((t) => /^There is no/.test(t)), await tab.locator('main').count()]).toEqual([x, [], 1]); if (process.env.SHOW) console.log(x, await tab.evaluate(() => `${document.title} | ${document.body.innerText.replace(/\s+/g, ' ')}`)) }
    expect(wrong).toEqual([])
  } finally { await tab.close(); await site.stop(true) }
}, 60_000)

const open = await browser()
let page = ''
let kept = ''
let server: ReturnType<typeof Bun.serve> | undefined
if (open) {
  page = await pageOf(AT)
  const at = dir()
  write(read(`${SAID}${['people', 'issues', 'comments'].map((x) => `Given ${x} from @db.${x}.\n`).join('')}`), 'svelte', at)
  kept = await pageOf(at)
  // Every address of the app is answered with the app. "/help" is something else on the same site.
  server = Bun.serve({ port: 0, fetch: (r) => new Response(new URL(r.url).pathname === '/help' ? '<title>Help</title><h1>Help</h1>' : new URL(r.url).hostname === 'localhost' ? kept : page, { headers: { 'content-type': 'text/html' } }) })
}
afterAll(async () => { await open?.close(); await server?.stop(true) }, 60_000)

const seed = (tab: Tab) => tab.evaluate(() => {
  const { people, issues, comments } = (window as any).logic
  people.add({ name: 'Ana' }, { name: 'Bo' })
  issues.add({ title: 'Broken link', due: '2026-05-01', person: 1 }, { title: 'Slow page', due: '2026-06-01', person: 2 })
  comments.add({ text: 'On the first page', issue: 1 }, { text: 'Since Monday', issue: 2 }, { text: 'Seen it too', issue: 1 })
})
/** `path` in a browser, with two issues that have comments. */
async function at(path: string, use: (tab: Tab) => Promise<void>) {
  const tab = await open!.newPage({ viewport: { width: 400, height: 500 } })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.goto(new URL(path, server!.url).href)
    await seed(tab)
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close() }
}
/** Going back takes the browser a moment. */
const until = async (tab: Tab, at: string) => { for (let i = 0; i < 100 && await path(tab) !== at; i++) await Bun.sleep(20) }
// Asked of the page: what Playwright keeps of the address is a moment late now and then.
const path = (tab: Tab) => tab.evaluate(() => location.pathname)
const h1 = (tab: Tab) => tab.locator('h1').allTextContents()
const on = (tab: Tab) => tab.evaluate(() => { const e = document.activeElement!; return `${e.tagName} ${e.textContent}` })
const link = (tab: Tab, name: string) => tab.getByRole('link', { name, exact: true })
const button = (tab: Tab, name: string) => tab.getByRole('button', { name, exact: true })
const lines = (tab: Tab) => tab.locator('main li').allTextContents()
const box = (tab: Tab, form: string, name: string) => tab.getByRole('form', { name: form }).getByRole('textbox', { name })
const logic = <R>(tab: Tab, run: string) => tab.evaluate((run: string) => new Function('logic', `return ${run}`)((window as any).logic) as R, run)

describe.skipIf(!open)('in a browser', () => {
  test('each address shows its own page, and nothing that is only on others', () => at('/', async (tab) => {
    expect([await h1(tab), await tab.title()]).toEqual([['Tracker'], 'Tracker'])
    expect(await tab.getByRole('heading', { name: 'People' }).count()).toBe(0)
    expect(await tab.locator('header a').allTextContents()).toEqual(['Tracker', 'People']) // one way to each
    await link(tab, 'People').click()
    expect([await path(tab), await h1(tab), await tab.title(), await lines(tab)]).toEqual(['/people', ['People'], 'People – Tracker', ['Ana', 'Bo']])
    expect(await tab.locator('nav [aria-current="page"]').allTextContents()).toEqual(['People'])
    await link(tab, 'Tracker').click()
    await link(tab, 'Broken link').click()
    expect([await path(tab), await h1(tab), await tab.title()]).toEqual(['/issues/1', ['Broken link'], 'Broken link – Tracker'])
    expect(await tab.locator('main dl').nth(0).textContent()).toMatch(/Status open\s*Due May 1, 2026\s*Person Ana/)
    expect(await lines(tab)).toEqual(['Seen it too', 'On the first page']) // only its own, newest first
  }), 30_000)
  test('an address can be opened by itself, with "/" at its end too, and reloaded', () => at('/issues/2/', async (tab) => {
    expect([await h1(tab), await lines(tab)]).toEqual([['Slow page'], ['Since Monday']])
    expect((await on(tab)).startsWith('BODY')).toBe(true) // whoever has just opened it is at its start
    await tab.reload()
    await seed(tab)
    expect(await h1(tab)).toEqual(['Slow page'])
  }), 30_000)
  test('a link starts at the top and its heading, and Back is where someone was', () => at('/', async (tab) => {
    await tab.evaluate(() => { (window as any).logic.issues.add(...Array.from({ length: 30 }, (_, i) => ({ title: `Issue ${i}`, person: 1 }))) })
    await link(tab, 'Issue 20').focus()
    const was = await tab.evaluate(() => scrollY)
    expect(was).toBeGreaterThan(300)
    await tab.keyboard.press('Enter')
    expect([await on(tab), await tab.evaluate(() => scrollY)]).toEqual(['H1 Issue 20', 0])
    await tab.goBack()
    expect([await path(tab), await on(tab), await tab.evaluate(() => scrollY)]).toEqual(['/', 'A Issue 20', was])
    await tab.goForward()
    expect([await h1(tab), await on(tab)]).toEqual([['Issue 20'], 'H1 Issue 20'])
  }), 30_000)
  test('Back never undoes a change', () => at('/people', async (tab) => {
    await box(tab, 'Add a person', 'Name').fill('Cy')
    await button(tab, 'Add person').click()
    await link(tab, 'Tracker').click()
    await tab.goBack()
    expect(await lines(tab)).toEqual(['Ana', 'Bo', 'Cy'])
  }), 30_000)
  test('what is added on the page of an issue belongs to it, and the form doesn\'t ask', () => at('/issues/2', async (tab) => {
    expect(await tab.getByRole('form', { name: 'Add a comment' }).locator('select').count()).toBe(0)
    await box(tab, 'Add a comment', 'Text').fill('Still slow')
    await button(tab, 'Add comment').click()
    expect(await lines(tab)).toEqual(['Still slow', 'Since Monday'])
    expect(await logic<number>(tab, 'logic.comments.get(4).issue')).toBe(2)
  }), 30_000)
  test('what was typed and not saved is still there on the way back, for that issue only', () => at('/issues/1', async (tab) => {
    await box(tab, 'Change issue', 'Title').fill('Broken links')
    await box(tab, 'Add a comment', 'Text').fill('Not yet')
    await link(tab, 'Tracker').click()
    await link(tab, 'Slow page').click()
    expect([await box(tab, 'Change issue', 'Title').inputValue(), await box(tab, 'Add a comment', 'Text').inputValue()]).toEqual(['Slow page', ''])
    await tab.goBack()
    await link(tab, 'Broken link').click()
    expect([await box(tab, 'Change issue', 'Title').inputValue(), await box(tab, 'Add a comment', 'Text').inputValue()]).toEqual(['Broken links', 'Not yet'])
    let asked = 0
    tab.on('dialog', (d) => { asked++; void d.dismiss() })
    await tab.goto(new URL('/help', server!.url).href).catch(() => {}) // dismissed, so it stays
    expect([asked, await path(tab)]).toEqual([1, '/issues/1'])
    await button(tab, 'Save').click()
    expect([await h1(tab), await tab.title()]).toEqual([['Broken links'], 'Broken links – Tracker'])
  }), 30_000)
  test('something that is gone, or never was, says so where it was', () => at('/issues/7', async (tab) => {
    expect([await h1(tab), await path(tab)]).toEqual([['There is no issue 7.'], '/issues/7'])
    for (const x of ['/issues/01', '/issues/x', '/issues/%']) { await tab.goto(new URL(x, server!.url).href); await seed(tab); expect((await h1(tab))[0]).toMatch(/^There is no issue /) }
    await tab.goto(new URL('/issues/1', server!.url).href)
    await seed(tab)
    await tab.evaluate(() => { const { change, issues } = (window as any).logic; issues.rows = issues.rows.filter((x: any) => x.id !== 1); change(() => {}) }) // by someone else: it is gone from where it is kept
    await Bun.sleep(50)
    expect([await h1(tab), await path(tab), await tab.getByRole('status').textContent()]).toEqual([['There is no issue 1.'], '/issues/1', ''])
    await link(tab, 'Go to Tracker').click()
    expect(await h1(tab)).toEqual(['Tracker'])
  }), 30_000)
  test('nothing at an address says so, and a link to something else on the site is left to the browser', () => at('/Issues/1/2', async (tab) => {
    expect(await h1(tab)).toEqual(['There is nothing at this address.'])
    await tab.evaluate(() => { document.querySelector('main')!.insertAdjacentHTML('beforeend', '<a href="/help">Help</a>') })
    await link(tab, 'Help').click()
    expect(await h1(tab)).toEqual(['Help'])
  }), 30_000)
  test('what was refused on one page isn\'t said on the next', () => at('/people', async (tab) => {
    await logic(tab, 'logic.people.remove((x) => x.id === 1)').catch(() => {})
    await tab.evaluate(() => { const { change, people } = (window as any).logic; change(() => people.remove((x: any) => x.id === 1)) })
    expect((await tab.getByRole('alert').textContent())!.length).toBeGreaterThan(5)
    await link(tab, 'Tracker').click()
    expect(await tab.getByRole('alert').textContent()).toBe('')
  }), 30_000)
  test('asks before it removes, starts on what does nothing, and the keyboard goes on after', () => at('/', async (tab) => {
    const ask = tab.getByRole('alertdialog', { name: 'Remove “Broken link”?' })
    await button(tab, 'Remove').nth(0).focus()
    await tab.keyboard.press('Enter')
    expect([await ask.count(), await on(tab)]).toEqual([1, 'BUTTON Cancel'])
    await tab.keyboard.press('Enter')
    expect([await ask.count(), await on(tab), await logic<number>(tab, 'logic.issues.get(1).id')]).toEqual([0, 'BUTTON Remove', 1])
    await tab.keyboard.press('Enter')
    await tab.keyboard.press('Escape')
    expect([await ask.count(), await tab.locator('main li').count()]).toEqual([0, 2])
    await tab.keyboard.press('Enter')
    await ask.getByRole('button', { name: 'Remove' }).click()
    expect([await tab.locator('main li').count(), await on(tab)]).toEqual([1, 'BUTTON Remove'])
  }), 30_000)
  for (const way of ['cards', 'a table']) test(`as ${way}, each has a link to its page, and removing one asks first`, async () => {
    const folder = dir()
    write(read(SAID.replaceAll('as a list', `as ${way}`)), 'svelte', folder)
    for (const f of readdirSync(folder).filter((f) => f.endsWith('.svelte'))) expect([f, compile(readFileSync(join(folder, f), 'utf8'), { filename: f, generate: 'client' }).warnings.map((w) => w.message)]).toEqual([f, []])
    const html = await pageOf(folder)
    const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html' } }) })
    const tab = await open!.newPage({ viewport: { width: 1000, height: 800 } })
    try {
      await tab.goto(site.url.href)
      await seed(tab)
      expect(await tab.locator(way === 'cards' ? 'main ul.cards' : 'main table').count()).toBeGreaterThan(0)
      await button(tab, 'Remove').nth(0).focus()
      await tab.keyboard.press('Enter')
      const ask = tab.getByRole('alertdialog', { name: 'Remove “Broken link”?' })
      expect([await ask.count(), await on(tab)]).toEqual([1, 'BUTTON Cancel'])
      await tab.keyboard.press('Enter')
      expect([await ask.count(), await on(tab), await link(tab, 'Broken link').count()]).toEqual([0, 'BUTTON Remove', 1])
      await link(tab, 'Broken link').click()
      expect([await path(tab), await h1(tab), (await tab.locator('main').textContent())!.match(/Seen it too|Since Monday/g)]).toEqual(['/issues/1', ['Broken link'], ['Seen it too']])
      await tab.goBack()
      await button(tab, 'Remove').nth(0).click()
      await ask.getByRole('button', { name: 'Remove' }).click()
      expect([await link(tab, 'Broken link').count(), await link(tab, 'Slow page').count(), await on(tab)]).toEqual([0, 1, 'BUTTON Remove'])
    } finally { await tab.close(); await site.stop(true) }
  }, 30_000)
  const removes = async (tab: Tab) => { await button(tab, 'Remove').click(); await tab.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click() }
  const status = (tab: Tab) => tab.getByRole('status').textContent()
  test('whoever removes something on its own page is back where they came from, and is told once', () => at('/people', async (tab) => {
    await link(tab, 'Tracker').click()
    await tab.evaluate(() => { new MutationObserver(() => { (window as any).seen = ((window as any).seen ?? '') + document.querySelector('main')!.textContent }).observe(document.body, { childList: true, subtree: true }) })
    await link(tab, 'Broken link').click()
    await removes(tab)
    await until(tab, '/')
    expect([await h1(tab), await status(tab), await link(tab, 'Slow page').count(), await tab.evaluate(() => document.activeElement!.tagName)]).toEqual([['Tracker'], '“Broken link” was removed.', 1, 'H1'])
    expect(await tab.evaluate(() => (window as any).seen)).not.toContain('There is no issue') // not even for a moment
    await tab.goBack() // not to what is gone
    expect([await path(tab), await h1(tab), await status(tab)]).toEqual(['/people', ['People'], ''])
  }), 30_000)
  test('whoever came straight to its address is on the page that lists it, and Back doesn\'t lead to it', () => at('/issues/1', async (tab) => {
    const many = await tab.evaluate(() => history.length)
    await removes(tab)
    await until(tab, '/')
    expect([await h1(tab), await status(tab), await on(tab), await tab.evaluate(() => history.length)]).toEqual([['Tracker'], '“Broken link” was removed.', 'H1 Tracker', many])
    await button(tab, 'New issue').click() // it was said, and they went on
    expect(await status(tab)).toBe('')
  }), 30_000)
  test('Back never leads to what they removed, however often they had been there', () => at('/', async (tab) => {
    for (const x of ['Broken link', 'Tracker', 'People', 'Tracker', 'Broken link']) await link(tab, x).click()
    await removes(tab)
    const seen: string[] = []
    for (const back of [false, true, true, true, true]) { if (back) await tab.goBack().catch(() => {}); await Bun.sleep(100); seen.push(`${await path(tab)} ${await h1(tab)}`) }
    expect(seen.slice(0, 4)).toEqual(['/ Tracker', '/people People', '/ Tracker', '/ Tracker'])
  }), 30_000)
  test('a form behind a button opens with it, keeps what a rule refused, and closes once it is added', () => at('/', async (tab) => {
    expect(await tab.getByRole('textbox', { name: 'Title' }).count()).toBe(0)
    await button(tab, 'New issue').click()
    const form = tab.getByRole('dialog', { name: 'New issue' })
    expect(await form.getByRole('textbox', { name: 'Title' }).evaluate((e) => e === document.activeElement)).toBe(true)
    await form.getByRole('textbox', { name: 'Title' }).fill('No sound')
    await tab.keyboard.press('Escape')
    await button(tab, 'New issue').click()
    expect(await form.getByRole('textbox', { name: 'Title' }).inputValue()).toBe('No sound')
    await form.locator('select').selectOption('1')
    await form.getByRole('button', { name: 'Add issue' }).click()
    expect([await form.count(), await on(tab), await link(tab, 'No sound').count()]).toEqual([0, 'BUTTON New issue', 1])
  }), 30_000)
  test('why a form was refused is said in the form, and only there', () => at('/', async (tab) => {
    await button(tab, 'New issue').click()
    const form = tab.getByRole('dialog', { name: 'New issue' })
    await form.locator('form').evaluate((f) => { (f as HTMLFormElement).noValidate = true }) // the browser would ask for the person itself
    await form.getByRole('button', { name: 'Add issue' }).click()
    expect(await form.getByRole('alert').textContent()).toMatch(/person/)
    expect(await tab.locator('[role=alert]:visible').count()).toBe(1)
    await tab.keyboard.press('Escape')
    await tab.evaluate(async () => { for (let i = 0; i < 100 && document.querySelector('dialog'); i++) await new Promise((r) => setTimeout(r, 10)) }) // it goes a moment after it closed
    expect((await tab.locator('[role=alert]').allTextContents()).join('')).toBe('')
  }), 30_000)
  test('trying what would be removed changes nothing, whoever listens', () => at('/', async (tab) => {
    await tab.evaluate(() => { const w = window as any; w.heard = 0; w.was = w.logic.issues.rows; w.logic.issues.subscribe(() => { w.heard++ }); w.heard = 0 })
    await button(tab, 'Remove').nth(0).click()
    expect(await tab.evaluate(() => { const w = window as any; return [w.heard, w.logic.issues.rows.length, w.logic.comments.rows.length] })).toEqual([0, 2, 3])
    await tab.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
    expect(await logic(tab, '[logic.issues.rows.length, logic.comments.rows.length]')).toEqual([1, 1])
  }), 30_000)
  // The browser says that a dialog closed a moment after it did, when the next one may be open.
  for (const [name, role] of [['Remove', 'alertdialog'], ['New issue', 'dialog']] as const) test(`"${name}" opens again at once after Escape, every time`, () => at('/', async (tab) => {
    await button(tab, name).nth(0).focus()
    await tab.keyboard.press('Enter')
    for (let i = 0; i < 20; i++) {
      await Promise.all([tab.keyboard.press('Escape'), tab.keyboard.press('Enter')])
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 30)))
      expect([i, await tab.getByRole(role).count(), await tab.locator('dialog[open]').count()]).toEqual([i, 1, 1])
    }
    await tab.keyboard.press('Escape')
    await tab.evaluate(() => new Promise((r) => setTimeout(r, 30)))
    expect(await tab.locator('dialog').count()).toBe(0)
  }), 30_000)
  test('with what is kept in the browser, a reload shows the same thing', () => at(`http://localhost:${server!.port}/issues/2`, async (tab) => {
    await button(tab, 'Remove').click()
    await tab.reload()
    expect([await h1(tab), await lines(tab)]).toEqual([['Slow page'], ['Since Monday']])
  }), 30_000)
})

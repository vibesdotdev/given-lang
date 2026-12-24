// Several pages beside a server, in a real browser: each address is answered, and a page knows what its person removed also when the answer is slow.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

// "note" is only there to be searched, and 3 at a time are the newest ones.
const SAID = readFileSync(join(import.meta.dir, '../design/pages/issues/issues.given'), 'utf8').replace('An issue has a title,', 'An issue has a title, a note,').replace('the number of comments.', 'the number of comments, newest first.').replace('with title and person.', 'with title, person and note.') + `Each issue in open issues has a "Close" button to mark that issue as closed.
Show a search box for open issues by title and note.
Show a filter for open issues by person.
Show a way to sort open issues by title.
Show 3 open issues at a time.
`
const at = dir()
const open = await browser()
let server: ReturnType<typeof Bun.spawn> | undefined
let url = ''
beforeAll(async () => {
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), SAID)
  writeFileSync(join(at, 'app.build.given'), 'Build the page with Svelte.\nBuild the server with TypeScript.\n')
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: resolve('targets') })
  for (const t of ['typescript', 'svelte']) expect(says('add', t).err).toBe('')
  const built = says('build', 'app.given')
  expect(built.out + built.err).toMatch(/together they behave as the sentences say/)
  if (!open) return
  // The page as one script beside its HTML, as the server lets it run no other.
  const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(join(at, 'out/app/svelte')))!
  mkdirSync(join(at, 'dist'))
  writeFileSync(join(at, 'dist/index.html'), `${before} src="/app.js">${after}`)
  writeFileSync(join(at, 'dist/app.js'), script!.replaceAll('<\\/script', '</script'))
  writeFileSync(join(at, 'start.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
await serve({ port: Number(process.argv[2]), file: ':memory:', page: 'dist' })
`)
  const port = 20000 + Math.floor(Math.random() * 20000)
  server = Bun.spawn(['node', 'start.mjs', String(port)], { cwd: at, stdout: 'ignore', stderr: 'inherit' })
  url = `http://127.0.0.1:${port}`
  for (let i = 0; i < 200 && !(await fetch(url).then((r) => r.ok, () => false)); i++) await Bun.sleep(50)
  await ask({ do: 'add', set: 'people', with: { name: 'Ana' } })
}, 900_000)
afterAll(async () => { server?.kill(9); await open?.close() }, 60_000)

const ask = async (what: object) => {
  const answer = (await (await fetch(`${url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what, look: { parts: { 'open issues': { shown: 1000 } } } }) })).json()) as { done?: true; cannot?: string; removed?: object[]; view: { world: Record<string, { id: number }[]> } }
  if (answer.cannot) throw new Error(answer.cannot)
  return answer
}
/** A new issue with two comments, and its address. */
const issue = async (title: string) => {
  const id = (await ask({ do: 'add', set: 'issues', with: { title, person: 1 } })).view.world.issues!.at(-1)!.id
  for (const text of ['One', 'Two']) await ask({ do: 'add', set: 'comments', with: { text, issue: id } })
  return { id, path: `/issues/${id}` }
}
const button = (tab: Tab, name: string) => tab.getByRole('button', { name, exact: true })
const until = async (what: string, is: () => Promise<boolean>) => { for (let i = 0; i < 200; i++) { if (await is()) return; await Bun.sleep(25) } throw new Error(`never: ${what}`) }
const shows = async (tab: Tab, text: string) => { const said = () => tab.evaluate(() => `${location.pathname}: ${document.body.innerText}`); try { await until(text, async () => (await said()).includes(text)) } catch (e) { throw new Error(`${e} in ${await said()}`) } }
/** Notes everything that is ever said on the page from now on. */
const notes = (tab: Tab) => tab.evaluate(() => { const w = window as any; w.said = []; new MutationObserver(() => { const now = document.querySelector('h1')?.textContent; if (w.said.at(-1) !== now) w.said.push(now) }).observe(document.body, { childList: true, subtree: true, characterData: true }) })
const noted = (tab: Tab) => tab.evaluate(() => (window as any).said as string[])
/** The answer takes this long to get here. What the server tells everyone doesn't. */
const slow = (tab: Tab, ms: number) => tab.route('**/given/ask', async (r) => { const answer = await (r as any).fetch(); await Bun.sleep(ms); await r.fulfill({ response: answer }) })
const pages = async (run: (...tabs: Tab[]) => Promise<void>, ...paths: string[]) => {
  const tabs: Tab[] = []
  const wrong: string[] = []
  try {
    for (const p of paths) { const tab = await open!.newPage({}); tabs.push(tab); tab.on('pageerror', (e) => wrong.push(e.message)); await tab.goto(url + p) }
    await run(...tabs)
    expect(wrong).toEqual([])
  } finally { for (const t of tabs) await t.close() }
}
const it = test.skipIf(!open)

it('each address is answered with its page, and what is not there says so', async () => {
  const { path } = await issue('Broken link')
  await pages(async (a, b, c, d) => {
    await shows(a!, 'Broken link')
    expect(await a!.locator('h1').textContent()).toBe('Broken link')
    await shows(b!, 'Ana')
    await shows(c!, 'There is no issue 999.')
    await shows(d!, 'There is nothing at this address.')
  }, path, '/people', '/issues/999', '/nowhere/at/all')
  expect((await fetch(`${url}/missing.js`)).status).toBe(404)
  expect((await fetch(`${url}/..%2f..%2fstart.mjs`, { headers: { accept: 'text/html' } })).status).toBe(404)
}, 60_000)

it('the question says what goes, asks the server, and changes nothing', async () => {
  const { path, id } = await issue('Ask me')
  await pages(async (tab) => {
    await shows(tab!, 'Ask me')
    await button(tab!, 'Remove').click()
    await shows(tab!, 'Remove “Ask me”?')
    expect((await ask({ do: 'press', button: 'remove issue', id: 999 })).view.world.issues!.some((x) => x.id === id)).toBe(true)
    await tab!.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  }, path)
}, 60_000)

it('whoever removes it goes back and hears so once, and someone else on that page sees that it is gone', async () => {
  const { path } = await issue('Slow answer')
  await pages(async (mine, other) => {
    await shows(mine!, 'Slow answer')
    await mine!.locator(`main a[href="${path}"]`).click()
    await shows(mine!, 'Two')
    await shows(other!, 'Two')
    await notes(mine!)
    await slow(mine!, 500)
    await button(mine!, 'Remove').click()
    await mine!.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
    await shows(other!, 'There is no issue')
    await shows(mine!, '“Slow answer” was removed.')
    expect(await mine!.evaluate(() => location.pathname)).toBe('/')
    await Bun.sleep(300)
    expect((await noted(mine!)).filter((x) => /There is no/.test(x))).toEqual([])
    expect(await other!.evaluate(() => location.pathname)).toBe(path)
  }, '/', path)
}, 60_000)

it('whoever is refused because somebody else was first stays, and sees that it is gone', async () => {
  const { path, id } = await issue('Two at once')
  await pages(async (mine) => {
    await shows(mine!, 'Two at once')
    await button(mine!, 'Remove').click()
    await shows(mine!, 'Remove “Two at once”?')
    // It arrives after somebody else's, and before the page has heard of that.
    await mine!.route('**/given/ask', async (r) => { await ask({ do: 'press', button: 'remove issue', id }); const answer = await (r as any).fetch(); await Bun.sleep(500); await r.fulfill({ response: answer }) })
    await mine!.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
    await shows(mine!, `There is no issue ${id}.`)
    await Bun.sleep(700)
    expect(await mine!.evaluate(() => location.pathname)).toBe(path)
    expect(await mine!.evaluate(() => document.body.innerText)).not.toContain('was removed')
  }, path)
}, 60_000)

it('whoever is slower with a button is told that somebody was first, as it is still there', async () => {
  const { path, id } = await issue('Close me')
  await pages(async (mine) => {
    await shows(mine!, 'Close me')
    await mine!.route('**/given/ask', async (r) => { await ask({ do: 'press', button: 'close issue', id }); await (r as any).continue() })
    await button(mine!, 'Close').click()
    await shows(mine!, 'This is not one of the open issues any more. Somebody else may have been first.')
    await shows(mine!, 'closed')
  }, path)
}, 60_000)

it('a search, a filter, an order and so many at a time go on while others add things, and Back has them again', async () => {
  const people = async (name: string) => (await ask({ do: 'add', set: 'people', with: { name } })).view.world.people!.at(-1)!.id
  const [bo, di] = [await people('Bo'), await people('Di')]
  const add = (title: string, note: string, person: number) => ask({ do: 'add', set: 'issues', with: { title, note, person } })
  for (const [title, person] of [['Pump A', bo], ['Pump B', di], ['Pump C', bo], ['Pump D', bo], ['Pump E', bo]] as const) await add(title, 'zebra', person)
  await add('Other', 'horse', bo)
  await pages(async (tab) => {
    const lines = () => tab!.evaluate(() => [...document.querySelectorAll('main section li')].map((x) => /Pump \w|Other/.exec(x.textContent!)?.[0]).filter((x) => x))
    const has = (what: string, want: string[]) => until(`${what}: ${want}`, async () => JSON.stringify(await lines()) === JSON.stringify(want))
    await has('the newest three', ['Other', 'Pump E', 'Pump D'])
    await tab!.locator('input[type=search]').fill('zebra') // which the list doesn't show
    await has('those with that note', ['Pump E', 'Pump D', 'Pump C'])
    await tab!.locator('[role=search] select').nth(0).selectOption({ label: 'Bo' })
    await has('those of Bo', ['Pump E', 'Pump D', 'Pump C'])
    await shows(tab!, 'Showing 3 of 4 open issues found')
    await tab!.getByRole('button', { name: /more/i }).click()
    await has('all four', ['Pump E', 'Pump D', 'Pump C', 'Pump A'])
    await add('Pump F', 'zebra', bo)
    await add('Pump G', 'zebra', di)
    await has('with the new one of Bo', ['Pump F', 'Pump E', 'Pump D', 'Pump C', 'Pump A'])
    expect(await tab!.locator('input[type=search]').inputValue()).toBe('zebra')
    await tab!.locator('main section a').filter({ hasText: 'Pump D' }).click()
    await until('its page', async () => (await tab!.locator('h1').allTextContents())[0] === 'Pump D')
    await add('Pump H', 'zebra', bo)
    await tab!.goBack()
    await has('the same after Back, with what came meanwhile', ['Pump H', 'Pump F', 'Pump E', 'Pump D', 'Pump C', 'Pump A'])
    await tab!.reload()
    await has('the same after a reload', ['Pump H', 'Pump F', 'Pump E', 'Pump D', 'Pump C', 'Pump A'])
    await tab!.locator('[role=search] select').nth(1).selectOption({ label: 'Title' }).catch(() => tab!.locator('[role=search] select').nth(1).selectOption({ label: 'Title, A to Z' }))
    await has('by title, from the start again', ['Pump A', 'Pump C', 'Pump D'])
  }, '/')
}, 90_000)

it('nothing is said to be missing before the server has said anything', async () => {
  const { path } = await issue('Late news')
  await pages(async (tab) => {
    let hold = true
    await tab!.route('**/given/{view,changes}', async (r) => { while (hold) await Bun.sleep(20); await (r as any).continue() })
    void tab!.goto(url + path).catch(() => {})
    await Bun.sleep(1500)
    expect(await tab!.evaluate(() => document.body.innerText)).not.toContain('There is no')
    hold = false
    await shows(tab!, 'Late news')
  }, '/people')
}, 60_000)

it('a link on another site opens a page, and nothing else from there gets in', async () => {
  const { path } = await issue('Linked to')
  const other = Bun.serve({ port: 0, hostname: 'localhost', fetch: () => new Response(`<a href="${url}${path}">the issue</a><iframe src="${url}${path}"></iframe>`, { headers: { 'content-type': 'text/html' } }) })
  try {
    await pages(async (tab) => {
      await tab!.goto(`http://localhost:${other.port}/`)
      const frame = (tab as any).frames()[1]
      expect(await frame.evaluate(() => document.body?.innerText ?? '').catch(() => '')).not.toContain('Linked to')
      await tab!.locator('a').click()
      await shows(tab!, 'Linked to')
      expect(tab!.url()).toBe(url + path)
    }, '/')
  } finally { void other.stop(true) }
}, 60_000)
it('only opening a page is let in from elsewhere: no data, no change, no frame', async () => {
  const link = { accept: 'text/html', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }
  const got = async (path: string, headers: Record<string, string>, method = 'GET') => (await fetch(url + path, { method, headers })).status
  for (const path of ['/', '/people', '/app.js']) expect([path, await got(path, link)]).toEqual([path, 200])
  for (const path of ['/given/view', '/given/changes', '/given/ask', '/given/', '/given/nothing']) expect([path, await got(path, link)]).toEqual([path, 403])
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) expect([method, await got('/', link, method)]).toEqual([method, 403])
  for (const more of <Record<string, string>[]>[{ 'sec-fetch-dest': 'iframe' }, { 'sec-fetch-dest': 'object' }, { 'sec-fetch-mode': 'no-cors' }, { 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }, { host: 'example.com' }, { origin: 'https://example.com' }]) expect([more, await got('/', { ...link, ...more })]).toEqual([more, 403])
  expect(await got('/people', { accept: 'text/html' })).toBe(200) // a browser that says nothing about it
  const { headers } = await fetch(url)
  expect([headers.get('x-frame-options'), headers.get('content-security-policy')]).toEqual(['DENY', expect.stringContaining("frame-ancestors 'none'")])
})

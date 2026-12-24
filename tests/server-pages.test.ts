// Several pages beside a server, in a real browser: each address is answered, and a page knows what its person removed also when the answer is slow.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const SAID = readFileSync(join(import.meta.dir, '../design/pages/issues/issues.given'), 'utf8') + 'Each issue in open issues has a "Close" button to mark that issue as closed.\n'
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
}, 180_000)
afterAll(async () => { server?.kill(9); await open?.close() }, 60_000)

const ask = async (what: object) => {
  const answer = (await (await fetch(`${url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what }) })).json()) as { done?: true; cannot?: string; removed?: object[]; view: { world: Record<string, { id: number }[]> } }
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
    expect(new URL(mine!.url()).pathname).toBe('/')
    await Bun.sleep(300)
    expect((await noted(mine!)).filter((x) => /There is no/.test(x))).toEqual([])
    expect(new URL(other!.url()).pathname).toBe(path)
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
    expect(new URL(mine!.url()).pathname).toBe(path)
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

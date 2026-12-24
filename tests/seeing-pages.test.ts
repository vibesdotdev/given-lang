// Several pages where not everyone may see everything: an address, a title or a question gives nothing away. design/seeing/README.md
// says why.
import { afterAll, describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { read, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const SAID = `A person has a name.
An issue has a title and an hours number.
An issue belongs to a person as owner.
A comment has a text and a private flag and belongs to an issue.
Whenever a person is removed, remove issues with owner equals that person.
Whenever an issue is removed, remove that issue's comments.
Given the signed-in person as me.
Only show an issue when its owner is me or its title is "Open house".
Only show hours of an issue when its owner is me.
Only show a comment when its private is false.
The page is called "Tracker".
Show people as a list with name.
Show issues as a list with title and owner.
Show comments as a list with text.
Show a form to add a comment with text.
Show a form to change an issue with title and hours.
Each issue has a "Remove" button to remove that issue.
Each issue has a page at "/issues/" followed by its id.
Show a page called "People" at "/people".
Put people on the page "People".
Show the title and hours of each issue on its page.
Put its comments and the form to add a comment on the page of each issue.
Ask before removing an issue.
Each comment has a "Remove" button to remove that comment.
Ask before removing a comment.
`
const AT = dir()
write(read(SAID), 'svelte', AT)
test('compiles without a warning', () => {
  for (const f of readdirSync(AT).filter((f) => f.endsWith('.svelte'))) for (const generate of ['client', 'server'] as const) expect([f, compile(readFileSync(join(AT, f), 'utf8'), { filename: f, generate }).warnings.map((w) => w.message)]).toEqual([f, []])
})

const open = await browser()
const page = open ? await pageOf(AT) : ''
const server = open ? Bun.serve({ port: 0, fetch: () => new Response(page, { headers: { 'content-type': 'text/html' } }) }) : undefined
afterAll(async () => { await open?.close(); await server?.stop(true) }, 60_000)

/** `path` in a browser, for Ana. Issue 2 is Bo's, and issue 3 is one that everyone may see. */
async function at(path: string, use: (tab: Tab) => Promise<void>, gone = false) {
  const tab = await open!.newPage({ viewport: { width: 600, height: 700 } })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.goto(new URL(path, server!.url).href)
    await tab.evaluate((gone: boolean) => {
      const { people, issues, comments, me } = (window as any).logic
      people.add({ name: 'Ana' }, { name: 'Bo' })
      issues.add({ title: 'Broken link', hours: 2, owner: 1 }, { title: 'New salaries', hours: 5, owner: 2 }, { title: 'Open house', hours: 9, owner: 2 })
      comments.add({ text: 'On the first page', private: false, issue: 1 }, { text: 'Bo did this', private: true, issue: 1 }, { text: 'Too low', private: false, issue: 2 })
      me.signIn(1)
      if (gone) issues.remove((x: any) => x.id === 2)
    }, gone)
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close() }
}
const all = (tab: Tab) => tab.evaluate(() => ({ title: document.title, address: location.pathname, html: document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '') }))
const button = (tab: Tab, name: string) => tab.getByRole('button', { name, exact: true })

describe.skipIf(!open)('in a browser', () => {
  test('the page of one that someone may not see is the same as of one that is gone', async () => {
    let hidden: unknown, gone: unknown
    await at('/issues/2', async (tab) => {
      expect([await tab.locator('h1').allTextContents(), await tab.title()]).toEqual([['There is no issue 2.'], 'There is no issue 2 – Tracker'])
      hidden = await all(tab)
    })
    await at('/issues/2', async (tab) => { gone = await all(tab) }, true)
    expect(hidden).toEqual(gone)
  }, 60_000)
  test('it is there again for whoever may see it', () => at('/issues/2', async (tab) => {
    await tab.evaluate(() => (window as any).logic.me.signIn(2))
    expect([await tab.locator('h1').allTextContents(), await tab.title()]).toEqual([['New salaries'], 'New salaries – Tracker'])
    await tab.evaluate(() => (window as any).logic.me.signIn(1))
    expect([await tab.locator('h1').allTextContents(), await tab.title()]).toEqual([['There is no issue 2.'], 'There is no issue 2 – Tracker'])
  }), 30_000)
  test('a field that isn\'t shown says so on its page, and saving the form leaves it alone', () => at('/issues/3', async (tab) => {
    expect(await tab.locator('main dl').nth(0).textContent()).toMatch(/Hours Not shown/)
    const box = (name: string) => tab.locator('main form').nth(0).getByRole(name === 'Hours' ? 'spinbutton' : 'textbox', { name })
    expect([await box('Hours').inputValue(), await box('Hours').evaluate((e: any) => e.placeholder)]).toEqual(['', 'Not shown'])
    await box('Title').fill('Open house')
    await button(tab, 'Save').click()
    expect(await tab.evaluate(() => (window as any).logic.issues.get(3))).toEqual({ id: 3, title: 'Open house', hours: 9, owner: 2 })
  }), 30_000)
  test('being asked before something is removed tells of nothing hidden that goes too', () => at('/issues/1', async (tab) => {
    await button(tab, 'Remove').nth(0).click()
    expect(await tab.locator('#ask').textContent()).toBe('Remove “Broken link” and “On the first page”?')
    await tab.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
    expect(await tab.evaluate(() => (window as any).logic.comments.rows.map((x: any) => x.id))).toEqual([3]) // the hidden one went as well
  }), 30_000)
})

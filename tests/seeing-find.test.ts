// Searching, filters, orders, counts and "20 at a time" where not everyone may see everything: none of them tells what is hidden.
// design/find/README.md and design/seeing/README.md say why. The browser is asked the same about two situations that differ only in what
// is hidden from whoever looks, and the page has to be the same, too.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { copied, given, read, ReadError, units, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const WHAT = `A person has a name.
A team has a name and a secret flag.
An issue has a title, a note, a due date, a points number, a private flag and a stage of open, doing or closed.
An issue belongs to a person as author.
An issue belongs to a team.
Whenever a person is removed, remove issues with author equals that person.
Whenever a team is removed, remove that team's issues.
Given the signed-in person as me.
`
const HIDES = `Only show an issue when its private is false or its author is me.
Only show a team when its secret is false.
Only show author of an issue when its author is me.
Only show note of an issue when its author is me.
Only show due of an issue when its author is me.
Only show points of an issue when its author is me.
Only show stage of an issue when its author is me.
`
const LIST = 'Show issues as a list with title, author, team, stage, due and points, newest first.\n'
const ASKS = `Show a search box for issues by title, note, author and team.
Show a filter for issues by stage, author and team.
Show a way to sort issues by due, points, stage, author, team and title.
Show 3 issues at a time.
`
const SAID = WHAT + HIDES + LIST + ASKS
const refused = (text: string) => { try { read(text) } catch (e) { const { message } = e as ReadError; return message } throw new Error(`${text} was read`) }

describe('what nobody may see', () => {
  const never = `${WHAT}Never show the stage of an issue.\nNever show the note of an issue.\nNever show the points of an issue.\nShow issues as a list with title.\n`
  for (const [what, more, field] of [
    ['can\'t be searched by', 'Show a search box for issues by title and note.', 'note'],
    ['can\'t be filtered by', 'Show a filter for issues by stage.', 'stage'],
    ['can\'t be sorted by', 'Show a way to sort issues by title and points.', 'points'],
  ] as const) test(what, () => {
    expect(refused(`${never}${more}`)).toMatch(new RegExp(`says that nobody may see the ${field} of an issue`))
    expect(refused(`${WHAT}Show issues as a list with title.\n${more}\nNever show the ${field} of an issue.`)).toMatch(new RegExp(`nobody may see the ${field}|${field}`)) // whichever is said first
  })
  test('can\'t be the order of a list', () => expect(refused(`${WHAT}Never show the note of an issue.\nShow issues as a list with title, sorted by note.`)).toMatch(/nobody may see the note of an issue/))
})

test('Svelte compiles it without a warning, and a program that hides nothing has none of it', () => {
  for (const u of units(read(SAID), 'svelte').filter((u) => u.path.endsWith('.svelte'))) for (const generate of ['client', 'server'] as const) expect([u.path, compile(u.text, { filename: u.path, generate }).warnings]).toEqual([u.path, []])
  expect(units(read(WHAT + LIST + ASKS), 'svelte').find((u) => u.path === 'Issues.svelte')!.text).not.toContain('hiddenLast')
})

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
const AT = dir()
if (open) write(read(SAID), 'svelte', AT)
const html = open ? await pageOf(AT) : ''

/** Ana looks. Of her own issues, 1 and 4, she sees all. 6 is private and Bo's, and "Merger" is a team that nobody is told of. `other`: all that she may not see is different. */
async function opened(use: (tab: Tab) => Promise<void>, query = '', other = false) {
  const tab = await open!.newPage({ viewport: { width: 700, height: 700 } })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
    await tab.goto(`http://app.test/${query}`)
    await tab.evaluate((other: boolean) => {
      const { people, teams, issues, me } = (window as any).logic
      const by = (a: unknown, b: unknown) => (other ? b : a)
      people.add({ name: 'Ana' }, { name: 'Bo' }, { name: 'Cy' })
      teams.add({ name: 'Web', secret: false }, { name: by('Merger', 'Layoffs'), secret: true }, { name: 'Shop', secret: false })
      const mine = { author: 1, private: false }
      issues.add(
        { title: 'Broken link', note: 'mine', due: '2026-03-01', points: 3, stage: 'open', team: 1, ...mine },
        { title: 'Slow page', note: by('zebra', 'yak'), due: by('2026-01-01', '2026-09-01'), points: by(1, 9), stage: by('open', 'closed'), team: 1, author: by(2, 3), private: false },
        { title: 'Cafe menu', note: by('yak', 'zebra'), due: by('2026-09-01', ''), points: by(9, 1), stage: by('closed', 'doing'), team: 2, author: by(3, 2), private: false },
        { title: 'Login', note: 'mine too', due: '2026-02-01', points: 5, stage: 'closed', team: 3, ...mine },
        { title: 'Old sign', note: '', due: by('2026-05-01', '2026-01-01'), points: by(4, 2), stage: by('doing', 'open'), team: 3, author: by(2, 3), private: false },
        { title: by('Salaries', 'Lawsuit'), note: '', due: '2026-04-01', points: 4, stage: 'open', team: 1, author: 2, private: true },
      )
      me.signIn(1)
    }, other)
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close() }
}
const shown = (tab: Tab) => tab.evaluate(() => [...document.querySelectorAll('section ul > li > span')].map((x) => x.textContent!.trim()))
const count = async (tab: Tab) => (await tab.locator('.found').allTextContents())[0]
const choice = (tab: Tab, name: string) => tab.getByRole('search').getByRole('combobox', { name, exact: true })
const options = (tab: Tab, name: string) => choice(tab, name).locator('option').allTextContents()
const box = (tab: Tab) => tab.getByRole('searchbox', { name: /^Search issues/ })

describe.skipIf(!open)('in a browser, nothing hidden is told by', () => {
  test('a search', () => opened(async (tab) => {
    for (const [typed, are] of [['Bo', []], ['zebra', []], ['Merger', []], ['Salaries', []], ['Not shown', []], ['undefined', []], ['ana', ['Login', 'Broken link']], ['mine', ['Login', 'Broken link']], ['web', ['Slow page', 'Broken link']]] as const) {
      await box(tab).fill(typed)
      expect([typed, await shown(tab), await count(tab)]).toEqual([typed, [...are], (are as readonly string[]).length ? `${are.length} ${(are as readonly string[]).length === 1 ? 'issue' : 'issues'} found` : 'No issues found'])
    }
  }), 30_000)
  test('a filter, and the choices it offers', () => opened(async (tab) => {
    expect(await options(tab, 'Team')).toEqual(['Any', 'Web', 'Shop'])
    for (const [name, x, are] of [['Stage', 'open', ['Broken link']], ['Stage', 'doing', []], ['Author', 'Bo', []], ['Author', 'Ana', ['Login', 'Broken link']], ['Team', 'Web', ['Slow page', 'Broken link']]] as const) {
      await choice(tab, name).selectOption({ label: x })
      expect([name, x, await shown(tab)]).toEqual([name, x, [...are]])
      await choice(tab, name).selectOption({ label: 'Any' })
    }
  }), 30_000)
  test('an address with a team that can\'t be seen, which is like one that is gone', async () => {
    const seen: unknown[] = []
    for (const id of [2, 9]) await opened(async (tab) => { seen.push([(await options(tab, 'Team')).map((x) => x.replace(String(id), '#')), await shown(tab), await count(tab)]) }, `?issues.team=${id}`)
    expect(seen[0]).toEqual(seen[1])
    expect(seen[0]).toEqual([['Any', 'Web', 'Shop', 'team #'], [], 'No issues found'])
  }, 60_000)
  test('an order: what isn\'t shown is last, both ways, in the order it was added', () => opened(async (tab) => {
    const rest = ['Slow page', 'Cafe menu', 'Old sign']
    for (const label of (await options(tab, 'Sort by')).filter((x) => /due|points|stage|author/i.test(x))) {
      await choice(tab, 'Sort by').selectOption({ label })
      while (await tab.locator('button.more').count()) await tab.locator('button.more').click()
      const all = await shown(tab)
      expect([label, all.slice(0, 2).sort(), all.slice(2)]).toEqual([label, ['Broken link', 'Login'], rest])
    }
  }), 30_000)
  test('a count, or how many more there are', () => opened(async (tab) => {
    expect([await count(tab), await tab.locator('button.more').allTextContents()]).toEqual(['Showing 3 of 5 issues', ['Show 2 more']])
    await tab.locator('button.more').click()
    expect([await count(tab), (await shown(tab)).length]).toEqual(['5 issues', 5])
  }), 30_000)
  test('anything else: two situations that differ only in what is hidden have the same page, whatever is looked for', async () => {
    const asks = ['', ...['Bo', 'zebra', 'yak', 'Merger', 'Layoffs', 'Salaries', 'a'].map((x) => `search=${x}`), 'stage=open', 'stage=closed', 'stage=doing', 'author=2', 'author=3', 'team=1', 'team=2']
    for (const by of ['due', 'points', 'stage', 'author', 'team', 'title']) asks.push(`sort=${by}&shown=6`, `sort=-${by}&shown=6`, `sort=${by}`)
    const pages = async (other: boolean) => {
      const out: Record<string, string> = {}
      const say = asks.map((x) => x.split('&').filter((y) => y).map((y) => `issues.${y}`).join('&'))
      for (const q of say) await opened(async (tab) => { out[q] = await tab.evaluate(() => document.querySelector('main')!.innerHTML) }, `?${q}`, other)
      return out
    }
    const [one, two] = [await pages(false), await pages(true)]
    for (const q of Object.keys(one)) expect([q, two[q]]).toEqual([q, one[q]!])
    expect(new Set(Object.values(one)).size).toBeGreaterThan(12) // and they do look for something
  }, 180_000)
})

const LOOK = ['build', 'app.given', '--to', 'svelte', '--out', 'out', '--upto', '1', '--look', '--even-if-unsure']
test.skipIf(!open)('given build --look finds nothing wrong with it, and catches a page that tells', async () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), SAID)
  const r = given(LOOK, at)
  expect([r.code, r.err]).toEqual([0, ''])
  for (const [what, file, from, to] of [
    ['looks through all there is', 'Issues.svelte', 'return $issues', 'return $all_issues'],
    ['puts what is hidden first', 'logic/match.ts', 'b === undefined ? 0 : 1) : b === undefined ? -1', 'b === undefined ? 0 : -1) : b === undefined ? 1'],
    ['offers all teams', 'Issues.svelte', '{#each $teams as x', '{#each $all_teams as x'],
  ] as const) {
    const d = copied(at, dir())
    const path = join(d, 'out', file)
    let was = readFileSync(path, 'utf8')
    expect([what, was.includes(from)]).toEqual([what, true])
    if (to.includes('$all_')) { const name = /\$(all_\w+)/.exec(to)![1]!; if (!was.includes(` ${name}`)) was = was.replace(/import \{ (.*?) \} from '\.\/logic\/shown'/, (_, x) => `import { ${x}, ${name} } from './logic/shown'`) }
    writeFileSync(path, was.replace(from, () => to))
    expect([what, given(LOOK, d).err]).toEqual([what, expect.stringContaining('The page does not show or do what the sentences say:')])
  }
}, 600_000)

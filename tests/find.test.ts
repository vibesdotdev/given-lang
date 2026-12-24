// What someone can look for in a list: what the sentences mean, what is refused, and what a person can do with it in a real browser.
// design/find/README.md says what each part of it promises.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { ask, build, copied, given, givenToo, lift, now, own, read, ReadError, says, units, write } from './given'
import { dir, lock } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const ISSUES = `A person has a name.
A tag has a color of red or blue.
An issue has a title, a body, a due date, a points number, an urgent flag and a stage of open, doing or closed.
An issue belongs to a person as author.
Whenever a person is removed, remove issues with author equals that person.
Show issues as a list with title, author, stage, due and points, newest first.
`
const SEARCH = 'Show a search box for issues by title and author.'
const FILTER = 'Show a filter for issues by stage, urgent and author.'
const SORT = 'Show a way to sort issues by title, due, stage, author, points and id.'
const PART = 'Show 5 issues at a time.'
const ALL = [SEARCH, FILTER, SORT, PART]
const LOOK = ['build', 'app.given', '--to', 'svelte', '--out', 'out', '--upto', '1', '--look']
const refused = (more: string) => { try { read(`${ISSUES}${more}`) } catch (e) { const { message, hint } = e as ReadError; return `${message}. ${hint}` } throw new Error(`${more} was read`) }
const loose = (more: string) => { const r = ask<{ statements: { says: string[] }[]; trouble?: { message: string } }>({ ask: 'read', path: '/x/a.given', files: [{ path: '/x/a.given', text: `${ISSUES}${more}` }] }); return r.trouble?.message ?? r.statements.at(-1)!.says.join(' ') }

describe('the sentences', () => {
  test('are said back the same, and published', () => {
    const s = read(`${ISSUES}${ALL.join('\n')}`)
    expect(says(s).slice(-4)).toEqual(ALL)
    expect(s.statements.slice(-4).flatMap((x) => x.meanings) as unknown[]).toEqual([
      { kind: 'search', set: 'issues', fields: ['title', 'author'] },
      { kind: 'filter', set: 'issues', fields: ['stage', 'urgent', 'author'] },
      { kind: 'sort', set: 'issues', fields: ['title', 'due', 'stage', 'author', 'points', 'id'] },
      { kind: 'at a time', set: 'issues', most: 5 },
    ])
    for (const x of ALL) expect(now(s)).toContain(x)
  })
  for (const [is, ...said] of [
    ['Show a search box for issues by title and author.', 'Let people search issues by title and author.', 'People can search issues by title and author.', 'Issues can be searched by their title and author.', 'Search issues by title and author.', 'Make issues searchable by title and author.', 'There should be a search box for issues by title and author.'],
    ['Show a search box for issues by title and body.', 'Add a search box for issues.', 'People can search issues.'],
    ['Show a filter for issues by stage and author.', 'Issues can be filtered by stage and author.', 'Let people filter issues by stage and author.', 'Show issues with a choice of stage and author.', 'Filter issues by stage and author.'],
    ['Show a way to sort issues by title and id.', 'People can sort issues by title or age.', 'Issues can be sorted by title and age.', 'Show a choice of order for issues by title and age.'],
    ['Show 20 issues at a time.', 'Show issues 20 at a time.', 'Show at most 20 issues at a time.', 'Show 20 issues per page.', 'Show issues in parts of 20.'],
    ['Show 1 issue at a time.', 'Show issues 1 at a time.'],
  ] as [string, ...string[]][]) for (const x of said) test(`"${x}" is ${is}`, () => expect(loose(x)).toBe(is))
  test('are refused where they could not work, and say what would', () => {
    for (const [more, why] of [
      ['Show a search box for issues by urgent.', /only on or off.*Show a filter for issues by urgent/],
      ['Show a filter for issues by title.', /title is a text.*Show a search box for issues by title/],
      ['Show a filter for issues by due.', /due is a date.*Show a way to sort issues by due/],
      ['Show a way to sort issues by urgent.', /only on or off.*Show a filter for issues by urgent/],
      ['Show a search box for issues by id.', /only a number that nobody chose/],
      ['Show a search box for issues by title and title.', /title is there twice/],
      ['Show a search box for issues by size.', /no "size"/],
      ['Show 0 issues at a time.', /would show nothing/],
      ['Show a search box for people by name.', /no list of people.*Show people as a list/],
      ['Show a search box for issues by title.\nShow a search box for issues by body.', /statement 7 already has a search box for issues.*Instead of statement 7/],
      ['Show 5 issues at a time.\nShow 6 issues at a time.', /statement 7 already says how many issues/],
      ['An issue belongs to a tag.\nWhenever a tag is removed, remove issues with tag equals that tag.\nShow a search box for issues by tag.', /has no text that says which one it is.*A tag has a name/],
    ] as const) expect(refused(more)).toMatch(why)
  })
  test('change nothing that holds, and a page without them stays as it was', () => {
    expect(read(ISSUES).program.guards).toEqual(read(`${ISSUES}${ALL.join('\n')}`).program.guards)
    expect(units(read(ISSUES), 'svelte').some((u) => /\bfind\b|theFound/.test(u.path + (u.path.endsWith('.svelte') ? u.text.replaceAll('.find(', '') : '')))).toBe(false)
  })
})

// `given now` says it beside its list, wherever it was said, and tests/now.test.ts takes that for the same program.
test('it means the same wherever it is said among the rest of the page, for every target', () => {
  const things = `A user has a name, a city, an age number, an active flag and a stage of new or old.\nGet users with active equals true as active users.\n`
  const page = [
    'Show "Welcome".', 'Show users as a table with name, stage and age.', 'Show a form to add a user with name and stage.', 'Show active users as a list with name, city and age.', 'Show links to the sections.',
    'Each user has an input for name.', 'Each user in active users has a "Rest" button to mark that user as not active.', 'Show a form to change a user with name and age.', 'Show a form to change an active user with city.', 'Put active users in a section called "Here".',
  ]
  const looks = (set: string) => [`Show a search box for ${set} by name.`, `Show a filter for ${set} by stage.`, `Show a way to sort ${set} by age.`, `Show 5 ${set} at a time.`]
  const made = (lines: string[], to: string) => units(read(things + lines.join('\n')), to)
  for (const to of ['svelte', 'typescript']) for (const x of looks('active users')) {
    const last = made([...page, ...looks('users'), x], to)
    for (let i = 0; i < page.length; i++) expect([to, x, page[i], made([...page.slice(0, i), x, ...page.slice(i), ...looks('users')], to)]).toEqual([to, x, page[i], last])
  }
  // Among those of one list, only the comment with the sentences has another order.
  const bare = (lines: string[]) => made(lines, 'svelte').map((f) => ({ ...f, text: f.text.replace(/<!--[^]*?-->/g, '') }))
  expect(bare([...page, ...looks('users').toReversed()])).toEqual(bare([...page, ...looks('users')]))
})

test('Svelte compiles each of them, alone and together, without a warning', () => {
  for (const some of [...ALL, ALL.join('\n')]) for (const u of units(read(`${ISSUES}${some}`), 'svelte').filter((u) => u.path.endsWith('.svelte')))
    for (const generate of ['client', 'server'] as const) expect([some, u.path, compile(u.text, { filename: u.path, generate }).warnings]).toEqual([some, u.path, []])
  for (const some of [...ALL, ALL.join('\n')]) {
    const b = build(read(`${ISSUES}${some}`), 'svelte', dir(), lock(), 1)
    expect([some, b.wrong ?? b.untried]).toEqual([some, undefined])
  }
}, 120_000)

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
/** The page in a browser, at this address, with three people and twelve issues. */
async function opened(more: string, use: (tab: Tab) => Promise<void>, query = '', way = 'a list') {
  const at = dir()
  write(read(`${ISSUES.replace('as a list', `as ${way}`)}${more}`), 'svelte', at)
  const html = await pageOf(at)
  const tab = await open!.newPage({ viewport: { width: 360, height: 640 } })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
    await tab.goto(`http://app.test/${query}`)
    await filled(tab)
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close() }
}
const filled = (tab: Tab) => tab.evaluate(() => {
  const { people, issues } = (window as any).logic
  people.add({ name: 'Ana Núñez' }, { name: 'Bo' }, { name: 'Łukasz' })
  const titles = ['Broken link', 'Slow page', 'Café menu', 'CAFE sign', 'Straße is wrong', 'Login']
  issues.add(...Array.from({ length: 12 }, (_, i) => ({ title: `${titles[i % 6]} ${i + 1}`, body: '', author: (i % 3) + 1, stage: ['open', 'doing', 'closed'][i % 3], due: i % 4 ? `2026-0${(i % 4) + 1}-01` : '', points: i % 5, urgent: i % 2 === 0 })))
})
const shown = (tab: Tab) => tab.evaluate(() => [...document.querySelectorAll('section ul > li')].map((x) => Number(/ (\d+)$/.exec(x.querySelector('span')?.textContent ?? '')?.[1] ?? -1)))
const text = async (tab: Tab, where: string) => (await tab.locator(where).allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim())
const box = (tab: Tab) => tab.getByRole('searchbox', { name: 'Search issues by title and author' })
const choice = (tab: Tab, name: string) => tab.getByRole('search').getByRole('combobox', { name, exact: true })
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
// Asked of the page: what Playwright keeps of the address is a moment late now and then.
const query = (tab: Tab) => tab.evaluate(() => location.search)

describe.skipIf(!open)('in a browser', () => {
  test('search shows exactly what has every word, whatever its capitals and accents', () => opened(SEARCH, async (tab) => {
    expect(await shown(tab)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    for (const [typed, are] of [['cafe', [10, 9, 4, 3]], ['CAFÉ', [10, 9, 4, 3]], ['strasse', [11, 5]], ['lukasz', [12, 9, 6, 3]], ['  menu   ŁUKASZ ', [9, 3]], ['nunez cafe', [10, 4]], ['link 7', [7]], ['', [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]]] as const) {
      await box(tab).fill(typed)
      expect([typed, await shown(tab)]).toEqual([typed, [...are]])
    }
  }), 30_000)
  test('nothing found is said differently from nothing there, and Clear brings all of it back', () => opened(SEARCH, async (tab) => {
    await box(tab).fill('zebra')
    expect(await text(tab, 'ul')).toEqual(['Nothing matches.'])
    expect(await text(tab, '.found')).toEqual(['No issues found'])
    await tab.getByRole('button', { name: 'Clear' }).click()
    expect([(await shown(tab)).length, await box(tab).inputValue(), await tab.getByRole('button', { name: 'Clear' }).count()]).toEqual([12, '', 0])
    expect(await box(tab).evaluate((e) => e === document.activeElement)).toBe(true)
    await tab.evaluate(() => (window as any).logic.issues.remove(() => true))
    expect(await text(tab, 'ul')).toEqual(['Nothing here.'])
  }), 30_000)
  test('what was typed stays when somebody else changes things, and what is shown follows', () => opened(SEARCH, async (tab) => {
    await box(tab).focus()
    await box(tab).pressSequentially('login')
    expect(await shown(tab)).toEqual([12, 6])
    await tab.evaluate(() => { const { issues } = (window as any).logic; issues.add({ title: 'Login again 13', author: 1 }); issues.set((x: any) => x.id === 6, { title: 'Done 6' }) })
    expect([await shown(tab), await box(tab).inputValue()]).toEqual([[13, 12], 'login'])
    expect(await box(tab).evaluate((e) => e === document.activeElement)).toBe(true)
  }), 30_000)
  test('a screen reader hears how many, once the typing stops', () => opened(SEARCH, async (tab) => {
    const heard = () => tab.getByRole('status').textContent()
    await sleep(700)
    expect(await heard()).toBe('12 issues')
    await box(tab).pressSequentially('caf')
    expect(await text(tab, '.found')).toEqual(['4 issues found'])
    expect(await heard()).toBe('12 issues')
    await sleep(700)
    expect(await heard()).toBe('4 issues found')
    await box(tab).fill('link 7')
    await sleep(700)
    expect(await heard()).toBe('1 issue found')
  }), 30_000)
  test('a word is one step in the address, which Back undoes and a reload keeps', () => opened(SEARCH, async (tab) => {
    await box(tab).pressSequentially('café')
    await sleep(400)
    await box(tab).pressSequentially(' ana')
    await sleep(400)
    expect(await query(tab)).toBe('?issues.search=caf%C3%A9+ana')
    await tab.reload()
    await filled(tab)
    expect([await box(tab).inputValue(), await shown(tab)]).toEqual(['café ana', [10, 4]])
    await tab.goBack()
    await filled(tab)
    expect([await query(tab), await box(tab).inputValue()]).toEqual(['', ''])
  }), 30_000)
  test('filters show exactly what was chosen, together with the search', () => opened(`${SEARCH}\n${FILTER}`, async (tab) => {
    await choice(tab, 'Stage').selectOption('doing')
    expect(await shown(tab)).toEqual([11, 8, 5, 2])
    await choice(tab, 'Urgent').selectOption({ label: 'yes' })
    expect(await shown(tab)).toEqual([11, 5])
    await box(tab).fill('11')
    expect(await shown(tab)).toEqual([11])
    await choice(tab, 'Author').selectOption({ label: 'Ana Núñez' })
    expect(await text(tab, 'section ul')).toEqual(['Nothing matches.'])
    expect(await query(tab)).toBe('?issues.search=11&issues.stage=doing&issues.urgent=yes&issues.author=1')
    await tab.goBack()
    expect([await shown(tab), await choice(tab, 'Author').inputValue()]).toEqual([[11], ''])
    await tab.goBack() // the search
    await tab.goBack() // and what is urgent
    expect([await shown(tab), await choice(tab, 'Stage').inputValue()]).toEqual([[11, 8, 5, 2], 'doing'])
  }), 30_000)
  test('every order is the one it says', () => opened(SORT, async (tab) => {
    const due = (id: number) => ((id - 1) % 4 ? (id - 1) % 4 : 9)
    const ids = Array.from({ length: 12 }, (_, i) => i + 1)
    const by = (key: (id: number) => number, down = false) => ids.toSorted((a, b) => (down ? key(b) - key(a) : key(a) - key(b)) || a - b) // and the oldest first among equals, as in every list
    const options = await text(tab, '.find option')
    expect(options).toEqual(['Newest first', 'Title, A to Z', 'Title, Z to A', 'Earliest due first', 'Latest due first', 'Stage, open to closed', 'Stage, closed to open', 'Author, A to Z', 'Author, Z to A', 'Lowest points first', 'Highest points first', 'Oldest first'])
    for (const [label, are] of [
      ['Oldest first', ids], ['Newest first', ids.toReversed()],
      ['Lowest points first', by((id) => (id - 1) % 5)], ['Highest points first', by((id) => (id - 1) % 5, true)],
      ['Earliest due first', by(due)], ['Latest due first', by((id) => (due(id) === 9 ? 9 : -due(id)))], // what has no date is last both ways
      ['Stage, open to closed', by((id) => (id - 1) % 3)], ['Stage, closed to open', by((id) => (id - 1) % 3, true)],
    ] as const) {
      await choice(tab, 'Sort by').selectOption({ label })
      expect([label, await shown(tab)]).toEqual([label, [...are]])
    }
    await choice(tab, 'Sort by').selectOption({ label: 'Title, A to Z' })
    const titles = await text(tab, 'li > span')
    expect(titles).toEqual(titles.toSorted((a, b) => a.localeCompare(b)))
  }), 30_000)
  test('a long list comes in parts, and the keyboard goes on from the first new one', () => opened(`${SEARCH}\n${PART}`, async (tab) => {
    expect([await shown(tab), await text(tab, '.found')]).toEqual([[12, 11, 10, 9, 8], ['Showing 5 of 12 issues']])
    const more = tab.locator('button.more')
    expect(await more.textContent()).toBe('Show 5 more')
    await more.focus()
    await tab.keyboard.press('Enter')
    expect([(await shown(tab)).length, await more.textContent(), await query(tab)]).toEqual([10, 'Show 2 more', '?issues.shown=10'])
    expect(await tab.evaluate(() => document.activeElement?.textContent)).toContain('Broken link 7') // the sixth
    await more.click()
    expect([(await shown(tab)).length, await more.count(), await text(tab, '.found')]).toEqual([12, 0, ['12 issues']])
    await box(tab).fill('e')
    expect((await shown(tab)).length).toBe(5) // something else that is looked for starts at the first of it
  }), 30_000)
  test('an address says all of it, and what makes no sense in one is left out', () => opened(ALL.join('\n'), async (tab) => {
    expect([await shown(tab), await choice(tab, 'Stage').inputValue(), await choice(tab, 'Sort by').inputValue()]).toEqual([[10, 4], 'open', 'title'])
    await tab.goto('http://app.test/?issues.stage=gone&issues.sort=size&issues.shown=-3&issues.urgent=maybe&other=1#top')
    await filled(tab)
    expect([(await shown(tab)).length, await choice(tab, 'Stage').inputValue(), await choice(tab, 'Urgent').inputValue(), await choice(tab, 'Sort by').inputValue()]).toEqual([5, '', '', ''])
    await choice(tab, 'Stage').selectOption('open')
    expect(await tab.evaluate(() => location.href)).toContain('other=1')
    expect(await tab.evaluate(() => location.href)).toContain('issues.stage=open')
    expect(await tab.evaluate(() => location.href)).toEndWith('#top')
    await tab.goto('http://app.test/?issues.author=77') // somebody who isn't there
    await filled(tab)
    expect([await text(tab, 'section ul'), await choice(tab, 'Author').inputValue()]).toEqual([['Nothing matches.'], '77'])
  }, '?issues.search=cafe&issues.stage=open&issues.sort=title'), 30_000)
  test('everything can be reached by keyboard, has a name, and fits on a phone', () => opened(ALL.join('\n'), async (tab) => {
    const names: string[] = []
    for (let i = 0; i < 6; i++) { await tab.keyboard.press('Tab'); names.push(await tab.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.textContent?.trim().split('\n')[0]!.replace(/Any.*|Newest.*/, '').trim() ?? document.activeElement!.textContent!.trim())) }
    expect(names).toEqual(['Search issues by title and author', 'Stage', 'Urgent', 'Author', 'Sort by', 'Show 5 more'])
    await box(tab).fill('x'.repeat(200))
    expect(await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  }), 30_000)
})

const PAGES = `A comment has a text.
A comment belongs to an issue.
Whenever an issue is removed, remove that issue's comments.
Show comments as a list with text.
Each issue has a page at "/issues/" followed by its id.
Put its comments on the page of each issue.
Show a page called "Everyone" at "/people".
Show people as a list with name.
Put people on the page "Everyone".
Show links to the pages.
Show a search box for comments by text.
Show 2 comments at a time.
`
describe.skipIf(!open)('with several pages', () => {
  test('what is looked for and how much is shown are still there after the page of one, and Back', () => opened(`${ALL.join('\n')}\n${PAGES}`, async (tab) => {
    await box(tab).fill('a')
    await choice(tab, 'Sort by').selectOption({ label: 'Title, A to Z' })
    await tab.getByRole('button', { name: /^Show \d more$/ }).click()
    const [before, asked] = [await shown(tab), await query(tab)]
    expect([before.length, asked]).toEqual([10, '?issues.search=a&issues.sort=title&issues.shown=10'])
    await tab.locator('section li a').nth(7).click()
    expect([await tab.evaluate(() => location.pathname), await query(tab), await tab.locator('h1').count()]).toEqual([`/issues/${before[7]}`, '', 1])
    await tab.goBack()
    expect([await shown(tab), await query(tab), await box(tab).inputValue(), await choice(tab, 'Sort by').inputValue()]).toEqual([before, asked, 'a', 'title'])
    expect(await tab.evaluate(() => document.activeElement?.getAttribute('href'))).toBe(`/issues/${before[7]}`) // where the keyboard was
    await tab.goForward()
    await tab.goBack()
    expect(await shown(tab)).toEqual(before)
  }), 30_000)
  test('a letter that was only just typed is kept too', () => opened(`${ALL.join('\n')}\n${PAGES}`, async (tab) => {
    await box(tab).pressSequentially('login 6')
    await tab.locator('section li a').nth(0).click()
    expect(await tab.evaluate(() => location.pathname)).toBe('/issues/6')
    await tab.goBack()
    expect([await shown(tab), await box(tab).inputValue()]).toEqual([[6], 'login 6'])
  }), 30_000)
  test('the link to the page someone is on shows all of it again', () => opened(`${ALL.join('\n')}\n${PAGES}`, async (tab) => {
    await box(tab).fill('slow')
    await tab.keyboard.press('Tab')
    expect(await query(tab)).toBe('?issues.search=slow')
    await tab.locator('nav a').nth(0).click()
    expect([await query(tab), await box(tab).inputValue(), (await shown(tab)).length]).toEqual(['', '', 5])
    await tab.goBack()
    expect([await box(tab).inputValue(), (await shown(tab)).length]).toEqual(['slow', 2])
  }), 30_000)
  test('a list on the page of one looks only through what belongs to that', () => opened(`${ALL.join('\n')}\n${PAGES}`, async (tab) => {
    await tab.goto('http://app.test/issues/1')
    await filled(tab)
    await tab.evaluate(() => { (window as any).logic.comments.add(...Array.from({ length: 8 }, (_, i) => ({ text: `Note ${i + 1}`, issue: (i % 2) + 1 }))) })
    expect([await shown(tab), await text(tab, '.found')]).toEqual([[1, 3], ['Showing 2 of 4 comments']])
    const search = tab.getByRole('searchbox', { name: 'Search comments by text' })
    await search.fill('note 5')
    expect([await shown(tab), await text(tab, '.found')]).toEqual([[5], ['1 comment found']])
    await search.fill('note 6') // of issue 2
    expect(await text(tab, 'section li')).toEqual(['Nothing matches.'])
  }), 30_000)
})

for (const [way, line, name] of [['cards', 'ul.cards > li:not(.nothing)', 'strong'], ['a table', 'tbody tr:has(th)', 'th']] as const) describe.skipIf(!open)(`shown as ${way}`, () => {
  const lines = (tab: Tab) => tab.evaluate(([line, name]) => [...document.querySelectorAll(line!)].map((x) => Number(/ (\d+)$/.exec(x.querySelector(name!)?.textContent?.trim() ?? '')?.[1])), [line, name])
  test('search, filters, order and parts do the same', () => opened(ALL.join('\n'), async (tab) => {
    expect([await lines(tab), await text(tab, '.found')]).toEqual([[12, 11, 10, 9, 8], ['Showing 5 of 12 issues']])
    await tab.getByRole('button', { name: 'Show 5 more' }).click()
    expect(await lines(tab)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
    expect(await tab.evaluate(([line]) => [...document.querySelectorAll(line!)].indexOf(document.activeElement!), [line])).toBe(5) // the first new one
    await box(tab).fill('cafe')
    expect([await lines(tab), await text(tab, '.found')]).toEqual([[10, 9, 4, 3], ['4 issues found']])
    await choice(tab, 'Sort by').selectOption({ label: 'Title, A to Z' })
    const sorted = await lines(tab)
    expect([sorted.length, new Set(sorted).size, sorted.toSorted((a, b) => a - b)]).toEqual([4, 4, [3, 4, 9, 10]])
    await choice(tab, 'Stage').selectOption({ label: 'closed' })
    expect((await lines(tab)).toSorted((a, b) => a - b)).toEqual([3, 9])
    await box(tab).fill('nothing like this')
    expect([await lines(tab), await text(tab, '.nothing')]).toEqual([[], ['Nothing matches.']])
    await tab.getByRole('button', { name: 'Clear' }).click()
    expect((await lines(tab)).length).toBe(5)
    expect(await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0) // on a phone
  }, '', way), 30_000)
  test('what is looked for is still there after the page of one, and Back', () => opened(`${ALL.join('\n')}\n${PAGES}`, async (tab) => {
    await box(tab).fill('cafe')
    await tab.locator(`${line} a`).nth(1).click()
    expect(await tab.evaluate(() => location.pathname)).toBe('/issues/9')
    await tab.goBack()
    expect([await lines(tab), await box(tab).inputValue()]).toEqual([[10, 9, 4, 3], 'cafe'])
  }, '', way), 30_000)
  test('given build --look passes it, and given lift reads it back', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    const said = `${ISSUES.replace('as a list', `as ${way}`)}${ALL.join('\n').replace('5 issues', '3 issues')}`
    writeFileSync(join(at, 'app.given'), said)
    expect(given(LOOK, at)).toMatchObject({ code: 0, err: '' })
    const back = lift(own(said, 'svelte'))
    expect(back.sentences.filter((x) => said.includes(x)).slice(-4)).toEqual(said.split('\n').slice(-4))
    expect(back.unknown.filter((x) => x.includes('Issues.svelte'))).toEqual([])
  }, 120_000)
})
test('a pattern of your own that shows nothing to look for is refused, and not left at that', () => {
  const files = [{ path: '/x/a.given', text: `${ISSUES.replace('as a list', 'as cards')}${SEARCH}` }]
  const cards = [{ path: 'component.list.cards.svelte', text: '<ul></ul>' }]
  expect(() => ask({ ask: 'write', path: '/x/a.given', files, to: 'svelte', own: cards })).toThrow(/Statement 7 says what can be looked for in issues, and your own pattern component\.list\.cards\.svelte/)
})

describe('given lift', () => {
  const code = (more: string) => own(`${ISSUES}${more}`, 'svelte')
  for (const some of [...ALL, ALL.join('\n')]) test(`reads them back from the page: ${some.split('\n').length > 1 ? 'all of them' : some}`, () => {
    const back = lift(code(some))
    expect(back.sentences.filter((x) => some.includes(x))).toEqual(some.split('\n'))
    expect(back.sentences).toContain('Show issues as a list with title, author, stage, due and points, newest first.')
    expect(back.unknown.filter((x) => x.includes('Issues.svelte'))).toEqual([])
  })
  test('tells what somebody added to it, as no sentence says that', () => {
    const changed = code(ALL.join('\n')).map((x) => ({ ...x, text: x.text.replace('      .toSorted(', '      .filter((x) => x.points > 3)\n      .toSorted(') }))
    const back = lift(changed)
    expect(back.unknown.some((x) => x.includes('const theFound'))).toBe(true)
    expect(back.sentences.some((x) => x.startsWith('Show a search box'))).toBe(false)
  })
})

describe.skipIf(!open)('given build --look', () => {
  // What is broken in each: a file of the page, what is in it, and what is there instead.
  const mistakes: [string, string, string, string][] = [
    ['takes any word for enough', 'logic/match.ts', 'words.every', 'words.some'],
    ['looks at capitals', 'logic/match.ts', '? text.toUpperCase()', '? text'],
    ['looks at accents', 'logic/match.ts', ".replace(/[\\u0300-\\u036f]/g, '')", ''],
    ['finds only whole texts', 'logic/match.ts', 'x.includes(w)', 'x === w'],
    ['filters the wrong way around', 'logic/match.ts', '&& chosen ===', '&& chosen !=='],
    ['has an order that is another', 'Issues.svelte', "sort === \"-points\" ? b.points - a.points", "sort === \"-points\" ? a.points - b.points"],
    ['puts what has no date first', 'logic/match.ts', '!a ? 1 : !b ? -1', '!a ? -1 : !b ? 1'],
    ['shows one too many', 'Issues.svelte', '.slice(0, $theSearch.shown)', '.slice(0, $theSearch.shown + 1)'],
    ['shows one more each time', 'find.ts', 'now.shown + step', 'now.shown + 1'],
    ['says that there is nothing when nothing matches', 'Issues.svelte', "{narrows($theSearch) ? 'Nothing matches.' : 'Nothing here.'}", 'Nothing here.'],
    ['does nothing on Back', 'find.ts', "addEventListener('popstate', back)", 'void back'],
    ['leaves it out of the address', 'find.ts', "put('search', now.search.trim() && now.search)", ''],
    ['tells a screen reader nothing', 'find.ts', 'place.textContent = text }, 500)', "place.textContent = '' }, 500)"],
    ['counts wrong', 'find.ts', 'if (found > asked.shown)', 'if (false)'],
    ['clears only some of it', 'find.ts', "asks({ search: '', by", "asks({ search: 'x', by"],
    ['calls the box something else', 'Issues.svelte', '<label>Search issues by title and author', '<label>Search'],
  ]
  // Opened again, such a page reads its things from the store, where what `--look` puts on the page never was.
  test('passes a page that keeps its things in a store and shows a number, and catches one where the number is missing', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), `${ISSUES}Given people from @db.people.\nGiven tags from @db.tags.\nGiven issues from @db.issues.
Get issues with stage equals open as open issues.\nGet the number of open issues as still open.\nShow still open.\n${SEARCH}\nShow a filter for issues by stage.\n`)
    expect(given(LOOK, at)).toMatchObject({ code: 0, err: '' })
    // Never there, and only gone when the page is opened again while something is looked for.
    for (const [instead, when] of [["{''}", /no issues; no people.*it should say "Still open: 0"/], ["{location.search.includes('issues.search=') ? '' : $stillOpen}", /looked for.*it should say "Still open: \d+"/]] as const) {
      const d = copied(at, dir())
      const path = join(d, 'out/App.svelte')
      const was = readFileSync(path, 'utf8')
      expect(was).toContain('<output>{$stillOpen}</output>')
      writeFileSync(path, was.replace('{$stillOpen}', instead))
      expect([instead, given(LOOK, d).err]).toEqual([instead, expect.stringMatching(when)])
    }
  }, 300_000)
  test('passes a page that is right, and catches every one that is wrong', async () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), `${ISSUES}${ALL.join('\n').replace('5 issues', '3 issues')}`)
    expect(given(LOOK, at)).toMatchObject({ code: 0, err: '' })
    const missed: string[] = []
    const left = [...mistakes]
    const next = async () => {
      for (let m = left.shift(); m; m = left.shift()) {
        const [what, file, from, to] = m
        const d = copied(at, dir())
        const path = join(d, 'out', file)
        const was = readFileSync(path, 'utf8')
        if (!was.includes(from)) { missed.push(`${what}: nothing in ${file} to change`); continue }
        writeFileSync(path, was.replace(from, () => to))
        const r = await givenToo(LOOK, d)
        if (!r.err.startsWith('The page does not show or do what the sentences say:\n')) missed.push(`${what}: ${r.out.slice(-200)}${r.err}`)
      }
    }
    await Promise.all([next(), next(), next()])
    expect(missed).toEqual([])
  }, 900_000)
})

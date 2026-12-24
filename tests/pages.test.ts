// Several pages, each with an address: what the sentences mean, how people say them, what can't be so, and what is only worth a warning.
// design/pages/README.md says what each promises.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ask, given, now, read, ReadError, says, units } from './given'
import { dir } from './helpers'

const BASE = `A person has a name.
An issue has a title, a slug and a due date and belongs to a person.
A comment has a text and belongs to an issue.
Whenever an issue is removed, remove that issue's comments.
Whenever a person is removed, remove that person's issues.
Show people as a list with name.
Show issues as a list with title and person.
Show comments as a list with text.
Show a form to add an issue with title and person.
Show a form to add a comment with text.
Each issue has a "Remove" button to remove that issue.
`
const PAGES = `The page is called "Tracker".
Show a page called "People" at "/people".
Each issue has a page at "/issues/" followed by its id.
Show links to the pages.
Put people on the page "People".
Show the title, due and person of each issue on its page.
Put its comments and the form to add a comment on the page of each issue.
Put the form to add an issue behind a "New issue" button.
Ask before removing an issue.`
const refused = (text: string) => { try { read(`${BASE}${text}`) } catch (e) { const { n, message, hint } = e as ReadError; return `${n}: ${message}. ${hint}` } throw new Error(`${text} was read`) }
const folder = (at: string) => readdirSync(at, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const path = `${f.parentPath}/${f.name}`.replaceAll('\\', '/'); return { path: path.slice(path.indexOf(at) + at.length + 1), text: readFileSync(path, 'utf8') } })
/** What some words are read as after these sentences, said back. */
const loose = (more: string, base = `${BASE}${PAGES}`) => {
  const n = base.trim().split('\n').length
  const r = ask<{ statements: { n: number; says: string[] }[]; trouble?: { message: string; hint: string } }>({ ask: 'read', path: '/x/a.given', files: [{ path: '/x/a.given', text: `${base}\n${more}` }] })
  return r.trouble ? `${r.trouble.message}. ${r.trouble.hint}` : r.statements.filter((s) => s.n > n).flatMap((s) => s.says).join(' ')
}
/** What `given check` says to be careful about. */
const careful = (text: string) => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), `${BASE}${text}`)
  return given(['check', 'app.given', '--upto', '1'], at, { NO_COLOR: '1' }).out.split('\n').filter((l) => l.startsWith('careful')).map((l) => l.replace(/^careful\s+/, ''))
}

describe('the sentences', () => {
  test('are said back the same, now and in one document', () => {
    const s = read(`${BASE}${PAGES}`)
    const again = says(s).join('\n')
    expect(again).toContain(PAGES.split('\n').slice(1, 3).join('\n'))
    for (const l of PAGES.split('\n')) expect(says(s)).toContain(l)
    expect(says(read(again)).join('\n')).toBe(again)
    expect(says(read(now(s))).sort()).toEqual(says(s).sort())
  })
  test('are in the published form, which is version 4 only for those', () => {
    expect(read(BASE).program.given).toBe(3)
    expect(read(`${BASE}Show a form to change an issue with title.`).program.given).toBe(3)
    const { given: version, page } = read(`${BASE}${PAGES}`).program
    expect(version).toBe(4)
    expect(page.filter((p: { kind: string }) => /page|facts|ask/.test(p.kind))).toEqual([
      { kind: 'page', name: 'People', at: '/people' }, { kind: 'page of', thing: 'issue', at: '/issues', by: 'id' }, { kind: 'pages' },
      { kind: 'facts', thing: 'issue', fields: ['title', 'due', 'person'] }, { kind: 'ask', before: 'remove', thing: 'issue' }])
    expect(page.filter((p: { kind: string }) => p.kind === 'put')).toEqual([
      { kind: 'put', what: [{ list: 'people' }], page: 'People' },
      { kind: 'put', what: [{ list: 'comments', by: 'issue' }, { form: 'comment', by: 'issue' }], of: 'issue' },
      { kind: 'put', what: [{ form: 'issue' }], behind: 'New issue' }])
  })
  test('take an address with or without "/" at its end as the same', () => {
    expect(read('Show a page called "People" at "/people/".').program.page).toEqual([{ kind: 'page', name: 'People', at: '/people' }])
    expect(says(read('Show a page called "Home" at "/".'))).toEqual(['Show a page called "Home" at "/".'])
    expect(says(read('A person has a name.\nEach person has a page at "/" followed by its id.')).at(-1)).toBe('Each person has a page at "/" followed by its id.')
  })
  test('a form to change something can be on the page of each, with no list anywhere', () => {
    expect(read('A person has a name.\nEach person has a page at "/people/" followed by its id.\nShow a form to change a person with name.').statements.length).toBe(3)
  })
  test('a thing can still be a page, or have one', () => {
    expect(read('A page has a title.\nA book has a page number.\nShow pages as a list with title.').program.things.map((t) => t.name)).toEqual(['page', 'book'])
  })
})

describe('is also read from', () => {
  for (const [said, is] of [
    ['There should be a page called "Late" at "/late".', 'Show a page called "Late" at "/late".'],
    ['There should be a "Late" page at "/late".', 'Show a page called "Late" at "/late".'],
    ['Show a navigation bar with links to the pages.', 'Show links to the pages.'],
    ['There should be links to all pages.', 'Show links to the pages.'],
    ['Issues should be on the "People" page.', 'Put issues on the page "People".'],
    ['Put issues on the "People" page.', 'Put issues on the page "People".'],
    ['Every person should have their own page at "/people/{id}".', 'Each person has a page at "/people/" followed by its id.'],
    ['Each person should have a page at "/people/" followed by their number.', 'Each person has a page at "/people/" followed by its id.'],
    ['Ask for confirmation before deleting an issue.', 'Ask before removing an issue.'],
    ['Deleting an issue should ask for confirmation first.', 'Ask before removing an issue.'],
    ['Each issue\'s page should show its slug.', 'Show the slug of each issue on its page.'],
    ['A "Say something" button should open the form to add a comment.', 'Put the form to add a comment behind a "Say something" button.'],
  ] as const) test(`"${said}"`, () => expect(loose(said)).toBe(is))
  test('both what it has and what belongs to it, for the page of each', () => {
    expect(loose('The page of each issue should show its title, its due date and its comments.', `${BASE}Each issue has a page at "/issues/" followed by its id.`)).toBe('Show the title and due of each issue on its page. Put its comments on the page of each issue.')
  })
})

describe('is refused', () => {
  const ISSUE = 'Each issue has a page at "/issues/" followed by its id.'
  const cases: [string, RegExp][] = [
    ['Show a page called "A" at "/a".\nShow a page called "B" at "/a/".', /^13: "\/a" is the address of the page "A" already/],
    ['Show a page called "A" at "/a".\nShow a page called "A" at "/b".', /^13: statement 12 already says that there is a page called "A"/],
    [`${ISSUE}\nEach person has a page at "/issues/" followed by its id.`, /^13: "\/issues" is the address of the page of each issue already/],
    [`${ISSUE}\nEach issue has a page at "/i/" followed by its id.`, /^13: statement 12 already says where the page of each issue is/],
    [`${ISSUE}\nShow a page called "Seventh" at "/issues/7".`, /^13: "\/issues\/7" could also be the page of one issue/],
    ['Show a page called "A" at "a".', /not an address of a page/],
    ['Show a page called "A" at "https://example.com/a".', /says where the app is as well/],
    ['Show a page called "A" at "/a?b=1".', /something in it that an address can't have/],
    ['Show a page called "A" at "/a/../b".', /would lead somewhere else/],
    ['Each issue has a page at "/issues".', /needs an address of its own.*"\/issues\/" followed by its id/],
    ['Each issue has a page at "/issues" followed by its id.', /"\/issues" followed by 7 is "\/issues7".*Did you mean "\/issues\/"/],
    ['Each issue has a page at "/issues/" followed by its slug.', /two issues can have the same slug.*Refuse anything that leaves more than 1 issue per slug/],
    ['Each issue has a page at "/issues/" followed by its due.', /due is a date, which can't be an address/],
    ['Put issues on the page "Nowhere".', /there is no page called "Nowhere".*at "\/nowhere"/],
    ['Put its comments on the page of each issue.', /an issue has no page of its own.*at "\/issues\/" followed by its id/],
    [`${ISSUE}\nPut comments on the page of each issue.`, /could be all comments, or only those of that issue.*its comments/],
    [`${ISSUE}\nPut its people on the page of each issue.`, /a person doesn't belong to an issue/],
    ['Show a page called "A" at "/a".\nPut its comments on the page "A".', /I don't know whose this is/],
    ['Show a page called "A" at "/a".\nPut issues on the page "A".\nPut issues on the page "A".', /^14: statement 13 already says where issues go/],
    ['Show a page called "A" at "/a".\nPut issues on the page "A".\nPut issues in a section called "B".', /already says where issues go/],
    ['Show a page called "A" at "/a".\nPut issues on the page "A".\nPut issues and people beside each other.', /not on the same page/],
    ['Show a page called "A" at "/a".\nPut issues on the page "A".\nPut issues below people.', /not on the same page/],
    ['Show the title of each issue on its page.', /an issue has no page of its own/],
    ['Show links to the pages.', /there are no pages to link to/],
    ['Ask before removing a comment.', /nothing on the page removes a comment/],
    ['Put issues behind an "Issues" button.', /only a form can be behind a button/],
    ['There is one counter.\nEach counter has a page at "/c/" followed by its id.', /always exactly one counter/],
    ['Show a page called "A" at "/a".\nPut issues on the page "A".\nForget statement 12.', /there is no page called "A"/],
  ]
  for (const [text, why] of cases) test(text.split('\n').at(-1)!, () => expect(refused(text)).toMatch(why))
  test('but not where a sentence keeps them apart', () => {
    const slug = 'Refuse anything that leaves more than 1 issue per slug.\nEach issue has a page at "/issues/" followed by its slug.'
    expect(read(`${BASE}${slug}`).program.given).toBe(4)
    expect(refused(`${slug}\nShow a page called "New" at "/issues/new".`)).toMatch(/"\/issues\/new" could also be the page of one issue/)
    expect(refused(`${slug}\nForget statement 12.`)).toMatch(/can have the same slug/)
    // An id is a number, so this can't be one of them.
    expect(read(`${BASE}Each issue has a page at "/issues/" followed by its id.\nShow a page called "New" at "/issues/new".`).program.given).toBe(4)
  })
})

describe('without a browser it is known', () => {
  test('that every page can be reached, and every link goes somewhere', () => {
    expect(careful(PAGES)).toEqual([])
    expect(careful('')).toEqual([])
  })
  test('that no link leads to a page', () => {
    expect(careful('The page is called "T".\nShow a page called "A" at "/a".\nPut comments on the page "A".')).toEqual([expect.stringMatching(/^No link leads to the page "A"/)])
    expect(careful('The page is called "T".\nShow a page called "A" at "/a".\nPut comments on the page "A".\nShow a "More" link to "/a/".')).toEqual([])
    // The list of issues is only on a page that nothing leads to, so their pages can't be reached either.
    expect(careful('The page is called "T".\nShow a page called "A" at "/a".\nPut issues on the page "A".\nEach issue has a page at "/issues/" followed by its id.').length).toBe(2)
  })
  test('that a page can be reached through what something belongs to', () => {
    expect(careful('The page is called "T".\nShow a page called "A" at "/a".\nPut people on the page "A".\nEach person has a page at "/people/" followed by its id.\nShow a "More" link to "/a".')).toEqual([])
    expect(careful('The page is called "T".\nShow a page called "A" at "/a".\nPut people on the page "A".\nEach person has a page at "/people/" followed by its id.')).toEqual([expect.stringMatching(/the page "A"/)]) // issues show their person
  })
  test('that a link goes to no page of the app, that a page is empty, and that the first has no name', () => {
    expect(careful('Show a page called "A" at "/a".\nShow links to the pages.\nShow a "Help" link to "/help".')).toEqual([
      expect.stringMatching(/^Nothing is on the page "A" yet/), expect.stringMatching(/^The "Help" link goes to "\/help", which is no page of this app/), expect.stringMatching(/^The first page has no name/)])
    expect(careful('Show a "Help" link to "/help".')).toEqual([]) // with one page, as it was
  })
  test('that everything was put on the pages of each, so the first has nothing', () => {
    const tasks = 'A task has a title and belongs to a task as parent.\nShow tasks as a list with title.\nThe page is called "T".\nEach task has a page at "/tasks/" followed by its id.\nPut its tasks on the page of each task.'
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), tasks)
    expect(given(['check', 'app.given', '--upto', '1'], at, { NO_COLOR: '1' }).out).toMatch(/careful No link leads to the page of each task[^]*careful Nothing is on the first page, as everything was put on others/)
  })
  test('that two programs differ in where a page is, or in whether it asks', () => {
    const a = `${BASE}Show a page called "A" at "/a".\nAsk before removing an issue.`
    const apart = (b: string) => ask<{ apart: { steps: string[]; ends: string[] }[] }>({ ask: 'compare', path: '/x/a.given', other: '/x/b.given', upto: 1, files: [{ path: '/x/a.given', text: a }, { path: '/x/b.given', text: b }] }).apart.map((x) => [...x.steps, ...x.ends].join(' '))
    expect(apart(a)).toEqual([])
    expect(apart(`${BASE}Show a page called "A" at "/a".`).join()).toContain('without asking')
    expect(apart(a.replace('called "A"', 'called "B"')).join()).toContain('go to the page "A"')
    expect(apart(a.replace('"/a"', '"/b"')).join()).toContain('at "/a"')
    expect(apart(`${a}\nPut people on the page "A".`).join()).toContain('people is on the page "A"')
  })
})

test('a target that can\'t write them says which sentences those are, and writes nothing', () => {
  expect(() => units(read(`${BASE}${PAGES}`), 'svelte')).toThrow(/Pages by the target svelte can't have these yet[^]*Statement 13: [^]*Statement 14: [^]*Statement 19: something that opens[^]*Statement 20: asking/)
  // The same for one that isn't part of Given, and is only a folder.
  const react = (text: string) => ask({ ask: 'made', files: [{ path: '/x/a.given', text }], path: '/x/a.given', name: 'react', folder: folder('design/targets/looks/react'), on: ['typescript'] })
  expect(() => react(`${BASE}${PAGES}`)).toThrow(/Pages by the target react can't have these yet[^]*Statement 13: /)
  expect(() => react(`${BASE}Show a form to change an issue with title.`)).toThrow(/control\.edit, and there is no such pattern/)
  expect(units(read(`${BASE}${PAGES}`), 'typescript').length).toBeGreaterThan(5)
})

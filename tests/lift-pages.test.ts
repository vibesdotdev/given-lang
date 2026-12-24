// An app with several pages, made and brought back: which page is where and what is on it, a form to change something, a form behind a button and what
// is asked before something is removed. The sentences that come back have to make the same app, file by file.
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { lift, own, type Code } from './given'

const THINGS = 'A person has a name.\nAn issue has a title, a code, a size number, a done flag and belongs to a person.\nWhenever a person is removed from people, remove issues with person equals that person.\nRefuse anything that leaves more than 1 issue per code.\n'
const APPS: Record<string, string> = {
  'the sample': readFileSync(join(import.meta.dir, '../design/pages/issues/issues.given'), 'utf8'),
  'one page, with a form behind a button and a question': `${THINGS}Show issues as a list with title, code and size.\nShow a form to add an issue with title, code, size and person.\nPut the form to add an issue behind a "New issue" button.\nShow people as a list with name.\nEach person has a "Remove" button to remove that person.\nAsk before removing a person.\nShow a form to change an issue with title and size.\n`,
  'an address made from a text, and forms for only some': `${THINGS}Get issues with done equals false as open issues.\nEach issue has a page at "/issues/" followed by its code.\nEach person has a page at "/people/" followed by its id.\nShow issues as a list with title, size and person.\nShow the size and person of each issue on its page.\nEach issue has an input for size.\nShow a form to change an open issue with title and size.\nPut its issues on the page of each person.\n`,
  'a first page with a name, and sections on two': `${THINGS}The page is called "Tracker".\nShow a page called "Issues" at "/".\nShow a page called "People" at "/people".\nShow issues as a list with title and code.\nShow a form to add an issue with title, code and person.\nShow people as a list with name.\nShow a form to add a person with name.\nPut issues in a section called "All of them".\nPut the form to add an issue in a section called "One more".\nPut people and the form to add a person on the page "People".\nShow a header that stays at the top.\nShow links to the pages.\nPut the links to the pages in the header.\n`,
  'what can be looked for, on a page': `${THINGS}The page is called "Tracker".\nShow a page called "All issues" at "/all".\nEach person has a page at "/people/" followed by its id.\nShow issues as a table with title and size.\nShow people as a list with name.\nShow a search box for issues by title.\nShow a filter for issues by done.\nShow 5 issues at a time.\nPut issues on the page "All issues".\nShow links to the pages.\nEach issue has a "Remove" button to remove that issue.\nAsk before removing an issue.\n`,
  'what can be looked for, on the page of each': `${THINGS}The page is called "Tracker".\nEach person has a page at "/people/" followed by its id.\nShow issues as a table with title and size.\nShow people as a list with name.\nShow a search box for issues by title.\nShow a filter for issues by done.\nShow 5 issues at a time.\nPut its issues on the page of each person.\nEach issue has a "Remove" button to remove that issue.\nAsk before removing an issue.\n`,
}
const made = (text: string): Code[] => own(text, 'svelte')
/** Without what is only said: the sentences above each file, and in which order the rules are. */
const bare = (files: Code[]) => Object.fromEntries(files.filter((f) => !f.path.startsWith('logic/') && /\.(svelte|ts)$/.test(f.path)).map((f) => [f.path, f.text.replace(/<!--[^]*?-->\n*/, '').split('\n').filter((x) => !/^\s*import /.test(x)).join('\n')]))
for (const [name, text] of Object.entries(APPS)) test(`${name} comes back`, () => {
  const files = made(text)
  const l = lift(files)
  expect(l.unknown.filter((x) => !/refused|What is said/.test(x))).toEqual([])
  expect(bare(made(l.sentences.join('\n')))).toEqual(bare(files))
})
test('what someone changed by hand is told, and not guessed', () => {
  const change = (path: string, from: string, to: string) => lift(made(APPS['the sample']!).map((f) => (f.path === path ? { ...f, text: f.text.replace(from, () => { return to }) } : f)))
  expect(change('App.svelte', '$here.page === pagePeople}', '$here.path === "/people"}').sentences.join('\n')).not.toContain('page called "People"')
  expect(change('PageIssue.svelte', '{#if issue}\n<h1', '{#if issue?.due}\n<h1').unknown.join('\n')).toContain('{#if issue?.due}')
  expect(change('ChangeIssue.svelte', '  function save', '  function other() { $issues.pop() }\n  function save').unknown.join('\n')).toContain('$issues.pop()')
  expect(change('ask.ts', 'one: "issue"', 'one: "person"').unknown.join('\n')).toContain('Ask before removing a person.  (nothing on the page removes a person)')
})

// Looking at an app with several pages: each is opened by its address and by its links, Back and loading it again lead to the same, a form behind a button
// is opened, and a question is answered both ways. Then it is broken, and every time that has to be noticed, in words that say what is wrong.
import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { copied, givenToo } from './given'
import { dir } from './helpers'
import { browser } from './tab'

const SAID = readFileSync(join(import.meta.dir, '../design/pages/issues/issues.given'), 'utf8')
const LOOK = ['build', 'app.given', '--to', 'svelte', '--out', 'out', '--look', '--even-if-unsure']
const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)

const made = async (text: string) => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  return { at, ...(await givenToo(LOOK, at)) }
}
const RIGHT = { code: 0, err: '', out: expect.stringMatching(/shows what the sentences say in a browser, after all \d+ changes tried/) }
const THINGS = 'A person has a name.\nAn issue has a title, a code, a size number, a done flag and belongs to a person.\nWhenever a person is removed from people, remove issues with person equals that person.\nRefuse anything that leaves more than 1 issue per code.\n'
const OTHERS: Record<string, string> = {
  'looking for something, on a page and on the page of each': `${THINGS}The page is called "Tracker".\nShow a page called "All issues" at "/all".\nEach person has a page at "/people/" followed by its id.\nShow issues as a table with size and title.\nShow people as a list with name.\nLet people search issues by title.\nLet people filter issues by done.\nShow 5 issues at a time.\nPut issues on the page "All issues".\nShow links to the pages.\nEach issue has a "Remove" button to remove that issue.\nAsk before removing an issue.\n`,
  'one page, with a form behind a button and a question': `${THINGS}Show issues as a list with title, code and size.\nShow a form to add an issue with title, code, size and person.\nPut the form to add an issue behind a "New issue" button.\nShow people as a list with name.\nEach person has a "Remove" button to remove that person.\nEach issue has a "Remove" button to remove that issue.\nAsk before removing an issue.\nAsk before removing a person.\n`,
  'pages without a title or a header, and an address made from a text': `${THINGS}Each issue has a page at "/issues/" followed by its code.\nEach person has a page at "/people/" followed by its id.\nShow issues as a list with size and person.\nShow the size and person of each issue on its page.\nEach issue has an input for size.\nEach issue has a checkbox for done.\nShow a form to change an issue with title and size.\nPut its issues on the page of each person.\n`,
  'a first page with a name, and sections on two': `${THINGS}The page is called "Tracker".\nShow a page called "Issues" at "/".\nShow a page called "People" at "/people".\nShow issues as a list with title and code.\nShow a form to add an issue with title, code and person.\nShow people as a list with name.\nShow a form to add a person with name.\nPut issues in a section called "All of them".\nPut the form to add an issue in a section called "One more".\nPut people and the form to add a person on the page "People".\nShow a header that stays at the top.\nShow links to the pages.\nShow links to the sections.\nPut the links to the pages in the header.\n`,
}
for (const [what, text] of Object.entries(OTHERS)) test.skipIf(!open)(`${what}: does what it says`, async () => expect(await made(text)).toMatchObject(RIGHT), 600_000)

/** Where what is typed can be refused: in a form of a page, in one behind a button, and in one on the page of each. */
const REFUSED = `${THINGS}Refuse anything that leaves more than 1 person per name.\nThe page is called "Tracker".\nShow a page called "People" at "/people".\nEach issue has a page at "/issues/" followed by its code.\nShow issues as a list with title and code.\nShow a form to add an issue with title, code and person.\nPut the form to add an issue behind a "New issue" button.\nShow a form to change an issue with title and code.\nShow people as a list with name.\nShow a form to add a person with name.\nPut people and the form to add a person on the page "People".\nShow a header at the top.\nShow links to the pages.\nPut the links to the pages in the header.\n`
const [APP, EACH, FORM, LIST, ASK, PAGES] = ['App.svelte', 'PageIssue.svelte', 'AddIssue.svelte', 'OpenIssues.svelte', 'Ask.svelte', 'pages.ts']
const MISTAKES: [string, string, string | RegExp, string, RegExp][] = [
  // what is where
  ['shows a page at another address', APP, /=== pagePeople\}\n  <PagePeople \/>/, '=== pagePeople}\n  <PageFirst />', /People/],
  ['shows the first of them on the page of each', EACH, '$issues.find((x) => isAt(pageIssue, x, which))', '$issues.find((x) => isAt(pageIssue, x, which)) && $issues[0]', /first heading|title/],
  ['shows the comments of all', 'Comments.svelte', '.filter((x) => x.issue === of)', '', /Comments should|line/],
  ['adds a comment to another', 'AddComment.svelte', 'issue: of', 'issue: 1', /comment|Comments/],
  ['leaves out a field on the page of each', EACH, /  <div><dt>Due.*\n/, '', /Due/],
  ['has one more button there', EACH, '<p class="controls">', '<p class="controls"><button>Copy</button>', /button "Copy", and no sentence/],
  ['calls every page the same', 'PagePeople.svelte', 'People – Tracker', 'Tracker', /title of the tab should start with "People"/],
  ['doesn\'t say what is gone', EACH, 'There is no issue {which}.', 'Not found', /"There is no issue 99\." as its first heading|There is no issue/],
  ['says something else where nothing is', APP, 'There is nothing at this address.', 'Tracker', /There is nothing at this address/],
  ['has no way on from there', 'Nowhere.svelte', /<p><a href.*\n?/, '', /to go on from/],
  // from one to another
  ['links a line to the wrong one', LIST, 'addressOf(pageIssue, issue)', 'addressOf(pageIssue, $openIssues[0])', /should go to \/issues\//],
  ['doesn\'t link a line at all', LIST, /<a href=\{addressOf\(pageIssue, issue\)\}>(.*?)<\/a>/, '$1', /should be a link to \/issues\//],
  ['doesn\'t mark where someone is', APP, " aria-current={$here.page === pagePeople ? 'page' : undefined}", '', /aria-current/],
  ['marks where nobody is', APP, "$here.page === pagePeople ? 'page' : undefined", "'page'", /and they aren't/],
  ['doesn\'t lead home', APP, '{:else}<p><a href="/">Tracker</a></p>', '{:else}<p>Tracker</p>', /"Tracker" should be a link to \//],
  ['starts a page halfway', PAGES, 'scrollTo(0, back ?', 'scrollTo(0, 40); if (back) scrollTo(0, back ?', /pixels below|starts it/],
  ['leaves the keyboard behind', PAGES, "  else heading(document.querySelector('h1'))\n", '', /go on from the heading/],
  ['forgets which link they followed', PAGES, 'if (link) link.focus({ preventScroll: true })', "if (link) heading(document.querySelector('h1'))", /back on the link/],
  ['Back changes the address only', PAGES, /    going = false\n    show\(location\.pathname\)/, '    going = false', /heading|address|link/],
  ['a link changes the page and not the address', PAGES, "history.pushState({ entry: ++entry }, '', a.href)", 'entry++', /address should be/],
  ['forgets what was typed on leaving', 'AddPerson.svelte', /  \$effect\(\(\) => kept\.note.*\n/, '', /Back: .*should have|the form "Add person"/],
  // a form behind a button
  ['has the form there from the start', FORM, 'let open = $state(0)', 'let open = $state(1)', /box|button|on top of/],
  ['doesn\'t open it', FORM, 'open++ }', '}', /no form is open/],
  ['keeps it open once it is added', FORM, '    values = blank()\n    dialog?.close()\n', '    values = blank()\n', /no sentence|button/],
  ['forgets what was typed on Escape', FORM, 'nothing(); open = 0 }', 'nothing(); open = 0; values = blank() }', /opened again: .*should have/],
  ['keeps what was typed on Cancel', FORM, 'onclick={() => { values = blank(); dialog?.close() }}', 'onclick={() => dialog?.close()}', /open it again: .*should have/],
  ['lets the keyboard out of it', 'kept.ts', 'dialog.showModal()', 'dialog.show()', /Tab key|keyboard|on top of/],
  ['has it too wide for a phone', 'edit.css', /$/, '\ndialog { width: 30rem !important; max-width: none !important }', /open: ".*" is cut off/],
  // a question
  ['doesn\'t ask', EACH, 'asks(() => removeIssue(issue.id))', 'removeIssue(issue.id)', /nobody is asked/],
  ['doesn\'t ask in a list', LIST, 'asks(() => removeIssue(issue.id))', 'removeIssue(issue.id)', /nobody is asked/],
  ['removes it before anyone says yes', 'ask.ts', '  hear({ text:', '  run()\n  hear({ text:', /should|is gone|no issue/],
  ['removes it on Cancel', ASK, "<button onclick={() => dialog!.close()}>Cancel</button>", '<button onclick={yes}>Cancel</button>', /and they cancel|presses Enter again/],
  ['does nothing on yes', ASK, 'dialog!.close(); run()', 'dialog!.close()', /and says yes/],
  ['asks about another', 'ask.ts', '(all[0] as any)[a.called]', "'Something'", /the question should say/],
  ['has yes come first', ASK, /(    <button onclick=\{\(\) => dialog.*\n)(    <button onclick=\{yes\}.*\n)/, '$2$1', /has to come before/],
  ['drops the keyboard after no', ASK, "if (!dialog?.open) asked = undefined }}", "if (!dialog?.open) { asked = undefined; (document.activeElement as HTMLElement)?.blur() } }}", /keyboard/],
  // once it is removed
  ['stays where it was removed', EACH, /else going = leaves\(.*\)/, 'else going = false', /address should be \/, and is|first heading/],
  ['doesn\'t say that it was removed', PAGES, 'if (done) { tell(done);', 'if (done) {', /nobody is told that/],
]
const MISTAKES_REFUSED: typeof MISTAKES = [
  ['still says what was refused on the page before', APP, 'void $here; change(() => {}); arrived()', 'void $here; arrived()', /nothing was refused|is told|says/],
  ['hangs once something was refused', 'page.ts', '  return refusal', '  refusal.subscribe((text) => { while (text); })\n  return refusal', /never ends/],
  ['closes it when it is refused', FORM, 'issues.add({ ...values }))) return', 'issues.add({ ...values }))) return dialog?.close()', /no form is open|told why/],
  ['forgets what was typed when it is refused', FORM, 'issues.add({ ...values }))) return', 'issues.add({ ...values }))) return void (values = blank())', /should have/],
  ['forgets it on the page of each', 'ChangeIssue.svelte', '{ ...typed }))) end()', '{ ...typed })) || true) typed = {}', /should have/],
  ['keeps what was typed on Cancel there', 'ChangeIssue.svelte', 'change(() => {}); typed = {}; kept.note(about, {}) }', 'change(() => {}) }', /should have/],
  ['has it typed again after another address came of it', 'ChangeIssue.svelte', 'typed = {}; kept.note(about, {}) }', 'typed = {} }', /should have/],
  ['doesn\'t say why', 'page.ts', '...(text ? [text] : [])', "''", /told why/],
]
for (const [name, text, mistakes] of [['the sample', SAID, MISTAKES], ['one that refuses', REFUSED, MISTAKES_REFUSED]] as const) test.skipIf(!open)(`${name}: does what it says, and one that is wrong is caught`, async () => {
  const { at, ...said } = await made(text)
  if (process.env.SHOW) console.log(said.out.trim().split('\n').at(-1))
  expect(said).toMatchObject(RIGHT)
  const missed: string[] = []
  const left = mistakes.filter(([what]) => !process.env.ONLY || what.includes(process.env.ONLY))
  const next = async () => {
    for (let m = left.shift(); m; m = left.shift()) {
      const [what, file, from, to, why] = m
      const d = copied(at, dir())
      const path = join(d, 'out', file)
      const was = readFileSync(path, 'utf8')
      const wrong = was.replace(from, to)
      if (wrong === was) { missed.push(`${what}: nothing in ${file} to change`); continue }
      if (file.endsWith('.svelte')) compile(wrong, { filename: file })
      writeFileSync(path, wrong)
      const b = await givenToo(LOOK, d)
      if (!b.err.startsWith('The page does not show or do what the sentences say:\n') || !why.test(b.err)) missed.push(`${what}: ${b.out.slice(-200)}${b.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${b.err.trim().slice(-260)}`)
    }
  }
  await Promise.all([next(), next()])
  expect(missed).toEqual([])
}, 1_800_000)

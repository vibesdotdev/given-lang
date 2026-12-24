// Looking at a page with a form to change something: it is opened, filled in and saved as a person would, and a form that does it wrong is
// caught. What can't be looked at yet is said, and not left out.
import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { copied, given, givenToo } from './given'
import { dir } from './helpers'
import { browser } from './tab'

const SAID = `A person has a name.
An issue has a title, a size number, a due date and a status of open or closed and belongs to a person.
Whenever a person is removed from people, remove issues with person equals that person.
Only change size of an issue when its size is less than 3.
Refuse anything that leaves more than 1 issue per person.
Get issues with status equals open as open issues.
The page is called "Tracker".
Show issues as a list with title, size, due, status and person.
Show a form to add an issue with title, size and person.
Show a form to change an open issue with title, size, due and person.
Show people as a list with name.
Show a form to change a person with name.
Each person has a "Remove" button to remove that person.
`
const LOOK = ['--to', 'svelte', '--out', 'out', '--look', '--even-if-unsure']
const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)

test('what can\'t be looked at yet is said before anything is written', () => {
  for (const [more, why] of [
    ['Show a page called "People" at "/people".\nPut people on the page "People".', 'Several pages'], ['Put the form to add an issue behind a "New issue" button.', 'A form that opens with a button'], ['Each issue has a "Remove" button to remove that issue.\nAsk before removing an issue.', 'Asking before something is removed'],
  ]) {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), `${SAID}${more}\n`)
    const r = given(['build', 'app.given', ...LOOK], at)
    expect([r.code, r.err, r.out.includes('written')]).toEqual([1, expect.stringContaining(`${why} can't be looked at yet`), false])
  }
})

const FORM = 'ChangeIssue.svelte'
const MISTAKES: [string, string, string | RegExp, string, RegExp][] = [
  ['saves nothing', FORM, /issues\.set\(.*?\) \}\)/, 'true', /should|says/],
  ['saves only one of them', FORM, '...typed,', 'title: typed.title,', /should|says/],
  ['changes all of them', FORM, 'x.id === id, {', 'true, {', /should|says/],
  ['starts with an empty box', FORM, 'typed.title ?? now.title', 'typed.title', /"Title" should have/],
  ['leaves out a box', FORM, /      <label>Due .*\n/, '', /should be a box "Due"/],
  ['has a box that nobody asked for', FORM, '      <button>Save', '      <label>Status <input /></label>\n      <button>Save', /box "Status", and no sentence/],
  ['doesn\'t say why it was refused', FORM, /      <p role="alert".*\n/, '', /nobody is told why/],
  ['closes when it is refused', FORM, /if \((change\(.*\))\) dialog\?\.close\(\)/, '$1; dialog?.close()', /no form is open|told why/],
  ['forgets what was typed when it is refused', FORM, /if \((change\(.*\))\) dialog\?\.close\(\)/, 'if ($1) dialog?.close(); else typed = {}', /should have/],
  ['saves what is no number', FORM, '<form ', '<form novalidate ', /is changed with/],
  ['can be opened for those it isn\'t for', 'Issues.svelte', /\{#if \$openIssues[^}]*\}(<ChangeIssue.*\/>)\{\/if\}/, '$1', /no button "Change/],
  ['can\'t be opened', FORM, 'onclick={start}', '', /no form is open/],
  ['starts with those of another', FORM, '$issues.find((x) => x.id === id)', '$issues[0]', /the box ".*" should|should be ticked/],
  ['changes what nobody touched', FORM, '...typed,', "status: 'closed', ...typed,", /[Ss]tatus/],
  ['can only be opened with the mouse', FORM, 'onclick={start}', 'onclick={(event) => { if (event.detail) start() }}', /no form is open/],
  ['can only be saved with the keyboard', FORM, '<button>Save', '<button onclick={(event) => { if (event.detail) event.preventDefault() }}>Save', /with the mouse: /],
  ['is cut off on a wide screen only', 'edit.css', /$/, '\n@media (min-width: 800px) { dialog { position: fixed !important; left: 90vw !important; margin: 0 !important } }', /on a desktop.*with the form "Change" open: ".*" is cut off/],
  ['can\'t be read in the dark', 'edit.css', /$/, '\n@media (prefers-color-scheme: dark) { dialog { color: #222 !important; background: #111 !important } }', /with the form "Change" open, in the dark: .*can't be read/],
  ['stays open once it is saved', FORM, /if \((change\(.*\))\) dialog\?\.close\(\)/, '$1', /no button|should not be there|no sentence|"Save"/],
  ['has no name', FORM, ' aria-labelledby="{by}_form"', '', /the form that opens has no name/],
  ['opens without the keyboard', 'edit.ts', 'dialog.showModal()', 'dialog.open = true', /the keyboard isn't in it/],
  ['is too wide for a phone', 'edit.css', /$/, '\ndialog { width: 30rem !important; max-width: none !important }', /with the form "Change" open: ".*" is cut off/],
  ['can\'t be read', 'edit.css', /$/, '\ndialog { color: #999 !important; background: #fff !important }', /with the form "Change" open, in the light: .*can't be read/],
]
// Leaving the form without saving, in an app where no rule could hide that it was saved, with every kind of box.
const KITCHEN = `A cook has a name.
A dish has a name, a price number, a start date, a kind of starter or main and a hot flag and belongs to a cook.
Whenever a cook is removed from cooks, remove dishes with cook equals that cook.
Show dishes as a list with name, price, start, kind, hot and cook.
Show a form to change a dish with name, price, start, kind, hot and cook.
`
const DISH = 'ChangeDish.svelte'
const SAVE = /(change\(\(\) => dishes\.set\(.*\)\))(\) dialog\?\.close\(\)[^]*)/
const CANCEL = 'onclick={() => dialog?.close()}'
/** Cancel that does this first. */
const cancel = (does: string): [string, RegExp, string] => [DISH, new RegExp(SAVE.source + CANCEL.replace(/[(){}?.]/g, '\\$&')), `$1$2onclick={(event) => { ${does}; dialog?.close() }}`]
const LEAVING: typeof MISTAKES = [
  ['saves on Cancel', ...cancel('$1'), /leaves it without saving, with the mouse: /],
  ['saves on Cancel with the mouse', ...cancel('if (event.detail) $1'), /leaves it without saving, with the mouse: /],
  ['saves on Cancel with the keyboard', ...cancel('if (!event.detail) $1'), /leaves it without saving, with the keyboard: /],
  ['saves on Escape', DISH, new RegExp(SAVE.source + 'onclose=\\{end\\}'), '$1$2oncancel={() => { $1 }} onclose={end}', /leaves it without saving, with Escape: /],
  ['has a Cancel that sends the form', DISH, `<button type="button" ${CANCEL}>`, '<button>', /leaves it without saving, with the mouse: /],
  ['has a cross that saves', DISH, new RegExp(SAVE.source + '(<button type="button")'), '$1$2<button type="button" aria-label="Close" onclick={() => { $1; dialog?.close() }}>×</button>$3', /leaves it without saving, with the other button for that: /],
  ['has a Cancel that does nothing', DISH, CANCEL, '', /and closed again without saving: there is a box/],
  ['still has what was typed when it is opened again', DISH, /typed = \{\}(; open[^]*?)typed = \{\}(; open[^]*?if \(change\(.*\)\)) dialog\?\.close\(\)/, 'typed$1typed$2 { dialog?.close(); typed = {} }', /leaves it without saving, with the mouse, and opens it again: /],
  ...['name', 'price', 'start', 'kind', 'hot', 'cook'].map((f): typeof MISTAKES[0] => [`saves the ${f} on Cancel`, ...cancel(`if (typed.${f} !== undefined) change(() => dishes.set((x) => x.id === id, { ${f}: ${f === 'price' ? 'Number(typed.price)' : `typed.${f}`} }))`), /leaves it without saving, with the mouse: /]),
]
for (const [name, said, mistakes] of [['changes something wrong', SAID, MISTAKES], ['is left without saving, and does it wrong,', KITCHEN, LEAVING]] as const) test.skipIf(!open)(`a form that ${name} is caught`, async () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), said)
  const r = given(['build', 'app.given', ...LOOK], at)
  expect([r.code, r.err, r.out]).toEqual([0, '', expect.stringMatching(/shows what the sentences say in a browser, after all \d+ changes tried/)])
  const missed: string[] = []
  const left = [...mistakes]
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
      const b = await givenToo(['build', 'app.given', ...LOOK], d)
      if (!b.err.startsWith('The page does not show or do what the sentences say:\n') || !why.test(b.err)) missed.push(`${what}: ${b.out.slice(-200)}${b.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${b.err.trim().slice(-260)}`)
    }
  }
  await Promise.all([next(), next()])
  expect(missed).toEqual([])
}, 900_000) // a busy machine takes its time

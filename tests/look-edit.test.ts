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
  ['closes when it is refused', FORM, /if \((change\(.*\))\) dialog\?\.close\(\)/, '$1; dialog?.close()', /form with a "Save" button is open|told why/],
  ['forgets what was typed when it is refused', FORM, /if \((change\(.*\))\) dialog\?\.close\(\)/, 'if ($1) dialog?.close(); else typed = {}', /should have/],
  ['saves what is no number', FORM, '<form ', '<form novalidate ', /is changed with/],
  ['can be opened for those it isn\'t for', 'Issues.svelte', /\{#if \$openIssues[^}]*\}(<ChangeIssue.*\/>)\{\/if\}/, '$1', /no button "Change/],
  ['can\'t be opened', FORM, 'onclick={start}', '', /Save/],
]
test.skipIf(!open)('a form that changes something wrong is caught', async () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), SAID)
  const r = given(['build', 'app.given', ...LOOK], at)
  expect([r.code, r.err, r.out]).toEqual([0, '', expect.stringMatching(/shows what the sentences say in a browser, after all \d+ changes tried/)])
  const missed: string[] = []
  const left = [...MISTAKES]
  const next = async () => {
    for (let m = left.shift(); m; m = left.shift()) {
      const [what, file, from, to, why] = m
      const d = copied(at, dir())
      const path = join(d, 'out', file)
      const was = readFileSync(path, 'utf8')
      const wrong = was.replace(from, to)
      if (wrong === was) { missed.push(`${what}: nothing in ${file} to change`); continue }
      compile(wrong, { filename: file })
      writeFileSync(path, wrong)
      const b = await givenToo(['build', 'app.given', ...LOOK], d)
      if (!b.err.startsWith('The page does not show or do what the sentences say:\n') || !why.test(b.err)) missed.push(`${what}: ${b.out.slice(-200)}${b.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${b.err.trim().slice(-260)}`)
    }
  }
  await Promise.all([next(), next()])
  expect(missed).toEqual([])
}, 600_000)

const HIDING = `A person has a name.
An issue has a title, a size number, a due date, an urgent flag and a status of open or closed.
An issue belongs to a person as owner.
Whenever a person is removed from people, remove issues with owner equals that person.
Given the signed-in person as me.
Only show size of an issue when its owner is me.
Only show due of an issue when its owner is me.
Only show urgent of an issue when its owner is me.
Only show status of an issue when its owner is me.
Show people as a list with name.
Show issues as a list with title and owner.
Show a form to change an issue with title, size, due, urgent and status.
`
test.skipIf(!open)('a form to change what someone doesn\'t see is looked at as they see it, and caught when it shows more', async () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), HIDING)
  const r = given(['build', 'app.given', ...LOOK], at)
  expect([r.code, r.err, r.out]).toEqual([0, '', expect.stringMatching(/shows what the sentences say in a browser, after all \d+ changes tried/)])
  const path = join(at, 'out', FORM)
  const was = readFileSync(path, 'utf8')
  const wrong = was.replace('$issues.find', '$all_issues.find')
  expect(wrong).not.toBe(was)
  writeFileSync(path, wrong)
  expect(given(['build', 'app.given', ...LOOK], at).err).toMatch(/The page does not show or do what the sentences say:/)
}, 300_000)

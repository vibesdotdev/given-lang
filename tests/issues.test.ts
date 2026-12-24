// examples/issues, a whole app for several people at once, with its server and SQLite: used by two of them side by side, by somebody who isn't signed in, and with its rules taken out.
import { afterAll, expect, test } from 'bun:test'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { kept_here } from '../site/make'
import { given, program, TARGETS } from './given'
import { dir } from './helpers'
import { browser, type Tab } from './tab'

const HERE = join(import.meta.dir, '../examples/issues'), read = (f: string) => readFileSync(join(HERE, f), 'utf8')
const text = read('issues.given'), readme = read('README.md')
const folder = (files: Record<string, string>) => { const at = dir(); mkdirSync(at, { recursive: true }); for (const [f, x] of Object.entries(files)) writeFileSync(join(at, f), x); return at }
const until = async (what: string, done: () => unknown, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(30)) if (await done()) return; throw new Error(`never: ${what}`) }
const NOBODY = { GIVEN_SOLVER: 'none' }

test('it is written clearly, and what was settled about it, here and on the site, is about what it says now', () => {
  for (const f of ['issues.given', 'issues.build.given']) expect([f, given(['fmt', f, '--check'], HERE).code]).toEqual([f, 0])
  const settled = [['issues.given', text, read('issues.given.lock')], ['site', kept_here(text), readFileSync(join(import.meta.dir, '../site/programs/issues.given.lock'), 'utf8')]] as const
  for (const [what, says, lock] of settled) {
    const r = given(['check', 'app.given'], folder({ 'app.given': says, 'app.given.lock': lock }), NOBODY)
    // If this fails after a change to the sentences: given check, with z3, writes the lock.
    expect([what, r.code, [...r.out.matchAll(/^(always|holds|BREAKS|GAVE UP) .*/gm)].filter((x) => !x[0].endsWith(', unchanged')).map((x) => x[0])]).toEqual([what, 0, []])
  }
}, 600_000)
test('without two of its rules it says what goes wrong, as the README does', () => {
  const told = [...readme.matchAll(/^```\n((?:BREAKS|careful)[^`]*?)\n```/gm)].map((x) => x[1]!)
  expect(told).toHaveLength(2)
  let less = text
  for (const rule of ['Only remove a project when it has no issues and it has no memberships.', 'Everyone may know when statement 23 refuses.']) { expect(less).toContain(rule); expect(readme).toContain(`Without \`${rule}\``); less = less.replace(rule, 'Show "Without it".') }
  const r = given(['check', 'app.given'], folder({ 'app.given': less }), NOBODY)
  expect(r.code).toBe(1)
  for (const x of told) expect(r.out).toContain(x)
}, 600_000)
test('what is to be added once people can sign in is understood already', () => {
  const more = /can't speak for somebody else:\n\n```\n([^`]*)```/.exec(readme)![1]!
  const r = given(['read', 'app.given'], folder({ 'app.given': text + more }))
  expect([r.code, r.err]).toEqual([0, ''])
  expect(r.out.trimEnd().split('\n').slice(-3).map((x) => x.replace(/^ *\d+ +/, ''))).toEqual(more.trimEnd().split('\n'))
})

const open = await browser()
afterAll(async () => { await open?.close() }, 60_000)

test.skipIf(!open)('two people and somebody who isn\'t signed in use it side by side', async () => {
  const at = folder({}), env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS }
  for (const f of ['issues.given', 'issues.build.given', 'issues.given.lock']) cpSync(join(HERE, f), join(at, f))
  for (const t of ['svelte', 'typescript']) expect(given(['add', t], at, env).err).toBe('')
  const said = () => (existsSync(join(at, 'said')) ? readFileSync(join(at, 'said'), 'utf8') : '')
  const p = Bun.spawn([program, 'run', 'issues.given'], { cwd: at, env: { ...process.env, ...env }, stdin: 'ignore', stdout: Bun.file(join(at, 'said')), stderr: 'ignore' })
  try {
    await until('an address', () => /is at http/.test(said()), 180_000)
    const url = /is at (http\S+)\//.exec(said())![1]!, wrong: string[] = []
    /** Nobody can sign in yet, so the page is made to ask as somebody. */
    const go = async (tab: Tab, me: number, to: string) => {
      await tab.goto(url + to)
      await until('the page', async () => (await tab.locator('main').count()) > 0)
      await tab.evaluate(async (me) => { const at = performance.getEntriesByType('resource').map((r) => r.name).find((x) => /logic\/index\.ts/.test(x))!; const logic = await import(at); (globalThis as any).logic = logic; logic.me.signIn(me) }, me)
    }
    const tabOf = async (me: number, width: number) => { const tab = await open!.newPage({ viewport: { width, height: 800 } }); tab.on('pageerror', (e) => wrong.push(e.message)); await go(tab, me, '/'); return tab }
    const says = async (tab: Tab) => (await tab.locator('body').textContent())!.replace(/\s+/g, ' ')
    const shows = (tab: Tab, x: string, there = true) => until(`${there ? '' : 'no '}${x}`, async () => (await says(tab)).includes(x) === there)
    const press = (tab: Tab, name: string) => tab.getByRole('button', { name, exact: true }).nth(0).click()
    const add = async (set: string, row: object) => expect(await ada.evaluate(([set, row]) => (globalThis as any).logic[set as string].add(row), [set, row] as const)).toBe(true)
    const ada = await tabOf(0, 1200)
    for (const name of ['Ada', 'Bo']) await add('people', { name })
    await go(ada, 1, '/')
    for (const [name, owner, hidden] of [['Website', 1, false], ['Shop floor', 2, false], ['Hiring', 1, true]] as const) await add('projects', { name, description: '', owner, private: hidden })
    const issue = (title: string, project: number, due = '') => add('issues', { title, description: '', project, due, priority: 'low', reporter: 1, assignee: 2 })
    await issue('Talk to the two from Friday', 3, '2020-01-01')
    for (let i = 0; i < 21; i++) await issue(i ? `Lamp ${i}` : 'Menu of the café', i % 2 ? 1 : 2)
    const bo = await tabOf(2, 390), any = await tabOf(0, 1200)

    // What is private is there for Ada, and for nobody else: not in the list, a count, a filter, a search, or at its address.
    await shows(ada, 'Showing 20 of 22 issues')
    await shows(ada, 'Late: 1')
    for (const tab of [bo, any]) { await shows(tab, 'Showing 20 of 21 issues'); await shows(tab, 'Late: 0'); expect(await says(tab)).not.toContain('Hiring') }
    await bo.locator('input[type=search]').fill('friday')
    await shows(bo, 'No issues found')
    await bo.locator('input[type=search]').fill('CAFE')
    await shows(bo, '1 issue found')
    await go(any, 0, '/projects/3')
    await shows(any, 'There is no project 3.')

    // Bo writes on his phone, and Ada closes it while he does.
    await go(bo, 2, '/')
    await press(bo, 'New issue')
    await bo.locator('dialog input').nth(0).fill('The bell rings by itself')
    const choose = (name: string, label: string) => bo.locator('dialog label').filter({ hasText: new RegExp(`^\\s*${name}`) }).locator('select').selectOption({ label })
    await choose('Project', 'Shop floor')
    await choose('Reporter', 'Bo')
    await choose('Assignee', 'Ada')
    await bo.locator('dialog input[type=date]').fill('2020-02-01')
    await press(bo, 'Add issue')
    await shows(ada, 'The bell rings by itself')
    await shows(ada, 'Late: 2')
    await go(bo, 2, '/issues/23')
    await go(ada, 1, '/issues/23')
    const form = bo.locator('form').filter({ hasText: 'Author' })
    await form.locator('input').fill('It is the battery.')
    await form.locator('select').selectOption({ label: 'Bo' })
    await ada.locator('form label').filter({ hasText: /^\s*Stage/ }).locator('select').selectOption('closed')
    await press(ada, 'Save')
    await shows(bo, 'Late: 0')
    await press(bo, 'Add comment')
    await shows(bo, 'This issue is closed. Open it again to say more.')
    expect(await form.locator('input').inputValue()).toBe('It is the battery.')
    await ada.locator('form label').filter({ hasText: /^\s*Stage/ }).locator('select').selectOption('open')
    await press(ada, 'Save')
    await shows(bo, 'Late: 1')
    await press(bo, 'Add comment')
    await shows(ada, 'It is the battery.')

    // A member sees a private project from the moment they are one, and no longer than that.
    await go(bo, 2, '/projects')
    await shows(bo, 'Hiring', false)
    await go(ada, 1, '/projects/3')
    await ada.locator('form select').selectOption({ label: 'Bo' })
    await press(ada, 'Add membership')
    await shows(bo, 'Hiring')
    await press(ada, 'Take off')
    await shows(bo, 'Hiring', false)

    // Only its owner removes a project, and then nothing of it is left.
    await go(ada, 1, '/projects/2')
    await press(ada, 'Remove')
    await shows(ada, 'Only the owner can remove a project with issues in it, once they are signed in.')
    await go(bo, 2, '/projects/2')
    await press(bo, 'Remove')
    await shows(bo, 'Remove “Shop floor” and 12 issues?')
    await bo.locator('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
    await go(ada, 1, '/')
    await shows(ada, '11 issues')
    await shows(ada, 'Shop floor', false)
    expect(wrong).toEqual([])
  } finally { p.kill(9); await p.exited }
}, 400_000)

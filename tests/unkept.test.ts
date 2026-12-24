// What a reload would lose is said where somebody sees it, with the sentences that keep it, and those do keep it.
import { afterAll, describe, expect, test } from 'bun:test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { given, program, TARGETS } from './given'
import { dir } from './helpers'
import { browser } from './tab'

const TODO = `A tag has a name.
A todo has a title and belongs to a tag.
Whenever a tag is removed, remove todos with tag equals that tag.
Show a form to add a tag with name.
Show tags as a list with name.
`
const TAGS = 'Given tags from @browser.tags.'
const until = async (what: string, done: () => unknown, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(50)) if (await done()) return; throw new Error(`never: ${what}`) }
const built = (text: string, to = 'svelte') => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'todo.given'), text)
  const r = given(['build', 'todo.given', '--to', to], at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS })
  expect([r.code, r.err]).toEqual([0, ''])
  return r.out
}

test('building says it once, and what would keep it', () => {
  const none = built(TODO)
  expect(none).toContain(`careful Nothing is kept: a reload starts afresh. To keep it in the browser, add to todo.given:\n    ${TAGS}\n`)
  expect(none.split(' kept').length).toBe(2)
  // Nothing can be a todo yet, so none is lost.
  expect(none).not.toContain('@browser.todos')
  const more = `${TODO}Show a form to add a todo with title and tag.\n`
  expect(built(more)).toContain(`add to todo.given:\n    ${TAGS}\n    Given todos from @browser.todos.\n`)
  expect(built(`${more}${TAGS}\n`)).toContain('careful Not everything is kept: after a reload the todos are gone. To keep them in the browser, add to todo.given:\n    Given todos from @browser.todos.\n')
  expect(built('A counter has a count number.\nThere is one counter.\nShow a "More" button to increase count of the counter by 1.\n')).toContain('Given counters from @browser.counters.')
}, 60_000)
test('it is not said when all is kept, when nobody puts anything in, or of code without a page', () => {
  expect(built(`${TODO}${TAGS}\n`)).not.toContain('kept:')
  expect(built('A tag has a name.\nShow tags as a list with name.\n')).not.toContain('kept:')
  expect(built(TODO, 'typescript')).not.toContain('kept:')
}, 60_000)

const open = await browser()
afterAll(async () => { await open?.close() }, 60_000)
describe.skipIf(!open)('in a browser', () => {
  test('a reload loses what was typed, as running it says, and not after the sentence it gives', async () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'todo.given'), TODO)
    const env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS }
    expect(given(['add', 'svelte'], at, env).err).toBe('')
    const p = Bun.spawn([program, 'run', 'todo.given'], { cwd: at, env: { ...process.env, ...env }, stdin: 'ignore', stdout: Bun.file(join(at, 'said')), stderr: 'ignore' })
    const said = () => (existsSync(join(at, 'said')) ? readFileSync(join(at, 'said'), 'utf8') : '')
    try {
      await until('an address', () => /is at http/.test(said()), 120_000)
      expect(said()).toMatch(/todo is at http\S+\nNothing is kept: a reload starts afresh\. To keep it in the browser, add to todo\.given:\n {2}Given tags from @browser\.tags\.\n/)
      const tab = await open!.newPage({})
      await tab.goto(/is at (http\S+)/.exec(said())![1]!)
      const garden = () => tab.locator('li').filter({ hasText: 'Garden' }).count()
      const add = async () => { await tab.getByRole('textbox', { name: 'Name' }).fill('Garden'); await tab.getByRole('button', { name: 'Add tag' }).click(); await until('the tag', async () => (await garden()) === 1) }
      await add()
      await tab.reload()
      await until('the page', async () => (await tab.getByRole('button', { name: 'Add tag' }).count()) === 1)
      expect(await garden()).toBe(0)
      await tab.evaluate(() => { (window as { was?: boolean }).was = true })
      appendFileSync(join(at, 'todo.given'), `${said().match(/ {2}(Given tags .*)\n/)![1]}\n`)
      // The open page starts again by itself, and a reload at that moment would cross it.
      await until('it starts again', async () => { try { return !(await tab.evaluate(() => (window as { was?: boolean }).was)) && (await tab.getByRole('button', { name: 'Add tag' }).count()) === 1 } catch { return false } })
      await add()
      await tab.reload()
      await until('the tag after a reload', async () => (await garden()) === 1)
      await tab.close()
    } finally { p.kill(9); await p.exited }
  }, 240_000)
})

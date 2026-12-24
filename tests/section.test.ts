// Sections of a page that are in Blood, on a page in Svelte. The same app is there twice, once with all of the page in Svelte. Both are used the
// same way, by whoever has a browser, and have to have the same on them after each step.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const SAID = `A person has a name and a phone.
A job has a title, a price number, a due date, a stage of new, started or done and an urgent flag, and belongs to a person.
Get jobs with stage equals started as jobs in progress.
Get the number of jobs in progress as busy.
Get the total price of jobs as worth.
Refuse anything that leaves more than 2 jobs in progress.
Whenever a person is removed, remove jobs with person equals that person.
Ask before removing a job.
Ask before removing a person.
Show busy.
Show worth.
Show "Everything on the bench & <more>.".
Show a "Help" link to "https://example.com/?a=1&b=2".
Show a "Clear" button to remove jobs with stage equals done.
Show a form to add a job with title, price, due, stage, urgent and person.
Show jobs as a list with title, price, due, stage, urgent and person, sorted by title.
Show jobs in progress as a list with id, title and price, highest price first.
Each job has a checkbox for urgent.
Each job has an input for price.
Each job has an input for stage.
Each job in jobs in progress has a "Finish" button to mark that job as done.
Each job has a "Remove" button to remove that job.
Show a form to add a person with name and phone.
Show people as a list with name, phone and the number of jobs, sorted by name.
Each person has a "Remove" button to remove that person.
Put busy, worth, "Everything on the bench & <more>.", the "Help" link, the "Clear" button, the form to add a job, jobs and jobs in progress in a section called "Work".
Put jobs and jobs in progress beside each other.
Put the form to add a person and people in a section called "People".
`
const PARTS = 'Build the section "Work" with Blood.\nBuild the section "People" with Blood.\n'
const MADE = (parts: string) => `Build the page with Svelte.\n${parts}Build the server with TypeScript.\n`
const TARGETS = { GIVEN_TARGETS: resolve('targets') }
function place(text: string, parts: string) {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  writeFileSync(join(at, 'app.build.given'), MADE(parts))
  const says = (words: string[], env = {}) => given(words, at, { GIVEN_HOME: join(at, 'home'), ...TARGETS, ...env })
  for (const t of ['typescript', 'svelte', 'blood']) expect(says(['add', t]).err).toBe('')
  return { at, says }
}
const version = (program: string) => { try { return Number(/version (\d+)/.exec(Bun.spawnSync([program, '--version']).stdout.toString())?.[1] ?? 0) } catch { return 0 } }
const blood = Bun.which('blood') !== null
const clang = ['clang', 'clang-22', 'clang-21', 'clang-20', 'clang-19'].some((c) => version(c) >= 19)
if (process.env.CI && !(blood && clang)) throw new Error('This needs Blood, and Clang 19 or later') // there it has to be, or nobody would notice
if (!blood || !clang) console.warn(`Sections in Blood are not tried here: that takes ${blood ? 'Clang 19 or later' : 'Blood'}, which is not on this computer.`)

describe.skipIf(!blood || !clang)('sections in Blood on a page in Svelte', () => {
  let open: Awaited<ReturnType<typeof browser>>
  const servers: ReturnType<typeof Bun.spawn>[] = []
  const urls: string[] = []
  let made = ''
  beforeAll(async () => {
    open = await browser()
    for (const parts of ['', PARTS]) {
      const { at, says } = place(SAID, parts)
      const built = says(['build', 'app.given'])
      expect(built.out + built.err).toMatch(/together they behave as the sentences say/)
      made = join(at, 'out/app/svelte')
      if (!open) continue
      const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(made))!
      mkdirSync(join(at, 'dist'))
      writeFileSync(join(at, 'dist/index.html'), `${before} src="/app.js">${after}`)
      writeFileSync(join(at, 'dist/app.js'), script!.replaceAll('<\\/script', '</script'))
      writeFileSync(join(at, 'start.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
await serve({ port: Number(process.argv[2]), file: ':memory:', page: 'dist' })
`)
      const port = 20000 + Math.floor(Math.random() * 20000)
      servers.push(Bun.spawn(['node', 'start.mjs', String(port)], { cwd: at, stdout: 'ignore', stderr: 'inherit' }))
      const url = `http://127.0.0.1:${port}`
      urls.push(url)
      for (let i = 0; i < 200 && !(await fetch(url).then((r) => r.ok, () => false)); i++) await Bun.sleep(50)
    }
  }, 300_000)
  afterAll(async () => { for (const s of servers) s.kill(9); await open?.close() }, 60_000)

  /** All that somebody can see or hear of a page, in its order: what is there, what it is called, and what is in each box. */
  const seen = (tab: Tab) => tab.evaluate(() => {
    const lines: string[] = []
    const walk = (x: Node, far: string) => {
      if (x.nodeType === 3) { const t = x.textContent!.replace(/\s+/g, ' ').trim(); if (t) lines.push(far + t); return }
      if (!(x instanceof HTMLElement)) return
      const has = ['id', 'class', 'role', 'aria-label', 'aria-labelledby', 'aria-describedby', 'href', 'type', 'required'].flatMap((a) => { const v = x.getAttribute(a)?.replace(/ ?svelte-\w+/, ''); return v === undefined || (a === 'class' && !v) ? [] : [`${a}=${v}`] })
      const b = x as HTMLInputElement
      if (/^(INPUT|SELECT)$/.test(x.tagName)) has.push(b.type === 'checkbox' ? `on=${b.checked}` : `value=${b.value}`)
      lines.push(`${far}${[x.tagName.toLowerCase(), ...has].join(' ')}`)
      for (const y of x.childNodes) walk(y, `${far}  `)
    }
    const page = document.querySelector('main') // which is only there once the page got what there is to see
    if (page) walk(page, '')
    return lines
  }) as Promise<string[]>
  test('has the same on it, and does the same, as when all of it is in Svelte', async () => {
    if (!open) return console.warn('No browser here, so what they look like was not compared.')
    const wrong: string[] = []
    const tabs = await Promise.all(urls.map(async (url) => { const tab = await open!.newPage({}); tab.on('pageerror', (e) => wrong.push(e.message)); await tab.goto(url); return tab }))
    /** Does it on both, and waits until both have the same on them, and what is said is there. */
    const both = async (what: string, run: (tab: Tab) => Promise<unknown>, says: string) => {
      for (const t of tabs) await run(t)
      let all: string[][] = []
      for (let i = 0; i < 200; i++) { all = await Promise.all(tabs.map(seen)); if (Bun.deepEquals(all[0], all[1]) && all[0]!.join('\n').includes(says)) break; await Bun.sleep(25) }
      expect({ what, page: all[1] }).toEqual({ what, page: all[0]! })
      expect(all[0]!.join('\n')).toContain(says)
    }
    const form = (tab: Tab, name: string) => tab.getByRole('form', { name })
    const line = (tab: Tab, list: string, text: string) => tab.getByRole('region', { name: list, exact: true }).getByRole('listitem').filter({ hasText: text })
    const person = (name: string, phone: string) => async (tab: Tab) => { const f = form(tab, 'Add person'); await f.getByLabel('Name').fill(name); await f.getByLabel('Phone').fill(phone); await f.getByRole('button').click() }
    const job = (title: string, price: string, due: string, stage: string, urgent: boolean, who: string) => async (tab: Tab) => {
      const f = form(tab, 'Add job')
      await f.getByLabel('Title').fill(title); await f.getByLabel('Price').fill(price); await f.getByLabel('Due').fill(due)
      await f.getByLabel('Stage').selectOption(stage); if (urgent) await f.getByLabel('Urgent').check(); await f.getByLabel('Person').selectOption({ label: who })
      await f.getByRole('button').click()
    }
    await both('nothing yet', async () => {}, 'Nothing here.')
    await both('a person', person('Zoë <b>', '1 & "2"'), 'Zoë <b>')
    await both('one before them', person('Émile', ''), 'Émile')
    await both('one after them', person('zula', '3'), 'zula')
    await both('a job', job('Red', '5', '2026-12-24', 'started', true, 'Zoë <b>'), 'Red')
    await both('another', job('blue', '-7', '', 'new', false, 'Émile'), 'blue')
    await both('a third', job('Äpple', '900', '2026-01-02', 'started', false, 'Émile'), 'Äpple')
    await both('one too many', job('No', '1', '', 'started', false, 'Émile'), 'more than 2 jobs in progress')
    await both('a box is checked', (t) => line(t, 'Jobs', 'blue').getByLabel('Urgent').click(), 'on=true')
    await both('a stage that is refused goes back', (t) => line(t, 'Jobs', 'blue').getByLabel('Stage').selectOption('started'), 'more than 2 jobs in progress')
    await both('and one that isn\'t stays', (t) => line(t, 'Jobs', 'blue').getByLabel('Stage').selectOption('done'), 'value=done')
    await both('a price', async (t) => { const b = line(t, 'Jobs', 'Red').getByLabel('Price'); await b.fill('1200'); await b.press('Tab') }, 'value=1200')
    await both('what is typed stays while something else changes', async (t) => { await form(t, 'Add person').getByLabel('Name').fill('half a na'); await line(t, 'Jobs in progress', 'Äpple').getByRole('button', { name: 'Finish' }).click() }, 'value=half a na')
    await both('asked first', (t) => line(t, 'People', 'Zoë').getByRole('button', { name: 'Remove' }).click(), 'Red')
    for (const t of tabs) expect(await t.getByRole('alertdialog').innerText()).toContain('Remove “Red” and “Zoë <b>”?')
    await both('and then removed', (t) => t.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click(), 'zula')
    for (const t of tabs) expect((await seen(t)).join('\n')).not.toContain('Red')
    await both('a button that stands alone', (t) => t.getByRole('button', { name: 'Clear' }).click(), 'Nothing here.')
    expect(wrong).toEqual([])
  }, 120_000)
  test('keeps up with a thousand', async () => {
    if (!open) return
    const ask = (what: object) => fetch(`${urls[1]}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what }) })
    for (let i = 0; i < 1000; i++) await ask({ do: 'add', set: 'people', with: { name: `Person ${i}`, phone: String(i) } })
    const tab = await open.newPage({})
    await tab.goto(urls[1]!)
    for (let i = 0; i < 400 && !(await tab.evaluate(() => document.body.innerText.includes('Person 999'))); i++) await Bun.sleep(25)
    expect(await tab.evaluate(() => document.querySelectorAll('[aria-labelledby=people] li').length)).toBeGreaterThanOrEqual(1000)
  }, 120_000)
})

describe('a section that can\'t be in Blood', () => {
  const PEOPLE = 'A person has a name and a phone.\nShow a form to add a person with name and phone.\n'
  const LIST = 'Show people as a list with name and phone.\n'
  const IN = 'Put the form to add a person and people in a section called "People".\n'
  const SERVER = 'Build the server with TypeScript.\n'
  const PART = 'Build the page with Svelte.\nBuild the section "People" with Blood.\n'
  /** What it says, and that nothing was written. */
  function refused(text: string, how: string, env = {}) {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), text)
    writeFileSync(join(at, 'app.build.given'), how)
    const more = { GIVEN_HOME: join(at, 'home'), ...TARGETS }
    for (const t of ['typescript', 'svelte', 'blood']) given(['add', t], at, more)
    const { out, err, code } = given(['build', 'app.given'], at, { ...more, ...env })
    expect(code).not.toBe(0)
    expect(existsSync(join(at, 'out/app/svelte'))).toBe(false)
    return (out + err).replaceAll(`${at}/`, '')
  }
  for (const [what, text, says] of [
    ['cards', PEOPLE + 'Show people as cards with name as the title and phone.\n' + IN, 'In "People", a list as cards: Show people as cards'],
    ['a table', PEOPLE + 'Show people as a table with name and phone.\n' + IN, 'In "People", a list as a table: Show people as a table'],
    ['a form to change something', PEOPLE + LIST + 'Show a form to change a person with name.\n' + IN, 'In "People", a list with a form to change what is in it: Show people as a list'],
    ['a search box', PEOPLE + LIST + 'Show a search box for people by name.\n' + IN, 'In "People", a list in which someone can look for something: Show people as a list'],
    ['a form behind a button', PEOPLE + LIST + 'Put the form to add a person behind a "New" button.\n' + IN, 'In "People", a form that a button opens: Show a form to add a person'],
  ] as const) test(`as it has ${what}`, () => { const said = refused(text, PART + SERVER); expect(said).toContain('a section in Blood can\'t have these yet'); expect(said).toContain(says) })
  test('as there is no server for it', () => expect(refused(PEOPLE + LIST + IN, PART)).toContain('Svelte and Blood are only put together around a server'))
  test('as the page has no such section', () => expect(refused(PEOPLE + LIST + IN, PART.replace('"People"', '"Persons"') + SERVER)).toContain('app.build.given:2 The page has no section "Persons". It has "People".'))
  test('as this language doesn\'t write one', () => expect(refused(PEOPLE + LIST + IN, PART.replace('Blood', 'TypeScript') + SERVER)).toContain('app.build.given:2 TypeScript can\'t'))
  test('as there is no Clang that is new enough', () => {
    const old = join(dir(), 'few')
    mkdirSync(old, { recursive: true })
    // All it takes but that: Blood itself needn't be here either, as Clang is what is said of the two.
    for (const p of ['node', 'sh', 'env', 'blood']) { const at = Bun.which(p); if (at) symlinkSync(at, join(old, p)) }
    writeFileSync(join(old, 'clang'), '#!/bin/sh\necho "clang version 18.1.3"\n', { mode: 0o755 })
    const said = refused(PEOPLE + LIST + IN, PART + SERVER, { PATH: old })
    expect(said).toContain('app.build.given:2 Nothing was written, because a section in Blood needs ')
    expect(said).toMatch(/Clang 19 or later.*https:\/\/clang\.llvm\.org/)
  })
})

// examples/board, the first whole app: used in a real browser as somebody would, by day and by night, and with one of its rules taken out.
import { afterAll, describe, expect, test } from 'bun:test'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { given } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const HERE = join(import.meta.dir, '../examples/board')
const at = dir()
mkdirSync(at, { recursive: true })
for (const f of ['board.given', 'board.build.given']) cpSync(join(HERE, f), join(at, f))
// One promise isn't tried to the end yet, as a limit of 3 with dates and titles is more situations than there is room for. README.md says so.
const built = given(['build', 'board.given', '--to', 'svelte', '--out', 'out', '--even-if-unsure'], at)

test('it is written clearly, and behaves as its sentences say', () => {
  for (const f of ['board.given', 'board.build.given']) expect([f, given(['fmt', f, '--check'], at).code]).toEqual([f, 0])
  expect([built.code, built.err]).toEqual([0, ''])
  expect(built.out).toMatch(/behaves as the sentences say in all \d+ changes tried/)
}, 60_000)
test('every other promise holds, and the README says which one is not tried to the end', () => {
  const said = given(['check', 'board.given'], at).out
  expect(said.match(/^(holds|always) .*$/gm)).toHaveLength(2)
  expect(said.match(/^GAVE UP .*$/gm)).toEqual(['GAVE UP The sentences finish, and never disagree with each other. It may hold or not.'])
  expect(readFileSync(join(HERE, 'README.md'), 'utf8')).toContain('The sentences finish, and never disagree with each other')
}, 60_000)
test('without the rule that removes the cards of a board, it is told what goes wrong', () => {
  const without = dir()
  mkdirSync(without, { recursive: true })
  const rule = 'Whenever a board is removed from boards, remove cards with board equals that board.\n'
  const said = readFileSync(join(HERE, 'board.given'), 'utf8')
  expect(said).toContain(rule)
  writeFileSync(join(without, 'board.given'), said.replace(rule, 'Show "Without it".\n'))
  const r = given(['check', 'board.given'], without)
  expect([r.code, r.out]).toEqual([1, expect.stringMatching(/BREAKS Every card belongs to a board that still exists\.[^]*remove/i)])
  const told = /BREAKS[^`]*/.exec(readFileSync(join(HERE, 'README.md'), 'utf8'))![0].trimEnd()
  expect(r.out).toContain(told) // word for word
}, 60_000)

const open = await browser()
const page = open ? await pageOf(join(at, 'out')) : ''
const site = open && Bun.serve({ port: 0, fetch: () => new Response(page, { headers: { 'content-type': 'text/html' } }) })
afterAll(async () => { await open?.close(); if (site) await site.stop(true) }, 60_000)
const button = (t: Tab, name: string) => t.getByRole('button', { name, exact: true })
const link = (t: Tab, name: string) => t.getByRole('link', { name, exact: true })
const cards = (t: Tab, title: string) => t.evaluate((title: string) => [...document.querySelectorAll('section')].find((s) => s.querySelector('h2, h3')?.textContent === title)!.querySelectorAll('li strong a').length, title)
const day = (n: number) => { const d = new Date(Date.now() + n * 86_400_000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(d) }

describe.skipIf(!open)('in a browser', () => {
  test('somebody makes a board, moves cards, meets the limit, looks for one, comes back and removes it', async () => {
    const t = await open!.newPage({ viewport: { width: 1000, height: 800 } })
    const wrong: string[] = []
    t.on('pageerror', (e) => wrong.push(e.message))
    await t.goto(site!.url.href)
    await button(t, 'New board').click()
    await t.getByRole('textbox', { name: 'Name' }).fill('New website')
    await button(t, 'Add board').click()
    await link(t, 'New website').click()
    expect(new URL(t.url()).pathname).toBe('/boards/1')
    for (const [title, due] of [['Text', day(-1)], ['Photos', day(5)], ['Domain', ''], ['Hours', day(0)]] as const) {
      if (!(await t.getByRole('textbox', { name: 'Title' }).isVisible().catch(() => false))) await button(t, 'New card').click()
      await t.getByRole('textbox', { name: 'Title' }).fill(title)
      if (due) await t.locator('input[type=date]').fill(due)
      await button(t, 'Add card').click()
    }
    expect(await cards(t, 'Cards to do')).toBe(4)
    // Yesterday is overdue, and today and no date at all are not.
    expect(await t.locator('.mark').allTextContents()).toEqual(['Overdue'])
    expect(await t.locator('header output').textContent()).toBe('1')
    await link(t, 'Text').click()
    expect(await t.locator('h1 .mark').allTextContents()).toEqual(['Overdue'])
    await t.goBack()
    // Three at a time.
    for (let i = 0; i < 4; i++) await button(t, 'Start').nth(0).click()
    expect([await cards(t, 'Cards to do'), await cards(t, 'Cards in progress')]).toEqual([1, 3])
    expect(await t.getByRole('alert').allTextContents()).toEqual(['Three cards are in progress already. Finish one first.'])
    await button(t, 'Finish').nth(0).click()
    await button(t, 'Start').nth(0).click()
    expect([await cards(t, 'Cards to do'), await cards(t, 'Cards in progress'), await cards(t, 'Finished cards')]).toEqual([0, 3, 1])
    expect(await t.locator('.mark').count()).toBe(0) // what is finished isn't late any more
    // It is there after a reload, and can be found.
    await t.reload()
    expect(await cards(t, 'Cards in progress')).toBe(3)
    await link(t, 'All cards').click()
    await t.getByRole('searchbox').fill('dom')
    await t.evaluate(() => new Promise((f) => setTimeout(f, 100)))
    expect(await t.locator('tbody th a').allTextContents()).toEqual(['Domain'])
    // Its own page, with a step, and changing it.
    await link(t, 'Domain').click()
    expect(await t.locator('h1').allTextContents()).toEqual(['Domain'])
    await t.getByRole('form', { name: 'Add a step' }).getByRole('textbox', { name: 'Name' }).fill('Ask Jonas')
    await button(t, 'Add step').click()
    expect(await t.locator('main li').count()).toBe(1)
    await t.getByRole('textbox', { name: 'Title' }).fill('Domain name')
    await button(t, 'Save').click()
    expect(await t.locator('h1').allTextContents()).toEqual(['Domain name'])
    // A board is only removed after a question, and its cards go with it.
    await link(t, 'Boards').click()
    await button(t, 'Remove').click()
    await button(t, 'Cancel').click()
    expect(await link(t, 'New website').count()).toBe(1)
    await button(t, 'Remove').click()
    await t.locator('[role=alertdialog] .removes').click()
    await link(t, 'All cards').click()
    expect(await t.locator('tbody th a').count()).toBe(0)
    expect(wrong).toEqual([])
    await t.close()
  }, 60_000)
})

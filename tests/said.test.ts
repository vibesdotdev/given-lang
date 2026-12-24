// What the first whole apps wanted to say and couldn't: a form to change something behind a button, a button only on the page of each, and a
// list in the order of anything it has.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { given, lift, read, units, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser } from './tab'

const SAID = `A board has a name.
A card has a title, a notes, a due date, a size number, a done flag and a stage of waiting, started or finished and belongs to a board.
Whenever a board is removed, remove cards with board equals that board.
Get cards with stage equals started as started cards.
Each board has a page at "/boards/" followed by its id.
Show boards as a list with name.
Show started cards as a list with title.
Show a form to change a board with name.
Each board has a "Remove" button to remove that board.
Each card has a "Drop" button to remove that card.
`
const place = (text: string) => { const at = dir(); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'app.given'), text); return at }
const clearly = (more: string) => { const at = place(SAID + more); const r = given(['fmt', 'app.given'], at); return [r.err, readFileSync(join(at, 'app.given'), 'utf8').trimEnd().split('\n').at(-1)] }
const svelte = (more: string, file: string) => units(read(SAID + more), 'svelte').find((f) => f.path === file)!.text

describe('it is read', () => {
  const WAYS: Record<string, string[]> = {
    'Put the form to change a board behind a "Rename" button.': ['A "Rename" button opens the form to change a board.', 'The form to edit a board should open with a "Rename" button.', 'Show the form to change a board behind a "Rename" button.'],
    'Put the form to change a board behind an "Edit" button.': ['Put the form to change a board behind a "Edit" button.'],
    'Put the "Remove" button on the page of each board.': ['Put the "Remove" button of each board on its page.', 'The "Remove" button of each board should only be on its page.', 'Only show the "Remove" button of each board on its page.', 'Show the "Remove" button only on the page of each board.'],
    'Show cards as a list with title, earliest due first.': ['Show cards as a list with title, soonest due first.', 'Show cards as a list with title, sorted by due.', 'Show cards as a list with title, in order of due.', 'Show cards as a list with title, by due, from earliest to latest.'],
    'Show cards as a list with title, latest due first.': ['Show cards as a list with title, sorted by due, latest first.'],
    'Show cards as a list with title, sorted by stage.': ['Show cards as a list with title, ordered by stage.', 'Show cards as a list with title, in order of stage.'],
    'Show cards as a list with title, sorted by board.': ['Show cards as a list with title, by board.'],
    'The list of boards is called "My boards".': ['Call the list of boards "My boards".', 'Call boards "My boards".', 'Boards are called "My boards".', 'The heading above boards should be "My boards".', 'The title of the list of boards is "My boards".', 'The list of boards should have the heading "My boards".'],
    'The list of started cards is called "Doing now".': ['Name the list of cards that are started "Doing now".'],
    'The notes of a card can be several lines.': ["A card's notes can have multiple lines.", 'The notes of a card can be more than one line.', 'The notes of a card should be multiline.', 'A card can have long notes.', 'A card has long notes.', 'Notes can be several lines.'],
  }
  for (const [clear, ways] of Object.entries(WAYS)) for (const way of [clear, ...ways]) test(way, () => expect(clearly(way)).toEqual(['', clear]))
})

describe('what is nearly right is refused, with what to say', () => {
  const NOT: Record<string, [string, RegExp]> = {
    'a form that is not there': ['Put the form to change a card behind a "Rename" button.', /doesn't show[^]*the form to change a board/],
    'the form somewhere else': ['Put the form to change a board on the page of each board.', /is where the one that it changes is[^]*behind a "Change" button/],
    'two buttons that say the same': ['Put the form to change a board behind a "Remove" button.', /each board has a "Remove" button already/],
    'behind two buttons': ['Put the form to change a board behind a "Rename" button.\nPut the form to change a board behind an "Edit" button.', /is behind the "Rename" button already/],
    'what has no page': ['Put the "Drop" button on the page of each card.', /a card has no page of its own/],
    'a button that something else has': ['Put the "Drop" button on the page of each board.', /doesn't show the "Drop" button/],
    'a flag': ['Show cards as a list with title, sorted by done.', /can't be put in order this way[^]*Show two lists/],
    'a number in words': ['Show cards as a list with title, earliest size first.', /size is a number[^]*lowest size first/],
    'a date by its size': ['Show cards as a list with title, highest due first.', /due is a date[^]*earliest due first/],
    'a name for a list that is not there': ['The list of cards is called "Everything".', /no list on the page shows cards[^]*Show cards as a list/],
    'two names for one list': ['The list of boards is called "One".\nThe list of boards is called "Two".', /already says what the list of boards is called[^]*Instead of statement 11/],
    'a name without quotes': ['The list of boards is called My boards.', /in quotes, such as "My boards"/],
    'no name at all': ['The list of boards is called "".', /in quotes, such as "My boards"/],
    'a date of several lines': ['The due of a card can be several lines.', /due is a date, and that is one line/],
    'a number of several lines': ["A card's size can have multiple lines.", /size is a number, and that is one line/],
  }
  for (const [what, [text, why]] of Object.entries(NOT)) test(what, () => { const r = given(['check', 'app.given'], place(SAID + text)); expect(r.code).toBe(1); expect(r.err).toMatch(why) })
})

describe('what is written', () => {
  test('the form is a button among the others on the page, and no longer open there', () => {
    expect(svelte('', 'PageBoard.svelte')).toMatch(/<\/p>\n<ChangeBoard id=\{board\.id\} \/>/)
    const page = svelte('Put the form to change a board behind a "Rename" button.', 'PageBoard.svelte')
    expect(page).toMatch(/<p class="controls">\s*<ChangeBoard id=\{board\.id\} by="board_\{board\.id\}" \/>\s*<button/)
    expect(page.match(/<ChangeBoard/g)).toHaveLength(1)
    expect(svelte('Put the form to change a board behind a "Rename" button.', 'ChangeBoard.svelte')).toContain('>Rename</button>')
  })
  test('a button of the page of each is in no list', () => {
    expect(svelte('', 'Boards.svelte')).toContain('>Remove</button>')
    expect(svelte('Put the "Remove" button on the page of each board.', 'Boards.svelte')).not.toContain('Remove</button>')
    expect(svelte('Put the "Remove" button on the page of each board.', 'PageBoard.svelte')).toContain('>Remove</button>')
  })
  const LINES = `The notes of a card can be several lines.
Show a form to add a card with title, notes and board.
Show a form to change a board with name.
Show cards as a table with title and notes.
Each card in started cards has an input for notes.
Show a form to change a card with title and notes.
The list of cards is called "Everything".
`
  test('a text of several lines has a box for it wherever it is typed, and keeps its lines where it is shown', () => {
    for (const [file, where] of [['AddCard.svelte', 'bind:value={values.notes}'], ['ChangeCard.svelte', 'value={typed.notes ?? now.notes}'], ['Cards.svelte', 'value={card.notes}']]) expect([file, svelte(LINES, file!)]).toEqual([file, expect.stringContaining(`Notes <textarea rows="4" ${where}`)])
    expect(svelte(LINES, 'Cards.svelte')).toContain('{#if card.notes}<span class="lines">{card.notes}</span>{/if}')
    expect(svelte(LINES.replace(/^.*\n/, ''), 'AddCard.svelte')).not.toContain('textarea')
  })
  test('the page says what a list is called, and the code calls it what it did', () => expect(svelte(LINES, 'Cards.svelte')).toContain('<h2 id="cards">Everything</h2>'))
  test('both are read back from the page', () => {
    const files = units(read(SAID + LINES), 'svelte').filter((f) => /\.(ts|svelte)$/.test(f.path) && !/(page|pages|given|addresses|kept)\.ts$/.test(f.path)).map(({ path, text }) => ({ path, text }))
    const back = lift(files).sentences
    expect(back.filter((x) => /list of|lines/.test(x))).toEqual(['The notes of a card can be several lines.', 'The list of cards is called "Everything".'])
    expect(() => read(back.join('\n'))).not.toThrow()
  })
  const ALL = ['earliest due first', 'latest due first', 'sorted by stage', 'sorted by board', 'sorted by title', 'lowest size first']
  for (const o of ALL) for (const find of ['', 'Show a search box for cards by title.\nShow a way to sort cards by size.\n']) test(`${o}${find ? ', with something to look for' : ''}: is made without a warning`, () => {
    const at = dir()
    write(read(`${SAID}Put the form to change a board behind a "Rename" button.\nShow cards as a list with title, ${o}.\n${find}`), 'svelte', at)
    for (const f of readdirSync(at).filter((f) => f.endsWith('.svelte'))) expect([f, compile(readFileSync(join(at, f), 'utf8'), { filename: f, generate: 'client' }).warnings.map((w) => w.message)]).toEqual([f, []])
  })
})

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
describe.skipIf(!open)('in a browser', () => {
  const at = async (more: string) => {
    const to = dir()
    write(read(SAID + more), 'svelte', to)
    const html = await pageOf(to)
    const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html' } }) })
    const tab = await open!.newPage({ viewport: { width: 1000, height: 800 } })
    const wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    await tab.goto(site.url.href)
    await tab.evaluate(() => {
      const { boards, cards } = (window as any).logic
      boards.add({ name: 'Website' }, { name: 'Allotment' })
      const card = (title: string, due: string, stage: string, board: number, size: number) => cards.add({ title, due, stage, board, size })
      card('none', '', 'finished', 1, 3); card('late', '2027-02-01', 'waiting', 2, 1); card('soon', '2026-12-30', 'started', 1, 2); card('next', '2027-01-04', 'waiting', 1, 4)
    })
    return { tab, end: async () => { expect(wrong).toEqual([]); await tab.close(); await site.stop(true) } }
  }
  const ORDERS = { 'earliest due first': 'soon next late none', 'latest due first': 'late next soon none', 'sorted by stage': 'late next soon none', 'sorted by board': 'late none soon next', 'highest size first': 'next none soon late' }
  for (const [o, wanted] of Object.entries(ORDERS)) for (const find of ['', 'Show a way to sort cards by title.\n']) test(`${o}${find ? ', where another can be chosen' : ''}`, async () => {
    const { tab, end } = await at(`Show cards as a table with title, ${o}.\n${find}`)
    expect((await tab.locator('tbody th').allTextContents()).map((x) => x.trim()).join(' ')).toBe(wanted)
    await end()
  }, 60_000)
  test('notes of several lines keep them, from the form to the page', async () => {
    const { tab, end } = await at('Show a form to add a card with title, notes and board.\nShow cards as a list with title and notes.\nThe notes of a card can be several lines.\n')
    const form = tab.getByRole('form', { name: 'Add a card' })
    await form.getByRole('textbox', { name: 'Title' }).fill('Tea')
    await form.getByRole('textbox', { name: 'Notes' }).focus()
    for (const x of ['a', 'Enter', 'b', 'Enter', 'c']) await tab.keyboard.press(x) // Enter is a new line here, and sends nothing
    await form.getByRole('combobox', { name: 'Board' }).selectOption('Website')
    await form.getByRole('button').click()
    expect(await tab.evaluate(() => (window as any).logic.cards.rows.at(-1).notes)).toBe('a\nb\nc')
    expect(await tab.locator('.lines').evaluate((e) => [e.innerText, Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))])).toEqual(['a\nb\nc', 3])
    await end()
  }, 60_000)
  test('somebody renames a board from its page', async () => {
    const { tab, end } = await at('Put the form to change a board behind a "Rename" button.\nPut the "Remove" button on the page of each board.\n')
    expect(await tab.getByRole('button', { name: 'Remove' }).count()).toBe(0)
    await tab.getByRole('link', { name: 'Website', exact: true }).click()
    expect(await tab.getByRole('textbox', { name: 'Name' }).count()).toBe(0)
    await tab.getByRole('button', { name: 'Rename' }).click()
    await tab.getByRole('textbox', { name: 'Name' }).fill('Site')
    await tab.getByRole('button', { name: 'Save' }).click()
    expect(await tab.locator('h1').allTextContents()).toEqual(['Site'])
    expect(await tab.getByRole('dialog').count()).toBe(0)
    await tab.getByRole('button', { name: 'Remove' }).click()
    expect(await tab.locator('main li').count()).toBeGreaterThan(0) // back at the boards
    await end()
  }, 60_000)
})

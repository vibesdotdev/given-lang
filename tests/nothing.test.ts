// A button that would change nothing for this one is off, and stays where it is. It is a help on the page: what the button means is as it was.
// And two more things a page does by itself: a form says what it adds, and a day is written as whoever reads it writes one.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { copied, given, lift, read, units, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const THINGS = `A plant has a name.
An order has a customer, a due date, an amount number, a note, a paid flag and a stage of new, packed or sent and belongs to a plant.
`
const SHOWN = 'Show orders as a list with customer, stage and paid.\n'
const button = (does: string) => `Each order has a "Press" button to ${does}.`
/** Where the button is off, as the page says it. */
const off = (more: string, file = 'Orders.svelte') => /aria-disabled=\{(.*?)\} onclick=\{(.*?) \? undefined : \(\) =>/.exec(units(read(THINGS + more), 'svelte').find((f) => f.path === file)!.text)?.slice(1)
const twice = (x: string) => [x, x]

describe('off where it would change nothing', () => {
  const cases: [string, string][] = [
    ['set stage of that order to "packed"', 'order.stage === "packed"'],
    ['set paid of that order to true', 'order.paid'],
    ['set paid of that order to false', 'order.paid === false'],
    ['set stage of that order to "sent" and set paid of that order to true', 'order.stage === "sent" && order.paid'],
  ]
  for (const [does, so] of cases) test(does, () => {
    expect(off(SHOWN + button(does))).toEqual(twice(so))
    expect(off(`${SHOWN.replace('a list', 'a table')}${button(does)}`)).toEqual(twice(so))
    expect(off(`${SHOWN}Each order has a page at "/orders/" followed by its id.\n${button(does)}`, 'PageOrder.svelte')).toEqual(twice(so))
  })
  test('also for one that asks first', () => expect(off(`${SHOWN}${button('set stage of that order to "sent"')}\nEach order has a "Remove" button to remove that order.\nAsk before removing an order.`)).toEqual(twice('order.stage === "sent"')))
})
describe('never off', () => {
  // A server sends what the sentences show, and nothing more for the shade of a button.
  for (const [shown, does] of [['customer', 'set stage of that order to "sent"'], ['customer and stage', 'set stage of that order to "sent" and set paid of that order to true'], ['customer and stage', 'set paid of that order to false']])
    test(`${does}, where only ${shown} is shown`, () => expect(off(`Show orders as a list with ${shown}.\n${button(does!)}`)).toBeUndefined())
  for (const does of [
    'set amount of that order to 0', 'set note of that order to "none"', 'increase amount of that order by 1', 'remove that order',
    'set stage of that order to "sent" and increase amount of that order by 1', 'set stage of that order to "sent" and add an order with customer equals "Mo"',
    'set stage of that order to "sent" and remove orders whose amount is 0', 'set stage of orders to "sent"', 'set paid of that order to true and set stage of orders with plant equals that order\'s plant to "sent"',
  ]) test(does, () => expect(off(SHOWN + button(does))).toBeUndefined())
})

const APP = `${THINGS}Whenever a plant is removed from plants, remove orders with plant equals that plant.
Show plants as a list with name.
Show orders as a table with customer, stage, paid and due.
Show a form to add a plant with name.
Show a form to add an order with customer, due and plant.
Each order in orders has a "Packed" button to set stage of that order to "packed".
Each order in orders has a "Sent" button to set stage of that order to "sent".
Each order in orders has a "Not paid" button to set paid of that order to false.
Each order in orders has a "More" button to set stage of that order to "sent" and increase amount of that order by 1.`

describe('read back from the page', () => {
  const files = units(read(APP), 'svelte').filter((f) => /\.(ts|svelte)$/.test(f.path) && !/(page|given)\.ts$/.test(f.path)).map(({ path, text }) => ({ path, text }))
  const back = (from: string, to: string) => { const r = lift(files.map((f) => ({ ...f, text: f.text.replace(from, () => to) }))); return [r.sentences.filter((s) => s.includes('button')), r.unknown] }
  const SAID = APP.split('\n').filter((s) => s.includes('button'))
  test('it is the sentence it was, with nothing added', () => expect(back('', '')).toEqual([SAID, []]))
  test('one that is off for another reason is told', () => {
    const [said, unknown] = back('aria-disabled={order.stage === "sent"} onclick={order.stage === "sent" ?', 'aria-disabled={order.amount > 3} onclick={order.amount > 3 ?')
    expect(said).toEqual(SAID)
    expect(unknown).toEqual([expect.stringContaining('when the "Sent" button is off: order.amount > 3')])
  })
})

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
let html = ''
async function on(use: (tab: Tab) => Promise<void>, how: object = {}) {
  if (!html) { const at = dir(); write(read(APP), 'svelte', at); html = await pageOf(at) }
  const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html', 'content-language': 'nl' } }) })
  const tab = await open!.newPage({ viewport: { width: 1000, height: 800 }, ...how })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.goto(site.url.href)
    await tab.evaluate(() => {
      // Everything that a day on the page has ever said.
      const said: string[] = ((window as any).said = [])
      new MutationObserver(() => { for (const t of document.querySelectorAll('time')) if (!said.includes(t.textContent!)) said.push(t.textContent!) }).observe(document.body, { childList: true, subtree: true, characterData: true })
      const { plants, orders } = (window as any).logic
      plants.add({ name: 'Fern' })
      orders.add({ customer: 'Mo', due: '2026-03-02', plant: 1 }, { customer: 'Ada', due: '', plant: 1 })
    })
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close(); await site.stop(true) }
}
const press = (tab: Tab, name: string) => tab.getByRole('row').filter({ hasText: /^Mo/ }).getByRole('button', { name, exact: true })
const isOff = (tab: Tab, name: string) => press(tab, name).evaluate((e) => e.getAttribute('aria-disabled') === 'true')

describe.skipIf(!open)('in a browser', () => {
  test('whoever pressed it with the keyboard keeps their place, and pressing it again does nothing', () => on(async (tab) => {
    expect([await isOff(tab, 'Packed'), await isOff(tab, 'Sent'), await isOff(tab, 'Not paid'), await isOff(tab, 'More')]).toEqual([false, false, true, false])
    await press(tab, 'Packed').focus()
    await tab.keyboard.press('Enter')
    const held = () => tab.evaluate(() => { const e = document.activeElement!; return [e.textContent, e.getAttribute('aria-disabled'), e.closest('tr')!.cells[1]!.textContent] })
    expect(await held()).toEqual(['Packed', 'true', 'Stage packed'])
    // Nothing is even asked for, so a server hears nothing of it.
    await tab.evaluate(() => { const o = (window as any).logic.orders; const was = o.set; (window as any).asked = 0; o.set = (...x: unknown[]) => { (window as any).asked++; return was.apply(o, x) } })
    await tab.keyboard.press('Enter')
    await tab.keyboard.press('Space')
    expect([await held(), await tab.evaluate(() => (window as any).asked)]).toEqual([['Packed', 'true', 'Stage packed'], 0])
    await press(tab, 'Sent').click()
    expect(await tab.evaluate(() => (window as any).asked)).toBe(1)
    expect([await isOff(tab, 'Packed'), await isOff(tab, 'Sent'), await isOff(tab, 'More')]).toEqual([false, true, false])
  }))
  for (const colorScheme of ['light', 'dark']) test(`it is fainter, and can be read (${colorScheme})`, () => on(async (tab) => {
    const [mine, others, page] = await tab.evaluate(() => {
      const rgb = (c: string) => c.match(/[\d.]+/g)!.map(Number)
      const at = (name: string) => [...document.querySelectorAll('td button')].find((e) => e.textContent === name)!
      const [off, on] = [getComputedStyle(at('Not paid')), getComputedStyle(at('Packed'))]
      return [[rgb(off.color), rgb(off.backgroundColor)], [rgb(on.color), rgb(on.backgroundColor)], [rgb(getComputedStyle(document.body).backgroundColor)]]
    })
    const light = (c: number[]) => { const [r, g, b] = c.map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! }
    const contrast = (a: number[], b: number[]) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)
    expect(mine![1]![3]).toBe(0) // what is behind it is the page
    const [faint, plain] = [contrast(mine![0]!, page![0]!), contrast(others![0]!, others![1]!)]
    expect(faint).toBeGreaterThanOrEqual(4.5)
    expect(faint).toBeLessThan(plain)
  }, { colorScheme }))

  test('a form says what it adds, to who sees it and to who hears it', () => on(async (tab) => {
    expect(await tab.locator('form h2').allTextContents()).toEqual(['Add a plant', 'Add an order'])
    for (const name of ['Add a plant', 'Add an order']) expect(await tab.getByRole('form', { name, exact: true }).getByRole('heading', { name, exact: true }).count()).toBe(1)
  }))

  // The page is in English, and the server says it is Dutch: only what the page says of itself and who reads it count.
  for (const [locale, day] of [['en-GB', '2 Mar 2026'], ['en-US', 'Mar 2, 2026'], ['de-DE', 'Mar 2, 2026']]) test(`a day for a reader with ${locale}, and never anything else before it`, () => on(async (tab) => {
    expect(await tab.evaluate(() => [...document.querySelectorAll('time')].map((t) => [t.getAttribute('datetime'), t.textContent]))).toEqual([['2026-03-02', day!]])
    await press(tab, 'Packed').click()
    expect(await tab.evaluate(() => (window as any).said)).toEqual([day])
  }, { locale, timezoneId: 'America/Los_Angeles' }))
})

const LOOK = ['build', 'app.given', '--to', 'svelte', '--out', 'out', '--look']
test.skipIf(!open)('given build --look: one may be off where it changes nothing, and nowhere else', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), APP)
  const r = given(LOOK, at)
  expect([r.code, r.err]).toEqual([0, ''])
  const PACKED = /aria-disabled=\{order\.stage === "packed"\} onclick=\{order\.stage === "packed" \? undefined : /
  const said: [string, number, boolean][] = []
  for (const [what, to] of [['never off', 'onclick={'], ['off for the others', "aria-disabled={order.stage !== 'packed'} onclick={order.stage !== 'packed' ? undefined : "], ['off for a new one as well', "aria-disabled={order.stage !== 'sent'} onclick={order.stage !== 'sent' ? undefined : "]] as const) {
    const d = copied(at, dir())
    const path = join(d, 'out/Orders.svelte')
    const was = readFileSync(path, 'utf8')
    expect(was).toMatch(PACKED)
    writeFileSync(path, was.replace(PACKED, () => to))
    const x = given(LOOK, d)
    said.push([what, x.code, /the button "Packed" can't be pressed/.test(x.err + x.out)])
  }
  expect(said).toEqual([['never off', 0, false], ['off for the others', 1, true], ['off for a new one as well', 1, true]])
}, 600_000)

// Letters from everywhere: accents, Greek, Japanese, a picture made of several, words that go from right to left, and the signs that
// some language reads as its own. In quotes all of them are what was written, for every target. A name can't have them, and is told so.
import { afterAll, describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { build, check, now, read, ReadError, readIn, says } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser } from './tab'
import { LETTERS } from './texts'

const open = await browser()
afterAll(async () => { await open?.close() }, 60_000)

test('are read, hold, and are said back the same', () => {
  const s = read(LETTERS)
  const all = (x: typeof s) => says(x).map((l) => l.replace(/^When statement \d+/, 'When it')).sort() // which are numbered anew
  expect(all(read(now(s)))).toEqual(all(s))
  expect(check(s).filter((c) => c.status !== 'holds').map((c) => c.title)).toEqual([])
})
// Postgres and MySQL have to be there for this, so theirs is in databases.test.ts.
for (const target of ['typescript', 'svelte', 'blood', 'sqlite']) test(`${target} does what they say`, () => {
  const r = build(read(LETTERS), target, dir())
  expect([r.wrong, r.untried]).toEqual([undefined, undefined])
  expect(r.cases).toBeGreaterThan(1000)
}, 120_000)

test('someone reads on the page what was written', async () => {
  const at = dir()
  build(read(LETTERS), 'svelte', at)
  for (const f of readdirSync(at).filter((f) => f.endsWith('.svelte'))) expect([f, compile(readFileSync(join(at, f), 'utf8'), { filename: f }).warnings.map((w) => w.message)]).toEqual([f, []])
  const tab = await open?.newPage({ viewport: { width: 1000, height: 800 } })
  if (!tab) return
  const html = await pageOf(at)
  const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html' } }) })
  const odd: string[] = []
  tab.on('pageerror', (e) => odd.push(e.message))
  const text = (what: string) => tab.locator(what).allTextContents()
  const press = (name: string) => tab.getByRole('button', { name, exact: true }).nth(0).click()
  try {
    await tab.goto(site.url.href)
    expect(await tab.title()).toBe('Café Größe — 日本 & <Ωμέγα> {x}')
    expect(await tab.evaluate(() => document.querySelector('meta[name=description]')!.getAttribute('content'))).toBe('Ψωμί, 寿司 & <שלום> {x} ${y}')
    expect((await text('h1')).map((x) => x.trim())).toEqual(['Café Größe — 日本 & <Ωμέγα> {x}'])
    expect((await text('h2')).map((x) => x.trim())).toEqual(expect.arrayContaining(['Neues für heute: Süßes & <寿司>', '日本語']))
    expect(await text('p')).toContain("Ça va? שלום עולם 👩‍👩‍👧 <b>fett</b> & {nicht} ${so} $x `ah` \\ 'ja'")
    expect((await text('a')).map((x) => x.trim())).toEqual(expect.arrayContaining(['עזרה & {x}', 'Über uns & {日本}', 'Neues für heute: Süßes & <寿司>', '日本語']))
    expect(await text('main b')).toEqual([]) // nothing of it became a tag
    const title = () => tab.locator('main li input').nth(0).inputValue()
    await press('Größe ändern 👩‍👩‍👧')
    expect(await title()).toBe('Ελιά ñ ß {x} <b> $1')
    await press('日本')
    expect(await title()).toBe('日本 <{ß}>')
    await press('寿司')
    expect(await title()).toBe('寿司')
    await press('Heiß {🔥}')
    for (let i = 0; i < 3; i++) await press('Größe ändern 👩‍👩‍👧')
    expect((await text('[role=alert]')).join('').trim()).toBe('Zu viel: ναι & <b> {x} 日本 \\ $1.')
    await press('Neu ✎ {ß}')
    await tab.locator('form input').nth(0).fill("Straße 'ß' \\ `Ωμέγα`")
    await tab.locator('form button[type=submit], form button:not([type])').nth(0).click()
    expect((await text('[role=alert]')).join('')).toContain("Größe ändern: 👩‍👩‍👧 “שלום” <i> & {this} $1 $$ ${it} `x` \\ 'ok'.")
    expect(odd).toEqual([])
  } finally { await tab.close(); await site.stop(true) }
}, 120_000)

describe('a name with such a letter is refused, whole, and never kept in pieces', () => {
  const DISH = 'A dish has a name.\n'
  for (const [text, word] of [
    ['A café has a name.', 'café'], ['A dish has a größe.', 'größe'], ['A dish has a course of soup or crêpe.', 'crêpe'], ['A 寿司 has a name.', '寿司'], ['A שלום has a name.', 'שלום'],
    ['A dish has a 👩‍👩‍👧 flag.', '👩‍👩‍👧'], [`${DISH}Get dishes with name equals "é" as heiße dishes.`, 'heiße'], [`${DISH}Show dishes as a list with namé.`, 'namé'],
    [`${DISH}Get dishes as good dishes.\nInstead of statement 2, get dishes as größe.`, 'größe'], [`${DISH}Please remove every dish that is très-bon.`, 'très-bon'], ['Given users from @db.café.', 'café'],
  ] as const) test(word + ' in ' + text.split('\n').at(-1), () => {
    for (const how of [{}, { clear: true }] as const) expect(() => readIn({ '/x/app.given': `${text}\n` }, '/x/app.given', how)).toThrow(`the word "${word}" has a letter that a name can't have`)
  })
  test('but not in a reason, or in what is not settled', () => {
    expect(says(read(`${DISH}Only remove a dish when its name is "é" because crêpes are größer.\nNot settled: Größe?.`))).toEqual(['A dish has a name.', 'Only remove a dish when its name equals "é".', 'Not settled: Größe?.'])
  })
  test('an arrow is no name', () => expect(() => read(`${DISH}Get dishes as →.`)).toThrow('has a sign that a name can\'t have'))
  test('an address can\'t have one', () => expect(() => read(`${DISH}Show a page called "Café" at "/café".`)).toThrow("has something in it that an address can't have"))
})

test('wherever one of them ends up in a program, it is read or refused, and never stops Given', () => {
  const texts = [LETTERS, ...['timer', 'orders', 'weather', 'kanban', 'team', 'repairs'].map((n) => readFileSync(`samples/${n}.given`, 'utf8'))].map((t) => t.split('\n').filter((l) => l && !l.startsWith('#')))
  let seed = 5
  const some = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
  for (let i = 0; i < 500; i++) {
    const lines = [...texts[some(texts.length)]!], at = some(lines.length), line = [...lines[at]!]
    line.splice(some(line.length), some(2), ['é', 'ß', 'Ω', '日', '👩‍👩‍👧', 'ש', '—', '→', '“', '”', '’', '…', '\u00a0', '\u200b', '½', '€'][some(16)]!)
    lines[at] = line.join('')
    for (const how of [{}, { clear: true }] as const) try { readIn({ '/x/app.given': lines.join('\n') }, '/x/app.given', how) } catch (e) { if (!(e instanceof ReadError)) throw new Error(`${lines[at]}: ${(e as Error).message}`) }
  }
}, 120_000)

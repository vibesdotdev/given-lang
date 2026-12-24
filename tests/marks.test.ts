// A colour that means something: "Overdue repairs are red." It is a word as well as a colour, and a page that says it of the wrong ones is caught.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { about_, ask, copied, given, givenToo, read, units, type Code } from './given'
import { dir } from './helpers'
import { browser } from './tab'

const SAID = `A repair has a bike, a problem, an overdue flag and an urgent flag.
Given repairs whose overdue equals true as overdue repairs.
Given repairs whose urgent equals true as urgent repairs.
Show repairs as a list with bike and problem.
`
const place = (text: string) => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  return at
}
const clearly = (more: string) => { const at = place(SAID + more); const r = given(['fmt', 'app.given'], at); return [r.err, readFileSync(join(at, 'app.given'), 'utf8').trimEnd().split('\n').at(-1)] }
const svelte = (text: string, file: string) => units(read(text), 'svelte').find((f) => f.path === file)!.text

describe('it is read', () => {
  for (const c of ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'grey']) test(c, () => expect(clearly(`Overdue repairs are ${c}.`)).toEqual(['', `Overdue repairs are ${c}.`]))
  for (const s of ['Repairs that are overdue are red.', 'Show overdue repairs in red.', 'Highlight overdue repairs in red.', 'Overdue repairs should be red.', 'Mark repairs that are overdue in red.', 'Overdue repairs should be shown in red.']) {
    test(`${s} is put more clearly`, () => expect(clearly(s)).toEqual(['', 'Overdue repairs are red.']))
  }
})

describe('it is refused, with what would do', () => {
  const cases: [string, string, RegExp][] = [
    ['all of them', 'Repairs are red.', /all repairs would be the same colour[^]*Overdue repairs are red/],
    ['a shade that has no meaning', 'Overdue repairs are teal.', /teal can't mean something[^]*red, orange, yellow, green, blue, purple and grey/],
    ['ones without a name', 'Repairs in the yard are red.', /I don't know which repairs these are[^]*Late repairs are red/],
    ['twice', 'Overdue repairs are red.\nOverdue repairs are blue.', /statement 5 already says what colour overdue repairs are[^]*Instead of statement 5, overdue repairs are blue/],
    ['what no list shows', 'A van has a plate and a broken flag.\nGiven vans whose broken equals true as broken vans.\nBroken vans are red.', /no list on the page shows vans[^]*Show vans as a list/],
  ]
  for (const [what, more, why] of cases) test(what, () => { const r = given(['check', 'app.given'], place(SAID + more)); expect(r.code).toBe(1); expect(r.err).toMatch(why) })
})

describe('what is written', () => {
  const MARKS = /\{#if \$overdueRepairs\.some\(\(x\) => x\.id === repair\.id\)\}\{' '\}<span class="mark red">Overdue<\/span>\{\/if\}/g
  for (const way of ['a list', 'cards', 'a table']) for (const first of ['bike and problem', 'overdue and problem']) test(`a word as well as a colour, once, in ${way} with ${first}`, () => {
    expect(svelte(`${SAID.replace('a list with bike and problem', `${way} with ${first}`)}Overdue repairs are red.`, 'Repairs.svelte').match(MARKS)).toHaveLength(1)
  })
  test('in a list of only those, every line has it', () => expect(svelte(`${SAID}Show overdue repairs as a list with bike.\nOverdue repairs are red.`, 'OverdueRepairs.svelte')).toMatch(/\{repair\.bike\}\{' '\}<span class="mark red">Overdue<\/span><\/span>/))
  test('on the page of each it is said beside the name', () => {
    const paged = `${SAID}Each repair has a page at "/repairs/" followed by its id.\n`
    expect(svelte(`${paged}Overdue repairs are red.`, 'PageRepair.svelte')).toMatch(/<h1[^>]*>.*\{#if \$overdueRepairs\.some\(\(x\) => x\.id === repair\.id\)\}\{' '\}<span class="mark red">Overdue<\/span>\{\/if\}<\/h1>/)
    expect(svelte(paged, 'PageRepair.svelte')).not.toContain('mark')
  })
  test('a page without one is as it was', () => expect(svelte(SAID, 'Repairs.svelte')).not.toContain('mark'))
})

describe('it can be read', () => {
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05 }
  const contrast = (a: string, b: string) => Math.max(light(a), light(b)) / Math.min(light(a), light(b))
  const HUES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'grey']
  const wrong = (css: string) => {
    const all = Object.fromEntries([...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)].map((m) => [m[1]!, [m[2]!, m[3]!]]))
    return HUES.flatMap((h) => ['paper', 'card'].flatMap((on) => [0, 1].map((i) => ({ h, on, i, n: contrast(all[h]![i]!, all[on]![i]!) })))).filter((x) => x.n < 4.5)
  }
  test('on a page that nobody said anything of', () => expect(wrong(readFileSync('targets/svelte/files/page.css', 'utf8'))).toEqual([]))
  test('on a page of any colour', () => {
    const spec = read(SAID + HUES.map((h) => `Get repairs with bike equals "${h}" as ${h}ish repairs.\n${h}ish repairs are ${h}.\n`).join(''))
    for (const on of ['white', 'cream', 'yellow', 'grey', 'red', 'orange', 'green', 'navy', 'black', 'pale pink', 'very dark purple', 'dark red', 'teal']) {
      const css = ask<{ files: Code[] }>({ ask: 'write', ...about_(spec), to: 'svelte', look: `The background is ${on}.` }).files.find((f) => f.path === 'look.css')!.text
      expect([on, wrong(css)]).toEqual([on, []])
    }
  })
})

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
const MORE = 'Overdue repairs are red.\nUrgent repairs are orange.\nEach repair has a checkbox for overdue.\nEach repair has an "Urgent" button to mark that repair as urgent.\nShow a form to add a repair with bike, problem and overdue.\n'
const MARK = /\{#if \$overdueRepairs[^}]*\}\{' '\}<span class="mark red">Overdue<\/span>\{\/if\}/
const MISTAKES: [string, RegExp, string][] = [
  ['leaves the word out', MARK, ''], ['says it of all of them', MARK, '{\' \'}<span class="mark red">Overdue</span>'],
  ['says it of the others', /\{#if \$overdueRepairs\.some/, '{#if !$overdueRepairs.some'], ['mixes two of them up', /\{#if \$overdueRepairs\.some/, '{#if $urgentRepairs.some'],
  ['has the colour and not the word', MARK, '{#if $overdueRepairs.some((x) => x.id === repair.id)}<span class="mark red"></span>{/if}'],
]
const LOOK = ['build', 'app.given', '--to', 'svelte', '--out', 'out', '--look']
// A box and a button here have the same words as the marks, which must not be taken for them.
test.skipIf(!open)('a page that says it of the wrong ones is caught', async () => {
  const at = place(SAID + MORE)
  const r = given(LOOK, at)
  expect([r.code, r.err]).toEqual([0, ''])
  const missed: string[] = []
  for (const [what, from, to] of MISTAKES) {
    const d = copied(at, dir())
    const path = join(d, 'out/Repairs.svelte')
    const was = readFileSync(path, 'utf8')
    const wrong = was.replace(from, () => to)
    if (wrong === was) { missed.push(`${what}: nothing to change`); continue }
    writeFileSync(path, wrong)
    const b = await givenToo(LOOK, d)
    if (!/should (not )?say "Overdue"/.test(b.err)) missed.push(`${what}: ${b.out.slice(-200)}${b.err}`)
  }
  expect(missed).toEqual([])
}, 600_000)

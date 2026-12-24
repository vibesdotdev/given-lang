// Code is held to every rule right where it begins to refuse, however far that is, and not only as far as the smallest situations go.
import { describe, expect, test } from 'bun:test'
import { build, given, hold, read, TARGETS, write } from './given'
import { dir, lock } from './helpers'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SHOP = `A customer has a name and a limit number.
A repair belongs to a customer and has a stage of waiting, started or ready and a cost number and a due date.
Whenever a customer is removed, remove repairs with customer equals that customer.
Get repairs with stage equals started as repairs in progress.
Today is the day in "UTC".
Get repairs whose due is before today as late repairs.`
/** What a rule says when it refuses stays the same, or code that is one off would be found by its words. */
const shop = (rule: string) => read(`${SHOP}\n${rule}\nWhen statement 7 refuses, say "No".`)

const RULES: [string, (n: number) => string, number[]][] = [
  ['more than that many', (n) => `Never allow more than ${n} repairs in progress.`, [2, 4, 10, 50, 1000]],
  ['that many of each', (n) => `Never allow more than ${n} repairs in progress per customer.`, [4]],
  ['fewer than that many', (n) => `Only add a repair when the number of repairs in progress is less than ${n}.`, [4, 20]],
  ['at least that many', (n) => `Only remove a customer when the number of its repairs in progress is at least ${n}.`, [4]],
  ['an amount', (n) => `Never allow repairs with cost more than ${n}.`, [100, 5000000]],
  ['an amount somewhere else', (n) => `Never allow repairs whose cost is more than their customer's limit plus ${n}.`, [7]],
  ['days', (n) => `Never allow repairs whose due is after ${n} days after today.`, [30]],
]
describe('every rule is tried on both sides of its edge', () => {
  for (const [name, rule, ns] of RULES) for (const n of ns)
    test(`${name}: ${n}`, () => {
      const right = shop(rule(n)), d = dir()
      write(right, 'typescript', d)
      const h = hold(right, 'typescript', d)
      expect([h.wrong, h.missed]).toEqual([undefined, undefined])
      expect(h.cases).toBeLessThan(5100)
      for (const by of n === 1000 ? [1] : [1, -1]) {
        const off = dir()
        write(shop(rule(n + by)), 'typescript', off)
        expect(hold(right, 'typescript', off).wrong).toBeDefined()
      }
    }, 120_000)
  for (const to of ['svelte', 'sqlite'])
    test(`and for ${to}`, () => {
      const right = shop(RULES[0][1](5)), off = dir()
      write(shop(RULES[0][1](6)), to, off)
      expect(hold(right, to, off).wrong).toContain('expected it to be refused')
    }, 120_000)
})

test('a rule that is never the one to refuse is named, and "all" is not said then, nor the next time', () => {
  const at = dir(), l = lock()
  const text = `${SHOP}\nNever allow more than 2 repairs in progress.\nNever allow more than 5 repairs in progress.`
  const missed = ['statement 8: I found nothing that it refuses, and the closest I came was refused by something else: statement 7']
  const b = build(read(text), 'typescript', at, l)
  expect([b.wrong, b.missed]).toEqual([undefined, missed])
  const again = build(read(text), 'typescript', at, l)
  expect([again.unchanged, again.missed]).toEqual([true, missed])

  const app = dir()
  mkdirSync(app)
  writeFileSync(join(app, 'app.given'), text)
  expect(given(['add', 'typescript', 'app.given'], app, { GIVEN_TARGETS: TARGETS }).code).toBe(0)
  const said = given(['build', 'app.given'], app, { GIVEN_TARGETS: TARGETS })
  expect(said.code).toBe(0)
  expect(said.out).toMatch(/behaves as the sentences say in the \d+ changes tried\n.*could go unnoticed here:\n\s+statement 8: /)
}, 120_000)

test('a rule that says no more than a link does is not in the way of "all"', () => {
  const text = `${SHOP.replace(/Whenever .*\n/, '')}\nOnly remove a customer when it has no repairs.`
  expect(build(read(text), 'typescript', dir(), lock()).missed).toBeUndefined()
}, 60_000)

test('a rule that another one always refuses for as well is named with that one', () => {
  const text = `A workshop has a places number.\nA signup belongs to a workshop.\nGet workshops with fewer signups than places as open workshops.\nOnly add a signup when its workshop is in open workshops.\nWhenever a workshop is removed, remove that workshop's signups.\nNever allow workshops with more signups than places.`
  expect(build(read(text), 'typescript', dir(), lock()).missed).toEqual(['statement 4: everything it refused is refused by something else as well: statement 6'])
}, 60_000)

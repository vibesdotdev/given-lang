// What is around a part is held to the sentences too: each of these breaks it in the target, and has to be found.
import { expect, test as every } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { copied, given, TARGETS } from './given'
import { app, CALENDAR, drawn, NO_BROWSER, TABLE } from './parts'

const test = every.skipIf(NO_BROWSER)
/** What is around a part, broken: [what is written instead of what, what is said]. */
const AROUND: Record<string, [string, string, string, RegExp]> = {
  'a move that is refused leaves it where it was dropped': ['files/hands.ts', "held.e.style.translate = held.e.style.zIndex = ''", '', /refused: it should look as it did before, and "Ada" is somewhere else/],
  'a move does nothing': ['files/hands.ts', 'await asks.put(id, what)', '', /should be \d, and the page keeps/],
  'the keyboard can\'t get to it': ['files/hands.ts', 'if (e.tabIndex < 0) e.tabIndex = 0', 'e.tabIndex = -1', /the keyboard can't get to it/],
  'nobody is told why': ['patterns/app.svelte', ' role="alert"', '', /nobody is told why/],
}
for (const [what, [file, from, to, says]] of Object.entries(AROUND)) test(`table, around it: ${what}`, () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  x.to = broken(x.at, file, from, to)
  const r = x.run('make')
  if (process.env.SAY) console.log(`${what}\n${r.err}`)
  expect(r.code).toBe(1)
  expect(r.err).toMatch(says)
}, 40_000)
function broken(at: string, file: string, from: string, to: string) {
  copied(resolve(TARGETS, 'svelte'), join(at, 'svelte'))
  copied(resolve(TARGETS, 'typescript'), join(at, 'typescript'))
  const path = join(at, 'svelte', file)
  const text = readFileSync(path, 'utf8')
  if (!text.includes(from)) throw new Error(`There is no "${from}" in ${file}`)
  writeFileSync(path, text.replaceAll(from, () => to))
  return './svelte'
}
test('calendar, around it: nobody is told why a day is refused', () => {
  const x = app(CALENDAR, 'workouts.svelte', drawn('calendar'))
  expect(x.run('make').err).toBe('')
  x.to = broken(x.at, 'patterns/app.svelte', ' role="alert"', '')
  expect(x.run('make').err).toMatch(/nobody is told why/)
}, 60_000)
test('a page without its part is not what the sentences say', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  expect(x.run('make').code).toBe(0)
  x.to = broken(x.at, 'patterns/component.drawn.svelte', ' data-given-part="«attr part»"', '')
  expect(x.run('build', '--look').err).toContain('the part that shows guests is not on the page')
}, 60_000)
test('every program that is run because of a target is said, also the one that reads parts', () => {
  const x = app(TABLE, 'guests.svelte')
  expect(given(['add', 'svelte', 'app.given'], x.at).out).toContain('given make, and build with a part of your own: node ./part.mjs')
})

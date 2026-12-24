// Whatever people call something, it may be a name that the written code uses itself, or a word that JavaScript keeps. Ours give way, and theirs stays.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compile } from 'svelte/compiler'
import { given, read, ReadError } from './given'
import { dir } from './helpers'

const small = (target: string) => readFileSync(`targets/${target}/patterns/small.txt`, 'utf8')
const named = (target: string, what: string) => new RegExp(`^${what} = (.*)$`, 'm').exec(small(target))![1]!.split(' ')
/** keepPlace is what "keep place" becomes, and PAGES is one word. */
const said = (x: string, between: string) => x.replace(/(?<=[a-z])([A-Z])/g, `${between}$1`).toLowerCase()
const every = (between: string) => [...new Set(['typescript', 'svelte'].flatMap((t) => [...named(t, 'reserved'), ...named(t, 'ours')]).map((x) => said(x, between)))]
const reads = (text: string) => { try { read(text); return true } catch (e) { if (e instanceof ReadError) return false; throw e } }
const PLAIN = 'A line has a price number.\n'
const APPS: [string, string, (word: string, i: number) => string, string?][] = [
  ['a number', ' ', (w) => `Get the total price of lines as ${w}.\nShow the ${w}.`, PLAIN],
  ['a set', ' ', (w, i) => `Get lines with price more than ${i} as ${w}.\nShow ${w} as a list with price.\nEach line in ${w} has a "Drop ${i}" button to remove that line.`, PLAIN],
  ['a set, where something is hidden', ' ', (w, i) => `Get lines with price more than ${i} as ${w}.\nShow ${w} as a list with price.`, 'A user has a name.\nGiven the signed-in user as me.\nA line has a price number and belongs to a user.\nWhenever a user is removed, remove lines with user equals that user.\nOnly show a line when its user is me.\n'],
  ['a set, where days are counted', ' ', (w, i) => `Get lines whose due is ${['before today', `within the next ${i + 1} days`, `on or after ${i + 1} months before today`, 'this week', 'last month', 'next year'][i % 6]} as ${w}.\nShow ${w} as a list with price.`, `${PLAIN}A line has a due date.\nGet lines where the number of days from their due to today is more than 3 as those long ago.\nShow those long ago as a list with price.\n`],
  ['a field', '-', (w) => `A line has a ${w} number.\nGet the total ${w} of lines as sum of ${w}.`],
  ['a thing', '-', (w, i) => `A ${w} has a note.\nShow ${w} as a list with note.\nShow a form to add a ${w} with note.\nEach ${w} has a "Drop ${i}" button to remove that ${w}.\nShow a form to change a ${w} with note.`],
  ['a page', ' ', (w, i) => `There is a page called "${w}" at "/p${i}".`, `${PLAIN}Show lines as a list with price.\n`],
]

/** What this says, built, and every file of it a file that Svelte and TypeScript can read. */
function made(text: string): string {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), text)
  const r = given(['build', 'app.given', '--to', 'svelte', '--out', 'out', '--even-if-unsure'], at)
  expect(r.err).toBe('')
  expect(r.out).toMatch(/behaves as the sentences say in all \d+ changes tried/)
  for (const f of readdirSync(join(at, 'out')).filter((x) => x.endsWith('.svelte'))) compile(readFileSync(join(at, 'out', f), 'utf8'), { filename: f })
  writeFileSync(join(at, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'esnext', module: 'preserve', strict: true, noUncheckedIndexedAccess: true, noUnusedLocals: true, lib: ['esnext', 'dom', 'dom.iterable'], types: [], typeRoots: [resolve('node_modules/@types')], noEmit: true }, include: ['out/logic/**/*.ts'] }))
  expect(Bun.spawnSync([process.execPath, 'x', '--package', 'typescript@6.0.3', 'tsc', '-p', at]).stdout.toString()).toBe('')
  return at
}
describe('what is called the same as something of ours, or as a word of JavaScript', () => {
  for (const [what, between, app, before = ''] of APPS) test(`can be ${what}`, () => {
    // Those that a sentence can name something with at all, in apps of so many. One that is too like another, as "show" and "shows", goes in the next.
    const some = every(between).filter((w) => reads(before + app(w, 1)))
    if (process.env.SHOW) console.log(what, some.length, 'not:', every(between).filter((w) => !some.includes(w)).join(' '))
    expect(some.length).toBeGreaterThan(150)
    for (let left = some; left.length;) {
      let text = before
      const later: string[] = []
      let n = 0
      for (const w of left) if (n < 40 && reads(text + app(w, n))) text += `${app(w, n++)}\n`; else later.push(w)
      if (later.length === left.length) throw new Error(`nothing can be called ${left}`)
      left = later
      made(text)
    }
  }, 120_000)
  // Pressed for one of two, it removed both.
  test('an other is told from another', () => { made('An other has a note.\nAn another has a note.\nShow others as a list with note.\nEach other in others has a "Drop" button to remove that other.\nEach another in anothers has a "Leave" button to remove that another.\nShow anothers as a list with note.') }, 60_000)
})

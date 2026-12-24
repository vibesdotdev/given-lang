// Whatever people call something, it may be a name that the written code uses itself, or a word that JavaScript keeps. Ours give way, and theirs stays.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compile } from 'svelte/compiler'
import { given, own, read, ReadError } from './given'
import { dir } from './helpers'
import { hidden } from './hidden'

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
test('every name that a page brings in from our own files is known to be ours', () => {
  const ours = named('svelte', 'ours')
  const brought = [...small('svelte').matchAll(/«bring "(\w+)" from "\w+"»/g)].map((m) => m[1]!)
  expect(brought).toContain('inWords')
  expect(brought.filter((x) => !ours.includes(x))).toEqual([])
})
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

/** Every word that is code in a pattern, and all that a file of a target gives to others. Taken from what is there, so a new one is in it by itself. */
function words(): string[] {
  const out = new Set(['other', 'another'])
  for (const t of ['typescript', 'svelte']) {
    for (const f of readdirSync(`targets/${t}/files`)) for (const m of readFileSync(`targets/${t}/files/${f}`, 'utf8').matchAll(/^export (?:async )?(?:const|let|function\*?|class|type|interface) (\w+)/gm)) out.add(m[1]!)
    for (const f of readdirSync(`targets/${t}/patterns`).filter((x) => /\.(ts|svelte|txt)$/.test(x))) {
      let text = readFileSync(`targets/${t}/patterns/${f}`, 'utf8')
      if (f === 'small.txt') text = text.split('\n').filter((l) => !l.startsWith('#')).map((l) => l.replace(/^[\w. ]+ = /, '')).join('\n')
      const code = text.replace(/«bring "(\w+)"[^»]*»/g, ' $1 ').replace(/«[^«»]*»/g, '§').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*|<!--[\s\S]*?-->/g, ' ').replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, ' ')
      for (const m of code.matchAll(/(?<![.\w§$])[A-Za-z_]\w*(?![\w§])/g)) out.add(m[0])
    }
  }
  return [...out]
}

describe('no name hides another of the same name', () => {
  test('and one that does is found', () => {
    expect(hidden('a.ts', "import { lines } from './lines'\nlines.remove((other) => lines.some((other) => other.id === 1))")).toEqual(['a.ts: other'])
    expect(hidden('a.svelte', "<script lang=\"ts\">\n  import { line } from './line'\n</script>\n{#each $line as line (line.id)}{line.id}{/each}")).toEqual(['a.svelte: line'])
  })
  // These are as they are in every app, so what is in them can't meet anything.
  const files = new Set(['typescript', 'svelte'].flatMap((t) => readdirSync(`targets/${t}/files`)))
  const LISTED = `${PLAIN}Show lines as a list with price.\n`
  const MORE: typeof APPS = [
    ...APPS,
    ['a set that a button on one removes', ' ', (w, i) => `Get lines with price more than ${i} as ${w}.\nEach line has a "Clear ${i}" button to remove ${w}.`, LISTED],
    ['a set that a button removes', ' ', (w, i) => `Get lines with price more than ${i} as ${w}.\nShow a "Clear ${i}" button to remove ${w}.`, PLAIN],
    ['a set that is counted for each', ' ', (w, i) => `Get lines with price more than ${i} as ${w}.\nWhenever a line is removed from ${w}, if the number of ${w} is at least 1, add a log with price equals the number of ${w}.`, `${PLAIN}A log has a price number.\n`],
  ]
  for (const [what, between, app, before = ''] of MORE) test(`where it is ${what}`, () => {
    const all = [...new Set([...every(between), ...words().map((x) => said(x, between).replaceAll('_', between)), 'line'])].filter((w) => reads(before + app(w, 1)))
    expect(all.length).toBeGreaterThan(300)
    const wrong: string[] = []
    for (let left = all; left.length;) {
      let text = before
      const later = left.slice(60)
      let n = 0
      // Half of them at a time where they don't go together, as asking for each one takes longer than all the rest.
      const add = (some: string[]): void => {
        const more = some.map((w, i) => `${app(w, n + i)}\n`).join('')
        if (reads(text + more)) { text += more; n += some.length } else if (some.length === 1) later.push(some[0]!)
        else { add(some.slice(0, some.length >> 1)); add(some.slice(some.length >> 1)) }
      }
      add(left.slice(0, 60))
      if (later.length === left.length) throw new Error(`nothing can be called ${left}`)
      left = later
      for (const f of own(text, 'svelte')) if (/\.(ts|svelte)$/.test(f.path) && !files.has(f.path.split('/').at(-1)!)) { wrong.push(...hidden(f.path, f.text)); if (f.path.endsWith('.svelte')) compile(f.text, { filename: f.path }) }
    }
    expect(wrong).toEqual([])
  }, 120_000)
})

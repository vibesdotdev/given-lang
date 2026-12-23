// The part of Given that is written in Blood, held to the same answers as the part written in TypeScript.
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { build, checkAll } from '../src/build'
import { lower } from '../src/core'
import { canonical, type Spec } from '../src/ir'
import { FORMS, ReadError, read, sentences } from '../src/read'
import { sayerOf } from '../src/say'
import { bloodPath } from '../src/targets/blood.try'
import { external } from '../src/targets/external'
import { dir, lock } from './helpers'
import { worked } from './random'

const program = `${dir()}-given`
beforeAll(() => {
  const p = Bun.spawnSync([bloodPath(), 'build', 'given.main', `-o=${program}`], { cwd: 'blood', stderr: 'pipe', stdout: 'pipe' })
  if (p.exitCode) throw new Error(p.stdout.toString() + p.stderr.toString())
}, 60_000)

const text = (name: string) => readFileSync(`samples/${name}.given`, 'utf8')
type Said = { title: string; status: string; story?: string[]; situations?: number; changes?: number; partial?: boolean; needs?: string[]; idle?: string[]; blame?: string[] }
const inBlood = (spec: Spec, upto: number): Said[] => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'check', program: lower(spec), upto })), stdout: 'pipe', stderr: 'pipe' })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString()).results
}
const slim = (r: Said): Said => (r.status === 'holds'
  ? { title: r.title, status: r.status, situations: r.situations, changes: r.changes, partial: r.partial, needs: r.needs!.map(String), idle: (r.idle ?? []).map(String) }
  : { title: r.title, status: r.status, story: r.story, blame: r.blame!.map(String) })
function same(spec: Spec, upto = 2): number {
  const ours = checkAll(spec, lock(), upto).filter((c) => !c.title.startsWith('Example')).map((c) => slim({ title: c.title, ...c.result } as unknown as Said))
  expect(inBlood(spec, upto).map(slim)).toEqual(ours)
  return ours.filter((r) => r.status === 'broken').length
}

describe('the machine', () => {
  for (const name of ['todo', 'chat', 'weather', 'payment', 'stock', 'team', 'booking', 'timer'])
    test(`does the same with ${name}`, async () => {
      expect((await build(read(text(name)), external(program), dir(), lock(), 2)).agrees!.wrong).toBeUndefined()
    }, 60_000)
})

describe('the checker', () => {
  for (const name of ['team', 'weather', 'cart', 'timer', 'orders', 'poll'])
    test(`tries the same situations of ${name}, and finds the same`, () => void same(read(text(name))), 60_000)
  test('tells the same story of what goes wrong, whichever sentence is missing', () => {
    let broken = 0
    for (const name of ['library', 'notes', 'blog', 'todo', 'timer']) {
      const lines = text(name).split('\n').filter((l) => l && !/^(#|For example|Show)/.test(l))
      lines.forEach((_, i) => {
        let spec
        try { spec = read(lines.filter((_, k) => k !== i).join('\n')) } catch { return }
        broken += same(spec)
      })
    }
    expect(broken).toBeGreaterThan(10)
  }, 60_000)
  test('loops, and sentences that disagree', () => {
    const base = 'A lamp has an on flag and a count number.\n'
    expect(same(read(`${base}Get lamps with on equals true as lit lamps.\nWhenever a lamp is added to lit lamps, set on of that lamp to false.\nWhenever a lamp is removed from lit lamps, set on of that lamp to true.`))).toBe(1)
    expect(same(read(`${base}Whenever a lamp is added, set count of that lamp to 1.\nWhenever a lamp is added, set count of that lamp to 2.`))).toBe(1)
  })
  test('programs made at random', () => { for (let i = 200; i < 215; i++) same(read(worked(i)), 1) }, 60_000)
})

// ---- reading

type Files = Record<string, string>
const plainly = (x: unknown) => canonical(JSON.parse(JSON.stringify(x)))
const ours = (files: Files, path: string): unknown => {
  try {
    const spec = read(files[path]!, path, (said, from) => {
      const key = new URL(said.endsWith('.given') ? said : `${said}.given`, `file://${from}`).pathname
      if (!(key in files)) throw new Error('no such file')
      return { key, source: files[key]! }
    })
    const sayer = sayerOf(spec)
    return { statements: spec.statements.map((s) => ({ ...s, says: s.meanings.map((m) => sayer.say(m)) })), program: lower(spec) }
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    return { trouble: { n: e.n, line: e.line, message: e.message, hint: e.hint, file: e.file } }
  }
}
const theirs = (files: Files, path: string): unknown => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'read', path, files: Object.entries(files).map(([path, text]) => ({ path, text })) })), stdout: 'pipe', stderr: 'pipe', timeout: 5000 })
  if (p.exitCode !== 0) throw new Error(`${p.stderr} for ${files[path]}`)
  return JSON.parse(p.stdout.toString())
}
/** Both make the same of it: what it means, how it is said back and its published form, or why it can't be read. */
function readsSame(files: Files, path = Object.keys(files)[0]!): boolean {
  const [a, b] = [ours(files, path), theirs(files, path)]
  if (plainly(a) !== plainly(b)) expect(b).toEqual(JSON.parse(JSON.stringify(a)))
  return 'statements' in (a as object)
}
/** Texts with words taken out, put in, swapped and changed, the same ones every time. */
function* scrambled(texts: string[][], seed: number, count: number): Generator<string[]> {
  let s = seed
  const upTo = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
  const words = [...new Set(texts.flat().flatMap((x) => x.split(' ')))].concat(['and', 'or', 'not', 'their', 'its', 'that', 'is', 'my', '0', '1.5', '99999999999999999999', '2026-02-30', '2026-12-23', 'empty', '"', ',', '.', 'é', '’s', 'constructor', 'id', 'number of', 'because', '-3', 'another', 'plus', 'times', 'divisible by 3'])
  for (let k = 0; k < count; k++) {
    const lines = [...texts[upTo(texts.length)]!]
    for (let j = 1 + upTo(2); j; j--) {
      const at = upTo(lines.length), w = lines[at]!.split(' '), i = upTo(w.length), how = upTo(5)
      if (how === 0) w.splice(i, 1)
      else if (how === 1) w.splice(i, 0, words[upTo(words.length)]!)
      else if (how === 2) w[i] = words[upTo(words.length)]!
      else if (how === 3) [w[i], w[(i + 1) % w.length]] = [w[(i + 1) % w.length]!, w[i]!]
      else lines.push(`Instead of statement ${1 + upTo(lines.length)}, ${lines[upTo(lines.length)]}`)
      lines[at] = w.join(' ')
    }
    yield lines
  }
}
const samples = [...new Bun.Glob('samples/*.given').scanSync('.')].sort()
const inFiles: Record<string, string[]> = {
  '/x/main.given': ['Use everything from ./lib/people.', 'Use orders and big orders from ./lib/shop.given.', 'A visit belongs to a user.', 'A user has a city.', 'Refuse anything that would break statement 7 of people.', 'Show people here.', 'Show big orders as a list with total and user, highest total first.', 'Whenever an order is added, add a visit with user equals that order\'s user.', 'Each user in active users has a "Go" button to remove that user\'s visits.'],
  '/x/lib/people.given': ['A user has a name and an active flag and an age number.', 'Given the signed-in user as me.', 'Given user with id equals 4 as Root.', 'Get users with active equals true as active users.', 'Get the number of active users as people here.', 'Never remove Root.', 'There are never more than 3 active users.'],
  '/x/lib/shop.given': ['Use users and Root from ./people.', 'Use active users from ./people.', 'An order belongs to a user and has a total number.', 'Get orders with total more than 5 as big orders.', 'Whenever a user is removed, remove that user\'s orders.', 'Only add an order when its user is in active users.', 'There is one till with total equals 3.'],
}
const joined = (files: Record<string, string[]>): Files => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.join('\n')]))

describe('the reader', () => {
  test('reads every sample and every kind of sentence the same', () => {
    for (const f of samples) readsSame({ [`/x/${f}`]: readFileSync(f, 'utf8') })
    expect(readsSame({ '/x/forms.given': FORMS.slice(0, -3).join('\n') })).toBe(true)
  })
  test('and texts that are nearly right, down to the words of each refusal', () => {
    const texts = samples.map((f) => sentences(readFileSync(f, 'utf8')).map((x) => `${x.words}.`)).concat([FORMS.slice(0, -3)])
    let read = 0
    for (const lines of scrambled(texts, 7, 1500)) if (readsSame({ '/x/a.given': lines.join('\n') })) read++
    expect(read).toBeGreaterThan(150)
  }, 60_000)
  test('and programs in several files', () => {
    expect(readsSame(joined(inFiles))).toBe(true)
    for (const path of Object.keys(inFiles))
      for (const lines of scrambled([inFiles[path]!], 11, 300)) readsSame(joined({ ...inFiles, [path]: lines }), '/x/main.given')
  }, 60_000)
})

// Two that agree are worth more than one, as long as neither was made from the other. second.py works out what a program does from
// what DESIGN.md says of the published form. It wanders through situations, and what `given` says of each change has to be the same.
// What is said to hold is never broken on the way, and what is said to break does break.
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { attempt, check, read, readIn, ReadError, type Change, type Program, type Spec, type World } from './given'
import { KINDS, ODD } from './texts'
import { program as plain, worked } from './random'

type Walk = { cases: { world: World; me: number; change: Change; came: { refused?: string; world: World; sets?: Record<string, number[]>; numbers?: Record<string, number>; seen?: unknown } }[]; broken: Record<string, unknown[]> }
const wander = (program: Program, steps: number, seed = 1, most = 2, strict = false): Walk => {
  const p = Bun.spawnSync(['python3', 'tests/second.py'], { stdin: Buffer.from(JSON.stringify({ program, seed, steps, most, strict })), stdout: 'pipe', stderr: 'pipe' })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString())
}
/** How many changes were compared. */
const agrees = (s: Spec, steps: number, seed = 1) => {
  const { cases } = wander(s.program, steps, seed, 2, true)
  const said = attempt(s.program, cases.map(({ world, me, change }) => ({ world, me, change })))
  const differs = cases.flatMap(({ came, ...c }, i) => {
    const x = said[i]!
    const same = came.refused !== undefined ? x.refused !== undefined && Bun.deepEquals(x.world, came.world) : x.refused === undefined && Bun.deepEquals(x.world, came.world) && Bun.deepEquals(x.sets, came.sets) && Bun.deepEquals(x.numbers, came.numbers) && Bun.deepEquals(x.seen, came.seen)
    return same ? [] : [{ ...c, second: came, given: x }]
  })
  expect(differs.slice(0, 1)).toEqual([])
  return { changes: cases.length, refused: cases.filter((c) => c.came.refused !== undefined).length }
}
const same = (title: string, says: string) => title.startsWith(says.replace(/\.$/, ''))
/** What is said to hold, and was broken all the same. */
const held = (s: Spec, upto: number, broken: Walk['broken']) => { const holds = check(s, upto).filter((c) => c.status === 'holds'); return Object.keys(broken).filter((says) => holds.some((c) => same(c.title, says))) }
const files = Object.fromEntries((readdirSync('samples', { recursive: true }) as string[]).filter((f) => f.endsWith('.given')).map((f) => [`samples/${f}`, readFileSync(`samples/${f}`, 'utf8')]))
const samples = Object.keys(files).sort().flatMap((f) => { try { return [[f, readIn(files, f)] as const] } catch (e) { if (e instanceof ReadError) return []; throw e } })

describe('a second one agrees', () => {
  let [changes, refused] = [0, 0]
  const count = (r: { changes: number; refused: number }) => { changes += r.changes; refused += r.refused }
  for (const [name, s] of samples) test(`about ${name}, and nothing that holds is broken`, () => {
    count(agrees(s, 1500))
    expect(held(s, 2, wander(s.program, 1500).broken)).toEqual([])
  }, 60_000)
  test('about programs made at random, and those that are hard to check', () => {
    for (const [i, text] of [...Array.from({ length: 60 }, (_, i) => (i % 2 ? worked : plain)(400 + i)), KINDS, ...ODD].entries()) {
      const s = read(text), upto = i > 60 ? 2 : 1
      count(agrees(s, 400, i))
      expect({ text, broken: held(s, upto, wander(s.program, 400, i, upto).broken) }).toEqual({ text, broken: [] })
    }
  }, 180_000)
  test('about what there is for each person', () => {
    const base = `A user has a name, a salary number and an admin flag.\nA team has a title.\nA membership belongs to a user and belongs to a team.\nAn issue has a cost number and a done flag and belongs to a user as author and belongs to a team.\nGiven the signed-in user as me.
Whenever a user is removed, remove memberships with user equals that user and remove issues with author equals that user.\nWhenever a team is removed, remove memberships with team equals that team and remove issues with team equals that team.
Get issues with cost more than 1 as dear issues.\nGet dear issues with done equals false as urgent issues.\nGet teams that have no memberships as free teams.\nGet issues where their author's salary is not 1 as odd issues.\nGet the number of dear issues as dear count.\nGet the total salary of users as payroll.\n`
    const hides = ['Only show an issue when its author is me or I have a membership in its team.', 'Only show an issue when its done equals false.', 'Only show a user when it is me or I am an admin.', 'Only show the salary of a user when it is me.', 'Never show the cost of an issue.', 'Only show a membership when its user is me.', 'Only show a team when I have a membership in it.', 'Never show the author of an issue.',
      'Everyone may know dear issues.', 'Everyone may know free teams.', 'Everyone may know payroll.', 'Everyone may know dear count.']
    for (let i = 0; i < 60; i++) count(agrees(read(base + ['Never show the title of a team.', ...hides.filter((_, k) => (i * 2654435761 >>> (k + 5)) & 1)].join('\n')), 300, i))
  }, 180_000)
  // Without one of its sentences, a promise that was kept is often broken. Whatever is then said to break, it has to stumble on too.
  test('about what breaks when a sentence is missing', () => {
    let found = 0
    const missed: string[] = []
    for (const name of ['library', 'notes', 'blog', 'todo', 'timer']) {
      const all = files[`samples/${name}.given`]!.split('\n').filter((l) => l && !/^(#|For example|Show)/.test(l))
      for (const i of all.keys()) {
        const text = all.filter((_, k) => k !== i).join('\n')
        let s: Spec
        try { s = read(text) } catch (e) { if (e instanceof ReadError) continue; throw e }
        const results = check(s), broken = Object.keys(wander(s.program, 3000, i).broken)
        expect({ text, broken: broken.filter((says) => results.some((c) => c.status === 'holds' && same(c.title, says))) }).toEqual({ text, broken: [] })
        for (const c of results.filter((c) => c.status === 'broken' && s.program.promises.some((p: { says: string }) => same(c.title, p.says)))) if (broken.some((says) => same(c.title, says))) found++; else missed.push(`${name} without ${all[i]}  ${c.title}: ${c.story.join(' ')}`)
      }
    }
    console.log(`${found} broken promises found by both`)
    expect(missed).toEqual([])
    expect(found).toBeGreaterThan(10)
  }, 180_000)
  test('over enough changes to mean something', () => { console.log(`${changes} changes compared, ${refused} of them refused`); expect(changes).toBeGreaterThan(20_000); expect(refused).toBeGreaterThan(1000) })
})

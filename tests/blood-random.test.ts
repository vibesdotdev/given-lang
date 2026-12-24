import { expect, test } from 'bun:test'
import { build, read } from './given'
import { dir, lock } from './helpers'
import { program, SHARED, WEEKLY, worked } from './random'

for (let seed = 1; seed <= 8; seed++)
  test(`Blood agrees with the checker on random program ${seed}`, async () => {
    const b = build(read(program(seed)), 'blood', dir(), lock(), 2)
    if (b.wrong ?? b.untried) throw new Error(`${program(seed)}\n${b.wrong ?? b.untried}`)
    expect(b.cases).toBeGreaterThan(20)
  }, 60_000)

for (let seed = 1; seed <= 8; seed++)
  test(`and on random program ${seed} with things worked out`, async () => {
    const b = build(read(worked(seed)), 'blood', dir(), lock(), 2)
    if (b.wrong ?? b.untried) throw new Error(`${worked(seed)}\n${b.wrong ?? b.untried}`)
  }, 60_000)

test('and on how many there may be that share two fields, as does TypeScript', () => {
  for (const target of ['blood', 'typescript']) for (const text of [SHARED, ...WEEKLY]) {
    const b = build(read(text), target, dir(), lock(), 2)
    expect([target, b.wrong ?? b.untried]).toEqual([target, undefined])
    expect(b.cases).toBeGreaterThan(20)
  }
}, 60_000)

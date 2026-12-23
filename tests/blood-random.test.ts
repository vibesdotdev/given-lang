import { expect, test } from 'bun:test'
import { read } from '../src/read'
import { build } from '../src/build'
import { blood } from '../src/targets/blood'
import { dir, lock } from './helpers'
import { program } from './random'

for (let seed = 1; seed <= 8; seed++)
  test(`Blood agrees with the checker on random program ${seed}`, async () => {
    const b = await build(read(program(seed)), blood, dir(), lock(), 2)
    if (b.agrees?.wrong) throw new Error(`${program(seed)}\n${b.agrees.wrong}`)
    expect(b.agrees!.cases).toBeGreaterThan(20)
  }, 60_000)

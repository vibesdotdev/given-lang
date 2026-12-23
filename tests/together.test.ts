// Many clients at once, all changing the same few things, in a real Postgres and a real MySQL: tests/databases.sh bun test tests/together.test.ts
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { read } from '../src/read'
import { program, worked } from './random'
import { fight, type Fight, type Kind } from './together'

const sample = (name: string) => read(readFileSync(new URL(`../samples/${name}.given`, import.meta.url), 'utf8'), `${name}.given`)
const how = (seed: number, more: Partial<Fight> = {}): Fight => ({ clients: 12, each: 40, few: 3, seed, ...more })
// Rules that set each other off, links, sets that look through other sets, counts for each and for all, and who is asking.
const SAMPLES = ['library', 'chat', 'stock', 'team', 'booking', 'poll', 'kanban', 'payment', 'bank', 'blog', 'links', 'orders']

describe.skipIf(!process.env.GIVEN_DATABASES)('side by side is the same as one at a time', () => {
  for (const kind of ['postgres', 'mysql'] as Kind[]) {
    const same = async (spec: ReturnType<typeof read>, h: Fight) => {
      const r = await fight(kind, spec, h)
      expect({ wrong: r.wrong, odd: r.odd }).toEqual({ wrong: undefined, odd: [] })
      expect(r.kept).toBeGreaterThan(0)
      return r
    }
    for (const name of SAMPLES) test(`${kind}: ${name}`, async () => { await same(sample(name), how(1)) }, 60000)
    for (const seed of [1, 2, 3, 4, 15]) {
      test(`${kind}: random program ${seed}`, async () => { await same(read(program(seed), 'random.given'), how(seed)) }, 60000)
      test(`${kind}: random program that is worked out ${seed}`, async () => { await same(read(worked(seed), 'random.given'), how(seed)) }, 60000)
    }
    // Would this notice? Without the waiting it does.
    test(`${kind}: without waiting, promises break`, async () => {
      const change = (schema: string) => {
        const not = kind === 'postgres' ? schema.replace(/pg_advisory_xact_lock(_shared)?\(/g, 'int4larger(') : schema.replace('ORDER BY x.family, x.slot;', 'LIMIT 0;')
        expect(not).not.toBe(schema)
        return not
      }
      const wrong: string[] = []
      for (const name of ['library', 'poll', 'links', 'booking']) for (const seed of [1, 2]) if (!wrong.length) wrong.push(...[(await fight(kind, sample(name), how(seed, { each: 80, change }))).wrong ?? []].flat())
      expect(wrong.length).toBeGreaterThan(0)
    }, 60000)
  }
  // On one level nobody is told to try again but by the database itself, and on the others nothing is kept that was based on what has changed since.
  for (const level of ['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'])
    test(`postgres: ${level.toLowerCase()} by itself`, async () => {
      for (const name of ['library', 'booking', 'links', 'poll']) expect((await fight('postgres', sample(name), how(5, { levels: [level], slow: true }))).wrong).toBeUndefined()
    }, 60000)
})

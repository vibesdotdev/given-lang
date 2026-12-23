// Many clients at once, all changing the same few things, in a real Postgres and a real MySQL: tests/databases.sh bun test tests/together.test.ts
import { describe, expect, test } from 'bun:test'
import { spawn } from 'bun'
import { readFileSync } from 'node:fs'
import { read } from '../src/read'
import { program, worked } from './random'
import { client, fight, within, type Fight, type Kind } from './together'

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
    // Up to three changes in one transaction, and in Postgres up to three rows in one statement: each is a change of its own.
    for (const name of SAMPLES) test(`${kind}: ${name}, several at once`, async () => { await same(sample(name), how(2, { more: 3 })) }, 60000)
    for (const seed of [5, 6, 7, 8]) test(`${kind}: random programs, several at once ${seed}`, async () => {
      for (const text of [program(seed), worked(seed)]) await same(read(text, 'random.given'), how(seed, { more: 3 }))
    }, 60000)
    for (const seed of [1, 2, 3, 4, 15]) {
      test(`${kind}: random program ${seed}`, async () => { await same(read(program(seed), 'random.given'), how(seed)) }, 60000)
      test(`${kind}: random program that is worked out ${seed}`, async () => { await same(read(worked(seed), 'random.given'), how(seed)) }, 60000)
    }
    test(`${kind}: what has nothing to do with each other never gets in the way`, async () => {
      const seats = read('A user has a name.\nA session belongs to a user.\nWhenever a user is removed, remove sessions with user equals that user.\nRefuse anything that leaves more than 2 sessions per user.', 'seats.given')
      await within(kind, seats, async (db) => {
        const pg = kind === 'postgres'
        const user = pg ? '"user"' : '`user`'
        const said = await Promise.all(Array.from({ length: 8 }, async (_, c) => {
          const id = (i: number) => 1 + c * 1000 + i
          const script = Array.from({ length: 60 }, (_, i) => [`INSERT INTO users (id) VALUES (${id(i)})`, `INSERT INTO sessions (${user}) VALUES (${id(i)})`, ...(i % 3 ? [] : [`DELETE FROM users WHERE id = ${id(i)}`])].map((x) => (pg ? `${x};\n` : `CALL given_start(); ${x}; CALL given_finish();\n`)).join('')).join('')
          return new Response(spawn(client(kind, db), { stdin: Buffer.from(script), stdout: 'ignore', stderr: 'pipe' }).stderr).text()
        }))
        expect(said.join('')).toBe('')
      })
    }, 60000)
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

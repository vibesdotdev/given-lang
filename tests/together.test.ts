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

const LANES = 'A booking has a lane number, a day number and a name.\nRefuse anything that leaves bookings where the number of bookings with lane equals their lane and day equals their day is more than 1.'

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
    test(`${kind}: two who want the same lane and day never both get it`, async () => {
      // As `given fmt` writes a promise that goes by two things at once.
      const lanes = read(LANES, 'lanes.given')
      for (const more of [1, 3]) {
        const r = await same(lanes, how(3 + more, { each: 80, more, forgets: kind === 'mysql' }))
        if (r.left) expect(Math.min(r.left.done, r.left.undone)).toBeGreaterThan(0)
      }
      await within(kind, lanes, async (db) => {
        const pg = kind === 'postgres'
        // Half book it, and half move there from a day of their own, all at the same moment.
        const keep = (x: string) => (pg ? `${x};\n` : `CALL given_start(); ${x}; CALL given_finish();\n`)
        const ask = (sql: string) => new Response(spawn(client(kind, db), { stdin: Buffer.from(sql), stdout: 'pipe', stderr: 'pipe' }).stdout).text()
        await ask(Array.from({ length: 8 * 40 }, (_, i) => keep(`INSERT INTO bookings (id, lane, day) VALUES (${i + 1}, 9, ${i + 1})`)).join(''))
        await Promise.all(Array.from({ length: 8 }, (_, c) => ask(Array.from({ length: 40 }, (_, i) => keep(c % 2 ? `UPDATE bookings SET lane = 1, day = ${i} WHERE id = ${c * 40 + i + 1}` : `INSERT INTO bookings (lane, day) VALUES (1, ${i})`)).join(''))))
        expect((await ask('SELECT count(*), count(DISTINCT day) FROM bookings WHERE lane = 1;')).match(/\d+/g)).toEqual(['40', '40'])
      })
    }, 60000)
    // A plain COMMIT, or DDL, where given_finish should have been. Whoever comes next acts on what it left, or takes it back.
    if (kind === 'mysql') for (const name of SAMPLES) test(`${kind}: ${name}, and some forget to finish`, async () => {
      for (const more of [1, 3]) await same(sample(name), how(4 + more, { more, forgets: true }))
    }, 60000)
    if (kind === 'mysql') for (const seed of [9, 10, 11, 12]) test(`${kind}: random programs, and some forget to finish ${seed}`, async () => {
      for (const text of [program(seed), worked(seed)]) await same(read(text, 'random.given'), how(seed, { more: 2, forgets: true }))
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

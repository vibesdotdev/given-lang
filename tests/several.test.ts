// One change is everything that is done at once, and all that it sets off. A database takes rows one at a time, so a target has to see to
// it that no sentence reacts to a change that is half done, and that several changes in one transaction are judged one after another.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { build, check, read, write } from './given'
import { dir } from './helpers'
import { within } from './together'

/** Said to hold, and proved, by 0.0.3, which also said that its SQLite was right. Removing a user with three rooms left a mark in it. */
const MARKS = (left: number) => `A user has a name.
A room belongs to a user.
A mark has a name.
Whenever a user is removed, remove rooms with user equals that user.
Whenever a room is removed, if the number of rooms is at least ${left}, add a mark.
Only add a mark when the number of rooms is at least ${left} and the number of users is 0.
Refuse anything that leaves more than 1 user.
Only remove a room when the number of users is 0.
There are never more than 0 marks.`

/** Refused, as both rooms are gone when the first of them is looked at. SQLite kept it with one mark. */
const TWICE = `A user has a name.
A room belongs to a user.
A mark has a name.
Whenever a user is removed, remove rooms with user equals that user.
Whenever a room is removed, if there are no rooms, add a mark.
Refuse anything that leaves more than 1 mark.`

/** The same for all of 0.0.3, with nothing but a transaction that goes through what is refused. */
const THROUGH = `A room has a name.
A mark has a name.
Refuse anything that leaves more than 1 room.
Only add a mark when the number of rooms is at least 2.
There are never more than 0 marks.`

/** Two things that one press does: the first is not looked at before the second. */
const PRESS = `A room has a name.
A mark has a name.
Show a "Start again" button to remove rooms and add a room.
Whenever a room is removed, if there are no rooms, add a mark.`

const room = 'INSERT INTO rooms ("user") VALUES (1)'
const user = "INSERT INTO users (name) VALUES ('a')"
const through = ["INSERT INTO rooms (name) VALUES ('a')", "INSERT INTO rooms (name) VALUES ('b')", "INSERT INTO marks (name) VALUES ('m')", "DELETE FROM rooms WHERE name = 'b'"]

describe('one change at a time', () => {
  for (const text of [MARKS(1), MARKS(2), THROUGH]) test(`the check says it holds: ${text.split('\n').at(-2)}`, () => expect(check(read(text)).map((v) => v.status)).not.toContain('broken'))
  for (const to of ['sqlite', 'typescript']) test(`${to}, held to the sentences`, () => {
    for (const text of [MARKS(1), MARKS(2), TWICE, THROUGH, PRESS]) { const r = build(read(text), to, dir()); expect(r.wrong ?? r.untried).toBeUndefined() }
  }, 300_000)
  test('a real SQLite', () => {
    const made = (text: string) => {
      const d = dir()
      write(read(text), 'sqlite', d)
      const db = new Database(':memory:')
      db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;')
      db.exec(readFileSync(join(d, 'schema.sql'), 'utf8'))
      const run = (all: string[]) => all.flatMap((sql) => { try { db.exec(sql); return [] } catch (e) { return [(e as Error).message] } })
      const count = (of: string) => (db.query(`SELECT count(*) AS n FROM ${of}`).get() as { n: number }).n
      return { run, count, d }
    }
    for (const left of [1, 2]) {
      const { run, count } = made(MARKS(left))
      expect(run([user, room, room, room, 'DELETE FROM users'])).toEqual([])
      expect([count('users'), count('rooms'), count('marks')]).toEqual([0, 0, 0])
    }
    const twice = made(TWICE)
    expect(twice.run([user, room, room, 'DELETE FROM users'])).toEqual(["There can't be more than 1 mark."])
    expect([twice.count('users'), twice.count('rooms'), twice.count('marks')]).toEqual([1, 2, 0])
    const t = made(THROUGH)
    expect(t.run(['BEGIN', ...through, 'COMMIT']).length).toBe(2)
    expect([t.count('rooms'), t.count('marks')]).toEqual([1, 0])
    const p = made(PRESS)
    expect(p.run(["INSERT INTO rooms (name) VALUES ('a')", `BEGIN; ${readFileSync(join(p.d, 'changes/pressStartAgain.sql'), 'utf8')} COMMIT`])).toEqual([])
    expect([p.count('rooms'), p.count('marks')]).toEqual([1, 0])
    // A change that is left half done is not kept.
    expect(p.run(['BEGIN', 'INSERT INTO given_change (one) VALUES (1)', 'DELETE FROM rooms', 'COMMIT']).join()).toContain('FOREIGN KEY')
  })
})

describe.skipIf(!process.env.GIVEN_DATABASES)('one change at a time, on a real', () => {
  for (const kind of ['postgres', 'mysql'] as const) test(kind, async () => {
    const [start, end] = kind === 'postgres' ? ['', ''] : ['CALL given_start(); ', '; CALL given_finish()']
    const one = (sql: string) => `${start}${sql}${end};`
    for (const text of [MARKS(1), MARKS(2), TWICE, THROUGH, PRESS]) { const r = build(read(text), kind, dir()); expect(r.wrong ?? r.untried).toBeUndefined() }
    const q = kind === 'postgres' ? '"' : '`'
    await within(kind, read(MARKS(2)), async (_, ask) => {
      for (const sql of [user, room, room, room, 'DELETE FROM users']) ask(one(sql.replaceAll('"', q)))
      expect(ask('SELECT (SELECT count(*) FROM rooms) + (SELECT count(*) FROM marks);')).toBe('0')
    })
  }, 300_000)
})

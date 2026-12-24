// Whoever removes a room and adds one has a new room, whatever number it gets. So in one change, with all that it sets off, an id that
// was there when it began, or that came and went in it, is never given out again. The checker, the proofs, `given now` and what every
// target makes have to agree about that. What it means to the machine itself is asked in blood/machine_tests.blood.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { attempt, build, check, given, read, write, type Change, type Program, type World } from './given'
import { dir } from './helpers'
import { worked } from './random'
import { within } from './together'

const LETTERS = `A room has a name.
A letter has a name.
Show a "Start again" button to remove rooms and add a room.
Whenever a room is added, add a letter.`

/** Said to hold by 0.0.3, though the code that came out of it added an alarm: it took the new room for the one that was removed. */
const ALARMS = `A room has a name.
A key has a name.
A paper has a name.
An alarm has a name.
Show a "Start again" button to remove rooms and add a room.
Whenever a room is added, add a paper.
Whenever a paper is added, add a key.
Whenever a key is added, remove papers.
Whenever a room is removed, remove keys.
Whenever a key is removed, if the number of rooms is at least 1, add an alarm.
Refuse anything that leaves more than 1 room.
Refuse anything that leaves more than 1 key.
Refuse anything that leaves rooms where the number of all keys is less than 1.
Only add an alarm when the number of papers is at least 1.
There are never more than 0 alarms.`

/** Said to finish by 0.0.3. Every room that is added is replaced by a new one, for ever. */
const FOR_EVER = `A room has a name.
Whenever a room is added, remove rooms and add a room.`

/** Said to be all right by 0.0.3, where the first round of what follows a press never came. */
const HOUSES = `A house has an opened number.
A room has a name.
Only add a house when its opened is 0.
Refuse anything that leaves more than 1 room.
Refuse anything that leaves houses where the number of all rooms is less than 1.
Only change opened of a house when its opened is more than 1.
Whenever a room is added, increase opened of houses by 1.
There are never houses with opened more than 1.
Show a "Start again" button to remove rooms and add a room.`

const booking = (id: number, room: number, cost: number): Change => ({ do: 'add', set: 'bookings', row: { id, room, cost } }) as Change
/** Removing a room makes a booking of another one odd, and that adds more, while the booking that went with the room is still noted. */
const SEVEN = [
  { do: 'add', set: 'users', row: { id: 1, age: 0 } },
  { do: 'add', set: 'rooms', row: { id: 1, size: 1, open: true, owner: 1 } },
  { do: 'add', set: 'rooms', row: { id: 2, size: 2, open: true, owner: 1 } },
  booking(5, 2, 1),
  booking(9, 1, 1),
  { do: 'remove', set: 'rooms', id: 2 },
  booking(7, 1, 3),
] as Change[]
type Booking = { room: number; cost: number }
const costs = (rows: Booking[]) => rows.map((r) => `${r.room}:${r.cost}`).sort()
const press: Change = { do: 'press', button: 0 } as Change
const ids = (w: World, set: string) => w[set]!.map((r) => r.id)
const seven = () => { const all = attempt(read(worked(1)).program, SEVEN.map((change) => ({ change })), 1000); expect(all.filter((r) => r.refused)).toEqual([]); return costs(all.at(-1)!.world.bookings as unknown as Booking[]) }
const [ADD, SQL] = [(a: Change) => a as unknown as { do: string; set: string; row: Record<string, unknown>; id: number }, (x: unknown) => (typeof x === 'boolean' ? String(x) : `${x}`)]
const statements = (quote: string) => SEVEN.map(ADD).map((a) => (a.do === 'add' ? `INSERT INTO ${a.set} (${Object.keys(a.row).map((k) => quote + k + quote)}) VALUES (${Object.values(a.row).map(SQL)});` : `DELETE FROM ${a.set} WHERE id = ${a.id};`))

describe('what takes the place of something is new', () => {
  test('to the core, asked for one change', () => {
    const p: Program = read(LETTERS).program
    const [r] = attempt(p, [{ world: { rooms: [{ id: 1, name: 'a' }], letters: [] } as World, change: press }])
    expect([ids(r!.world, 'rooms'), ids(r!.world, 'letters')]).toEqual([[2], [1]])
  })
  test('to the check, which said that these hold', () => {
    const said = (text: string) => check(read(text), 2).map((v) => `${v.status} ${v.title.split('.')[0]}`)
    expect(said(ALARMS)).toEqual(['broken There are never more than 0 alarms', 'holds The sentences finish, and never disagree with each other'])
    expect(said(FOR_EVER)).toEqual(['broken The sentences finish, and never disagree with each other'])
  })
  test('to the one who asks for a build', () => {
    const [d, out] = [dir(), dir()]
    mkdirSync(d, { recursive: true })
    const file = join(d, 'app.given')
    writeFileSync(file, ALARMS)
    const r = given(['build', file, '--to', 'sqlite', '--out', out], d)
    expect([r.code === 0, r.out.includes('BREAKS There are never more than 0 alarms.')]).toEqual([false, true])
  })
  for (const to of ['typescript', 'sqlite', 'blood']) test(`to ${to}`, () => {
    for (const text of [LETTERS, HOUSES, worked(1)]) { const r = build(read(text), to, dir(), undefined, 1); expect(r.wrong ?? r.untried).toBeUndefined() }
  }, 300_000)
  test('to the TypeScript people get, which numbers things its own way', async () => {
    const [d, e] = [dir(), dir()]
    write(read(ALARMS), 'typescript', d)
    const a = await import(join(d, 'index.ts'))
    a.change(() => a.rooms.add({ name: 'one' }))
    a.pressStartAgain()
    expect([a.rooms.rows.length, a.alarms.rows.length]).toEqual([1, 1])
    write(read(worked(1)), 'typescript', e)
    const b = await import(join(e, 'index.ts'))
    b.bookings.last = 1000
    for (const c of SEVEN.map(ADD)) b.change(() => (c.do === 'add' ? b[c.set].add(c.row) : b[c.set].remove((r: { id: number }) => r.id === c.id)))
    expect(costs(b.bookings.rows)).toEqual(seven())
  })
  test('to the SQLite people get', () => {
    const d = dir()
    write(read(worked(1)), 'sqlite', d)
    const db = new Database(':memory:')
    db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;')
    db.exec(readFileSync(join(d, 'schema.sql'), 'utf8'))
    for (const s of statements('"')) db.exec(s)
    expect(costs(db.query('SELECT room, cost FROM bookings').all() as Booking[])).toEqual(seven())
  })
})

describe.skipIf(!process.env.GIVEN_DATABASES)('what takes the place of something is new, to a real', () => {
  for (const kind of ['postgres', 'mysql'] as const) test(kind, async () => {
    for (const text of [LETTERS, HOUSES, worked(1)]) { const r = build(read(text), kind, dir()); expect(r.wrong ?? r.untried).toBeUndefined() }
    await within(kind, read(worked(1)), async (_, ask) => {
      for (const s of statements(kind === 'postgres' ? '"' : '`')) ask(kind === 'postgres' ? s : `CALL given_start(NULL); ${s} CALL given_finish();`)
      expect(ask(`SELECT room, cost FROM bookings;`).split('\n').map((l) => l.replace(/[|\t]/, ':').replace(/\.0+$/, '')).sort()).toEqual(seven())
    })
  }, 300_000)
})

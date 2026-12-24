// What someone is told when a sentence refuses what they do: made by grammar from what it means (blood/tells.blood), or in the author's own words.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { attempt, build, check, given, lift, now, own, read, ReadError, readIn, says, type Spec } from './given'
import { dir } from './helpers'

const BASE = `A user has a name, an admin flag, an active flag and an age number.
A room has a name, a size number and an open flag.
A booking belongs to a user as owner and belongs to a room and has a start date, an end date, a day date, a paid flag, an hours number, a note and a status of open, done or late.
A task belongs to a room and has a done flag, an urgent flag and a points number.
Given the signed-in user as me.
Get users with admin equals true as admins.
Get rooms with open equals true as open rooms.
Get bookings with paid equals false as unpaid bookings.`
type Said = { n: string; says: string; tells: string; implied?: boolean }
const refusals = (s: Spec): Said[] => [...s.program.guards, ...s.program.refuses, ...s.program.promises.filter((x: Said) => x.implied)]
/** What the last sentence tells. */
const told = (line: string, base = BASE) => { const s = read(`${base}\n${line}`); return refusals(s).find((x) => x.n === String(s.statements.length))!.tells }

const TOLD: [string, string][] = [
  ['Only add a user when I am an admin.', 'You have to be an admin to add a user.'],
  ['Only add a user when I am signed in.', 'You have to be signed in to add a user.'],
  ['Only remove a user when it is not me.', "You can't remove yourself."],
  ['Only change name of a user when it is me.', 'You can only change your own name.'],
  ['Only change admin of a user when it is not me.', "You can't change whether you are an admin."],
  ['Only change admin of a user when I am an admin.', 'You have to be an admin to change whether a user is an admin.'],
  ['Only change admin of a user when I am an admin or there are no admins.', 'Whether a user is an admin can only be changed when you are an admin or there are no admins.'],
  ['Only remove a user when it has no bookings.', 'A user can only be removed when they have no bookings.'],
  ['Only remove a room when it has no tasks and it has no bookings.', 'A room can only be removed when it has no tasks and it has no bookings.'],
  ['Only change a booking when its owner is me.', 'You can only change your own bookings.'],
  ['Only remove a booking when I am signed in and its owner is me.', 'You can only remove your own bookings.'],
  ['Only change paid of a booking when its owner is me.', 'You can only change whether your own bookings are paid.'],
  ['Only change note of a booking when its owner is me.', 'You can only change the note of your own bookings.'],
  ['Only add a booking when its owner is me.', 'A booking can only be added when you are its owner.'],
  ['Only add a booking when its room is not in open rooms.', 'A booking can only be added when its room is not an open room.'],
  ['Only change a booking when it is in unpaid bookings.', 'A booking can only be changed when it is an unpaid booking.'],
  ['Only add a booking when its hours is at most 8.', 'A booking can only be added when its hours are at most 8.'],
  ['Only add a booking when its status is "open".', 'A booking can only be added when its status is open.'],
  ['Only add a booking when its end is after its start.', 'A booking can only be added when its end is after its start.'],
  ['Only add a booking when my age is at least 18.', 'A booking can only be added when your age is at least 18.'],
  ['Only add a booking when there is no other booking with room equals its room and day equals its day.', 'A booking can only be added when there is no other booking with the same room and day.'],
  ["Only add a booking when the number of bookings with room equals its room is less than 3.", 'A booking can only be added when its room has fewer than 3 bookings.'],
  ['Only add a booking when the number of bookings with owner equals me is less than 5.', 'You have to have fewer than 5 bookings to add a booking.'],
  ['Only remove a task when its done equals true and its urgent equals false.', 'A task can only be removed when it is done and it is not urgent.'],
  ['Refuse anything that leaves more than 2 unpaid bookings.', "There can't be more than 2 unpaid bookings."],
  ['Refuse anything that leaves more than 1 admins.', "There can't be more than 1 admin."],
  ['Refuse anything that leaves more than 5 bookings per owner.', "A user can't have more than 5 bookings."],
  ['Refuse anything that leaves more than 1 user per name.', "There can't be two users with the same name."],
  ['Refuse anything that leaves more than 3 tasks with done equals false and urgent equals true.', "There can't be more than 3 tasks that are urgent and not done."],
  ['Refuse anything that leaves rooms with size less than 0.', "A room's size can't be less than 0."],
  ['Refuse anything that leaves users with age at least 100.', "A user's age has to be less than 100."],
  ['Refuse anything that leaves users with name equals empty.', "A user's name can't be empty."],
  ['Refuse anything that leaves bookings whose room is not in open rooms.', "A booking's room has to be an open room."],
  ['Refuse anything that leaves rooms that have no tasks.', 'A room has to have a task.'],
  ['Refuse anything that leaves tasks with done equals true and points equals 0.', "There can't be a task that is done and whose points are 0."],
  ['Refuse anything that leaves two bookings of the same room that overlap.', "There can't be two bookings with the same room that overlap."],
  ['Refuse anything that leaves two bookings with the same room and the same day.', "There can't be two bookings with the same room and day."],
  ['Refuse anything that leaves rooms where the number of bookings with room equals their id is more than their size.', "A room can't have more bookings than its size."],
  ['Refuse anything that leaves rooms where the number of their bookings is at least their size.', 'A room has to have fewer bookings than its size.'],
  ["Only add a booking when the number of its room's bookings is less than its room's size.", "A booking can only be added when its room has fewer bookings than its room's size."],
  ['Refuse anything that leaves bookings whose hours times 2 is more than 10.', "A booking's hours times 2 can't be more than 10."],
]

describe('what a refusal says', () => {
  for (const [line, tells] of TOLD) test(line, () => expect(told(line)).toBe(tells))
  test('about what something belongs to', () => {
    const all = refusals(read(BASE)).map((x) => x.tells)
    expect(all).toContain("A booking's owner is settled when it is made.")
    expect(all).toContain("There can't be a booking without its owner.")
  })
  test('is for a person, and the checker tells its stories in the sentences as written', () => {
    const text = `${BASE}\nRefuse anything that leaves more than 1 admin.`
    const spec = read(text)
    for (const x of refusals(spec)) expect(x.tells).not.toMatch(/^(Only|Refuse|Every)|\bequals\b|undefined/)
    const ann = { name: 'Ann', admin: true, active: false, age: 0 }
    const r = attempt(spec.program, [{ me: 0, change: { do: 'add', set: 'users', row: { id: 1, ...ann } } }, { me: 0, change: { do: 'add', set: 'users', row: { id: 2, ...ann } } }], 1000)
    expect(r.map((x) => x.refused)).toEqual([undefined, "There can't be more than 1 admin."])
    const stories = JSON.stringify(check(read(`${text}\nThere are never more than 2 users.`), 2))
    expect(stories).not.toContain("There can't be")
  })
})

const LANES = `A room has a name.
A lane belongs to a room and has a day date.
Whenever a room is removed, remove lanes with room equals that room.
Refuse anything that leaves two lanes with the same room and the same day.`
/** Quotes, markup, what starts something in a string of each language, a backslash, and letters of other languages, some outside the first 65536. */
const HARD = `O'Brien's <b>lane</b> & $x \${1} $$ \\ \\n %s \`q\` – zu spät 日本 𠮷 שלום`

describe("the author's own words", () => {
  const says_ = (words: string, n = 4) => `When statement ${n} refuses, say "${words}".`
  test('are what is told, and are read back exactly', () => {
    const s = read(`${LANES}\n${says_(HARD)}`)
    expect(refusals(s).find((x) => x.n === '4')!.tells).toBe(HARD)
    expect(says(s)).toContain(says_(HARD))
    expect(says(read(says(s).join('\n')))).toEqual(says(s))
  })
  test('can be written as people do, with one full stop', () => {
    const s = read(`${LANES}\nwhen statement 4 refuses say "That lane is\n   taken that day."\nWhen statement 2 refuses, say "Which room?"\nThere are never more than 9 rooms.`)
    expect(s.statements.map((x) => x.says).slice(4, 6)).toEqual([[says_('That lane is taken that day.')], [says_('Which room?', 2)]])
    expect(s.statements).toHaveLength(7)
  })
  test('go right after what refuses in what is in force, with the number that has there', () => {
    const text = `${LANES}\n${says_('Taken.')}\nInstead of statement 1, a room has a name and a size number.\n${says_('Which room?', 2)}`
    const all = now(read(text))
    const lines = all.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.replace(/  # .*/, ''))
    const at = (x: string) => lines.findIndex((l) => l.includes(x))
    expect(lines[at('Taken.') - 1]).toStartWith('Refuse anything')
    expect(lines[at('Taken.')]).toBe(says_('Taken.', at('Refuse anything') + 1))
    expect(lines[at('Which room?')]).toBe(says_('Which room?', at('A lane belongs') + 1))
    const again = read(all)
    const slim = (s: Spec) => refusals(s).map((x) => [x.says, x.tells]).sort()
    expect(slim(again)).toEqual(slim(read(text)))
    expect(now(again).replace(/  # .*|^# .*/gm, '')).toBe(all.replace(/  # .*|^# .*/gm, ''))
  })
  test('of a sentence that something else is said about', () => {
    const own_ = read(`${LANES}\n${says_('Taken.')}\nInstead of statement 5, ${says_('Taken already.').replace('W', 'w')}`)
    expect(refusals(own_).find((x) => x.n === '4')!.tells).toBe('Taken already.')
    // They may be wrong for what comes instead, so they go with what they were for.
    const gone = read(`${LANES}\n${says_('Taken.')}\nInstead of statement 4, refuse anything that leaves more than 3 lanes.`)
    expect(refusals(gone).find((x) => x.n === '6')!.tells).toBe("There can't be more than 3 lanes.")
    expect(says(gone).join()).not.toContain('Taken.')
  })
  for (const [line, message] of [
    ['When statement 3 refuses, say "No.".', /never refuses anything/], ['When statement 9 refuses, say "No.".', /no earlier statement 9/], ['When statement 4 refuses, say " ".', /nothing between the quotes/],
    ['When statement 4 refuses, say no.', /what to say, in quotes/], [`${says_('No.')}\n${says_('Never.')}`, /already says/], [`There are never more than 9 lanes.\n${says_('No.', 5)}`, /a promise/]] as const)
    test(`${line.replaceAll('\n', ' ')} can't be`, () => { try { read(`${LANES}\n${line}`); throw new Error('it was read') } catch (e) { expect(e).toBeInstanceOf(ReadError); expect((e as Error).message).toMatch(message) } })
  test('about a sentence of another file', () => {
    const files = { '/x/app.given': `Use rooms and lanes from ./lanes.\nWhen statement 4 of lanes refuses, say "Taken.".\nA key belongs to a room.\nWhenever a room is removed, remove keys with room equals that room.`, '/x/lanes.given': LANES }
    const s = readIn(files, '/x/app.given', { clear: true })
    expect(refusals(s).find((x) => x.n === 'lanes 4')!.tells).toBe('Taken.')
    expect(now(s)).toContain('When statement 4 of lanes refuses, say "Taken.".')
  })
  test('"given why" and "given fmt" know them', () => {
    const d = dir()
    mkdirSync(d, { recursive: true })
    writeFileSync(join(d, 'app.given'), `${LANES.replace('Whenever a room is removed, remove lanes with room equals that room.', "Deleting a room deletes its lanes.")}\nwhen statement 4 refuses say "Taken."\n`)
    expect(given(['fmt', 'app.given'], d).code).toBe(0)
    expect(readFileSync(join(d, 'app.given'), 'utf8')).toContain('\nWhen statement 4 refuses, say "Taken.".\n')
    expect(given(['fmt', 'app.given', '--check'], d).code).toBe(0)
    expect(given(['why', 'app.given', '4'], d).out).toContain('Whoever is refused by it is told:\n  Taken.')
  })
  test('come back from code, and only they do', () => {
    const drafted = lift(own(`${LANES}\n${says_(HARD)}`, 'typescript')).sentences
    const at = drafted.findIndex((x) => x.startsWith('Refuse'))
    expect(drafted[at + 1]).toBe(says_(HARD, at + 1))
    expect(lift(own(LANES, 'typescript')).sentences.join()).not.toContain('When statement')
  })
})

describe('every target tells it, and which statement it is from', () => {
  const text = `${LANES}\nWhen statement 4 refuses, say "${HARD}".\nOnly remove a room when its name is not "O'Brien".`
  const guard = `A room can only be removed when its name is not "O'Brien".`
  test('TypeScript', async () => {
    const d = dir()
    expect(build(read(text), 'typescript', d).wrong).toBeUndefined()
    const app = await import(join(d, 'index.ts'))
    const said = () => [app.refusal.value, app.refusal.statement]
    app.change(() => { app.rooms.add({ name: "O'Brien" }); app.lanes.add({ room: 1, day: '2026-01-01' }) })
    expect(said()).toEqual(['', ''])
    app.change(() => app.lanes.add({ room: 1, day: '2026-01-01' }))
    expect(said()).toEqual([HARD, '4'])
    app.change(() => app.rooms.remove(() => true))
    expect(said()).toEqual([guard, '6'])
    app.change(() => app.lanes.add({ room: 7, day: '2026-01-02' }))
    expect(said()).toEqual(["There can't be a lane without its room.", '2'])
    app.change(() => app.lanes.add({ room: 1, day: '2026-01-02' }))
    expect(said()).toEqual(['', ''])
  }, 60_000)
  test('SQLite', () => {
    const d = dir()
    expect(build(read(text), 'sqlite', d).wrong).toBeUndefined()
    const db = new Database(':memory:')
    db.exec(`PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON; ${readFileSync(join(d, 'schema.sql'), 'utf8')}`)
    db.exec(`INSERT INTO rooms (id, name) VALUES (1, 'O''Brien'); INSERT INTO lanes (room, day) VALUES (1, '2026-01-01')`)
    const refused = (sql: string) => { expect(() => db.exec(`BEGIN; ${sql}; COMMIT`)).toThrow(/FOREIGN KEY/); const r = db.query('SELECT why, statement FROM given_refused').values(); db.exec('ROLLBACK'); return r }
    expect(refused(`INSERT INTO lanes (room, day) VALUES (1, '2026-01-01')`)).toEqual([[HARD, '4']])
    expect(refused(`INSERT INTO lanes (room, day) VALUES (7, '2026-01-01')`)).toEqual([["There can't be a lane without its room.", '2']])
    expect(() => db.exec('DELETE FROM rooms')).toThrow(guard)
    expect(db.query('SELECT statement FROM given_tells WHERE why = ?').values(guard)).toEqual([['6']])
  }, 60_000)
  test('Svelte and one of its own', () => {
    for (const to of ['svelte', join(import.meta.dir, '../examples/targets/python')]) expect(build(read(text), to, dir()).wrong).toBeUndefined()
  }, 60_000)
  test('Blood', () => {
    const settle = own(text, 'blood').map((x) => x.text).join('\n')
    expect(settle).toContain('pub struct Refused { pub why: str, pub statement: str }')
    expect(settle).toContain('statement: "4" }')
  })
})

test('one of something is not many', () => {
  const s = says(read(`A user has a name and an hours number.\nThere are never more than 1 users.\nRefuse anything that leaves users with hours more than 9.\nGet users with hours more than 3 as busy users.\nFor example, add a user, then there is 1 users.`)).join('\n')
  expect(s).toContain('an hours number')
  expect(s).toContain('There is never more than 1 user.')
  expect(s).not.toMatch(/\b1 users|a hours/)
  // What was written before is still read.
  for (const old of ['A user has a hours number.', 'A user has a name.\nThere are never more than 1 users.', 'A user has an hours number.\nOnly add a user when its hours is at most 4.']) expect(() => read(old)).not.toThrow()
})

test('who may be invited is said as inviting, and not as changing something of them', () => {
  const s = read(`A user has a name, an email and an admin flag.
Given the signed-in user as me.
Users sign in with their email.
The first user to sign in is an admin.
Each user has an "Invite" button to invite that user.
Only invite a user when I am an admin.
Only invite a user when it is not me.
Only invite a user when its name is not empty.
Only change admin of a user when I am an admin.`)
  const told = s.program.guards.map((g: any) => g.tells)
  for (const x of ['You have to be an admin to invite a user.', "You can't invite yourself.", "A user without an email can't be invited.", 'You have to be an admin to change whether a user is an admin.']) expect(told).toContain(x)
  expect(told.filter((x: string) => /whether .* invited/.test(x))).toEqual([])
})

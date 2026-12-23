// Real SQLite files: made, filled, reopened, shared, and turned back into sentences.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { build, given, read, readIn } from './given'
import { dir, lock, prepared } from './helpers'

const APP = `A user has a name and an active flag.
A session belongs to a user.
Given users from @db.users.
Given sessions from @db.sessions.
Get users with active equals true as active users.
Whenever a user is removed from active users, remove that user's sessions.
Only add a session when its user is in active users.
There are never sessions whose user is not in active users.`

const place = () => { const d = dir(); mkdirSync(d, { recursive: true }); return join(d, 'app.db') }
const ready = (path: string, text = APP, ...more: string[]) => prepared(text, path, ...more)
/** What it says about a database, and what it says is needed. */
const told = (path: string, text = APP) => { const file = join(dirname(path), 'app.given'); writeFileSync(file, text); return given(['data', file, '--db', path], dirname(path)) }
const count = (db: Database, table: string) => (db.query(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n

describe('a program and its database', () => {
  test('changes are written, rules included, and still there for the next program', async () => {
    const [d, path] = [dir(), place()]
    build(read(APP), 'typescript', d, lock(), 1)
    const db = ready(path)
    const a = await import(join(d, 'index.ts'))
    a.connect('db', a.sqlite(db))
    expect(a.change(() => a.users.add({ name: 'Ada', active: true }))).toBe(true)
    expect(a.change(() => a.sessions.add({ user: 1 }))).toBe(true)
    const other = new Database(path)
    expect([count(other, 'users'), count(other, 'sessions')]).toEqual([1, 1])

    // Someone else's change is seen before the next one is made.
    other.exec("INSERT INTO users (name, active) VALUES ('Bo', 0)")
    expect(a.change(() => a.sessions.add({ user: 2 }))).toBe(false)
    expect(count(other, 'sessions')).toBe(1)

    a.connect('db', a.sqlite(new Database(path)))
    expect(a.users.rows.map((u: { name: string }) => u.name)).toEqual(['Ada', 'Bo'])
    expect(a.change(() => a.users.set((u: { id: number }) => u.id === 1, { active: false }))).toBe(true)
    expect(count(other, 'sessions')).toBe(0)
  })
})

describe('preparing a database', () => {
  test('a prepared database needs nothing more', () => {
    const path = place()
    ready(path)
    expect(told(path)).toEqual({ code: 0, err: '', out: `ready  ${path} has everything these sentences need.\nholds  Everything already in it keeps every promise.\n` })
  })
  test('a new field becomes a column, and what is there stays', () => {
    const path = place()
    const db = ready(path)
    db.exec("INSERT INTO users (name, active) VALUES ('Ada', 1)")
    const more = `${APP}\nA user also has an age number.`
    expect(told(path, more).out.match(/^needs /gm)!.length).toBe(1)
    ready(path, more)
    expect(db.query('SELECT name, age FROM users').get()).toMatchObject({ name: 'Ada' })
  })
  test('things already in it that break a promise are found', () => {
    const path = place()
    const db = new Database(path)
    db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, is_active BOOLEAN); CREATE TABLE sessions (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users); INSERT INTO users VALUES (1, 'Ada', 0); INSERT INTO sessions VALUES (1, 1)")
    db.close()
    const r = told(path)
    expect(r.code).toBe(1)
    expect(r.out).not.toContain('DISAGREES')
    expect(r.out).toMatch(/BREAKS .*already breaks it/)
  })
  test('with --rules, plain SQL cannot get around the sentences', () => {
    const db = ready(place(), APP, '--rules')
    const add = "INSERT INTO users (name, active) VALUES ('Cy', 1)"
    expect(() => db.exec(add)).toThrow(/PRAGMA/) // SQLite would skip some of the rules, so it says so
    db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON')
    db.exec("INSERT INTO users (name, active) VALUES ('Ada', 1), ('Bo', 0); INSERT INTO sessions (user) VALUES (1)")
    expect(() => db.exec('INSERT INTO sessions (user) VALUES (2)')).toThrow()
    db.exec('UPDATE users SET active = 0 WHERE id = 1')
    expect(count(db, 'sessions')).toBe(0)
  })
})

test('a database comes back as sentences', () => {
  const path = place()
  ready(path).close()
  const { out } = given(['lift', path], '.')
  expect(out).not.toContain('Not understood')
  expect(out.split('\n').filter((l) => l && !l.startsWith('#'))).toEqual(APP.split('\n').slice(0, 4))
})

describe('files that use each other', () => {
  const at = (name: string) => resolve(import.meta.dir, `../samples/clinic/${name}.given`)
  test('a rule from the file that is used applies in the file that uses it', async () => {
    const d = dir()
    const source = await Bun.file(at('desk')).text()
    build(read(source, at('desk')), 'typescript', d, lock(), 1)
    const path = place()
    expect(given(['data', at('desk'), '--db', path, '--apply'], '.').code).toBe(0)
    const db = new Database(path)
    const a = await import(join(d, 'index.ts'))
    a.connect('db', a.sqlite(db))
    a.change(() => a.people.add({ name: 'Ada', active: true, phone: '1' }))
    a.change(() => a.badges.add({ person: 1 })) // people.given
    a.change(() => a.visits.add({ person: 1, status: 'booked' })) // visits.given
    expect([count(db, 'badges'), count(db, 'visits')]).toEqual([1, 1])
    a.change(() => a.people.set((p: { id: number }) => p.id === 1, { active: false }))
    expect([count(db, 'badges'), count(db, 'visits')]).toEqual([0, 0])
  })
  test('files that use each other in a circle are refused', () => {
    expect(() => readIn({ '/x/a.given': 'Use users from ./b.', '/x/b.given': 'Use users from ./a.' })).toThrow(/uses this file too/)
  })
})

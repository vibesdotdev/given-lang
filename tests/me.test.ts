// Who is asking: what they may do, what nobody may do, and who can hand out rights.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { read } from '../src/read'
import { build } from '../src/build'
import { checkSettles, transitions } from '../src/check'
import { conformSqlite, conformTypescript } from '../src/conform'
import { apply, plan } from '../src/data'
import { sqlite } from '../src/targets/sqlite'
import { typescript } from '../src/targets/typescript'
import { dir, lock } from './helpers'

const BASE = `A user has a name and an admin flag.
A note has a body and belongs to a user as author.
Given the signed-in user as me.
Get users with admin equals true as admins.
Only add a note when its author is me.
Only change a note when its author is me.
Only remove a note when its author is me or I am an admin.
Whenever a user is removed, remove that user's notes.`
const SAFE = `Only change admin of a user when I am an admin or there are no admins.
Only add a user when its admin equals false or I am an admin or there are no admins.`
const careful = (text: string) => { const r = checkSettles(read(text), 2); return r.status === 'holds' ? r.careful ?? [] : [`${r.status}`] }

describe('rights', () => {
  test('a right that anyone can give away is pointed out, and the sentences offered stop it', () => {
    const before = careful(BASE)
    expect(before.map((c) => c.split('\n').at(-1)!.trim())).toEqual(['Only add a user when its admin equals false or I am admin.', 'Only change admin of a user when I am admin.'])
    expect(careful(`${BASE}\n${SAFE}`)).toEqual([])
  })
  test('a right that nobody can ever get is pointed out', () => {
    expect(careful(`${BASE}\nOnly change admin of a user when I am an admin.\nOnly add a user when its admin equals false or I am an admin.`).join()).toMatch(/Nobody can ever say "I am admin"/)
  })
  test('nobody is not the author of a note that has none', () => {
    const { cases } = transitions(read(BASE), 2)
    const nobody = cases.filter((c) => !c.world.me![0] && c.action.do === 'add' && c.action.set === 'notes')
    expect(nobody.length).toBeGreaterThan(0)
    expect(nobody.every((c) => c.result === null)).toBe(true)
    expect(cases.some((c) => c.world.me![0] && c.action.do === 'add' && c.action.set === 'notes' && c.result)).toBe(true)
  })
  test('what is so cannot depend on who is asking', () => {
    for (const bad of ['There are never notes with author equals me.', 'Refuse anything that leaves notes with author equals me.', 'Every 5 minutes, remove notes with author equals me.', 'Get notes with author equals me as mine.\nWhenever a note is added to mine, remove that note.'])
      expect(() => read(`${BASE}\n${bad}`)).toThrow(/depend on who is asking|nobody is asking/)
    expect(() => read('A user has an admin flag.\nOnly remove a user when I am an admin.')).toThrow(/who "I" and "me" are/)
    expect(() => read(`${BASE}\nOnly remove a user when I am an admin or it is me and its name is "x".`)).toThrow(/two ways/)
  })
})

describe('generated code', () => {
  test('a server asks for one person at a time, and work that outlives its turn is nobody\'s', async () => {
    const d = dir()
    await build(read(`${BASE}\n${SAFE}`), typescript, d, lock(), 1)
    const { me, users, notes, change } = await import(join(d, 'index.ts'))
    users.add({ name: 'Ada', admin: true })
    users.add({ name: 'Bo' })
    const write = (author: number) => change(() => notes.add({ author, body: 'x' }))
    expect(write(2)).toBe(false)
    expect(me.as(2, () => write(1))).toBe(false)
    expect(me.as(2, () => write(2))).toBe(true)
    expect(me.as(1, () => change(() => notes.set(() => true, { body: 'y' })))).toBe(false) // an admin may remove it, not rewrite it
    expect(me.as(2, () => change(() => users.set((u: { id: number }) => u.id === 2, { admin: true })))).toBe(false)
    expect(() => me.as(1, () => { throw new Error('oops') })).toThrow('oops')
    expect(me.id).toBe(0)
    let late: boolean | undefined
    await me.as(1, async () => { await 0; late = change(() => notes.remove(() => true)) })
    expect(late).toBe(false)
    expect(me.as(1, () => change(() => notes.remove(() => true)))).toBe(true)
  })
  test('a database applies it to plain SQL, and will not keep anyone signed in', () => {
    const db = new Database(':memory:')
    apply(db, plan(read(`${BASE}\n${SAFE}`), db, true))
    db.exec("PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON; INSERT INTO users (name, admin) VALUES ('Ada', 1), ('Bo', 0)")
    const as = (who: number, sql: string) => { try { db.exec(`BEGIN; UPDATE given_me SET who = ${who}; ${sql}; UPDATE given_me SET who = NULL; COMMIT`) } catch (e) { if (db.inTransaction) db.exec('ROLLBACK'); throw e } }
    expect(() => db.exec("INSERT INTO notes (author, body) VALUES (2, 'x')")).toThrow(/Only add a note/)
    expect(() => as(1, "INSERT INTO notes (author, body) VALUES (2, 'x')")).toThrow(/Only add a note/)
    as(2, "INSERT INTO notes (author, body) VALUES (2, 'x')")
    expect(() => as(2, 'UPDATE users SET admin = 1 WHERE id = 2')).toThrow(/Only change admin/)
    as(2, "UPDATE users SET name = 'Bob' WHERE id = 2")
    expect(() => db.exec('UPDATE given_me SET who = 1')).toThrow(/FOREIGN KEY/)
    expect((db.query('SELECT who FROM given_me').get() as { who: null }).who).toBeNull()
  })
  for (const [target, conform, file, from, to] of [
    [typescript, conformTypescript, 'rules/s007.ts', 'my.admin === true', 'true'],
    [sqlite, conformSqlite, 'rules/s007.sql', 'given_my."admin" = 1', '1'],
  ] as const)
    test(`${target.name}: letting everyone in is caught`, async () => {
      const d = dir()
      const spec = read(`${BASE}\n${SAFE}`)
      expect((await build(spec, target, d, lock(), 2)).agrees?.wrong).toBeUndefined()
      const path = join(d, file)
      const was = readFileSync(path, 'utf8')
      expect(was).toContain(from)
      writeFileSync(path, was.replace(from, to))
      expect((await conform(spec, d, 2)).wrong).toBeDefined()
    }, 30_000)
})

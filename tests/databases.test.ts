// Postgres and MySQL, on real ones: tests/databases.sh bun test tests/databases.test.ts
import { beforeAll, describe, expect, test } from 'bun:test'
import { Glob, spawn, spawnSync } from 'bun'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from '../src/build'
import { read } from '../src/read'
import { mysql } from '../src/targets/mysql'
import { bloodPath } from '../src/targets/blood.try'
import { postgres } from '../src/targets/postgres'
import { dir, lock } from './helpers'
import { worked } from './random'
import { client, within, type Kind } from './together'

const root = resolve(import.meta.dir, '../samples')
const waiting = ['fizzbuzz', 'login', 'tictactoe']
const names = [...new Glob('*.given').scanSync(root)].map((f) => f.replace('.given', '')).filter((n) => !waiting.includes(n)).sort()
const SEATS = `A user has a name.
A session belongs to a user.
Given users from @db.users.
Given sessions from @db.sessions.
Whenever a user is removed, remove sessions with user equals that user.
Refuse anything that leaves more than 2 sessions per user.
Each user has a "+1" button to set name of that user to "a".
Each user has a "+1" button to set name of that user to "it's \\ b".`

const MADE = `A user has a late flag.
A ping has a name.
A mark has a name.
Whenever a ping is added, remove users with late equals true.
Whenever a user is removed, add a mark.
Show a "Go" button to add a user with late equals true and add a ping.`

// Each of its changes keeps the promise, as "Only" sees what "Whenever" did about the one before.
const DOORS = `A door has an open flag and a full flag.
A visit belongs to a door.
Get doors with open equals true as open doors.
Get doors with full equals true as full doors.
Whenever a door is removed, remove visits with door equals that door.
Whenever a door is added to open doors, set full of that door to true.
Only change open of a door when there are no visits with door equals its id.
Only change full of a door when its full equals false and its open equals true.
Only add a visit when its door is not in full doors.
There are never visits whose door is in full doors.`

describe.skipIf(!process.env.GIVEN_DATABASES)('databases', () => {
  for (const target of [postgres, mysql]) {
    const wrong = async (text: string, key = '') => { const spec = read(text, key); return (await build(spec, target, dir(), lock(), 1)).agrees!.wrong }
    for (const n of names) test(`${target.name} does what ${n} says`, async () => expect(await wrong(readFileSync(`${root}/${n}.given`, 'utf8'), `${root}/${n}.given`)).toBeUndefined(), 60_000)
    test(`${target.name} does what programs made at random say`, async () => {
      for (let i = 300; i < 312; i++) expect([i, await wrong(worked(i))]).toEqual([i, undefined])
    }, 120_000)
    test(`${target.name}: what is made and gone again in one change`, async () => {
      // There when the first round is over, and so removed in the next.
      expect(await wrong(MADE)).toBeUndefined()
      // Asked for one after another, they are changes of their own, so there was someone to remove.
      const pg = target === postgres
      const db = `given_test_${process.pid}`
      const cmd = (on: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres'] : ['mysql', '--batch', '--skip-column-names', ...(on ? [on] : [])])
      const run = (on: string, sql: string) => { const r = spawnSync(cmd(on), { stdin: Buffer.from(sql) }); expect(r.stderr.toString()).toBe(''); return r.stdout.toString().trim() }
      run('', `CREATE DATABASE ${db};`)
      try {
        run(db, target.units(read(MADE)).at(-1)!.text())
        const work = ['INSERT INTO users (late) VALUES (TRUE)', 'UPDATE users SET late = FALSE', 'DELETE FROM users']
        expect(run(db, `${pg ? `BEGIN; ${work.join('; ')}; COMMIT;` : `CALL given_start(); ${work.join('; CALL given_next(); ')}; CALL given_finish();`} SELECT (SELECT count(*) FROM marks) * 10 + (SELECT count(*) FROM given_changed);`)).toBe('10')
      } finally { run('', `DROP DATABASE ${db};`) }
    }, 60_000)
    test(`${target.name}: no transaction keeps a broken promise, whatever is in it`, async () => {
      const pg = target === postgres
      expect(await wrong(DOORS)).toBeUndefined()
      await within(target.name as Kind, read(DOORS), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client(target.name as Kind, db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        const id = (() => { let n = 0; return () => ++n })()
        const broken = `SELECT count(*) FROM visits AS v JOIN doors AS d ON d.id = v.door WHERE d.${pg ? '"full"' : '`full`'};`
        const refused = (sql: string, by: string) => { expect(ask(sql)).toContain(by); expect(ask(broken)).toBe('0') }
        const [begin, next, end] = pg ? ['BEGIN;', '', 'COMMIT;'] : ['CALL given_start();', 'CALL given_next();', 'CALL given_finish();']
        const add = (d: number, more = '') => ask(`${begin} INSERT INTO doors (id, open) VALUES (${d}, FALSE); ${next} ${more} ${end}`)
        const NO = 'Only add a visit when its door is not in full doors.'
        const a = id()
        expect(add(a)).toBe('')
        refused(`${begin} UPDATE doors SET open = TRUE WHERE id = ${a}; ${next} INSERT INTO visits (door) VALUES (${a}); ${end}`, NO)
        const b = id()
        expect(add(b, `INSERT INTO visits (door) VALUES (${b}); ${next} DELETE FROM visits; ${next} UPDATE doors SET open = TRUE WHERE id = ${b};`)).toBe('')
        expect(ask(`SELECT count(*) FROM doors WHERE id = ${b} AND ${pg ? '"full"' : '`full`'};`)).toBe('1')
        // Taken away and put back: its visits were removed in between.
        const c = id()
        expect(add(c, `INSERT INTO visits (door) VALUES (${c}); ${next} DELETE FROM doors WHERE id = ${c}; ${next} INSERT INTO doors (id) VALUES (${c});`)).toBe('')
        expect(ask(`SELECT count(*) FROM visits WHERE door = ${c};`)).toBe('0')
        // Nothing points at what is only added later.
        const d = id()
        expect(ask(`${begin} INSERT INTO visits (door) VALUES (${d}); ${next} INSERT INTO doors (id) VALUES (${d}); ${end}`)).toMatch(/has to be one there is|foreign key/)
        expect(ask('SELECT count(*) FROM visits;')).toBe('0')
        if (pg) {
          // Several rows, several statements in one, and code that does it.
          const e = id()
          expect(add(e)).toBe('')
          refused(`WITH x AS (UPDATE doors SET open = TRUE WHERE id = ${e} RETURNING id) INSERT INTO visits (door) SELECT id FROM x;`, NO)
          refused(`DO $$ BEGIN UPDATE doors SET open = TRUE WHERE id = ${e}; INSERT INTO visits (door) VALUES (${e}); END $$;`, NO)
          refused(`BEGIN; SAVEPOINT s; INSERT INTO visits (door) VALUES (99); ROLLBACK TO s; UPDATE doors SET open = TRUE WHERE id = ${e}; INSERT INTO visits (door) VALUES (${e}); COMMIT;`, NO)
          refused('TRUNCATE doors CASCADE;', 'Use DELETE.')
          expect(ask(`INSERT INTO doors (id, open) VALUES (${e}, TRUE) ON CONFLICT DO NOTHING; INSERT INTO visits (door) VALUES (${e}); DELETE FROM visits;`)).toBe('')
          expect(ask('SELECT count(*) FROM given_changed;')).toBe('0')
        } else {
          const e = id()
          expect(add(e)).toBe('')
          const one = 'Only one row is changed at a time.'
          refused(`CALL given_start(); UPDATE doors SET open = TRUE WHERE id = ${e}; INSERT INTO visits (door) VALUES (${e}); CALL given_finish();`, one)
          expect(ask(`CALL given_start(); INSERT INTO doors (id) VALUES (${id()}), (${id()}); CALL given_finish();`)).toContain(one)
          // Kept by a COMMIT that is not ours: whoever is next acts on it first.
          const f = id()
          expect(add(f)).toBe('')
          expect(ask(`CALL given_start(); UPDATE doors SET open = TRUE WHERE id = ${f}; COMMIT;`)).toBe('')
          refused(`CALL given_start(); INSERT INTO visits (door) VALUES (${f}); CALL given_finish();`, NO)
        }
      })
    }, 60_000)
    if (target === mysql) test('mysql: a change that was never finished stops nobody, and is not kept if a sentence refuses it', async () => {
      const text = 'A book has a title.\nA loan belongs to a book and has a lane number and a note.\nA mark has a name.\nWhenever a loan is added, add a mark.\nRefuse anything that leaves more than 1 loan per lane.\nThere are never more than 3 marks.'
      await within('mysql', read(text), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client('mysql', db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        const keep = (sql: string) => `CALL given_start(); ${sql}; CALL given_finish();`
        const loans = () => ask('SELECT id, book, FLOOR(lane), note FROM loans ORDER BY id;')
        const undone = () => ask('SELECT kind, id, was IS NULL, now IS NULL, why FROM given_undone; DELETE FROM given_undone;')
        expect(ask([1, 2].map((i) => keep(`INSERT INTO books (id) VALUES (${i})`) + keep(`INSERT INTO loans (id, book, lane, note) VALUES (${i}, ${i}, ${i}, 'x')`)).join(''))).toBe('')
        const before = loans()
        const [many, held] = ['Refuse anything that leaves more than 1 loan per lane.', 'The book of a loan has to be one there is.']
        const ends = ['COMMIT;', 'CREATE TABLE beside (n INTEGER); DROP TABLE beside;', 'COMMIT; KILL CONNECTION_ID();']
        let other = 10
        // Someone else, about something else, who is told nothing of it.
        const goes = () => { other++; expect(ask(keep(`INSERT INTO books (id) VALUES (${other})`))).toBe(''); expect(ask(`SELECT count(*) FROM books WHERE id = ${other};`)).toBe('1') }
        for (const end of ends) for (const [bad, said] of [
          ["INSERT INTO loans (id, book, lane) VALUES (9, 1, 2)", `loans\t9\t1\t0\t${many}`],
          ["UPDATE loans SET lane = 1, note = 'y' WHERE id = 2", `loans\t2\t0\t0\t${many}`],
          ['DELETE FROM books WHERE id = 2', `books\t2\t0\t1\t${held}`],
        ]) {
          ask(`CALL given_start(); ${bad}; ${end}`)
          goes()
          expect(loans()).toBe(before)
          expect(ask('SELECT count(*) FROM books WHERE id = 2;')).toBe('1')
          expect(undone().replace(/There (is|are) never more than 1 loan per lane\./, many)).toBe(said!)
        }
        // Killed before anything was kept: there is nothing to do.
        ask('CALL given_start(); DELETE FROM books WHERE id = 2; KILL CONNECTION_ID();')
        goes()
        expect(undone()).toBe('')
        // What is allowed is acted on.
        expect(ask('SELECT count(*) FROM marks;')).toBe('2')
        ask('CALL given_start(); INSERT INTO loans (id, book, lane) VALUES (3, 1, 3); COMMIT;')
        goes()
        expect(ask('SELECT count(*) FROM marks; SELECT count(*) FROM loans WHERE id = 3;')).toBe('3\n1')
        // Also if the row was taken away since by someone who forgot too, and then what that one did stands. One that goes back to a lane that is taken does not.
        ask('CALL given_start(); UPDATE loans SET lane = 4 WHERE id = 3; COMMIT;')
        ask("CALL given_start(); UPDATE loans SET note = 'later' WHERE id = 3; COMMIT;")
        goes()
        expect(ask('SELECT FLOOR(lane), note FROM loans WHERE id = 3;')).toBe('4\tlater')
        ask('CALL given_start(); UPDATE loans SET lane = 1 WHERE id = 3; COMMIT;')
        ask("CALL given_start(); UPDATE loans SET note = 'latest' WHERE id = 3; COMMIT;")
        goes()
        expect(ask('SELECT FLOOR(lane), note FROM loans WHERE id = 3;')).toBe('4\tlatest')
        expect(undone()).toStartWith('loans\t3')
        ask('CALL given_start(); UPDATE loans SET lane = 5 WHERE id = 3; COMMIT;')
        ask('CALL given_start(); DELETE FROM loans WHERE id = 3; COMMIT;')
        goes()
        expect(ask('SELECT count(*) FROM loans WHERE id = 3;') + undone()).toBe('0')
        // Finishing after all: it was found already, or is judged now.
        expect(ask('CALL given_start(); INSERT INTO loans (id, book, lane) VALUES (9, 1, 2); COMMIT; CALL given_finish();')).toContain('There was a COMMIT before this')
        expect(loans()).toBe(before)
        expect(undone()).toStartWith('loans\t9')
        // Many find it at once, and someone who is still at work is left alone.
        const spawned = (sql: string) => new Response(spawn(client('mysql', db), { stdin: Buffer.from(sql), stdout: 'ignore', stderr: 'pipe' }).stderr).text()
        ask('CALL given_start(); INSERT INTO loans (id, book, lane) VALUES (9, 1, 2); COMMIT;')
        ask('CALL given_start(); UPDATE loans SET lane = 2 WHERE id = 1; COMMIT;')
        const said = await Promise.all(Array.from({ length: 16 }, (_, i) => spawned(keep(`INSERT INTO books (id) VALUES (${100 + i})${i % 4 ? '' : '; SELECT SLEEP(0.5)'}`))))
        expect(said.join('')).toBe('')
        expect(ask('SELECT count(*) FROM books WHERE id >= 100; SELECT count(*) FROM given_undone;')).toBe('16\n2')
        expect(loans()).toBe(before)
        const slow = spawned(keep("INSERT INTO loans (id, book, lane) VALUES (7, 1, 7); SELECT SLEEP(1)"))
        await Bun.sleep(400)
        goes()
        expect(ask('SELECT count(*) FROM loans WHERE id = 7;')).toBe('0')
        expect((await slow).trim()).toMatch(/^$|3 marks/)
        expect(ask('SELECT (SELECT count(*) FROM given_changed) + (SELECT count(*) FROM given_turn);')).toBe('0')
      })
    }, 60_000)
    if (target === postgres) test('postgres: every row of a statement is a change of its own', async () => {
      const text = 'A book has a title.\nA loan belongs to a book.\nA mark has a name.\nGiven books from @db.books.\nRefuse anything that leaves more than 1 loan per book.\nWhenever a loan is removed, add a mark.'
      await within('postgres', read(text), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client('postgres', db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        expect(ask('INSERT INTO books (id) SELECT generate_series(1, 5); INSERT INTO loans (book) SELECT id FROM books; DELETE FROM loans; SELECT count(*) FROM marks;')).toBe('5')
        // Within a statement too: one more is refused, even if the statement would take it away again.
        expect(ask('INSERT INTO loans (book) VALUES (1), (1);')).toContain('more than 1 loan per book')
        expect(ask('SELECT count(*) FROM loans;')).toBe('0')
      })
    }, 60_000)
    test(`${target.name}: code that does something else is caught`, async () => {
      const d = dir()
      const units = target.units
      const broken = { ...target, units: (s: Parameters<typeof units>[0]) => units(s).map((u) => ({ ...u, text: () => u.text().replaceAll('AS some_of_them) > 2', 'AS some_of_them) > 3') })) }
      expect((await build(read(SEATS), broken, d, lock(), 1)).agrees!.wrong).toContain('expected it to be refused')
    }, 60_000)
    test(`${target.name}: what something belongs to is settled when it is made`, async () => {
      const d = dir()
      expect((await build(read(readFileSync(`${root}/library.given`, 'utf8')), target, d, lock(), 2)).agrees!.wrong).toBeUndefined()
      const pg = target === postgres
      const db = `given_settled_${process.pid}`
      const cmd = (on: string, sql: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres', '-c', sql] : ['mysql', '--batch', '--skip-column-names', on || 'mysql', '-e', sql])
      const run = (...sqls: string[]) => { const p = spawnSync(cmd(db, pg ? sqls.join('; ') : `CALL given_start(); ${sqls.join('; CALL given_next(); ')}; CALL given_finish()`)); return p.stderr.toString() }
      spawnSync(cmd('', `CREATE DATABASE ${db}`))
      try {
        expect(spawnSync(pg ? ['psql', '-Xq', '-v', 'ON_ERROR_STOP=1', '-d', db] : ['mysql', db], { stdin: readFileSync(join(d, 'schema.sql')), stdout: 'ignore' }).stderr.toString()).toBe('')
        expect(run("INSERT INTO books (title) VALUES ('a')", "INSERT INTO books (title) VALUES ('b')", "INSERT INTO readers (name) VALUES ('c')", 'INSERT INTO loans (book, reader) VALUES (1, 1)', 'INSERT INTO loans (book, reader) VALUES (2, 1)')).toBe('')
        expect(run('UPDATE loans SET book = 1')).toContain("A loan's book is settled when it is made.")
        expect(run('UPDATE loans SET id = 9 WHERE id = 1')).toContain('The id of a loan never changes.')
        expect(spawnSync(cmd(db, 'SELECT id, book FROM loans ORDER BY id')).stdout.toString().replace(/\D+/g, ' ').trim()).toBe('1 1 2 2')
      } finally { spawnSync(cmd('', `DROP DATABASE ${db}`)) }
    }, 60_000)
    test(`${target.name} keeps a promise when many ask at once`, async () => {
      const d = dir()
      expect((await build(read(SEATS), target, d, lock(), 1)).agrees!.wrong).toBeUndefined()
      const pg = target === postgres
      const db = `given_test_${process.pid}`
      const cmd = (on: string, sql: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres', '-c', sql] : ['mysql', '--batch', '--skip-column-names', on || 'mysql', '-e', sql])
      const one = (sql: string) => (pg ? sql : `CALL given_start(); ${sql}; CALL given_finish()`)
      spawnSync(cmd('', `CREATE DATABASE ${db}`))
      try {
        const made = spawnSync(pg ? ['psql', '-Xq', '-v', 'ON_ERROR_STOP=1', '-d', db] : ['mysql', db], { stdin: readFileSync(join(d, 'schema.sql')), stdout: 'ignore' })
        expect(made.stderr.toString()).toBe('')
        spawnSync(cmd(db, one("INSERT INTO users (name) VALUES ('a')")))
        const user = pg ? '"user"' : '`user`'
        const ran = await Promise.all(Array.from({ length: 20 }, async () => { const p = spawn(cmd(db, one(`INSERT INTO sessions (${user}) VALUES (1)`)), { stderr: 'pipe', stdout: 'ignore' }); return new Response(p.stderr).text() }))
        expect(ran.filter((x) => !x).length).toBe(2)
        for (const x of ran.filter((y) => y)) expect(x).toContain('more than 2 sessions per user.')
        spawnSync(cmd(db, one('DELETE FROM users')))
        expect(spawnSync(cmd(db, 'SELECT count(*) FROM sessions')).stdout.toString().trim()).toBe('0')
      } finally { spawnSync(cmd('', `DROP DATABASE ${db}`)) }
    }, 60_000)
  }
})

// tests/blood.test.ts sees that both programs write the same files. This sees that the one in Blood can try them too.
describe.skipIf(!process.env.GIVEN_DATABASES)('the program in Blood', () => {
  const program = process.env.GIVEN_PROGRAM ?? `${dir()}-given`
  beforeAll(() => {
    if (process.env.GIVEN_PROGRAM) return
    const p = spawnSync([bloodPath(), 'build', 'given.main', `-o=${program}`], { cwd: resolve(root, '../blood'), stdout: 'pipe', stderr: 'pipe' })
    if (p.exitCode) throw new Error(p.stdout.toString() + p.stderr.toString())
  }, 300_000)
  const make = (at: string, path: string, to: string) => { const r = spawnSync([program, 'build', path, '--to', to, '--upto', '1'], { cwd: at, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, NO_COLOR: '1' } }); return { out: r.stdout.toString(), err: r.stderr.toString() } }
  for (const to of ['postgres', 'mysql']) {
    test(`tries every sample on ${to}`, () => {
      const at = dir()
      cpSync(root, at, { recursive: true })
      for (const n of names) expect([n, make(at, `${n}.given`, to)]).toEqual([n, { out: expect.stringContaining('behaves as the sentences say'), err: '' }])
    }, 110_000)
    test(`tries what was made at random on ${to}, and catches code that does something else`, () => {
      const at = dir()
      mkdirSync(at, { recursive: true })
      for (let i = 312; i < 321; i++) {
        writeFileSync(`${at}/${i}.given`, worked(i))
        const r = make(at, `${i}.given`, to)
        // Number 315 adds a booking whenever one is added, so there is nothing to try: it is stopped before it is built.
        if (i === 315) expect(r.out).toContain('Statement 10 sets itself off again and again, and never finish')
        else expect([i, r]).toEqual([i, { out: expect.stringContaining('behaves as the sentences say'), err: '' }])
      }
      writeFileSync(`${at}/app.given`, SEATS)
      make(at, 'app.given', to)
      const file = `${at}/out/app/${to}/rules/s006.sql`
      const was = readFileSync(file, 'utf8')
      expect(was).toContain('AS some_of_them) > 2')
      writeFileSync(file, was.replaceAll('AS some_of_them) > 2', 'AS some_of_them) > 3'))
      expect(make(at, 'app.given', to).err).toContain('expected it to be refused')
    }, 110_000)
  }
})

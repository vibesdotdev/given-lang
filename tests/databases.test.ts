// Postgres and MySQL, on real ones: tests/databases.sh bun test tests/databases.test.ts
import { describe, expect, test } from 'bun:test'
import { Glob, spawn, spawnSync } from 'bun'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build, hold, read, units, write } from './given'
import { dir } from './helpers'
import { worked } from './random'
import { LETTERS } from './texts'
import { client, within } from './together'

const root = resolve(import.meta.dir, '../samples')
const waiting = ['fizzbuzz', 'login', 'tictactoe']
const names = [...new Glob('*.given').scanSync(root)].map((f) => f.replace('.given', '')).filter((n) => !waiting.includes(n)).sort()
const SEATS = `A user has a name.
A session belongs to a user.
Given users from @db.users.
Given sessions from @db.sessions.
Whenever a user is removed, remove sessions with user equals that user.
Never allow more than 2 sessions per user.
Each user has a "+1" button to set name of that user to "a".
Each user has a "+1" button to set name of that user to "it's \\ b".`

const CALLED = `A guest has a full name, a phone number text, a birth date, a shoe size number and a very shy flag.
A visit belongs to a guest as main guest.
Get guests that are very shy as very shy guests.
Whenever a guest is removed, remove visits with main guest equals that guest.
Never allow more than 1 guest per full name.
Never allow more than 2 visits per main guest.
Never allow guests whose shoe size is more than 60.
Only add a visit when its main guest is not in very shy guests.`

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

// What takes 10 seconds here takes over two minutes on a computer that is busy, so these limits only end what would never end.
describe.skipIf(!process.env.GIVEN_DATABASES)('databases', () => {
  for (const target of ['postgres', 'mysql'] as const) {
    const made = (text: string, d: string, path?: string, upto = 1) => { const r = build(read(text, path), target, d, undefined, upto); return r.wrong ?? r.untried }
    const wrong = (text: string, path?: string) => made(text, dir(), path)
    for (const n of names) test(`${target} does what ${n} says`, async () => expect(wrong(readFileSync(`${root}/${n}.given`, 'utf8'), `${root}/${n}.given`)).toBeUndefined(), 900_000)
    // With one of each, so without going on to three. These two are given a change as a whole, so what is made at random needs no more than
    // that, and it would take twice the time. The programs that do need three of something are in several.test.ts.
    test(`${target} does what programs made at random say`, async () => {
      for (let i = 300; i < 321; i++) expect([i, wrong(worked(i))]).toEqual([i, undefined])
    }, 900_000)
    test(`${target}: letters from everywhere`, async () => expect(wrong(LETTERS)).toBeUndefined(), 900_000)
    test(`${target}: names of several words`, async () => expect(wrong(CALLED)).toBeUndefined(), 900_000)
    test(`${target}: what is made and gone again in one change`, async () => {
      // There when the first round is over, and so removed in the next.
      expect(wrong(MADE)).toBeUndefined()
      // Asked for one after another, they are changes of their own, so there was someone to remove.
      const pg = target === 'postgres'
      const db = `given_test_${process.pid}`
      const cmd = (on: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres'] : ['mysql', '--batch', '--skip-column-names', ...(on ? [on] : [])])
      const run = (on: string, sql: string) => { const r = spawnSync(cmd(on), { stdin: Buffer.from(sql) }); expect(r.stderr.toString()).toBe(''); return r.stdout.toString().trim() }
      run('', `CREATE DATABASE ${db};`)
      try {
        run(db, units(read(MADE), target).find((u) => u.path === 'schema.sql')!.text)
        const work = ['INSERT INTO users (late) VALUES (TRUE)', 'UPDATE users SET late = FALSE', 'DELETE FROM users']
        expect(run(db, `${pg ? `BEGIN; ${work.join('; ')}; COMMIT;` : `CALL given_start(); ${work.join('; CALL given_next(); ')}; CALL given_finish();`} SELECT (SELECT count(*) FROM marks) * 10 + (SELECT count(*) FROM given_changed);`)).toBe('10')
      } finally { run('', `DROP DATABASE ${db};`) }
    }, 900_000)
    test(`${target}: no transaction keeps a broken promise, whatever is in it`, async () => {
      const pg = target === 'postgres'
      expect(wrong(DOORS)).toBeUndefined()
      await within(target, read(DOORS), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client(target, db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        const id = (() => { let n = 0; return () => ++n })()
        const broken = `SELECT count(*) FROM visits AS v JOIN doors AS d ON d.id = v.door WHERE d.${pg ? '"full"' : '`full`'};`
        const refused = (sql: string, by: string) => { expect(ask(sql)).toContain(by); expect(ask(broken)).toBe('0') }
        const [begin, next, end] = pg ? ['BEGIN;', '', 'COMMIT;'] : ['CALL given_start();', 'CALL given_next();', 'CALL given_finish();']
        const add = (d: number, more = '') => ask(`${begin} INSERT INTO doors (id, open) VALUES (${d}, FALSE); ${next} ${more} ${end}`)
        const NO = 'A visit can only be added when its door is not a full door.'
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
        expect(ask(`${begin} INSERT INTO visits (door) VALUES (${d}); ${next} INSERT INTO doors (id) VALUES (${d}); ${end}`)).toMatch(/There can't be a visit without its door\.|foreign key/)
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
    }, 900_000)
    if (target === 'mysql') test('mysql: a change that was never finished stops nobody, and is not kept if a sentence refuses it', async () => {
      const text = 'A book has a title.\nA loan belongs to a book and has a lane number and a note.\nA mark has a name.\nWhenever a loan is added, add a mark.\nNever allow more than 1 loan per lane.\nThere are never more than 3 marks.'
      await within('mysql', read(text), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client('mysql', db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        const keep = (sql: string) => `CALL given_start(); ${sql}; CALL given_finish();`
        const loans = () => ask('SELECT id, book, FLOOR(lane), note FROM loans ORDER BY id;')
        const undone = () => ask('SELECT kind, id, was IS NULL, now IS NULL, why FROM given_undone; DELETE FROM given_undone;')
        expect(ask([1, 2].map((i) => keep(`INSERT INTO books (id) VALUES (${i})`) + keep(`INSERT INTO loans (id, book, lane, note) VALUES (${i}, ${i}, ${i}, 'x')`)).join(''))).toBe('')
        const before = loans()
        const [many, held] = ["There can't be two loans with the same lane.", "There can't be a loan without its book."]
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
    }, 900_000)
    if (target === 'postgres') test('postgres: every row of a statement is a change of its own', async () => {
      const text = 'A book has a title.\nA loan belongs to a book.\nA mark has a name.\nGiven books from @db.books.\nNever allow more than 1 loan per book.\nWhenever a loan is removed, add a mark.'
      await within('postgres', read(text), async (db) => {
        const ask = (sql: string) => { const p = spawnSync(client('postgres', db), { stdin: Buffer.from(sql) }); return (p.stdout.toString() + p.stderr.toString()).trim() }
        expect(ask('INSERT INTO books (id) SELECT generate_series(1, 5); INSERT INTO loans (book) SELECT id FROM books; DELETE FROM loans; SELECT count(*) FROM marks;')).toBe('5')
        // Within a statement too: one more is refused, even if the statement would take it away again.
        expect(ask('INSERT INTO loans (book) VALUES (1), (1);')).toContain("A book can't have more than 1 loan.")
        expect(ask('SELECT count(*) FROM loans;')).toBe('0')
      })
    }, 900_000)
    test(`${target}: code that does something else is caught`, async () => {
      const d = dir()
      const spec = read(SEATS)
      write(spec, target, d)
      let count = 0
      for (const f of (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith('.sql'))) { const was = readFileSync(join(d, f), 'utf8'), now = was.replaceAll('AS some_of_them) > 2', 'AS some_of_them) > 3'); if (now !== was) { count++; writeFileSync(join(d, f), now) } }
      expect(count).toBeGreaterThan(0)
      expect(hold(spec, target, d, 1).wrong).toContain('expected it to be refused')
    }, 900_000)
    test(`${target}: whoever is refused is told all of it, and a program finds the statement`, async () => {
      // Quotes, markup, what starts something in a string, letters of other languages, and more than the 128 characters MySQL lets an error have.
      const hard = `O'Brien's <b>lane</b> & $x \${1} $$ \\ \\n %s \`q\` – zu spät 日本 𠮷 שלום${', and so on'.repeat(12)}!`
      const text = `A room has a name.\nA lane belongs to a room and has a day date.\nWhenever a room is removed, remove lanes with room equals that room.\nNever allow two lanes with the same room and the same day.\nWhen statement 4 refuses, say "${hard}".\nOnly remove a room when its name is not "O'Brien".`
      expect(wrong(text)).toBeUndefined()
      await within(target, read(text), async (db) => {
        const pg = target === 'postgres'
        const ask = (sql: string) => { const p = spawnSync(client(target, db), { stdin: Buffer.from(sql) }); return p.stdout.toString() + p.stderr.toString() }
        const told = (sql: string) => {
          if (!pg) return spawnSync(client(target, db), { stdin: Buffer.from(`CALL given_start(); ${sql}; CALL given_finish(); SELECT @given_statement, @given_refused;`) }).stdout.toString().trim().split('\n').at(-1)!.split('\t')
          const all = ask(`\\set VERBOSITY verbose\n${sql};`)
          return [/CONSTRAINT NAME:  statement (.*)/.exec(all)?.[1], /ERROR:  \w{5}: (.*)/.exec(all)?.[1]]
        }
        const [begin, next, end] = pg ? ['', '', ''] : ['CALL given_start();', 'CALL given_next();', 'CALL given_finish();']
        expect(ask(`${begin} INSERT INTO rooms (name) VALUES ('O''Brien'); ${next} INSERT INTO lanes (room, day) VALUES (1, '2026-01-01'); ${end}`)).toBe('')
        expect(told("INSERT INTO lanes (room, day) VALUES (1, '2026-01-01')")).toEqual(['4', hard])
        expect(told('DELETE FROM rooms')).toEqual(['6', `A room can only be removed when its name is not "O'Brien".`])
        expect(told('UPDATE lanes SET room = 7')).toEqual(['2', "A lane's room is settled when it is made."])
        if (!pg) expect(told("INSERT INTO lanes (room, day) VALUES (1, '2026-01-02')")).toEqual(['NULL', 'NULL'])
      })
    }, 900_000)
    test(`${target}: what something belongs to is settled when it is made`, async () => {
      const d = dir()
      expect(made(readFileSync(`${root}/library.given`, 'utf8'), d, undefined, 2)).toBeUndefined()
      const pg = target === 'postgres'
      const db = `given_settled_${process.pid}`
      const cmd = (on: string, sql: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres', '-c', sql] : ['mysql', '--batch', '--skip-column-names', on || 'mysql', '-e', sql])
      const run = (...sqls: string[]) => { const p = spawnSync(cmd(db, pg ? sqls.join('; ') : `CALL given_start(); ${sqls.join('; CALL given_next(); ')}; CALL given_finish()`)); return p.stderr.toString() }
      spawnSync(cmd('', `CREATE DATABASE ${db}`))
      try {
        expect(spawnSync(pg ? ['psql', '-Xq', '-v', 'ON_ERROR_STOP=1', '-d', db] : ['mysql', db], { stdin: readFileSync(join(d, 'schema.sql')), stdout: 'ignore' }).stderr.toString()).toBe('')
        expect(run("INSERT INTO books (title) VALUES ('a')", "INSERT INTO books (title) VALUES ('b')", "INSERT INTO readers (name) VALUES ('c')", 'INSERT INTO loans (book, reader) VALUES (1, 1)', 'INSERT INTO loans (book, reader) VALUES (2, 1)')).toBe('')
        expect(run('UPDATE loans SET book = 1')).toContain("A loan's book is settled when it is made.")
        expect(run('UPDATE loans SET id = 9 WHERE id = 1')).toContain('An id never changes.')
        expect(spawnSync(cmd(db, 'SELECT id, book FROM loans ORDER BY id')).stdout.toString().replace(/\D+/g, ' ').trim()).toBe('1 1 2 2')
      } finally { spawnSync(cmd('', `DROP DATABASE ${db}`)) }
    }, 900_000)
    test(`${target} keeps a promise when many ask at once`, async () => {
      const d = dir()
      expect(made(SEATS, d)).toBeUndefined()
      const pg = target === 'postgres'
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
        for (const x of ran.filter((y) => y)) expect(x).toContain("A user can't have more than 2 sessions.")
        spawnSync(cmd(db, one('DELETE FROM users')))
        expect(spawnSync(cmd(db, 'SELECT count(*) FROM sessions')).stdout.toString().trim()).toBe('0')
      } finally { spawnSync(cmd('', `DROP DATABASE ${db}`)) }
    }, 900_000)
  }
})

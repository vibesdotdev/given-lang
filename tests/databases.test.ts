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
      // Never there as far as anyone can tell.
      const pg = target === postgres
      const db = `given_test_${process.pid}`
      const cmd = (on: string) => (pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres'] : ['mysql', '--batch', '--skip-column-names', ...(on ? [on] : [])])
      const run = (on: string, sql: string) => { const r = spawnSync(cmd(on), { stdin: Buffer.from(sql) }); expect(r.stderr.toString()).toBe(''); return r.stdout.toString().trim() }
      run('', `CREATE DATABASE ${db};`)
      try {
        run(db, target.units(read(MADE)).at(-1)!.text())
        const work = 'INSERT INTO users (late) VALUES (TRUE); UPDATE users SET late = FALSE; DELETE FROM users;'
        expect(run(db, `${pg ? `BEGIN; ${work} COMMIT;` : `CALL given_start(); ${work} CALL given_finish();`} SELECT (SELECT count(*) FROM marks) + (SELECT count(*) FROM given_changed);`)).toBe('0')
      } finally { run('', `DROP DATABASE ${db};`) }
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
      const run = (sql: string) => { const p = spawnSync(cmd(db, pg ? sql : `CALL given_start(); ${sql}; CALL given_finish()`)); return p.stderr.toString() }
      spawnSync(cmd('', `CREATE DATABASE ${db}`))
      try {
        expect(spawnSync(pg ? ['psql', '-Xq', '-v', 'ON_ERROR_STOP=1', '-d', db] : ['mysql', db], { stdin: readFileSync(join(d, 'schema.sql')), stdout: 'ignore' }).stderr.toString()).toBe('')
        expect(run("INSERT INTO books (title) VALUES ('a'), ('b'); INSERT INTO readers (name) VALUES ('c'); INSERT INTO loans (book, reader) VALUES (1, 1), (2, 1)")).toBe('')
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
        for (const x of ran.filter((y) => y)) expect(x).toContain('Refuse anything that leaves more than 2 sessions per user.')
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

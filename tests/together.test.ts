// Many clients at once, all changing the same few things, in a real Postgres and a real MySQL: tests/databases.sh bun test tests/together.test.ts
import { describe, expect, test } from 'bun:test'
import { spawn } from 'bun'
import { readFileSync } from 'node:fs'
import { read, type Spec } from './given'
import { program, worked } from './random'
import { client, fight, within, type Fight, type Kind } from './together'

const sample = (name: string) => read(readFileSync(new URL(`../samples/${name}.given`, import.meta.url), 'utf8'))
const how = (seed: number, more: Partial<Fight> = {}): Fight => ({ clients: 12, each: 40, few: 3, seed, ...more })
// Rules that set each other off, links, sets that look through other sets, counts for each and for all, and who is asking.
const SAMPLES = ['library', 'chat', 'stock', 'team', 'booking', 'poll', 'kanban', 'payment', 'bank', 'blog', 'links', 'orders']

const LANES = 'A booking has a lane number, a day number and a name.\nRefuse anything that leaves bookings where the number of bookings with lane equals their lane and day equals their day is more than 1.'

describe.skipIf(!process.env.GIVEN_DATABASES)('side by side is the same as one at a time', () => {
  for (const kind of ['postgres', 'mysql'] as Kind[]) {
    const same = async (spec: Spec, h: Fight) => {
      const r = await fight(kind, spec, h)
      expect({ wrong: r.wrong, odd: r.odd }).toEqual({ wrong: undefined, odd: [] })
      expect(r.kept).toBeGreaterThan(0)
      return r
    }
    for (const name of SAMPLES) test(`${kind}: ${name}`, async () => { await same(sample(name), how(1)) }, 60000)
    // Up to three changes in one transaction, and in Postgres up to three rows in one statement: each is a change of its own.
    for (const name of SAMPLES) test(`${kind}: ${name}, several at once`, async () => { await same(sample(name), how(2, { more: 3 })) }, 60000)
    for (const seed of [5, 6, 7, 8]) test(`${kind}: random programs, several at once ${seed}`, async () => {
      for (const text of [program(seed), worked(seed)]) await same(read(text), how(seed, { more: 3 }))
    }, 60000)
    for (const seed of [1, 2, 3, 4, 15]) {
      test(`${kind}: random program ${seed}`, async () => { await same(read(program(seed)), how(seed)) }, 60000)
      test(`${kind}: random program that is worked out ${seed}`, async () => { await same(read(worked(seed)), how(seed)) }, 60000)
    }
    test(`${kind}: what has nothing to do with each other never gets in the way`, async () => {
      const seats = read('A user has a name.\nA session belongs to a user.\nWhenever a user is removed, remove sessions with user equals that user.\nRefuse anything that leaves more than 2 sessions per user.')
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
      const lanes = read(LANES)
      const left = { done: 0, undone: 0 }
      // Of what was left, some has to be done and some undone. Few are undone, and now and then none in a whole fight, so there are more until there was one.
      for (let i = 0; i < 2 || (kind === 'mysql' && i < 10 && !(left.done && left.undone)); i++) {
        const more = i % 2 ? 3 : 1
        const r = await same(lanes, how(3 + more, { each: 80, more, forgets: kind === 'mysql' }))
        left.done += r.left?.done ?? 0
        left.undone += r.left?.undone ?? 0
      }
      if (kind === 'mysql') expect(Math.min(left.done, left.undone)).toBeGreaterThan(0)
      await within(kind, lanes, async (db) => {
        const pg = kind === 'postgres'
        // Half book it, and half move there from a day of their own, all at the same moment.
        const keep = (x: string) => (pg ? `${x};\n` : `CALL given_start(); ${x}; CALL given_finish();\n`)
        const ask = (sql: string) => new Response(spawn(client(kind, db), { stdin: Buffer.from(sql), stdout: 'pipe', stderr: 'pipe' }).stdout).text()
        await ask(Array.from({ length: 8 * 40 }, (_, i) => keep(`INSERT INTO bookings (id, lane, day) VALUES (${i + 1}, 9, ${i + 1})`)).join(''))
        await Promise.all(Array.from({ length: 8 }, (_, c) => ask(Array.from({ length: 40 }, (_, i) => keep(c % 2 ? `UPDATE bookings SET lane = 1, day = ${i} WHERE id = ${c * 40 + i + 1}` : `INSERT INTO bookings (lane, day) VALUES (1, ${i})`)).join(''))))
        expect((await ask('SELECT count(*), count(DISTINCT day) FROM bookings WHERE lane = 1;')).match(/\d+/g)).toEqual(['40', '40'])
      })
    }, 180_000) // up to ten fights, as many as it takes until some was left done and some undone
    // A plain COMMIT, or DDL, where given_finish should have been. Whoever comes next acts on what it left, or takes it back.
    if (kind === 'mysql') for (const name of SAMPLES) test(`${kind}: ${name}, and some forget to finish`, async () => {
      for (const more of [1, 3]) await same(sample(name), how(4 + more, { more, forgets: true }))
    }, 60000)
    if (kind === 'mysql') for (const seed of [9, 10, 11, 12]) test(`${kind}: random programs, and some forget to finish ${seed}`, async () => {
      for (const text of [program(seed), worked(seed)]) await same(read(text, 'random.given'), how(seed, { more: 2, forgets: true }))
    }, 60000)
    // Three forget it one after another, with the same id: one adds it, one removes it, and one adds another. Whoever comes next has found only the first by then.
    if (kind === 'mysql') test('mysql: what gets the id of something that was left stays', async () => {
      const change = (schema: string) => {
        const at = (s: string, here: string, more: string) => { expect(s.split(here).length).toBe(2); return s.replace(here, () => `${more}${here}`) }
        const waits = (of: string) => `  WHILE @finder AND NOT EXISTS (SELECT 1 FROM step WHERE is_done = '${of}') DO DO SLEEP(0.01); END WHILE;\n`
        return `CREATE TABLE step (is_done VARCHAR(20));\n${at(at(schema,
          '  SELECT max(n) INTO at_n FROM given_undone WHERE finder = CONNECTION_ID();\n', `  IF @finder THEN DO GET_LOCK('found', 0); END IF;\n${waits('removed')}`),
          '    DELETE given_undone FROM given_undone FORCE INDEX (finder)', `  IF @finder THEN DO GET_LOCK('taken back', 0); END IF;\n${waits('another')}`)}
DELIMITER //
CREATE PROCEDURE after_lock(which VARCHAR(20)) BEGIN WHILE IS_USED_LOCK(which) IS NULL DO DO SLEEP(0.01); END WHILE; END //
CREATE PROCEDURE after_step(which VARCHAR(20)) BEGIN WHILE NOT EXISTS (SELECT 1 FROM step WHERE is_done = which) DO DO SLEEP(0.01); END WHILE; END //
DELIMITER ;`
      }
      await within(kind, read(LANES), async (db, ask) => {
        const by = async (sql: string) => { const p = spawn(client(kind, db), { stdin: Buffer.from(sql), stdout: 'pipe', stderr: 'pipe' }); return `${await new Response(p.stdout).text()}${await new Response(p.stderr).text()}`.trim() }
        const begun = (n: number) => `CALL given_start(); DO GET_LOCK('begun ${n}', 0);`
        const said = await Promise.all([
          by(`CALL after_lock('begun 1'); CALL after_lock('begun 2'); CALL given_start(); INSERT INTO bookings (id, lane, day, name) VALUES (1, 1, 1, 'first'); INSERT INTO step VALUES ('added'); COMMIT;`),
          by(`${begun(1)} CALL after_lock('found'); DELETE FROM bookings WHERE id = 1; INSERT INTO step VALUES ('removed'); COMMIT;`),
          by(`${begun(2)} CALL after_lock('taken back'); INSERT INTO bookings (id, lane, day, name) VALUES (1, 2, 2, 'another'); INSERT INTO step VALUES ('another'); COMMIT;`),
          by(`CALL after_step('added'); SET @finder = TRUE; CALL given_start(); CALL given_finish();`),
        ])
        ask('CALL given_start(); CALL given_finish();')
        expect(ask('SELECT id, name FROM bookings;')).toBe('1\tanother')
        expect(said).toEqual(['', '', '', ''])
        expect(ask('SELECT count(*) FROM given_undone;')).toBe('0')
      }, change)
    }, 60000)
    // An account that is gone halfway through a payment to itself, and then there again: taking the money found nobody, and giving it back
    // would make some. It is gone from the start, or goes while the payment waits to hold on to it.
    if (kind === 'mysql') for (const goes of [false, true]) test(`mysql: what turns up halfway is not acted on by half${goes ? ', when it went just before' : ''}`, async () => {
      const give = '    UPDATE `accounts` FORCE INDEX (PRIMARY) SET `balance` = `accounts`.`balance` + `it_amount`'
      const change = (schema: string) => {
        expect(schema.split(give).length).toBe(2)
        return `CREATE TABLE step (is_done VARCHAR(20));\n${schema.replace(give, () => `    IF @pays THEN DO GET_LOCK('taken', 0); WHILE NOT EXISTS (SELECT 1 FROM step) DO DO SLEEP(0.01); END WHILE; END IF;\n${give}`)}
DELIMITER //
CREATE PROCEDURE after_lock(which VARCHAR(20)) BEGIN WHILE IS_USED_LOCK(which) IS NULL DO DO SLEEP(0.01); END WHILE; END //
CREATE PROCEDURE after_someone_waits() BEGIN DECLARE n INTEGER DEFAULT 0; WHILE n = 0 DO DO SLEEP(0.01); SELECT count(*) INTO n FROM performance_schema.data_lock_waits; END WHILE; END //
DELIMITER ;`
      }
      await within(kind, sample('bank'), async (db, ask) => {
        const by = async (sql: string) => { const p = spawn(client(kind, db), { stdin: Buffer.from(sql), stdout: 'ignore', stderr: 'pipe' }); return (await new Response(p.stderr).text()).trim() }
        const add = 'CALL given_start(); INSERT INTO accounts (id, balance) VALUES (1, 0); CALL given_finish();'
        if (goes) ask(add)
        const said = await Promise.all([
          by(`${goes ? "CALL after_lock('gone');" : ''} SET @pays = TRUE; CALL given_start(); INSERT INTO transfers (id, payer, payee, amount) VALUES (1, 1, 1, 3); CALL given_finish();`),
          by(`${goes ? "CALL given_start(); DELETE FROM accounts WHERE id = 1; DO GET_LOCK('gone', 0); CALL after_someone_waits(); CALL given_finish();" : ''} CALL after_lock('taken'); ${add} INSERT INTO step VALUES ('added');`),
        ])
        expect(ask('SELECT id, CAST(balance AS SIGNED) FROM accounts;')).toBe('1\t0')
        expect(ask('SELECT count(*) FROM transfers;')).toBe('0')
        expect(said).toEqual([expect.stringContaining('try it again'), ''])
      }, change)
    }, 60000)
    // A session for a user who isn't there yet when the session wants to hold on to them, and is by the time someone looks. Nobody holds them
    // then, so they can go again before the session is kept: after it was judged, or in the middle of that.
    if (kind === 'mysql') for (const amid of [false, true]) test(`mysql: what turns up halfway and goes again is not pointed at${amid ? ', when it goes sooner' : ''}`, async () => {
      const change = (schema: string) => {
        const at = (s: string, here: string, more: string) => { expect(s.split(here).length).toBe(2); return s.replace(here, () => `${more}${here}`) }
        const waits = (says: string, of: string) => `  IF @adds THEN DO GET_LOCK('${says}', 0); WHILE NOT EXISTS (SELECT 1 FROM step WHERE is_done = '${of}') DO DO SLEEP(0.01); END WHILE; END IF;\n`
        const held = '    CALL `given_s003_notes`(given_since);\n'
        const judged = amid ? /    SELECT \(JSON_CONTAINS_PATH\(@given_kinds, 'one', '\$\."users"'\).*\n/.exec(schema)![0] : '  DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();\n  COMMIT;\nEND //\nDELIMITER ;'
        return `CREATE TABLE step (is_done VARCHAR(20));\n${at(at(schema, held, waits('looked', 'added')), judged, waits('judged', 'removed'))}
DELIMITER //
CREATE PROCEDURE after_lock(which VARCHAR(20)) BEGIN WHILE IS_USED_LOCK(which) IS NULL DO DO SLEEP(0.01); END WHILE; END //
CREATE PROCEDURE after_step(which VARCHAR(20)) BEGIN WHILE NOT EXISTS (SELECT 1 FROM step WHERE is_done = which) DO DO SLEEP(0.01); END WHILE; END //
DELIMITER ;`
      }
      await within(kind, read("A user has a late flag.\nA session belongs to a user.\nWhenever a session is removed, mark that session's user as late."), async (db, ask) => {
        const by = async (sql: string) => { const p = spawn(client(kind, db), { stdin: Buffer.from(sql), stdout: 'ignore', stderr: 'pipe' }); return (await new Response(p.stderr).text()).trim() }
        const said = await Promise.all([
          by("SET @adds = TRUE; CALL given_start(); INSERT INTO sessions (id, user) VALUES (1, 1);\nCALL given_finish();\nDO GET_LOCK('judged', 0); CALL after_step('removed');"),
          by("CALL after_lock('looked'); CALL given_start(); INSERT INTO users (id) VALUES (1); CALL given_finish(); INSERT INTO step VALUES ('added'); CALL after_lock('judged'); CALL given_start(); DELETE FROM users WHERE id = 1; CALL given_finish(); INSERT INTO step VALUES ('removed');"),
        ])
        expect(ask('SELECT (SELECT count(*) FROM users), (SELECT count(*) FROM sessions);')).toBe('0\t0')
        expect(said).toEqual([expect.stringContaining('try it again'), ''])
      }, change)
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

// "Holds" has to be true: each of these was once said to hold, or to finish, and did not.
import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, checkAll } from '../src/build'
import { checkExample, covered, implied } from '../src/check'
import { read } from '../src/read'
import { Machine, type World } from '../src/world'
import { plural } from '../src/ir'
import { schemaParts } from '../src/targets/sqlite'
import { SqlWriter } from '../src/targets/sql'
import { sqlite } from '../src/targets/sqlite'
import { typescript } from '../src/targets/typescript'
import type { Target } from '../src/targets/target'
import { dir, lock } from './helpers'

const LIBRARY = readFileSync(join(import.meta.dir, '../samples/library.given'), 'utf8')
const check = (text: string, upto = 2) => checkAll(read(text), lock(), upto).map(({ title, result: r }) => ({ title, status: r.status, story: r.status === 'broken' ? r.story.join('\n') : r.status === 'gave up' ? r.why.join('\n') : covered(r.upto ?? { things: {}, values: {} }) }))
const one = (text: string, title: string, upto?: number) => check(text, upto).find((x) => x.title.startsWith(title))!

describe('what is settled', () => {
  const says = "A loan's book is settled when it is made."
  test('is refused by SQLite, in words', async () => {
    const d = dir()
    expect((await build(read(LIBRARY), sqlite, d, lock(), 2)).agrees!.wrong).toBeUndefined()
    const db = new Database(':memory:')
    db.exec(`PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON; ${readFileSync(join(d, 'schema.sql'), 'utf8')}`)
    db.exec("INSERT INTO books (id, title) VALUES (1, 'a'), (2, 'b'); INSERT INTO readers (id, name) VALUES (1, 'c'); INSERT INTO loans (id, book, reader) VALUES (1, 1, 1), (2, 2, 1)")
    expect(() => db.exec('UPDATE loans SET book = 1')).toThrow(says)
    expect(() => db.exec('UPDATE loans SET id = 3 WHERE id = 1')).toThrow('The id of a loan never changes.')
    expect(db.query('SELECT book FROM loans ORDER BY id').values()).toEqual([[1], [2]])
  })
  test('is refused by TypeScript, in words', async () => {
    const d = dir()
    expect((await build(read(LIBRARY), typescript, d, lock(), 2)).agrees!.wrong).toBeUndefined()
    const app = await import(join(d, 'index.ts'))
    app.books.add({ title: 'a' }, { title: 'b' })
    app.readers.add({ name: 'c' })
    app.loans.add({ book: 1, reader: 1 })
    app.loans.add({ book: 2, reader: 1 })
    app.loans.set(() => true, { book: 1 })
    expect(app.refusal.value).toBe(says)
    app.loans.set((x: { id: number }) => x.id === 1, { id: 9 })
    expect(app.refusal.value).toBe('An id never changes.')
    expect(app.loans.rows).toEqual([{ id: 1, book: 1, reader: 1 }, { id: 2, book: 2, reader: 1 }])
  })
  test('a target that lets it through is caught', async () => {
    for (const target of [sqlite, typescript]) {
      const leaky: Target = { ...target, units: (s) => target.units(s).map((u) => (/rules\/s003/.test(u.path) ? { ...u, text: () => (target === sqlite ? 'SELECT 1;\n' : 'export {}\n') } : u)) }
      expect((await build(read(LIBRARY), leaky, dir(), lock(), 2)).agrees!.wrong).toContain('book becomes')
    }
  })
  test('unless a sentence changes it, and then the checker does too', () => {
    const TASKS = 'A user has a name.\nA task belongs to a user as owner.\nWhenever a user is removed, remove tasks with owner equals that user.\nOnly add a task when there are no tasks with owner equals its owner.\nThere are never more than 1 task per owner.'
    expect(one(TASKS.replace('there are no tasks with owner equals its owner', 'the number of tasks with owner equals its owner is less than 1'), 'There are never')).toMatchObject({ status: 'holds' })
    const moved = `${TASKS.replace('there are no tasks with owner equals its owner', 'the number of tasks with owner equals its owner is less than 1')}\nOnly change owner of a task when its owner is not 1.`
    expect(one(moved, 'There are never')).toMatchObject({ status: 'broken', story: expect.stringContaining("'s owner becomes user") })
  })
})

test('two fields changed at once', () => {
  const s = `A crate has a wide flag and a tall flag.
Only add a crate when its wide equals false and its tall equals false.
Only change wide of a crate when its tall equals false.
Only change tall of a crate when its wide equals false.
There are never crates with wide equals true and tall equals true.`
  expect(one(s, 'There are never')).toMatchObject({ status: 'broken', story: expect.stringContaining('crate 1 becomes wide and crate 1 becomes tall, at once') })
})

test('numbers are tried on both sides of every sum', () => {
  const guard = 'when its price is at most 100 and its tax is at most 50 and its fee is at most 50.'
  const s = (max: number) => `A line has a price number and a tax number and a fee number.\nOnly add a line ${guard}\nRefuse anything that leaves lines where their price is more than 100.\nRefuse anything that leaves lines where their tax is more than 50.\nRefuse anything that leaves lines where their fee is more than 50.\nThere are never lines where their price plus their tax plus their fee is more than ${max}.`
  expect(one(s(199), 'There are never')).toMatchObject({ status: 'broken', story: expect.stringContaining('price 100, tax 50, fee 50') })
  expect(one(s(200), 'There are never')).toMatchObject({ status: 'holds', story: expect.stringContaining('price 0, 98, 99, 100, 101, 200 or 201') })
  expect(one('A line has a price number and a tax number.\nThere are never lines where their price times 3 plus their tax is more than 500.', 'There are never').status).toBe('broken')
  expect(one('A line has a price number and a tax number.\nThere are never lines where their price plus their tax is less than their price.', 'There are never').status).toBe('broken')
})

test('numbers that get too big to count in', () => {
  const s = 'A cell has a size number and a big flag.\nGet cells with big equals true as big cells.\nWhenever a cell is added to big cells, set size of that cell to its size times 4000000000 and set size of that cell to its size times 4000000000.\nOnly add a cell when its size is more than 1000000.'
  expect(one(s, 'The sentences')).toMatchObject({ status: 'holds', story: expect.stringContaining('counting no further than') })
})

test('running out of room is an answer of its own, and nothing is built on it', async () => {
  const flags = [...'abcdefghijklmnopqrs'].map((x) => `s${x}`)
  const s = `A box has ${flags.map((x) => `a ${x} flag`).join(' and ')}.\nThere are never boxes with ${flags.map((x) => `${x} equals true`).join(' and ')}.\nRefuse anything that would break statement 2.`
  expect(one(s, 'There are never boxes')).toMatchObject({ status: 'gave up', story: expect.stringContaining('more to try than I have room for') })
  const file = join(dir(), 'boxes.given')
  await Bun.write(file, s)
  const run = (...more: string[]) => Bun.spawnSync(['bun', join(import.meta.dir, '../src/cli.ts'), 'build', file, '--to', 'typescript', '--out', dir(), ...more], { stdout: 'pipe', stderr: 'pipe' })
  const cli = run()
  expect(cli.exitCode).toBe(1)
  expect(cli.stdout.toString()).toContain('GAVE UP')
  expect(cli.stdout.toString()).not.toContain('written')
  const asked = run('--even-if-unsure')
  expect(asked.stdout.toString()).toMatch(/GAVE UP[^]*behaves as the sentences say in all [1-9]/)
  expect(asked.exitCode).toBe(0)
}, 60_000)

test('nothing tried is not agreement', async () => {
  const endless = await build(read('A note has a text.\nWhenever a note is added, add a note.'), typescript, dir(), lock(), 2)
  expect(endless.agrees).toMatchObject({ cases: 0, wrong: expect.stringContaining('nothing could be tried') })
  // Where no sentence looks at anything there is still something to try.
  const plain = await build(read('A note has a text and a done flag.'), typescript, dir(), lock(), 2)
  expect(plain.agrees!.wrong).toBeUndefined()
  expect(plain.agrees!.cases).toBeGreaterThan(20)
})

test('adding more every time never finishes', () => {
  expect(one('A note has a text.\nWhenever a note is added, add a note.', 'The sentences')).toMatchObject({ status: 'broken', story: expect.stringContaining('Statement 2 sets itself off again and again, and never finish: there is more every time') })
  expect(one('A cat has a name.\nA dog has a name.\nWhenever a cat is added, add a dog.\nWhenever a dog is added, add a cat.', 'The sentences').status).toBe('broken')
  const three = 'A user has a name.\nA log belongs to a user.\nWhenever a user is added, add a log with user equals that user and add a log with user equals that user and add a log with user equals that user.\nThere are never more than 2 logs per user.'
  expect(one(three, 'There are never').status).toBe('broken') // which takes more room than there is at first
})

test('what belongs to its own kind can be made', () => {
  expect(one('A person belongs to a person as boss.\nThere are never more than 1 person per boss.', 'There are never').status).toBe('broken')
  const ring = "A team belongs to a member as lead.\nA member belongs to a team.\nOnly remove a team when it has no members.\nThere are never teams where their lead's team is not their id."
  expect(one(ring, 'There are never')).toMatchObject({ status: 'gave up', story: expect.stringContaining('There can never be a first') })
})

test('nothing can belong to what is not there', async () => {
  const spec = read(LIBRARY)
  // The published form promises it too, so the comparison finds a target that lets it through.
  const lets: Target = { ...typescript, units: (s) => typescript.units(s).map((u) => (u.path === 'rules/links.ts' ? { ...u, text: () => 'export {}\n' } : u)) }
  expect((await build(spec, lets, dir(), lock(), 2)).agrees!.wrong).toContain('expected it to be refused')
  const d = dir()
  await build(spec, typescript, d, lock(), 2)
  const app = await import(join(d, 'index.ts'))
  app.books.add({ title: 'a' })
  app.loans.add({ book: 1, reader: 9 })
  expect([app.loans.rows, app.refusal.value]).toEqual([[], 'Every loan belongs to a reader that still exists.'])
})

/** Changes a database in ways nobody chose, with values the checker never tried, and looks at every promise after each one. */
function broken(text: string, seed: number, steps = 250): string[] {
  const spec = read(text)
  const [w, m, parts, db] = [new SqlWriter(spec), new Machine(spec, {}, {}), schemaParts(spec), new Database(':memory:')]
  for (const p of [...parts.tables, ...parts.sets, ...parts.rules]) db.exec(p.sql)
  db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON')
  const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const pick = <T>(xs: T[]) => xs[any(xs.length)]
  const things = [...spec.things.values()]
  let world: World = {}
  const look = () => { world = Object.fromEntries(things.map((t) => [t.plural, (db.query(`SELECT * FROM "${w.table(t)}"`).all() as World[string]).map((r) => ({ ...r, ...Object.fromEntries(t.fields.filter((f) => f.type === 'flag').map((f) => [f.name, !!r[f.name]])) }))])) }
  look()
  for (let i = 0; i < steps; i++) {
    const t = pick(things)!
    const rows = world[t.plural]!
    const values = t.fields.map((f) => [f.name, f.type === 'ref' ? pick(world[plural(f.to)]!)?.id ?? 1 : f.type === 'flag' ? any(2) : f.type === 'number' ? any(200) - 20 : f.type === 'choice' ? `'${pick(f.options)}'` : "''"])
    const some = values.filter(() => any(2))
    const row = pick(rows)
    const how = any(5)
    try {
      if (how < 2 && !t.single) db.exec(`INSERT INTO "${w.table(t)}" (id, ${values.map(([f]) => `"${f}"`).join(', ')}) VALUES (${Math.max(0, ...rows.map((r) => r.id)) + 1}, ${values.map(([, v]) => v).join(', ')})`)
      else if (how === 2 && !t.single && row) db.exec(`DELETE FROM "${w.table(t)}" WHERE id = ${row.id}`)
      else if (row && some.length) db.exec(`UPDATE "${w.table(t)}" SET ${some.map(([f, v]) => `"${f}" = ${v}`).join(', ')} WHERE id = ${row.id}`)
    } catch { continue } // refused
    look()
    const bad = [...spec.promises, ...implied(spec)].filter((p) => m.offenders(world, p).length)
    if (bad.length) return bad.map((p) => String(p.n))
  }
  return []
}
test('what is said to hold also holds in a database that is changed at random', () => {
  for (const name of ['samples/library', 'samples/blog', 'samples/cart', 'samples/links', 'examples/users', 'examples/members']) {
    const text = readFileSync(join(import.meta.dir, `../${name}.given`), 'utf8')
    expect(check(text).every((x) => x.status === 'holds')).toBe(true)
    for (let seed = 1; seed <= 5; seed++) expect([name, broken(text, seed)]).toEqual([name, []])
  }
  // And it does find what is wrong, when a sentence is missing.
  const less = LIBRARY.replace(/^Only add a loan .*$/m, '')
  expect([1, 2, 3].some((seed) => broken(less, seed).length > 0)).toBe(true)
  expect(one(less, 'There are never').status).toBe('broken')
}, 60_000)

test('an example can say that nothing belongs to what is not there', () => {
  const spec = read(`A user has a name.\nA session belongs to a user.\nWhenever a user is removed, remove sessions with user equals that user.\nFor example, add a session with user equals 1, then it is refused.`)
  expect(checkExample(spec, spec.examples[0]!).status).toBe('holds')
})

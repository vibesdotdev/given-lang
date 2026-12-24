// Proofs, for any number of things. The Blood program makes them, with z3 or cvc5 if there is one here, or the one that GIVEN_SOLVER names.
// What a solver says is only worth as much as what it was told, so that is attacked: nothing proved may be broken by the checker, and
// everything the machine does has to be possible to the solver.
import { describe, expect, test } from 'bun:test'
import { appendFileSync, chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { program as given } from './given'
import { dir } from './helpers'
import { program as simple, worked } from './random'

const real = process.env.GIVEN_SOLVER || Bun.which('z3') || Bun.which('cvc5')
const solving = describe.skipIf(!real)
if (!real) console.log('There is no z3 or cvc5 here, so what they say is not tried.')

const run = (solver: string, ...args: string[]) => {
  const p = Bun.spawnSync([given, ...args], { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, GIVEN_SOLVER: solver, NO_COLOR: '1' } })
  return { code: p.exitCode, said: p.stdout.toString() + p.stderr.toString() }
}
const ask = (message: unknown, solver = real!) => {
  const p = Bun.spawnSync([given], { stdin: Buffer.from(JSON.stringify(message)), stdout: 'pipe', stderr: 'pipe', env: { ...process.env, GIVEN_SOLVER: solver } })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString())
}
const coreOf = (text: string, path = 'x.given') => ask({ ask: 'read', path, files: [{ path, text }] }).program
const file = (text: string, name = 'x') => { const d = dir(); mkdirSync(d, { recursive: true }); const f = join(d, `${name}.given`); writeFileSync(f, text); return f }
/** Something that is asked as if it were a solver. */
const fake = (body: string, name = 'pretend 1.0') => {
  const f = `${dir()}-solver`
  writeFileSync(f, `#!/bin/sh\nif [ "$1" = --version ]; then echo "${name}"; exit; fi\n${body}\n`)
  chmodSync(f, 0o755)
  return f
}
const YES = `sed -n 's/^(echo "\\(.*\\)")$/\\1\\nunsat/p' "$1"`
const lockOf = (f: string) => JSON.parse(readFileSync(`${f}.lock`, 'utf8'))

const DOOR = `A door is open or not and is alarmed or not.
A visit belongs to a door.
Get doors with open equals true as open doors.
Get doors with alarmed equals true as alarmed doors.
Whenever a door is added to open doors, mark that door as alarmed.
Only add a visit when its door is not in alarmed doors.
Only change open of a door when it has no visits.
Only change alarmed of a door when it is in open doors and it is not in alarmed doors.
Whenever a door is removed, remove that door's visits.
There are never visits whose door is in open doors.
`
const LIBRARY = `A book has a title.
A reader has a name.
A loan belongs to a book and belongs to a reader.
Only add a loan when its book has no loans.
Whenever a book is removed, remove that book's loans.
Whenever a reader is removed, remove that reader's loans.
There are never more than 1 loan per book.
`

describe('without a solver', () => {
  test('nothing is said to be so for ever, and it says how it could be', () => {
    const f = file(LIBRARY)
    const r = run('/nowhere/z3', 'check', f)
    expect(r.code).toBe(0)
    expect(r.said).toContain('holds  There is never more than 1 loan per book.')
    expect(r.said).toContain('With z3 or cvc5 here')
    expect(r.said).not.toMatch(/^always (?!The sentences finish)/m) // which takes no solver
    expect(lockOf(f).proofs).toBeUndefined()
    expect(run('none', 'check', f).said).not.toContain('z3')
  })
  test('--proved refuses', () => {
    const r = run('/nowhere/z3', 'check', file(LIBRARY), '--proved')
    expect(r.code).not.toBe(0)
    expect(r.said).toContain('Not proved for any number of things')
  })
})

describe('a solver that does not say no', () => {
  for (const [what, body] of [
    ['does not know', YES.replace('unsat', 'unknown')],
    ['runs out of time', YES.replace('unsat', 'timeout')],
    ['says it could be', YES.replace('unsat', 'sat')],
    ['complains first', YES.replace('unsat', '(error \\"what is this\\")\\nunsat')],
    ['crashes', 'kill -9 $$'],
    ['stops halfway', 'echo "question 0"; exit 1'],
    ['answers what was not asked', 'echo unsat; echo unsat; echo "question 9999"; echo unsat; echo "question -1"; echo unsat; echo "question x"; echo unsat'],
    ['says nothing', 'exit 0'],
    ['talks', 'echo "question 0 unsat"; echo "it is unsat"'],
  ] as const) test(what, () => {
    const f = file(LIBRARY)
    const r = run(fake(body), 'check', f)
    expect(r.code).toBe(0)
    expect(r.said).not.toMatch(/^always (?!The sentences finish)/m) // which takes no solver
    expect(r.said).not.toContain('Nobody can ever')
    expect(r.said).toMatch(/so far There is never more than 1 loan per book\. .*up to 2 books.*\n +Not proved for more than that: /)
    expect(run(fake(body), 'check', f, '--proved').code).not.toBe(0)
  }, 30_000)
})

describe('what is kept', () => {
  const yes = (name?: string) => fake(YES, name)
  test('a proof is as good without a solver, until anything it rests on changes', () => {
    const f = file(LIBRARY)
    expect(run(yes(), 'check', f).said).toContain('always There is never more than 1 loan per book. proved for any number of things by pretend 1.0')
    const kept = Object.values(lockOf(f).proofs) as { by: string; proved: boolean; against: string[] }[]
    expect(kept.length).toBeGreaterThan(2)
    expect(kept.every((x) => x.by === 'pretend 1.0' && x.proved)).toBe(true)
    const again = run('/nowhere/z3', 'check', f, '--proved')
    expect(again.code).toBe(0)
    expect(again.said).toContain('always There is never more than 1 loan per book. proved for any number of things by pretend 1.0, rests on 4, unchanged')
    appendFileSync(f, 'A shelf has a name.\n') // has no part in it
    expect(run('/nowhere/z3', 'check', f).said).toContain('always There is never more than 1 loan per book')
  })
  // Everything that is taken for granted: what may be done, what is set off, what is refused, and the other promises.
  for (const [what, more] of [
    ['a sentence it was proved against', 'Instead of statement 4, only add a loan when its reader has no loans.\n'],
    ['something new that can happen', 'Whenever a reader is added, add a loan with reader equals that reader.\n'],
    ['another thing that is refused', "Refuse anything that leaves loans whose book's title is \"x\".\n"],
    ['another promise that could be leant on', "There are never more than 2 loans per book.\n"],
    ['what can be changed', 'Only change book of a loan when its reader has no loans.\n'],
  ] as const) test(`it is void with ${what}`, () => {
    const f = file(LIBRARY)
    run(yes(), 'check', f)
    appendFileSync(f, more)
    const r = run('/nowhere/z3', 'check', f)
    expect(r.said).toContain('There is never more than 1 loan per book')
    expect(r.said).not.toContain('always There is never more than 1 loan per book')
  })
  test('it is void when a promise it leant on is dropped', () => {
    const f = file(`${LIBRARY}There are never more than 2 loans per book.\n`)
    run(yes(), 'check', f)
    appendFileSync(f, 'Forget statement 8.\n')
    expect(run('/nowhere/z3', 'check', f).said).not.toContain('always There is never more than 1 loan per book')
  })
  test('what one solver could not do is asked of another, and not again of the same', () => {
    const f = file(LIBRARY)
    const count = `${dir()}-count`
    const slow = fake(`echo x >> ${count}\nexit 0`)
    run(slow, 'check', f)
    const asked = readFileSync(count, 'utf8').length
    expect(run(slow, 'check', f).said).toContain('so far')
    expect(readFileSync(count, 'utf8').length).toBe(asked)
    expect(run(yes('other 2.0'), 'check', f).said).toContain('always There is never more than 1 loan per book. proved for any number of things by other 2.0')
  })
})

describe('one limit for all that a solver does', () => {
  // This one says that every question took it 3 million steps, of the 40 million there are.
  const STEEP = `sed -n 's/^(echo "\\(.*\\)")$/\\1\\nunknown\\n(:rlimit 3000000)/p' "$1"`
  test('what it does not get to is said by name, not asked again of the same, and --take-longer gives it more', () => {
    const f = file(LIBRARY)
    const count = `${dir()}-count`
    const steep = fake(`echo x >> ${count}\n${STEEP}`, 'z3 1.0')
    const asked = () => readFileSync(count, 'utf8').length
    const short = run(steep, 'check', f)
    expect(short.code).toBe(0)
    expect(short.said).toMatch(/so far There is never more than 1 loan per book\..*\n +Not proved for more than that: there was more to find out than I have room for/)
    const first = asked()
    expect(run(steep, 'check', f).said).toContain('there was more to find out than I have room for')
    expect(asked()).toBe(first)
    run(steep, 'check', f, '--take-longer')
    const longer = asked()
    expect(longer).toBeGreaterThan(first)
    run(steep, 'check', f, '--take-longer')
    run(steep, 'check', f)
    expect(asked()).toBe(longer)
    expect(run(fake(YES, 'z3 1.0'), 'check', f, '--proved').code).not.toBe(0) // the same one, and nothing has changed
    expect(run(fake(YES, 'z3 2.0'), 'check', f, '--proved').code).toBe(0)
  })
})

solving('with a solver', () => {
  const samples = ['samples', 'examples'].flatMap((d) => readdirSync(d).filter((x) => x.endsWith('.given') && !/fizz|login|tictac/.test(x)).map((x) => join(d, x)))
  for (const path of samples) test(`everything ${basename(path)} promises is proved`, () => {
    const all = ask({ ask: 'prove', program: coreOf(readFileSync(path, 'utf8'), path) }).results
    expect(all.filter((x: { proved: boolean }) => !x.proved)).toEqual([])
  }, 60_000)

  test('always, so far, breaks, and what nobody can ever do', () => {
    const f = file(`A room has a size number and a name.
A booking belongs to a room.
Whenever a room is removed, remove that room's bookings.
Only add a booking when the number of bookings with room equals its room is less than 1.
Only remove a booking when its room has no bookings.
There are never more than 1 booking per room.
There are never rooms whose size is more than 5.
`)
    const r = run(real!, 'check', f)
    expect(r.code).not.toBe(0)
    expect(r.said).toContain('always There is never more than 1 booking per room')
    expect(r.said).toContain('BREAKS There are never rooms whose size is more than 5')
    expect(r.said).toContain('careful Nobody can ever remove a booking: statement 5 always refuses it.')
  }, 60_000)
  test('so far names what is in the way, and only --proved minds', () => {
    const f = file(DOOR)
    const r = run(real!, 'check', f)
    expect(r.code).toBe(0)
    expect(r.said).toMatch(/so far There are never visits whose door is in open doors\. .*up to 2 doors/)
    expect(r.said).toMatch(/Not proved for more than that: .*adding a visit could break it/)
    expect(run(real!, 'check', f, '--proved').code).not.toBe(0)
    appendFileSync(f, 'There are never open doors where alarmed equals false.\n') // what it needed to know
    const now = run(real!, 'check', f, '--proved')
    expect(now.code).toBe(0)
    expect(now.said).toContain('always There are never visits whose door is in open doors')
  }, 60_000)
  test('counts that follow what is added and removed', () => {
    for (const text of [
      `A room has a size number.\nA booking belongs to a room.\nOnly add a booking when the number of bookings with room equals its room is less than its room's size.\nOnly change size of a room when it has no bookings.\nWhenever a room is removed, remove that room's bookings.\nRefuse anything that leaves rooms where their size is less than 0.\nThere are never rooms where the number of bookings with room equals their id is more than their size.`,
      `A room has a name and a taken number.\nA booking belongs to a room.\nOnly add a room when its taken is 0.\nOnly change taken of a room when the number of bookings with room equals its id is not its taken.\nWhenever a booking is added, increase taken of that booking's room by 1.\nWhenever a booking is removed, decrease taken of that booking's room by 1.\nWhenever a room is removed, remove that room's bookings.\nThere are never rooms where their taken is not the number of bookings with room equals their id.`,
    ]) for (const x of ask({ ask: 'prove', program: coreOf(text) }).results) expect(x).toMatchObject({ proved: true })
  }, 60_000)
})

// PROVE_FROM and PROVE_TO try more of them.
const from = Number(process.env.PROVE_FROM ?? 1000), to = Number(process.env.PROVE_TO ?? 1008)
solving('attacked', () => {
  const fair = (text: string, upto: number, path = 'x.given') => {
    let core
    try { core = coreOf(text, path) } catch { return 0 }
    if (!core) return 0
    const proofs = ask({ ask: 'prove', program: core }).results as { title: string; proved: boolean }[]
    const checks = ask({ ask: 'check', program: core, upto }).results as { title: string; status: string }[]
    proofs.forEach((x, i) => {
      expect(checks[i]!.title).toBe(x.title)
      if (x.proved && checks[i]!.status === 'broken') throw new Error(`Proved, and it breaks: ${x.title}\n${text}`)
    })
    expect(ask({ ask: 'attack', program: core, upto, most: 25 }).odd).toEqual([])
    return proofs.filter((x) => x.proved).length
  }
  for (const name of ['library', 'blog', 'notes', 'orders'])
    test(`${name}, with each sentence taken out in turn`, () => {
      const text = readFileSync(`samples/${name}.given`, 'utf8')
      let proved = 0
      for (let i = 1; i <= 12; i++) proved += fair(`${text}\nForget statement ${i}.`, 2, `samples/${name}.given`)
      expect(proved).toBeGreaterThan(5)
    }, 110_000)
  test('who may ask at all, which nobody asks of midnight and the clock', () => {
    const app = `A person has a name, an email and an admin flag.
Given the signed-in person as me.
People sign in with their email.
The first person to sign in is an admin.
Only people who are signed in may use this.
A task has a title, a done flag and a due date.
`
    const shut = `${app}Only add a task when its done equals false or the number of people is 0.
Only change done of a task when the number of people is 0.
There are never tasks with done equals true.
`
    const late = 'Get tasks whose due is before today as late tasks.\n'
    expect(fair(`${app}${late}Whenever a task is added to late tasks, remove that task.\nThere are never late tasks.`, 2)).toBeGreaterThan(0)
    expect(fair(shut, 2)).toBeGreaterThan(0) // with no people nobody is signed in, so nobody asks
    const says = (text: string) => run(real!, 'check', file(text), '--proved').said
    expect(says(shut)).toMatch(/always There are never tasks with done equals true\..* rests on 5, 7 and 8/)
    for (const [more, when] of [['Every day, mark all tasks as done.', '1 day goes by'], [`${late}Whenever a task is added to late tasks, mark that task as done.`, 'it becomes 2028-02-29']]) {
      fair(shut + more, 2)
      expect(says(shut + more)).toMatch(new RegExp(`BREAKS There are never tasks with done equals true\\.[^]*person 1 is removed\\s+\\d\\. ${when}`))
    }
  }, 600_000)
  for (let i = from; i < to; i += 2)
    test(`programs made at random, ${i} and ${i + 1}`, () => { for (const k of [i, i + 1]) { fair(simple(k), 2); fair(worked(k), 1) } }, 110_000)
})

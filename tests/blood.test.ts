// The part of Given that is written in Blood, held to the same answers as the part written in TypeScript.
import { beforeAll, describe, expect, test } from 'bun:test'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { build, checkAll } from '../src/build'
import { EMBEDDED } from '../src/embed'
import { lower } from '../src/core'
import { canonical, type Spec } from '../src/ir'
import { FORMS, ReadError, read, sentences } from '../src/read'
import { sayerOf } from '../src/say'
import { bloodPath } from '../src/targets/blood.try'
import { external } from '../src/targets/external'
import { dir, FULL, grow, KINDS, lock } from './helpers'
import { amended, inFiles, joined, reaching, scrambled, type Files, WHOSE, worked } from './random'

// GIVEN_PROGRAM holds one that is already built to all of this, such as the one people download.
const program = process.env.GIVEN_PROGRAM ?? `${dir()}-given`
beforeAll(() => {
  if (process.env.GIVEN_PROGRAM) return
  const p = Bun.spawnSync([bloodPath(), 'build', 'given.main', `-o=${program}`], { cwd: 'blood', stderr: 'pipe', stdout: 'pipe' })
  if (p.exitCode) throw new Error(p.stdout.toString() + p.stderr.toString())
}, 300_000)

const text = (name: string) => readFileSync(`samples/${name}.given`, 'utf8')
type Said = { title: string; status: string; story?: string[]; situations?: number; changes?: number; upto?: unknown; why?: string | string[]; needs?: string[]; idle?: string[]; blame?: string[] }
const inBlood = (spec: Spec, upto: number): Said[] => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'check', program: lower(spec), upto })), stdout: 'pipe', stderr: 'pipe' })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString()).results
}
const slim = (r: Said): Said => (r.status === 'holds'
  ? { title: r.title, status: r.status, situations: r.situations, changes: r.changes, upto: r.upto, needs: r.needs!.map(String), idle: (r.idle ?? []).map(String) }
  : r.status === 'gave up' ? { title: r.title, status: r.status, why: r.why, upto: r.upto, situations: r.situations, changes: r.changes }
  : { title: r.title, status: r.status, story: r.story, blame: r.blame!.map(String) })
function same(spec: Spec, upto = 2): number {
  const ours = checkAll(spec, lock(), upto).filter((c) => !c.title.startsWith('Example')).map((c) => slim({ title: c.title, ...c.result } as unknown as Said))
  expect(inBlood(spec, upto).map(slim)).toEqual(ours)
  return ours.filter((r) => r.status === 'broken').length
}

describe('the machine', () => {
  for (const name of ['todo', 'chat', 'weather', 'payment', 'stock', 'team', 'booking', 'timer'])
    test(`does the same with ${name}`, async () => {
      expect((await build(read(text(name)), external(program), dir(), lock(), 2)).agrees!.wrong).toBeUndefined()
    }, 60_000)
})

describe('the checker', () => {
  for (const name of ['team', 'weather', 'cart', 'timer', 'orders', 'poll'])
    test(`tries the same situations of ${name}, and finds the same`, () => void same(read(text(name))), 60_000)
  test('tells the same story of what goes wrong, whichever sentence is missing', () => {
    let broken = 0
    for (const name of ['library', 'notes', 'blog', 'todo', 'timer']) {
      const lines = text(name).split('\n').filter((l) => l && !/^(#|For example|Show)/.test(l))
      lines.forEach((_, i) => {
        let spec
        try { spec = read(lines.filter((_, k) => k !== i).join('\n')) } catch { return }
        broken += same(spec)
      })
    }
    expect(broken).toBeGreaterThan(10)
  }, 60_000)
  test('loops, and sentences that disagree', () => {
    const base = 'A lamp has an on flag and a count number.\n'
    expect(same(read(`${base}Get lamps with on equals true as lit lamps.\nWhenever a lamp is added to lit lamps, set on of that lamp to false.\nWhenever a lamp is removed from lit lamps, set on of that lamp to true.`))).toBe(1)
    expect(same(read(`${base}Whenever a lamp is added, set count of that lamp to 1.\nWhenever a lamp is added, set count of that lamp to 2.`))).toBe(1)
  })
  test('comes to the same numbers, the same room and the same reasons to give up', () => {
    const many = [...'abcdefghijklmnopqrs'].map((x) => `s${x}`)
    for (const x of [
      'A crate has a wide number and a tall number.\nOnly change wide of a crate when its wide plus its tall is less than 9.\nThere are never crates where their wide plus their tall is more than 9.',
      'A line has a price number and a tax number.\nOnly add a line when its price is at most 100 and its tax is at most 75.\nThere are never lines where their price plus their tax times 2 is more than 249.\nThere are never lines where 7 minus their price times 3 is less than their tax.',
      'A cell has a size number and a big flag.\nGet cells with big equals true as big cells.\nWhenever a cell is added to big cells, set size of that cell to its size times 4000000000 and set size of that cell to its size times 4000000000.',
      'A note has a text.\nWhenever a note is added, add a note.',
      'A person belongs to a person as boss.\nThere are never more than 1 person per boss.',
      "A team belongs to a member as lead.\nA member belongs to a team.\nThere are never teams where their lead's team is not their id.",
      'A user has a name.\nA log belongs to a user.\nWhenever a user is added, add a log with user equals that user and add a log with user equals that user and add a log with user equals that user.\nThere are never more than 4 logs per user.',
      'A user has a name.\nA task belongs to a user as owner and has a done flag.\nWhenever a user is removed, remove tasks with owner equals that user.\nOnly change owner of a task when its done equals false.\nThere are never more than 2 tasks per owner.',
      `A box has ${many.map((x) => `a ${x} flag`).join(' and ')}.\nThere are never boxes with ${many.map((x) => `${x} equals true`).join(' and ')}.\nRefuse anything that would break statement 2.`,
    ]) same(read(x))
  }, 60_000)
  test('programs made at random', () => { for (let i = 200; i < 215; i++) same(read(worked(i)), 1) }, 60_000)
})

// ---- reading

const plainly = (x: unknown) => canonical(JSON.parse(JSON.stringify(x)))
const ours = (files: Files, path: string): unknown => {
  try {
    const spec = read(files[path]!, path, (said, from) => {
      const key = new URL(said.endsWith('.given') ? said : `${said}.given`, `file://${from}`).pathname
      if (!(key in files)) throw new Error('no such file')
      return { key, source: files[key]! }
    })
    const sayer = sayerOf(spec)
    return { statements: spec.statements.map((s) => ({ ...s, says: s.meanings.map((m) => sayer.say(m)) })), program: lower(spec) }
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    return { trouble: { n: e.n, line: e.line, message: e.message, hint: e.hint, file: e.file } }
  }
}
// Only Blood's reads ordinary sentences, so it is asked for the clear form alone. What it does with the others is in ways.test.ts.
const theirs = (files: Files, path: string): unknown => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'read', clear: true, path, files: Object.entries(files).map(([path, text]) => ({ path, text })) })), stdout: 'pipe', stderr: 'pipe', timeout: 5000 })
  if (p.exitCode !== 0) throw new Error(`${p.stderr} for ${files[path]}`)
  return JSON.parse(p.stdout.toString())
}
/** Both make the same of it: what it means, how it is said back and its published form, or why it can't be read. */
function readsSame(files: Files, path = Object.keys(files)[0]!): boolean {
  const [a, b] = [ours(files, path), theirs(files, path)]
  if (plainly(a) !== plainly(b)) expect(b).toEqual(JSON.parse(JSON.stringify(a)))
  return 'statements' in (a as object)
}
const samples = [...new Bun.Glob('samples/*.given').scanSync('.')].sort()

describe('the reader', () => {
  test('reads every sample and every kind of sentence the same', () => {
    for (const f of samples) readsSame({ [`/x/${f}`]: readFileSync(f, 'utf8') })
    expect(readsSame({ '/x/forms.given': FORMS.slice(0, -3).join('\n') })).toBe(true)
  })
  test('and texts that are nearly right, down to the words of each refusal', () => {
    const texts = samples.map((f) => sentences(readFileSync(f, 'utf8')).map((x) => `${x.words}.`)).concat([FORMS.slice(0, -3)])
    let read = 0
    for (const lines of scrambled(texts, 7, 1500)) if (readsSame({ '/x/a.given': lines.join('\n') })) read++
    expect(read).toBeGreaterThan(150)
  }, 60_000)
  test('and programs in several files', () => {
    expect(readsSame(joined(inFiles))).toBe(true)
    for (const path of Object.keys(inFiles))
      for (const lines of scrambled([inFiles[path]!], 11, 300)) readsSame(joined({ ...inFiles, [path]: lines }), '/x/main.given')
  }, 60_000)
})

// Each of these is about something only a few texts have.
test('the reader says the same about notes, awkward names, and what is no longer there', () => {
  const loans = 'A person has a name.\nA loan belongs to a person and belongs to a person as guarantor.\nGiven the signed-in person as me.\n'
  for (const [good, x] of [
    [true, 'A user has a name.  # 12, a "note"\nShow "a. # b".  # c\nShow "x". # y\n# z.'], [false, 'Show "x".# y'], [false, 'A user has a name.  # a " b\nShow "x".'], [true, 'A show has a title.\nA use belongs to a show.\nShow shows as a list with title.'], [true, 'A user has a stage of new, old, or gone, and has a name, and belongs to a team.'],
    [true, `${loans}Show people as a list with the number of loans as guarantor.\nOnly add a loan when I have no loans.\nOnly remove a person when it has no loans.\nOnly remove a loan when there is no loan with guarantor equals me.`], [false, `${loans}Show people as a list with the number of loans as name.`],
    [false, 'A user has an on flag.\nGet users with on equals true as b.\nGet users whose id is in b as c.\nInstead of statement 2, get users whose id is in c as b.'], [false, 'A session has a user.\nA user has a name.\nThere are never sessions whose user is not in users.'],
    [false, 'A lamp has a count number.\nThere is one lamp.\nShow the count of the lamp.\nForget statement 2.'], [true, 'There is one lamp with count equals 1.\nThere is one lamp with count equals 2.\nShow the count of the lamp.\nForget statement 2.'],
    [false, 'A charge has an amount number.\nEach charge is answered by @bank.charge with paid or lost.\nFor example, add a charge and @bank.charge answers paid for charge 1, then there is 1 charge.\nForget statement 2.'],
  ] as const) expect(readsSame({ '/x/a.given': x })).toBe(good)
})
const BOOKINGS = 'A member has an active flag and a visits number.\nA room has a name and an open flag.\nA booking has a paid flag and belongs to a member and belongs to a room.\nA task belongs to a member as owner and belongs to a member as reviewer.\nGet members with active equals true as active members.\nA counter has a count number.\nThere is one counter.\n'
test('whatever does something to others has to say whose they are, in the same words', () => {
  let k = 0
  for (const all of ['', 'all ']) for (const { words } of reaching(all)) if (!(k++ % 23)) readsSame({ '/x/a.given': `${WHOSE}${words}.` })
  readsSame({ '/x/a.given': `${WHOSE}Whenever a member is removed, remove bookings where their price is 1 or their price is 2.` })
  readsSame({ '/x/a.given': `${WHOSE}Every hour, remove bookings.\nInstead of statement 7, whenever a member is removed, remove bookings and set open of rooms to false.` })
  readsSame({ '/x/a.given': `${WHOSE}Each member has a "Clear" button to remove bookings.` })
})
test('"the member" is the one that belongs with it, and never all of them', () => {
  const says = (x: string) => { const r = ours({ '/x/a.given': `${BOOKINGS}${x}` }, '/x/a.given') as { statements?: { says: string[] }[]; trouble?: { message: string; hint: string } }; return r.statements ? r.statements.at(-1)!.says.join(' ') : `${r.trouble!.message}. ${r.trouble!.hint}` }
  const gone = 'Whenever a booking is removed from bookings,'
  for (const [x, is] of [
    [`${gone} delete the member.`, `${gone} remove that booking's member.`],
    [`${gone} mark the room as open and increase visits of the member by 1.`, `${gone} set open of that booking's room to true and increase visits of that booking's member by 1.`],
    [`${gone} delete the active member.`, `${gone} remove active members with id equals that booking's member.`],
    [`${gone} set open of all rooms with name equals "a" to true.`, `${gone} set open of rooms with name equals "a" to true.`],
    [`${gone} remove members.`, `${gone} remove members.`],
    [`${gone} remove every member.`, `${gone} remove members.`],
    [`${gone} set count of the counter to 1.`, `${gone} set count of the counter to 1.`],
    ['Whenever a booking becomes paid, delete the booking.', 'Whenever a booking is added to bookings with paid equals true, remove that booking.'],
    ['Whenever a task is removed, delete the owner.', "Whenever a task is removed from tasks, remove that task's owner."],
    ['Each booking has a "Go" button to remove the room.', 'Each booking in bookings has a "Go" button to remove that booking\'s room.'],
    ['Whenever a task is removed, delete the member.', 'a task belongs to more than one member, so I don\'t know which one "the member" is. Say "that task\'s owner" or "that task\'s reviewer".'],
    ['Whenever a member is removed, delete the booking.', 'a member can have many bookings, so I don\'t know which one "the booking" is. Say "bookings with member equals that member", or "all bookings".'],
    ['Whenever a task is removed, mark the room as open.', 'a task belongs to no room, so I don\'t know which one "the room" is. To mean all of them, say "all rooms".'],
    ['Every hour, delete the room.', 'there can be many rooms, so I don\'t know which one "the room" is. To mean all of them, say "all rooms".'],
  ] as const) {
    readsSame({ '/x/a.given': `${BOOKINGS}${x}` })
    expect(says(x)).toBe(is)
  }
})
test('nobody has nothing, and that lets nobody in', async () => {
  const spec = read('A person has a name.\nA loan belongs to a person.\nGiven the signed-in person as me.\nOnly add a person when I have no loans.')
  expect((await build(spec, external(program), dir(), lock(), 1)).agrees!.wrong).toBeUndefined()
})

// ---- what people type

const said = (command: string[], cwd: string) => {
  const p = Bun.spawnSync([...command], { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, NO_COLOR: '1', GIVEN_SOLVER: 'none' } }) // only the Blood one can prove anything: see prove.test.ts
  return { out: p.stdout.toString(), err: p.stderr.toString(), code: p.exitCode }
}
/** Both, run on a folder with these files in it, print the same and end the same. */
async function typed(files: Record<string, string>, ...words: string[]) {
  const all: ReturnType<typeof said>[] = []
  for (const command of [[process.execPath, `${process.cwd()}/src/cli.ts`], [program]]) {
    const at = dir()
    mkdirSync(at, { recursive: true })
    for (const [name, x] of Object.entries(files)) await Bun.write(`${at}/${name}`, x)
    all.push(said([...command, ...words], at))
  }
  // Where src/ lists every kind of sentence, Blood's offers the closest ones.
  const but = (x: string) => x.replace(/(I know sentences like|The closest I know|Nothing I know is close)[^]*$/, '')
  expect({ ...all[1]!, err: but(all[1]!.err) }).toEqual({ ...all[0]!, err: but(all[0]!.err) })
  return all[0]!
}
const PEOPLE = 'A user has an admin flag, an active flag and a name.\nGet users with active equals true as active users.'

describe('the command', () => {
  for (const name of ['team', 'todo', 'poll', 'counter', 'notes'])
    test(`says the same about ${name}`, async () => {
      for (const verb of ['read', 'check']) expect((await typed({ 'app.given': text(name) }, verb, 'app.given')).code).toBe(0)
    }, 60_000)
  test('shows the same program as it is now, whatever was replaced', async () => {
    for (const f of samples) await typed({ 'app.given': readFileSync(f, 'utf8') }, 'now', 'app.given')
    for (let i = 0; i < 20; i++) {
      const reads = (path: string, files: Files) => 'program' in (ours(files, path) as object)
      const lines = amended(worked(i).split('\n'), i, 25, (t) => reads('/x/app.given', { '/x/app.given': t }))
      await typed({ 'app.given': lines.join('\n') }, 'now', 'app.given')
      const all = joined(inFiles)
      const main = amended(inFiles['/x/main.given']!, i, 12, (t) => reads('/x/main.given', { ...all, '/x/main.given': t })).join('\n')
      const files = Object.fromEntries(Object.entries({ ...all, '/x/main.given': main }).map(([k, v]) => [k.slice(3), v]))
      expect((await typed(files, 'now', 'main.given')).out).toContain('# What comes from other files')
    }
  }, 60_000)
  test('says the same about how a statement came to be', async () => {
    const files: Record<string, string> = { 'app.given': grow.join('\n'), 'lib/people.given': PEOPLE, 'two.given': 'Use users from ./lib/people.\nA visit belongs to a user.\nWhenever a user is removed, remove that user\'s visits.' }
    for (let k = 0; k < 2; k++) { // before anything is checked, and after
      for (let n = 1; n <= grow.length; n++) await typed(files, 'why', 'app.given', String(n))
      expect((await typed(files, 'why', 'two.given', '3')).out).toContain(k ? 'Every visit belongs to a user' : '1 promise has not been checked')
      for (const f of ['app.given', 'two.given']) { const at = dir(); for (const [name, x] of Object.entries(files)) await Bun.write(`${at}/${name}`, x); expect(said([program, 'check', f], at).code).toBe(0); files[`${f}.lock`] = readFileSync(`${at}/${f}.lock`, 'utf8') }
    }
    for (const n of ['0', '99', 'x', '-1']) expect((await typed(files, 'why', 'app.given', n)).err).toContain('There is no statement')
    expect((await typed(files, 'why', 'app.given')).err).toContain('Say which statement')
  }, 60_000)
  test('suggests the same sentences', async () => {
    const r = await typed({
      'lib/people.given': PEOPLE,
      'app.given': 'Use users and active users from ./lib/people.\nA visit belongs to a user.\nThere are never visits with user not in active users.\nThere are never more than 1 visit per user.',
    }, 'check', 'app.given')
    expect(r.code).toBe(1)
    expect(r.out).toContain('Appending this makes it hold:')
  }, 60_000)
  test('says what a restart forgets', async () => {
    const r = await typed({ 'app.given': 'A user has a name.\nA visit belongs to a user.\nGiven visits from @db.visits.\nWhenever a user is removed, remove visits with user equals that user.' }, 'check', 'app.given')
    expect(r.out).toContain('Given users from @db.users.')
  }, 60_000)
  test('follows examples the same, right and wrong', async () => {
    const r = await typed({ 'app.given': `${PEOPLE}
Every 5 minutes, add a user.
Each user has a "Go" button to mark that user as active.
Only add a user when the number of users is less than 3.
For example, wait 10 minutes, then there are 2 users.
For example, wait 1 hour, then there are 12 users.
For example, press "Go" for user 3, then there are no users.
For example, add a user and press "Go" for user 1, then there is 1 user with active equals true.
For example, add a user, then it is refused.` }, 'check', 'app.given')
    for (const x of ['Example 6.', 'Example 9.']) expect(r.out).toContain(`holds  ${x}`)
    for (const x of ['Statement 5 refuses that.', 'There is no "Go" button to press for 3 then.', 'Nothing refuses that.']) expect(r.out).toContain(x)
  }, 60_000)
  test('warns about the same rights', async () => {
    const r = await typed({ 'app.given': `${PEOPLE}\nGiven the signed-in user as me.\nOnly remove a user when I am admin.` }, 'check', 'app.given')
    expect(r.out.match(/careful/g)!.length).toBe(2)
    expect(r.out).toContain('This would stop it:')
  }, 60_000)
  test('refuses the same files, and files that are not there', async () => {
    for (const x of ['A user has a name.\nShow "x', 'Use users from ./nowhere.', 'Get users who sing as singers.', 'The page is at "/x".', 'The page is at "https:///x".', 'The page is at "https://a b".',
      'The page is called "".', 'The page is called "A".\nThe page is called "B".', 'The page was once "A".', 'The page has a picture "https://a.b" of a cat.'])
      expect((await typed({ 'app.given': x }, 'read', 'app.given')).code).toBe(1)
    const r = said([program, 'read', 'nothing.given'], '.')
    expect(r).toEqual({ out: '', err: 'There is no file nothing.given.\n', code: 1 })
  })
  test('says which one it is, and helps when asked', async () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect((await typed({}, '--version')).out).toBe(`given ${version}\n`)
    expect(readFileSync('blood/package.blood', 'utf8')).toContain(`version: "${version}"`)
    const help = said([program, '--help'], '.')
    expect([help.code, help.err, help.out.startsWith('given read FILE.given')]).toEqual([0, '', true])
    expect(said([program], '.')).toEqual({ out: '', err: help.out, code: 1 })
  })
  test.skipIf(process.getuid!() === 0)('tells what it found where it may not write', async () => { // root may write anywhere
    const at = dir()
    await Bun.write(`${at}/app.given`, text('todo'))
    chmodSync(at, 0o555)
    const [ts, blood] = [[process.execPath, `${process.cwd()}/src/cli.ts`], [program]].map((x) => said([...x, 'check', 'app.given'], at))
    chmodSync(at, 0o755)
    expect(blood).toEqual(ts!)
    expect(blood!.out).toContain('holds')
    expect([blood!.err, blood!.code]).toEqual(["app.given.lock can't be written.\n", 1])
  })
  test('gives the same published form, and lists the same sentences', async () => {
    const at = dir()
    await Bun.write(`${at}/app.given`, text('team'))
    expect(JSON.parse(said([program, 'core', 'app.given'], at).out)).toEqual(JSON.parse(JSON.stringify(lower(read(text('team'))))))
    // What is not settled can be said in the Blood program only.
    expect(said([program, 'forms'], at).out).toBe(`${said([process.execPath, `${process.cwd()}/src/cli.ts`, 'forms'], at).out}Not settled: it should feel friendly.\n`)
  })
})

// ---- building, one step after another

/** Every file under a folder, lock files and tests included, but not what running them leaves behind. */
const everything = (at: string) => Object.fromEntries((readdirSync(at, { recursive: true }) as string[])
  .filter((f) => !/(^|\/)(\.blood|__pycache__)(\/|$)/.test(f) && statSync(`${at}/${f}`).isFile()).sort().map((f) => [f, readFileSync(`${at}/${f}`, 'utf8')]))
/**
 * Three folders go through the same steps: one with the TypeScript program, one with the Blood one, and one where they
 * take turns, so each has to go on from what the other kept. All three have to say the same and hold the same files.
 */
function inTurns() {
  const ts = [process.execPath, `${process.cwd()}/src/cli.ts`]
  const at = [dir(), dir(), dir()]
  for (const x of at) mkdirSync(x, { recursive: true })
  let n = 0
  return (files: Record<string, string>, words: string[], first?: (at: string) => void) => {
    const all = at.map((x, i) => {
      for (const [name, t] of Object.entries(files)) { mkdirSync(dirname(`${x}/${name}`), { recursive: true }); writeFileSync(`${x}/${name}`, t) }
      first?.(x)
      const r = said([...((i === 0 || (i === 2 && n % 2)) ? ts : [program]), ...words], x)
      return { out: r.out.replaceAll(x, 'HERE'), err: r.err.replaceAll(x, 'HERE'), code: r.code, files: everything(x) }
    })
    n++
    expect(all[1]).toEqual(all[0]!)
    expect(all[2]).toEqual(all[0]!)
    return all[0]!
  }
}
const TO_BLOOD = ['build', 'app.given', '--to', 'blood', '--upto', '1']

describe('building', () => {
  for (const name of ['todo', 'team', 'weather', 'counter'])
    test(`makes the same Blood from ${name}, and keeps the same record`, () => {
      const go = inTurns()
      expect(go({ 'app.given': text(name) }, TO_BLOOD).out).toContain('behaves as the sentences say')
      expect(go({}, TO_BLOOD).out).toContain('changes tried (unchanged)')
    }, 60_000)
  for (const name of ['todo', 'team', 'weather', 'counter', 'payment', 'blog', 'hello'])
    test(`makes the same TypeScript and Svelte from ${name}`, () => {
      const go = inTurns()
      for (const to of name === 'hello' ? ['typescript', 'svelte'] : ['svelte']) expect(go({ 'app.given': text(name) }, ['build', 'app.given', '--to', to]).out).toContain('behaves as the sentences say')
      if (name !== 'todo') return
      // Code that does something else is caught by both, in the same words.
      const rule = 'out/app/svelte/logic/rules/s006.ts'
      const wrong = go({}, ['build', 'app.given', '--to', 'svelte'], (x) => writeFileSync(`${x}/${rule}`, readFileSync(`${x}/${rule}`, 'utf8').replace('!==', '===')))
      expect(wrong.err).toContain('expected')
      expect(wrong.code).toBe(1)
    }, 60_000)
  test('makes the same Svelte from programs made at random', () => {
    for (let i = 400; i < 408; i++) expect(inTurns()({ 'app.given': worked(i) }, ['build', 'app.given', '--to', 'svelte', '--upto', '1']).err).toBe('')
  }, 60_000)
  test('makes the same Svelte from a page with everything on it', () => {
    const go = inTurns()
    const page = 'out/app/svelte/page.css'
    // Without what takes long to check, and has nothing to do with how the page is made.
    const app = KINDS.split('\n').filter((l) => !/^(Refuse|Only)|team of the setting/.test(l)).join('\n').replace(' and a mode and belongs to a team', ' and a mode')
    expect(go({ 'app.given': app }, ['build', 'app.given', '--to', 'svelte', '--upto', '1']).out).toContain('behaves as the sentences say')
    const mine = go({}, ['build', 'app.given', '--to', 'svelte', '--upto', '1'], (x) => writeFileSync(`${x}/${page}`, 'main { color: green }'))
    expect(mine.out).toContain('left alone page.css: it was edited by hand.\n')
    expect(mine.files[page]).toBe('main { color: green }')
  }, 60_000)
  test('has the same runtime in it: bun src/embed.ts', () => expect(readFileSync('blood/embedded.blood', 'utf8')).toBe(EMBEDDED))
  test('makes the same Blood from awkward texts and names', () => {
    const go = inTurns()
    const r = go({ 'app.given': `A user has a name and a last-name.
Get users with name equals "a b" as x users.
Get users with name equals "$5; > 1,2/3 { }" as odd-ones.
Show "Costs $5".
Each user has a "+1 - 2" button to set name of that user to "a b".
Each user has a "+1 - 2" button to set name of that user to "".
The page is called "Tom & {Jerry} -- <$5>".
Show a form to add a user with last-name.
Show users as a list with last-name, sorted by last-name.` }, TO_BLOOD)
    expect(r.out).toContain('behaves as the sentences say')
    expect(go({}, ['build', 'app.given', '--to', 'svelte', '--upto', '1']).out).toContain('behaves as the sentences say')
  }, 60_000)
  test('a program that grows', () => {
    const go = inTurns()
    for (let i = 1; i <= grow.length; i++) go({ 'app.given': grow.slice(0, i).join('\n') }, TO_BLOOD)
  }, 110_000)
  test('files edited by hand, and sentences reworded, changed, dropped and broken', () => {
    const go = inTurns()
    expect(go({ 'app.given': FULL }, TO_BLOOD).code).toBe(0)
    expect(go({ 'app.given': FULL.replace('Only add', 'Only create') }, TO_BLOOD).out).toContain('0 written')
    for (const x of [FULL.replace('id equals 4', 'id equals 5'), FULL.split('\n').slice(0, 5).join('\n')]) {
      const r = go({ 'app.given': x }, TO_BLOOD)
      expect(r.err).toContain('These files only grow.')
      expect(r.code).toBe(1)
    }
    const rule = 'out/app/blood/rules/s007.blood'
    const edited = go({ 'app.given': `${FULL}\nEach user has a "Delete" button to remove that user.` }, TO_BLOOD, (x) => appendFileSync(`${x}/${rule}`, '// mine\n'))
    expect(edited.out).toContain('left alone rules/s007.blood')
    expect(edited.files[rule]).toEndWith('// mine\n')
    const less = `${FULL}\nEach user has a "Delete" button to remove that user.\nForget statement 6.\nForget statement 7.`
    const r = go({ 'app.given': less }, TO_BLOOD)
    expect(r.out).toContain('removed rules/s006.blood')
    expect(r.files[rule]).toEndWith('// mine\n')
    const never = `${less}\nThere are never more than 1 session per user.\nThere are never sessions with user in active users.`
    expect(go({ 'app.given': never }, TO_BLOOD).out).toContain('BREAKS')
    expect(go({ 'app.given': never }, TO_BLOOD).out).toContain('unchanged')
  }, 110_000)
  test('programs in several files, which keep their own records', () => {
    const go = inTurns()
    const files = { 'lib/people.given': `${PEOPLE}\nOnly add a user when the number of users is less than 2.\nThere are never more than 2 users.`, 'app.given': 'Use users and active users from ./lib/people.\nA visit belongs to a user.\nWhenever a user is removed from users, remove visits with user equals that user.' }
    expect(go(files, ['check', 'lib/people.given', '--upto', '1']).code).toBe(0)
    expect(go(files, TO_BLOOD).out).toContain('settled in people.given')
    expect(go(files, TO_BLOOD).out).toContain('unchanged')
    const r = go({ ...files, 'lib/people.given': files['lib/people.given'].replace('active equals true', 'active equals false') }, TO_BLOOD)
    expect(r.err).toContain('people.given: ')
  }, 60_000)
  test('any program as a target, and what is wrong with one that lies', () => {
    const python = readFileSync('examples/targets/python', 'utf8')
    const wrong: [string, string, string, string][] = [
      ['lax', 'if a == act and s == set', 'if a == act and s == set and a != "add"', 'expected it to be refused'],
      ['mute', 'raise Refused(says)', 'raise Refused("no")', 'refused, but by no sentence: no'],
      ['sneaky', '"given.py"', '"../given.py"', 'wants to write outside its folder'],
      ['sad', 'message = json', 'sys.exit("dear me")\nmessage = json', 'dear me'],
      ['chatty', 'message = json', 'print("hello")\nmessage = json', 'is not JSON'],
    ]
    const app = `A user has a name.\nOnly add a user when the number of users is less than 1.\nEach user has a "Clear" button to set name of that user to "".\nGet users with name equals "" as blank users.`
    for (const [name, from, to, says] of [['fair', '', '', ''], ...wrong] as typeof wrong) {
      expect(python).toContain(from)
      const go = inTurns()
      const r = go({ 'app.given': app, [name]: from ? python.replaceAll(from, to) : python }, ['build', 'app.given', '--to', `./${name}`, '--out', 'made'], (x) => chmodSync(`${x}/${name}`, 0o755))
      expect(r.err).toContain(says)
      expect(r.code).toBe(says ? 1 : 0)
    }
    expect(existsSync('given.py')).toBe(false)
    const go = inTurns()
    expect(go({ 'app.given': app }, ['build', 'app.given', '--to', './nowhere']).err).toBe('There is no target ./nowhere.\n')
  }, 110_000)
  test('writes the files where nothing can try them, says so, and does not call it done', () => {
    const at = dir()
    const alone = (words: string[], PATH = '/nowhere') => {
      const p = Bun.spawnSync([program, ...words], { cwd: at, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { PATH, HOME: at, TMPDIR: `${at}/tmp` } })
      return { out: p.stdout.toString(), err: p.stderr.toString(), code: p.exitCode }
    }
    mkdirSync(`${at}/old`, { recursive: true })
    writeFileSync(`${at}/app.given`, text('todo'))
    for (const verb of ['read', 'check']) expect(alone([verb, 'app.given']).code).toBe(0)
    for (const [to, needs] of [['svelte', 'Bun or Deno, and none of them is here'], ['blood', 'Blood, and it is not here']] as const) {
      const r = alone(['build', 'app.given', '--to', to])
      expect([r.code, r.err.startsWith('Written, but not tried. ')]).toEqual([2, true])
      expect(r.err).toContain(needs)
      expect(r.out).toContain('0 unchanged')
      expect(r.out).not.toContain('behaves')
      expect(alone(['build', 'app.given', '--to', to]).code).toBe(2) // and it is not taken for done the next time
    }
    writeFileSync(`${at}/old/node`, '#!/bin/sh\necho "Error: Node 18.0.0 is too old to run TypeScript" >&2\nexit 1\n', { mode: 0o755 })
    expect(alone(['build', 'app.given', '--to', 'svelte'], `${at}/old:/bin:/usr/bin`).err).toContain('the Node here is older')
    expect(readdirSync(`${at}/tmp`)).toEqual([]) // nothing is left lying about
    const r = alone(['build', 'app.given', '--to', 'svelte'], dirname(process.execPath))
    expect(r.out).toContain('behaves as the sentences say')
  }, 60_000)
  test('says so when a target is not in it yet', async () => {
    const at = dir()
    await Bun.write(`${at}/app.given`, 'A user has a name.')
    const r = said([program, 'build', 'app.given', '--to', 'sqlite'], at)
    expect(r.err).toContain('sqlite is not in this program yet')
    expect(r.code).toBe(1)
  })
})

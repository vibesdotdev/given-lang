// The program people use, asked and typed to as they would. That what it answers is what it answered before is in kept.test.ts.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { EMBEDDED } from './embed'
import { ask, build, check, given, own, program, read, ReadError, readIn, TARGETS, type Code, type Files, type Spec, type Verdict } from './given'
import { dir, FULL, grow, KINDS, lock, ODD, ORDINARY } from './helpers'
import { inFiles, joined, worked } from './random'

const text = (name: string) => readFileSync(`samples/${name}.given`, 'utf8')
/** What it finds of a program that it is only told in the published form. */
const published = (spec: Spec, upto: number) => ask<{ results: Verdict[] }>({ ask: 'check', program: spec.program, upto }).results
const slim = ({ suggest: _s, careful: _c, ...r }: Verdict) => r
/** It finds the same as from the sentences. How many things break? */
function same(spec: Spec, upto = 2): number {
  const ours = check(spec, upto).filter((c) => !c.title.startsWith('Example')).map(slim)
  expect(published(spec, upto).map(slim)).toEqual(ours)
  return ours.filter((r) => r.status === 'broken').length
}

describe('the machine', () => {
  for (const name of ['todo', 'chat', 'weather', 'payment', 'stock', 'team', 'booking', 'timer'])
    test(`as a target of its own does what ${name} says`, () => {
      expect(build(read(text(name)), program, dir()).wrong).toBeUndefined()
    }, 60_000)
})

describe('the checker, told the published form', () => {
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
    for (const x of ODD) same(read(x))
  }, 60_000)
  test('programs made at random', () => { for (let i = 200; i < 215; i++) same(read(worked(i)), 1) }, 60_000)
})

// ---- reading

/** Can it be read? */
const reads = (files: Files, path = Object.keys(files)[0]!): boolean => { try { readIn(files, path, { clear: true }); return true } catch (e) { if (e instanceof ReadError) return false; throw e } }

// Each of these is about something only a few texts have.
test('the reader knows notes, awkward names, and what is no longer there', () => {
  const loans = 'A person has a name.\nA loan belongs to a person and belongs to a person as guarantor.\nGiven the signed-in person as me.\n'
  for (const [good, x] of [
    [true, 'A user has a name.  # 12, a "note"\nShow "a. # b".  # c\nShow "x". # y\n# z.'], [false, 'Show "x".# y'], [false, 'A user has a name.  # a " b\nShow "x".'], [true, 'A show has a title.\nA use belongs to a show.\nShow shows as a list with title.'], [true, 'A user has a stage of new, old, or gone, and has a name, and belongs to a team.'],
    [true, `${loans}Show people as a list with the number of loans as guarantor.\nOnly add a loan when I have no loans.\nOnly remove a person when it has no loans.\nOnly remove a loan when there is no loan with guarantor equals me.`], [false, `${loans}Show people as a list with the number of loans as name.`],
    [false, 'A user has an on flag.\nGet users with on equals true as b.\nGet users whose id is in b as c.\nInstead of statement 2, get users whose id is in c as b.'], [false, 'A session has a user.\nA user has a name.\nThere are never sessions whose user is not in users.'],
    [false, 'A lamp has a count number.\nThere is one lamp.\nShow the count of the lamp.\nForget statement 2.'], [true, 'There is one lamp with count equals 1.\nThere is one lamp with count equals 2.\nShow the count of the lamp.\nForget statement 2.'],
    [false, 'A charge has an amount number.\nEach charge is answered by @bank.charge with paid or lost.\nFor example, add a charge and @bank.charge answers paid for charge 1, then there is 1 charge.\nForget statement 2.'],
  ] as const) expect([x, reads({ '/x/a.given': x })]).toEqual([x, good])
})
const BOOKINGS = 'A member has an active flag and a visits number.\nA room has a name and an open flag.\nA booking has a paid flag and belongs to a member and belongs to a room.\nA task belongs to a member as owner and belongs to a member as reviewer.\nGet members with active equals true as active members.\nA counter has a count number.\nThere is one counter.\n'
test('"the member" is the one that belongs with it, and never all of them', () => {
  const says = (x: string) => { try { return read(`${BOOKINGS}${x}`).statements.at(-1)!.says.join(' ') } catch (e) { return `${(e as Error).message}. ${(e as ReadError).hint}` } }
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
  ] as const) expect(says(x)).toBe(is)
})
test('nobody has nothing, and that lets nobody in', () => {
  const spec = read('A person has a name.\nA loan belongs to a person.\nGiven the signed-in person as me.\nOnly add a person when I have no loans.')
  expect(build(spec, program, dir(), lock(), 1).wrong).toBeUndefined()
})

// ---- what people type

const said = (command: string[], cwd: string, env: Record<string, string> = {}) => {
  const p = Bun.spawnSync([...command], { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, NO_COLOR: '1', GIVEN_SOLVER: 'none', ...env } }) // proofs are in prove.test.ts
  return { out: p.stdout.toString(), err: p.stderr.toString(), code: p.exitCode }
}
/** What it says and how it ends in a folder with these files in it. */
async function typed(files: Record<string, string>, ...words: string[]) {
  const at = dir()
  mkdirSync(at, { recursive: true })
  for (const [name, x] of Object.entries(files)) await Bun.write(`${at}/${name}`, x)
  return said([program, ...words], at)
}
const PEOPLE = 'A user has an admin flag, an active flag and a name.\nGet users with active equals true as active users.'

describe('the command', () => {
  test('shows the program as it is now, with what comes from other files', async () => {
    const files = Object.fromEntries(Object.entries(joined(inFiles)).map(([k, v]) => [k.slice(3), v]))
    expect((await typed(files, 'now', 'main.given')).out).toContain('# What comes from other files')
  })
  test('says how a statement came to be', async () => {
    const files: Record<string, string> = { 'app.given': grow.join('\n'), 'lib/people.given': PEOPLE, 'two.given': 'Use users from ./lib/people.\nA visit belongs to a user.\nWhenever a user is removed, remove that user\'s visits.' }
    for (let k = 0; k < 2; k++) { // before anything is checked, and after
      for (let n = 1; n <= grow.length; n++) expect((await typed(files, 'why', 'app.given', String(n))).code).toBe(0)
      expect((await typed(files, 'why', 'two.given', '3')).out).toContain(k ? 'Every visit belongs to a user' : '1 promise has not been checked')
      for (const f of ['app.given', 'two.given']) { const at = dir(); for (const [name, x] of Object.entries(files)) await Bun.write(`${at}/${name}`, x); expect(said([program, 'check', f], at).code).toBe(0); files[`${f}.lock`] = readFileSync(`${at}/${f}.lock`, 'utf8') }
    }
    for (const n of ['0', '99', 'x', '-1']) expect((await typed(files, 'why', 'app.given', n)).err).toContain('There is no statement')
    expect((await typed(files, 'why', 'app.given')).err).toContain('Say which statement')
  }, 60_000)
  test('suggests sentences', async () => {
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
  test('follows examples, right and wrong', async () => {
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
  test('warns about rights', async () => {
    const r = await typed({ 'app.given': `${PEOPLE}\nGiven the signed-in user as me.\nOnly remove a user when I am admin.` }, 'check', 'app.given')
    expect(r.out.match(/careful/g)!.length).toBe(2)
    expect(r.out).toContain('This would stop it:')
  }, 60_000)
  test('refuses what can not be read, and files that are not there', async () => {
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
    const r = said([program, 'check', 'app.given'], at)
    chmodSync(at, 0o755)
    expect(r.out).toContain('holds')
    expect([r.err, r.code]).toEqual(["app.given.lock can't be written.\n", 1])
  })
  test('gives the published form, and lists sentences that can all be read', async () => {
    const at = dir()
    await Bun.write(`${at}/app.given`, text('team'))
    expect(JSON.parse(said([program, 'core', 'app.given'], at).out)).toEqual(read(text('team')).program)
    const forms = said([program, 'forms'], at).out.trim().split('\n')
    expect(forms.at(-1)).toBe('Not settled: it should feel friendly.')
    expect(reads({ '/x/a.given': forms.slice(0, -4).join('\n') })).toBe(true) // the last ones need other files, or a statement 4 that they replace
  })
})

// ---- building, one step after another

/** Every file under a folder, lock files and tests included, but not what running them leaves behind. */
const everything = (at: string) => Object.fromEntries((readdirSync(at, { recursive: true }) as string[])
  .filter((f) => !/(^|\/)(\.blood|__pycache__)(\/|$)/.test(f) && statSync(`${at}/${f}`).isFile()).sort().map((f) => [f, readFileSync(`${at}/${f}`, 'utf8')]))
/** A folder that goes through one step after another. */
function steps() {
  const at = dir()
  mkdirSync(at, { recursive: true })
  return (files: Record<string, string>, words: string[], first?: (at: string) => void) => {
    for (const [name, t] of Object.entries(files)) { mkdirSync(dirname(`${at}/${name}`), { recursive: true }); writeFileSync(`${at}/${name}`, t) }
    first?.(at)
    const r = said([program, ...words], at)
    return { out: r.out.replaceAll(at, 'HERE'), err: r.err.replaceAll(at, 'HERE'), code: r.code, files: everything(at) }
  }
}
const EVERY = [...new Bun.Glob('{samples,examples}/**/*.given').scanSync('.')].filter((f) => !f.endsWith('.build.given')).sort() // that one says how an app is made, and is no program
/** What is there to show a refusal. */
const ALONE = ['samples/fizzbuzz.given', 'samples/tictactoe.given']
const TO_SQLITE = ['build', 'app.given', '--to', 'sqlite']
const TO_BLOOD = ['build', 'app.given', '--to', 'blood', '--upto', '1']

describe('building', () => {
  test('remembers what it built, and what was tried', () => {
    const go = steps()
    expect(go({ 'app.given': text('todo') }, TO_BLOOD).out).toContain('behaves as the sentences say')
    const r = go({}, TO_BLOOD)
    expect(r.out).toContain('changes tried (unchanged)')
    expect(r.files['app.given.lock']).toContain('"blood"')
  }, 60_000)
  test('Svelte edited into something else is caught', () => {
    const go = steps()
    expect(go({ 'app.given': text('todo') }, ['build', 'app.given', '--to', 'svelte']).out).toContain('behaves as the sentences say')
    const rule = 'out/app/svelte/logic/rules/s006.ts'
    const wrong = go({}, ['build', 'app.given', '--to', 'svelte'], (x) => writeFileSync(`${x}/${rule}`, readFileSync(`${x}/${rule}`, 'utf8').replace('!==', '===')))
    expect(wrong.err).toContain('expected')
    expect(wrong.code).toBe(1)
  }, 60_000)
  test('a page with everything on it, and a style that was edited', () => {
    const go = steps()
    const page = 'out/app/svelte/page.css'
    // Without what takes long to check, and has nothing to do with how the page is made.
    const app = KINDS.split('\n').filter((l) => !/^(Refuse|Only)/.test(l)).join('\n')
    expect(go({ 'app.given': app }, ['build', 'app.given', '--to', 'svelte', '--upto', '1']).out).toContain('behaves as the sentences say')
    const mine = go({}, ['build', 'app.given', '--to', 'svelte', '--upto', '1'], (x) => writeFileSync(`${x}/${page}`, 'main { color: green }'))
    expect(mine.out).toContain('left alone page.css: it was edited by hand.\n')
    expect(mine.files[page]).toBe('main { color: green }')
  }, 60_000)
  test('SQLite edited into something else is caught', () => {
    const app = `A user has a name and a last-name.\nOnly add a user when the number of users is less than 1.\nRefuse anything that leaves users with name equals "x".\nEach user has a "Copy" button to set name of that user to that user's last-name.`
    const go = steps()
    expect(go({ 'app.given': app }, TO_SQLITE).out).toContain('behaves as the sentences say')
    const edits = [['rules/s002.sql', '< 1', '< 2'], ['rules/s002.sql', "ABORT, 'A user", "ABORT, 'Any user"], ['rules/s003.sql', 'can\'\'t be', 'can\'\'t ever be'], ['changes/copyUser.sql', '= :last_name', '= :name'], ['tables/users.sql', 'CREATE', 'CRATE']] as const
    for (const [file, from, to] of edits) {
      const edit = (from: string, to: string) => (at: string) => {
        const path = `${at}/out/app/sqlite/${file}`
        const was = readFileSync(path, 'utf8')
        expect(was).toContain(from)
        writeFileSync(path, was.replaceAll(from, to))
      }
      const r = go({}, TO_SQLITE, edit(from, to))
      expect([file, r.code]).toEqual([file, 1])
      go({}, TO_SQLITE, edit(to, from))
    }
  }, 60_000)
  // Whichever program has SQLite in it, the answer is the same.
  for (const has of ['node', 'bun', 'deno', 'sqlite3'])
    test.skipIf(!Bun.which(has))(`tries SQLite with ${has}`, () => {
      const at = dir()
      mkdirSync(`${at}/bin`, { recursive: true })
      symlinkSync(Bun.which(has)!, `${at}/bin/${has}`)
      writeFileSync(`${at}/app.given`, text('team'))
      const p = Bun.spawnSync([program, ...TO_SQLITE, '--upto', '1'], { cwd: at, env: { ...process.env, PATH: `${at}/bin` } })
      expect(p.stdout.toString() + p.stderr.toString()).toContain('behaves as the sentences say in all 92 changes tried')
      const file = `${at}/out/app/sqlite/rules/_users.sql`
      writeFileSync(file, readFileSync(file, 'utf8').replace('BEGIN', 'BEGUN'))
      const q = Bun.spawnSync([program, ...TO_SQLITE, '--upto', '1'], { cwd: at, env: { ...process.env, PATH: `${at}/bin` } })
      expect([q.exitCode, q.stdout.toString() + q.stderr.toString()]).toEqual([1, expect.stringContaining('near "BEGUN": syntax error')])
    }, 60_000)
  test('has the same runtime in it: bun tests/embed.ts', () => expect(readFileSync('blood/embedded.blood', 'utf8')).toBe(EMBEDDED))
  test('awkward texts and names', () => {
    const go = steps()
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
  test('files edited by hand, and sentences reworded, changed, dropped and broken', () => {
    const go = steps()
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
    const go = steps()
    const files = { 'lib/people.given': `${PEOPLE}\nOnly add a user when the number of users is less than 2.\nThere are never more than 2 users.`, 'app.given': 'Use users and active users from ./lib/people.\nA visit belongs to a user.\nWhenever a user is removed from users, remove visits with user equals that user.' }
    expect(go(files, ['check', 'lib/people.given', '--upto', '1']).code).toBe(0)
    expect(go(files, TO_BLOOD).out).toContain('settled in people.given')
    expect(go(files, TO_BLOOD).out).toContain('unchanged')
    const r = go({ ...files, 'lib/people.given': files['lib/people.given'].replace('active equals true', 'active equals false') }, TO_BLOOD)
    expect(r.err).toContain('people.given: ')
  }, 60_000)
  test('any program as a target, and what is wrong with one that lies', () => {
    const python = readFileSync('examples/targets/python/python.py', 'utf8')
    const wrong: [string, string, string, string][] = [
      ['lax', 'if a == act and s == set', 'if a == act and s == set and a != "add"', 'expected it to be refused'],
      ['mute', 'raise Refused(tells, n)', 'raise Refused("no")', 'refused, but by no sentence: no'],
      ['sneaky', '"given.py"', '"../given.py"', 'wants to write outside its folder'],
      ['sad', 'message = json', 'sys.exit("dear me")\nmessage = json', 'dear me'],
      ['chatty', 'message = json', 'print("hello")\nmessage = json', 'is not JSON'],
    ]
    const app = `A user has a name.\nOnly add a user when the number of users is less than 1.\nEach user has a "Clear" button to set name of that user to "".\nGet users with name equals "" as blank users.`
    for (const [name, from, to, says] of [['fair', '', '', ''], ...wrong] as typeof wrong) {
      expect(python).toContain(from)
      const go = steps()
      const r = go({ 'app.given': app, [name]: from ? python.replaceAll(from, to) : python }, ['build', 'app.given', '--to', `./${name}`, '--out', 'made'], (x) => chmodSync(`${x}/${name}`, 0o755))
      expect(r.err).toContain(says)
      expect(r.code).toBe(says ? 1 : 0)
    }
    expect(existsSync('given.py')).toBe(false)
    const go = steps()
    expect(go({ 'app.given': app }, ['build', 'app.given', '--to', './nowhere']).err).toBe('There is no target ./nowhere.\n')
  }, 110_000)
  test('writes the files where nothing can try them, says so, and does not call it done', () => {
    const at = dir()
    const alone = (words: string[], PATH = '/nowhere') => {
      const p = Bun.spawnSync([program, ...words], { cwd: at, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { PATH, HOME: at, TMPDIR: `${at}/tmp`, GIVEN_TARGETS: TARGETS } })
      return { out: p.stdout.toString(), err: p.stderr.toString(), code: p.exitCode }
    }
    mkdirSync(`${at}/old`, { recursive: true })
    writeFileSync(`${at}/app.given`, text('todo'))
    for (const verb of ['read', 'check']) expect(alone([verb, 'app.given']).code).toBe(0)
    for (const [to, needs] of [['svelte', 'svelte needs Node 22.18 or later, which is not here: https://nodejs.org'], ['blood', 'Blood, and it is not here'], ['sqlite', 'Node 22.13 or later, Bun, Deno or sqlite3']] as const) {
      const r = alone(['build', 'app.given', '--to', to])
      expect([r.code, r.err.startsWith('Written, but not tried. ')]).toEqual([2, true])
      expect(r.err).toContain(needs)
      expect(r.out).toContain('0 unchanged')
      expect(r.out).not.toContain('behaves')
      expect(alone(['build', 'app.given', '--to', to]).code).toBe(2) // and it is not taken for done the next time
    }
    writeFileSync(`${at}/old/node`, '#!/bin/sh\necho v18.0.0\n', { mode: 0o755 })
    expect(alone(['build', 'app.given', '--to', 'svelte'], `${at}/old:/bin:/usr/bin`).err).toContain('Node 22.18 or later, and what is here is 18.0.0')
    expect(readdirSync(`${at}/tmp`)).toEqual([]) // nothing is left lying about
    const r = alone(['build', 'app.given', '--to', 'svelte'], dirname(process.execPath))
    expect(r.out).toContain('behaves as the sentences say')
  }, 60_000)
})

describe('a database', () => {
  /** What it says of a database, one time after another. */
  const told = (app: string, make: string, ...words: string[][]) => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(`${at}/app.given`, app)
    if (make) { const db = new Database(`${at}/app.db`); db.exec(make); db.close() }
    return words.map((w) => said([program, ...w], at))
  }
  const data = (...more: string[]) => ['data', 'app.given', '--db', 'app.db', ...more]
  for (const path of EVERY.filter((p) => !ALONE.includes(p) && !p.includes('clinic'))) test(`is made ready for ${path}`, () => {
    const r = told(readFileSync(path, 'utf8'), '', data('--apply'), data(), data('--rules', '--apply'), data('--rules'), data(), ['lift', 'app.db'])
    expect(r.map((x) => x.code)).toEqual([0, 0, 0, 0, 1, 0]) // once it applies the sentences itself, that has to be said
    expect(r[1]!.out).toMatch(/^ready /m)
    expect(r[3]!.out).toContain('keeps every promise')
    expect(r[4]!.out).toStartWith('DISAGREES')
  }, 60_000)
  test('and is told what is already in it breaks', () => {
    let broken = 0
    for (let seed = 600; seed < 612; seed++) {
      let x = seed * 2654435761
      const upto = (n: number) => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return x % n }
      const rows = (n: number, row: (id: number) => string) => Array.from({ length: n }, (_, i) => `(${row(i + 1)})`).join(', ')
      const app = `${worked(seed)}\nThere are never more than 2 bookings per room.\nGiven user with id equals 1 as user A.\nGiven users from @db.users.\nGiven rooms from @db.rooms.\nGiven bookings from @db.bookings.`
      const make = `CREATE TABLE users (id INTEGER PRIMARY KEY, age INT);
        CREATE TABLE Rooms (id INTEGER PRIMARY KEY, size NUMERIC, is_open BOOLEAN, owner_id INTEGER);
        CREATE TABLE bookings (id INTEGER PRIMARY KEY, room_id INTEGER REFERENCES Rooms (id), cost REAL);
        INSERT INTO users VALUES ${rows(3, (i) => `${i}, ${['NULL', upto(4)][upto(2)]}`)};
        INSERT INTO Rooms VALUES ${rows(4, (i) => `${i}, ${upto(4)}, ${upto(2)}, ${1 + upto(4)}`)};
        INSERT INTO bookings VALUES ${rows(9, (i) => `${i}, ${1 + upto(5)}, ${upto(6) / 2}`)}`
      const [r] = told(app, make, data(), data('--rules'), ['lift', 'app.db'])
      if (r!.out.includes('already break')) broken++
    }
    expect(broken).toBeGreaterThan(8)
  }, 60_000)
  test('that the sentences disagree with, or that has odd things in it', () => {
    const app = 'A user has a name, a last-name, an admin flag, an age number, a start date and a status of open or shut.\nThere is one counter with count equals 10.\nA note belongs to a user and has a text.\nThere are never users with name equals "Bo\'s" or last-name equals "x".\nThere are never users whose age is more than 3.\nThere are never users with admin equals true.\nGiven users from @db.users.'
    const make = (users: string) => `CREATE TABLE users (${users}); CREATE VIEW shown AS SELECT * FROM users; CREATE TABLE "order items" (id INTEGER PRIMARY KEY); CREATE TABLE pairs (a, b);`
    told(app, make('id INTEGER PRIMARY KEY, name TEXT, last_name TEXT, is_admin INTEGER, age REAL, "start" TEXT, status TEXT'), data(), data('--rules'), data('--rules', '--apply'), data('--apply'), ['lift', 'app.db'])
    told(app, `${make('id TEXT PRIMARY KEY, name INT, last_name, admin BOOLEAN NOT NULL, Age NUMERIC, extra TEXT NOT NULL, other TEXT NOT NULL DEFAULT 1')} INSERT INTO users VALUES ('a', 2, NULL, 1, 4, '', '')`, data(), data('--apply'), ['lift', 'app.db'])
    const [r] = told(app, `${make('id INTEGER PRIMARY KEY, name TEXT, last_name TEXT, admin BOOLEAN, age REAL, start TEXT, status TEXT')} INSERT INTO users VALUES (1, 'Bo''s', 'q"\n\té', 0, 1.5, '2026-01-01', 'open'), (2, '', 'x', 7, 9.25, NULL, 'shut'), (3, 'z', '', 0, 5, '', 'open')`, data(), data('--apply'), data())
    expect(r!.out).toContain('age 9.25')
    for (const more of ['"first name" TEXT, "count" INT, photo BLOB, "state" TEXT CHECK ("state" IN (\'on\', \'Off\')), has_pets INT CHECK(has_pets in (0,1)), born DATETIME', 'a TEXT, A2 VARCHAR(20), "if" TEXT, "order" INT, "user_id" INT'])
      told('A user has a name.', `CREATE TABLE users (id INTEGER PRIMARY KEY, ${more}); CREATE TABLE person (id INTEGER PRIMARY KEY, user_id INT, boss INTEGER REFERENCES users); CREATE TABLE when_ (id INTEGER PRIMARY KEY); CREATE TRIGGER t AFTER INSERT ON users BEGIN SELECT 1; END`, ['lift', 'app.db'], data())
    told('A user has a name.', '', ['data', 'app.given'], ['lift', 'app.db'], ['lift', 'nowhere.given'])
  }, 60_000)
  test('is left as it was when anything goes wrong, whatever is used to reach it', () => {
    const app = 'A user has a name.\nA note belongs to a user.\nGiven users from @db.users.\nGiven notes from @db.notes.'
    for (const has of ['node', 'bun', 'deno', 'sqlite3'].filter((x) => Bun.which(x))) {
      const at = dir()
      mkdirSync(`${at}/bin`, { recursive: true })
      symlinkSync(Bun.which(has)!, `${at}/bin/${has}`)
      writeFileSync(`${at}/app.given`, app)
      const db = new Database(`${at}/app.db`)
      db.exec('CREATE TABLE things (id INTEGER PRIMARY KEY); CREATE INDEX notes ON things (id)') // so there can't be a table of that name
      const run = (...words: string[]) => { const p = Bun.spawnSync([program, ...words], { cwd: at, env: { ...process.env, PATH: `${at}/bin` } }); return [p.exitCode, p.stdout.toString() + p.stderr.toString()] }
      expect([has, ...run(...data('--rules', '--apply'))]).toEqual([has, 1, expect.stringContaining('Nothing was changed, because this went wrong: there is already an index named notes')])
      expect(db.query('SELECT count(*) AS n FROM sqlite_master').get()).toEqual({ n: 2 })
      db.exec('DROP INDEX notes; INSERT INTO things VALUES (1)')
      expect([has, ...run(...data('--rules', '--apply'))]).toEqual([has, 0, expect.stringContaining('done   app.db')])
      expect([has, ...run(...data('--rules'))]).toEqual([has, 0, expect.stringContaining('keeps every promise')])
    }
  }, 60_000)
})

describe('code back to sentences', () => {
  /** What it makes of this code. */
  const lifted = (all: Code[]): string => {
    const at = dir()
    for (const { path, text } of all) { mkdirSync(dirname(`${at}/${path}`), { recursive: true }); writeFileSync(`${at}/${path}`, text) }
    const r = said([program, 'lift', ...all.map((x) => x.path)], at)
    return r.out + r.err
  }
  test('from a page with everything on it', () => expect(lifted(own(KINDS, 'svelte'))).toStartWith('# Drafted'))
  test('ordinary code, with what it does not understand told', () => {
    const r = lifted([{ path: 'tasks.ts', text: ORDINARY }])
    expect(r).toContain('A task has a title and belongs to a team-member and belongs to a team-member as boss and has a done flag and an hours number.')
    expect(r).toContain('#   removeMember will remove tasks with team-member equals that team-member, but kick (tasks.ts:23) makes the same change without it.')
    expect(r).toContain('#   tasks.ts:9  tags: string[]')
    expect(r).toContain('#   tasks.ts:46  what else dropTeam does')
    expect(r).toContain("(in rename)") // found by something else than its id, so it is not known which one it is
    expect(r).not.toContain('1.5\n') // sentences have whole numbers only
  })
  const members = readFileSync('examples/lift/Members.svelte', 'utf8')
  test('an ordinary page', () => {
    const page = (from: string, to: string) => { expect(members).toContain(from); return lifted([{ path: 'Members.svelte', text: members.replace(from, to) }]) }
    expect(lifted([{ path: 'Members.svelte', text: members }])).toContain('Each user in active users has a "Remove" button to remove that user.')
    expect(page('{#each activeUsers as', '{#each [...activeUsers].sort((a, b) => b.id-a.id) as')).toContain('with name, newest first.')
    expect(page('{#each activeUsers as', '{#each activeUsers.toSorted(() => Math.random()) as')).toContain('the order of active users')
    // A button that is there only sometimes is not one that is always there.
    const some = page('<button onclick={() => removeUser(user.id)}>Remove</button>', '{#if user.name}<button onclick={() => removeUser(user.id)}>Remove</button>{/if}')
    expect(some).toContain('{#if user.name}')
    expect(some).not.toContain('"Remove" button')
    expect(page('<script lang="ts">', '<script module>\n  let n = 1\n</script>\n<script lang="ts">')).toContain('Members.svelte:1  <script module>')
    page('<ul>', '<svelte:head><title>People</title><meta property="og:title" content="People" /><meta name="robots" content="none" /></svelte:head><p>Hello</p><ul>')
    // Each thing a function is given goes where it is used, and not all of them where the first one does.
    page('  function exportCsv', `  function rename(id: number, name: string) { users = users.map((u) => (u.id === id ? { ...u, name } : u)) }\n  function exportCsv`)
    const renamed = lifted([{ path: 'M.svelte', text: members.replace('  function exportCsv', `  function rename(id: number, name: string) { users = users.map((u) => (u.id === id ? { ...u, name } : u)) }\n  function exportCsv`).replace('removeUser(user.id)}>Remove', "rename(user.id, 'x')}>Rename") }])
    expect(renamed).toContain('has a "Rename" button to set name of that user to "x".')
  })
  test('a file that is not there, or is not code', () => {
    expect(lifted([{ path: 'A.svelte', text: '<ul>\n{#each' }])).toMatch(/^A\.svelte:\d+ can't be read as code: /)
    // Styles have no sentences, and come along with "out/app/*".
    const TASKS = { path: 'a.ts', text: 'type User = { id: number; name: string }\nlet users: User[] = []\n' }
    expect(lifted([TASKS, { path: 'pages.css', text: '@layer given { p { margin: 0 } }' }]).replace('a.ts, pages.css', 'a.ts')).toBe(lifted([TASKS]))
    expect(lifted([{ path: 'a.ts', text: 'let users = [' }])).toMatch(/^a\.ts:1 can't be read as code: /)
    expect(said([program, 'lift', 'gone.ts'], '.')).toEqual({ out: '', err: 'There is no file gone.ts.\n', code: 1 })
  })
})

test('whether two programs do anything different, and how it shows', () => {
  const USERS = 'A user has a name and an active flag.\nA session belongs to a user.\nGet users with active equals true as active users.\n'
  const compare = (a: string, b: string) => ask<{ apart: { steps: string[]; ends: string[] }[]; unsure: boolean }>({ ask: 'compare', files: [{ path: '/a.given', text: USERS + a }, { path: '/b.given', text: USERS + b }], path: '/a.given', other: '/b.given', upto: 2 })
  expect(compare('Only add a session when its user is in active users.', "Only add a session when its user's active equals true.")).toEqual({ apart: [], unsure: false })
  const { apart } = compare('Only add a session when its user is in active users.', '')
  expect(apart.length).toBeGreaterThan(0)
  expect(apart[0]!.steps.join()).toContain('session')
})

test('every command says how to use it, whatever else was typed, and does nothing', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  for (const verb of ['read', 'now', 'why', 'check', 'fmt', 'build', 'add', 'run', 'pack', 'look', 'core', 'data', 'lift', 'forms']) for (const words of [[verb, '--help'], [verb, '-h'], [verb, 'gone.given', '--help']]) {
    const r = given(words, at)
    expect([r.code, r.err]).toEqual([0, ''])
    expect(r.out).toStartWith(`given ${verb} `)
    expect(r.out.split('\n').filter((l) => l.startsWith('given ') && !l.startsWith(`given ${verb} `))).toEqual([])
  }
  const build = given(['build', '--help'], at).out
  for (const o of ['--to', '--out', '--look', '--unsettled', '--upto']) expect(build).toContain(o)
  expect(build).not.toContain('--answer')
  expect(readdirSync(at)).toEqual([])
})

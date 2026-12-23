// The part of Given that is written in Blood, held to the same answers as the part written in TypeScript.
import { Database } from 'bun:sqlite'
import { beforeAll, describe, expect, test } from 'bun:test'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { build, checkAll } from '../src/build'
import { EMBEDDED } from '../src/embed'
import { lower } from '../src/core'
import { canonical, type Spec } from '../src/ir'
import { FORMS, ReadError, read, sentences } from '../src/read'
import { sayerOf } from '../src/say'
import { bloodPath } from '../src/targets/blood.try'
import { liftAll } from '../src/lift'
import { external } from '../src/targets/external'
import { svelte } from '../src/targets/svelte'
import { typescript } from '../src/targets/typescript'
import { dir, FULL, grow, lock } from './helpers'
import { program as plain, spoiled, worked } from './random'

// GIVEN_PROGRAM holds one that is already built to all of this, such as the one people download.
const program = process.env.GIVEN_PROGRAM ?? `${dir()}-given`
beforeAll(() => {
  if (process.env.GIVEN_PROGRAM) return
  const p = Bun.spawnSync([bloodPath(), 'build', 'given.main', `-o=${program}`], { cwd: 'blood', stderr: 'pipe', stdout: 'pipe' })
  if (p.exitCode) throw new Error(p.stdout.toString() + p.stderr.toString())
}, 300_000)

const text = (name: string) => readFileSync(`samples/${name}.given`, 'utf8')
type Said = { title: string; status: string; story?: string[]; situations?: number; changes?: number; partial?: boolean; needs?: string[]; idle?: string[]; blame?: string[] }
const inBlood = (spec: Spec, upto: number): Said[] => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'check', program: lower(spec), upto })), stdout: 'pipe', stderr: 'pipe' })
  if (p.exitCode) throw new Error(p.stderr.toString())
  return JSON.parse(p.stdout.toString()).results
}
const slim = (r: Said): Said => (r.status === 'holds'
  ? { title: r.title, status: r.status, situations: r.situations, changes: r.changes, partial: r.partial, needs: r.needs!.map(String), idle: (r.idle ?? []).map(String) }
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
  test('programs made at random', () => { for (let i = 200; i < 215; i++) same(read(worked(i)), 1) }, 60_000)
})

// ---- reading

type Files = Record<string, string>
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
const theirs = (files: Files, path: string): unknown => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'read', path, files: Object.entries(files).map(([path, text]) => ({ path, text })) })), stdout: 'pipe', stderr: 'pipe', timeout: 5000 })
  if (p.exitCode !== 0) throw new Error(`${p.stderr} for ${files[path]}`)
  return JSON.parse(p.stdout.toString())
}
/** Both make the same of it: what it means, how it is said back and its published form, or why it can't be read. */
function readsSame(files: Files, path = Object.keys(files)[0]!): boolean {
  const [a, b] = [ours(files, path), theirs(files, path)]
  if (plainly(a) !== plainly(b)) expect(b).toEqual(JSON.parse(JSON.stringify(a)))
  return 'statements' in (a as object)
}
/** Texts with words taken out, put in, swapped and changed, the same ones every time. */
function* scrambled(texts: string[][], seed: number, count: number): Generator<string[]> {
  let s = seed
  const upTo = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
  const words = [...new Set(texts.flat().flatMap((x) => x.split(' ')))].concat(['and', 'or', 'not', 'their', 'its', 'that', 'is', 'my', '0', '1.5', '99999999999999999999', '2026-02-30', '2026-12-23', 'empty', '"', ',', '.', 'é', '’s', 'constructor', 'id', 'number of', 'because', '-3', 'another', 'plus', 'times', 'divisible by 3'])
  for (let k = 0; k < count; k++) {
    const lines = [...texts[upTo(texts.length)]!]
    for (let j = 1 + upTo(2); j; j--) {
      const at = upTo(lines.length), w = lines[at]!.split(' '), i = upTo(w.length), how = upTo(5)
      if (how === 0) w.splice(i, 1)
      else if (how === 1) w.splice(i, 0, words[upTo(words.length)]!)
      else if (how === 2) w[i] = words[upTo(words.length)]!
      else if (how === 3) [w[i], w[(i + 1) % w.length]] = [w[(i + 1) % w.length]!, w[i]!]
      else lines.push(`Instead of statement ${1 + upTo(lines.length)}, ${lines[upTo(lines.length)]}`)
      lines[at] = w.join(' ')
    }
    yield lines
  }
}
const samples = [...new Bun.Glob('samples/*.given').scanSync('.')].sort()
const inFiles: Record<string, string[]> = {
  '/x/main.given': ['Use everything from ./lib/people.', 'Use orders and big orders from ./lib/shop.given.', 'A visit belongs to a user.', 'A user has a city.', 'Refuse anything that would break statement 7 of people.', 'Show people here.', 'Show big orders as a list with total and user, highest total first.', 'Whenever an order is added, add a visit with user equals that order\'s user.', 'Each user in active users has a "Go" button to remove that user\'s visits.'],
  '/x/lib/people.given': ['A user has a name and an active flag and an age number.', 'Given the signed-in user as me.', 'Given user with id equals 4 as Root.', 'Get users with active equals true as active users.', 'Get the number of active users as people here.', 'Never remove Root.', 'There are never more than 3 active users.'],
  '/x/lib/shop.given': ['Use users and Root from ./people.', 'Use active users from ./people.', 'An order belongs to a user and has a total number.', 'Get orders with total more than 5 as big orders.', 'Whenever a user is removed, remove that user\'s orders.', 'Only add an order when its user is in active users.', 'There is one till with total equals 3.'],
}
const joined = (files: Record<string, string[]>): Files => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.join('\n')]))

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

// ---- what people type

const said = (command: string[], cwd: string, env: Record<string, string> = {}) => {
  const p = Bun.spawnSync([...command], { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, NO_COLOR: '1', ...env } })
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
  expect(all[1]).toEqual(all[0]!)
  return all[0]!
}
const PEOPLE = 'A user has an admin flag, an active flag and a name.\nGet users with active equals true as active users.'

describe('the command', () => {
  for (const name of ['team', 'todo', 'poll', 'counter', 'notes'])
    test(`says the same about ${name}`, async () => {
      for (const verb of ['read', 'check']) expect((await typed({ 'app.given': text(name) }, verb, 'app.given')).code).toBe(0)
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
    await typed({}, 'forms')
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
/** `turns`: 2 for a folder each, and 3 for one more where they take turns. */
function inTurns(turns = 3, env: Record<string, string> = {}) {
  const ts = [process.execPath, `${process.cwd()}/src/cli.ts`]
  const at = Array.from({ length: turns }, dir)
  for (const x of at) mkdirSync(x, { recursive: true })
  let n = 0
  return (files: Record<string, string>, words: string[], first?: (at: string) => void) => {
    const all = at.map((x, i) => {
      for (const [name, t] of Object.entries(files)) { mkdirSync(dirname(`${x}/${name}`), { recursive: true }); writeFileSync(`${x}/${name}`, t) }
      first?.(x)
      const r = said([...((i === 0 || (i === 2 && n % 2)) ? ts : [program]), ...words], x, env)
      return { out: r.out.replaceAll(x, 'HERE'), err: r.err.replaceAll(x, 'HERE'), code: r.code, files: everything(x) }
    })
    n++
    expect(all[1]).toEqual(all[0]!)
    if (all[2]) expect(all[2]).toEqual(all[0]!)
    return all[0]!
  }
}
const EVERY = [...new Bun.Glob('{samples,examples}/**/*.given').scanSync('.')].sort()
/** What is there to show a refusal. */
const ALONE = ['samples/fizzbuzz.given', 'samples/login.given', 'samples/tictactoe.given']
const TO_SQLITE = ['build', 'app.given', '--to', 'sqlite']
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
  for (const path of EVERY) test(`makes the same SQLite from ${path}`, () => {
    const near = Object.fromEntries(EVERY.filter((f) => dirname(f) === dirname(path)).map((f) => [f, readFileSync(f, 'utf8')]))
    const r = inTurns(2)(near, ['build', path, '--to', 'sqlite', '--upto', '1'])
    expect(r.out + r.err).toMatch(ALONE.includes(path) ? /statement \d+: / : /behaves as the sentences say/)
  }, 60_000)
  test('makes the same SQLite from programs made at random', () => {
    for (let i = 500; i < 515; i++) expect(inTurns(2)({ 'app.given': worked(i) }, [...TO_SQLITE, '--upto', '1']).out).toContain('behaves as the sentences say')
  }, 110_000)
  test('SQLite edited into something else is caught by both, in the same words', () => {
    const app = `A user has a name and a last-name.\nOnly add a user when the number of users is less than 1.\nRefuse anything that leaves users with name equals "x".\nEach user has a "Copy" button to set name of that user to that user's last-name.`
    const go = inTurns(2)
    expect(go({ 'app.given': app }, TO_SQLITE).out).toContain('behaves as the sentences say')
    const edits = [['rules/s002.sql', '< 1', '< 2'], ['rules/s002.sql', "ABORT, 'Only", "ABORT, 'Just"], ['rules/s003.sql', 'leaves users', 'leaves people'], ['changes/copyUser.sql', '= :last_name', '= :name'], ['tables/users.sql', 'CREATE', 'CRATE']] as const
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
  // With no database there both write the same files, and say in the same words that nothing tried them.
  for (const to of ['postgres'])
    test(`makes the same for ${to}, from every sample and from programs made at random`, () => {
      const all = Object.fromEntries(EVERY.map((f) => [f, readFileSync(f, 'utf8')]))
      const nowhere = { PGHOST: '/nowhere', MYSQL_UNIX_PORT: '/nowhere/s' }
      const go = inTurns(2, nowhere)
      for (const path of EVERY) expect(go(all, ['build', path, '--to', to, '--upto', '1']).err).toMatch(ALONE.includes(path) ? /statement \d+: / : /^Written, but not tried\. .*may make a database/)
      for (let i = 700; i < 730; i++) expect([i, inTurns(2, nowhere)({ 'app.given': worked(i) }, ['build', 'app.given', '--to', to, '--upto', '1']).files]).toHaveProperty([1, `out/app/${to}/schema.sql`])
    }, 110_000)
  // Whichever program has SQLite in it, the answer is the same.
  for (const has of ['node', 'bun', 'deno', 'sqlite3'])
    test.skipIf(!Bun.which(has))(`tries SQLite with ${has}`, () => {
      const at = dir()
      mkdirSync(`${at}/bin`, { recursive: true })
      symlinkSync(Bun.which(has)!, `${at}/bin/${has}`)
      writeFileSync(`${at}/app.given`, text('team'))
      const p = Bun.spawnSync([program, ...TO_SQLITE, '--upto', '1'], { cwd: at, env: { ...process.env, PATH: `${at}/bin` } })
      expect(p.stdout.toString() + p.stderr.toString()).toContain('behaves as the sentences say in all 75 changes tried')
      const file = `${at}/out/app/sqlite/rules/_users.sql`
      writeFileSync(file, readFileSync(file, 'utf8').replace('BEGIN', 'BEGUN'))
      const q = Bun.spawnSync([program, ...TO_SQLITE, '--upto', '1'], { cwd: at, env: { ...process.env, PATH: `${at}/bin` } })
      expect([q.exitCode, q.stdout.toString() + q.stderr.toString()]).toEqual([1, expect.stringContaining('near "BEGUN": syntax error')])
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
    for (const [to, needs] of [['svelte', 'Bun or Deno, and none of them is here'], ['blood', 'Blood, and it is not here'], ['sqlite', 'Node 22.13 or later, Bun, Deno or sqlite3']] as const) {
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
    const r = said([program, 'build', 'app.given', '--to', 'mysql'], at)
    expect(r.err).toContain('mysql is not in this program yet')
    expect(r.code).toBe(1)
  })
})

describe('a database', () => {
  const ts = [process.execPath, `${process.cwd()}/src/cli.ts`]
  /** What both say of a database, each of its own copy. After it, both copies have the same in them. */
  const both = (app: string, make: string, ...words: string[][]) => {
    const all = [ts, [program]].map((command) => {
      const at = dir()
      mkdirSync(at, { recursive: true })
      writeFileSync(`${at}/app.given`, app)
      if (make) { const db = new Database(`${at}/app.db`); db.exec(make); db.close() }
      const heard = words.map((w) => { const r = said([...command, ...w], at); return { ...r, out: r.out.replaceAll(at, 'HERE'), err: r.err.replaceAll(at, 'HERE') } })
      if (!existsSync(`${at}/app.db`)) return { heard, has: [] }
      const db = new Database(`${at}/app.db`)
      const has = db.query('SELECT type, name, sql FROM sqlite_master ORDER BY rowid').all() as { type: string; name: string }[]
      return { heard, has: [...has, ...has.filter((x) => x.type === 'table').map((x) => db.query(`SELECT * FROM "${x.name.replaceAll('"', '""')}"`).all())] }
    })
    expect(all[1]).toEqual(all[0]!)
    return all[0]!.heard
  }
  const data = (...more: string[]) => ['data', 'app.given', '--db', 'app.db', ...more]
  for (const path of EVERY.filter((p) => !ALONE.includes(p) && !p.includes('clinic'))) test(`is made ready the same for ${path}`, () => {
    both(readFileSync(path, 'utf8'), '', data(), data('--apply'), data(), data('--rules'), data('--rules', '--apply'), data('--rules', '--apply'), data(), ['lift', 'app.db'])
  }, 60_000)
  test('and is told the same about what is already in it', () => {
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
      const [r] = both(app, make, data(), data('--rules'), ['lift', 'app.db'])
      if (r!.out.includes('already break')) broken++
    }
    expect(broken).toBeGreaterThan(8)
  }, 60_000)
  test('that the sentences disagree with, or that has odd things in it', () => {
    const app = 'A user has a name, a last-name, an admin flag, an age number, a start date and a status of open or shut.\nThere is one counter with count equals 10.\nA note belongs to a user and has a text.\nThere are never users with name equals "Bo\'s" or last-name equals "x".\nThere are never users whose age is more than 3.\nThere are never users with admin equals true.\nGiven users from @db.users.'
    const make = (users: string) => `CREATE TABLE users (${users}); CREATE VIEW shown AS SELECT * FROM users; CREATE TABLE "order items" (id INTEGER PRIMARY KEY); CREATE TABLE pairs (a, b);`
    both(app, make('id INTEGER PRIMARY KEY, name TEXT, last_name TEXT, is_admin INTEGER, age REAL, "start" TEXT, status TEXT'), data(), data('--rules'), data('--rules', '--apply'), data('--apply'), ['lift', 'app.db'])
    both(app, `${make('id TEXT PRIMARY KEY, name INT, last_name, admin BOOLEAN NOT NULL, Age NUMERIC, extra TEXT NOT NULL, other TEXT NOT NULL DEFAULT 1')} INSERT INTO users VALUES ('a', 2, NULL, 1, 4, '', '')`, data(), data('--apply'), ['lift', 'app.db'])
    const [r] = both(app, `${make('id INTEGER PRIMARY KEY, name TEXT, last_name TEXT, admin BOOLEAN, age REAL, start TEXT, status TEXT')} INSERT INTO users VALUES (1, 'Bo''s', 'q"\n\té', 0, 1.5, '2026-01-01', 'open'), (2, '', 'x', 7, 9.25, NULL, 'shut'), (3, 'z', '', 0, 5, '', 'open')`, data(), data('--apply'), data())
    expect(r!.out).toContain('age 9.25')
    for (const more of ['"first name" TEXT, "count" INT, photo BLOB, "state" TEXT CHECK ("state" IN (\'on\', \'Off\')), has_pets INT CHECK(has_pets in (0,1)), born DATETIME', 'a TEXT, A2 VARCHAR(20), "if" TEXT, "order" INT, "user_id" INT'])
      both('A user has a name.', `CREATE TABLE users (id INTEGER PRIMARY KEY, ${more}); CREATE TABLE person (id INTEGER PRIMARY KEY, user_id INT, boss INTEGER REFERENCES users); CREATE TABLE when_ (id INTEGER PRIMARY KEY); CREATE TRIGGER t AFTER INSERT ON users BEGIN SELECT 1; END`, ['lift', 'app.db'], data())
    both('A user has a name.', '', ['data', 'app.given'], ['lift', 'app.db'], ['lift', 'nowhere.given'])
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

test('loose English becomes the same sentences, whatever the model answers', async () => {
  const go = async (source: string, wish: string, answers: string[], ...more: string[]) => {
    const all = []
    for (const command of [[process.execPath, `${process.cwd()}/src/cli.ts`], [program]]) {
      const at = dir()
      mkdirSync(at, { recursive: true })
      if (source) writeFileSync(`${at}/app.given`, source)
      answers.forEach((a, i) => writeFileSync(`${at}/answer${i + 1}`, a))
      const model = `n=$(cat ${at}/n 2>/dev/null || echo 0); n=$((n+1)); echo $n > ${at}/n; cat > ${at}/asked$n; [ -f ${at}/answer$n ] || exit 3; cat ${at}/answer$n`
      const p = Bun.spawnSync([...command, 'draft', 'app.given', wish, ...more], { cwd: at, env: { ...process.env, GIVEN_COMMAND: model } })
      all.push({ code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString(), files: everything(at) })
    }
    expect(all[1]).toEqual(all[0]!)
    return all[0]!
  }
  const app = `${PEOPLE}\nA session belongs to a user.\nWhenever a user is removed, remove that user's sessions.`
  const once = await go(app, 'kick people  out\nwhen we disable them', ["```\n1. Whenever a user is removed from active users, remove that user's sessions\n```\n"], '--accept')
  expect(once.files['app.given']).toContain('# Asked for: kick people out when we disable them')
  expect(once.out).toContain('A difference this makes:')
  await go(app, 'x', ['Kick them out.', '- Forget statement 4.', 'Forget statement 4.'], '--accept')
  await go(app, 'x', ['Never have sessions of inactive users.', 'There are never sessions whose user is not in active users.', 'Only add a session when its user is in active users.\nThere are never sessions whose user is not in active users.\nWhenever a user is removed from active users, remove that user\'s sessions.'])
  await go(app, 'x', ['Sure!\n* CANNOT: sending email \nsorry'])
  await go(app, 'x', ['# nothing\n'])
  await go(app, 'x', ['What?', 'No.', 'Why?', 'Hm.'])
  await go(app, 'x', [])
  await go(app, ' ', [])
  await go('A user has', 'x', [])
  await go('', 'a list of things to do', ['A todo has a title and a done flag.\nShow todos as a list with title.'], '--accept')
  for (const i of [700, 703]) {
    const lines = worked(i).split('\n')
    await go(lines.slice(0, -2).join('\n'), 'more', [lines.slice(-2).join('\n'), lines.at(-2)!], '--upto', '1')
    await go(worked(i), 'less', [`Forget statement ${lines.length - 1}.`, 'Forget statement 6.'], '--upto', '1')
  }
}, 110_000)

describe('code back to sentences', () => {
  type Code = { path: string; text: string }
  /** What both make of this code. Where neither can read it, each says why in the words of its own parser. */
  const both = (all: Code[]): string => {
    let ours: string
    try { ours = liftAll(all).text } catch (e) { ours = (e as Error).message }
    const at = dir()
    for (const { path, text } of all) { mkdirSync(dirname(`${at}/${path}`), { recursive: true }); writeFileSync(`${at}/${path}`, text) }
    const theirs = said([program, 'lift', ...all.map((x) => x.path)], at)
    if (theirs.code === 1 && theirs.err.includes("can't be read as code") && !/^# Drafted/.test(ours)) expect(ours).toContain("can't be read as code")
    // The parser of the Blood program also refuses code that would never run, such as an import inside a function.
    else if (theirs.code !== 1 || !theirs.err.includes("can't be read as code")) expect(theirs.out + theirs.err).toBe(`${ours}\n`)
    return theirs.out + theirs.err
  }
  const made = (spec: Spec, target: { units: typeof typescript.units } = typescript): Code[] => target.units(spec).map((u) => ({ path: u.path, text: u.text() })).filter((x) => !/(^|\/)(given|store)\.ts$/.test(x.path))
  const ordinary = `export interface TeamMember { id: number; name: string; active: boolean; score: number; joined: Day; role: 'admin' | 'guest' }
interface Task {
  id: number
  title: string
  teamMemberId: number
  boss: number /* a team-member */
  done: boolean
  hours: number
  tags: string[]
}
let teamMembers: TeamMember[] = []
let tasks: Task[] = []
const openTasks = () => tasks.filter((t) => !t.done)
const bigTasks = tasks.filter((t) => t.hours > 3 && (t.done || t.title === 'x'))
const recent = teamMembers.filter((m) => m.joined > '2026-01-01' || m.score * 2 > 1.5)
const recentOnes = teamMembers.filter((m) => m.joined > '2026-01-01')
const taskA = 4

export function removeMember(id: number) {
  teamMembers = teamMembers.filter((m) => m.id !== id)
  tasks = tasks.filter((t) => t.teamMemberId !== id)
}
function kick(m: number) {
  teamMembers = teamMembers.filter((x) => x.id !== m)
}
function finish(id: number) {
  const task = tasks.find((t) => t.id === id)
  if (!task) return
  task.done = true
  task.hours += 1
}
function finishAgain(id: number) { tasks = tasks.map((t) => (t.id === id ? { ...t, done: true } : t)) }
function rename(old: string) {
  const task = tasks.find((t) => t.title === old)
  if (task) task.title = 'new'
}
const addTask = (title: string, teamMemberId: number) => {
  const member = teamMembers.find((m) => m.id === teamMemberId)
  if (!member?.active) { return }
  tasks = [...tasks, { id: 1, title, teamMemberId, done: false, hours: 0, tags: [] }]
}
function addOther(teamMemberId: number) {
  if (!teamMembers.some((m) => m.id === teamMemberId)) throw new Error('no')
  tasks.push({ id: Date.now(), teamMemberId, title: \`a\` } as Task)
}
function dropTeam(team: number) {
  tasks = tasks.filter((t) => t.hours !== team)
  teamMembers = teamMembers.filter((t) => t.score !== team)
}
if (tasks) {}
tasks.length = 0
`
  test('the same from every sample and example', () => {
    for (const path of EVERY) {
      let spec: Spec
      try { spec = read(readFileSync(path, 'utf8'), path) } catch { continue } // one shows a refusal
      for (const target of [typescript, svelte]) expect(both(made(spec, target))).not.toContain('Not understood')
    }
  }, 60_000)
  test('the same from programs made at random', () => {
    for (let i = 600; i < 650; i++) for (const app of [worked(i), plain(i)]) expect(both(made(read(app)))).toContain('\nWhenever ')
  }, 60_000)
  test('ordinary code, with what it does not understand told', () => {
    const r = both([{ path: 'tasks.ts', text: ordinary }])
    expect(r).toContain('A task has a title and belongs to a team-member and belongs to a team-member as boss and has a done flag and a hours number.')
    expect(r).toContain('#   removeMember will remove tasks with team-member equals that team-member, but kick (tasks.ts:23) makes the same change without it.')
    expect(r).toContain('#   tasks.ts:9  tags: string[]')
    expect(r).toContain('#   tasks.ts:46  what else dropTeam does')
    expect(r).toContain("(in rename)") // found by something else than its id, so it is not known which one it is
    expect(r).not.toContain('1.5\n') // sentences have whole numbers only
  })
  test('code that someone left halfway', () => {
    const team = made(read(text('team')))
    for (let i = 0; i < 300; i++) {
      const at = i % (team.length + 3)
      both(at < team.length ? team.map((x, k) => (k === at ? { ...x, text: spoiled(x.text, i) } : x)) : [{ path: 'tasks.ts', text: spoiled(ordinary, i) }])
    }
  }, 60_000)
  const members = readFileSync('examples/lift/Members.svelte', 'utf8')
  test('an ordinary page', () => {
    const page = (from: string, to: string) => { expect(members).toContain(from); return both([{ path: 'Members.svelte', text: members.replace(from, to) }]) }
    expect(both([{ path: 'Members.svelte', text: members }])).toContain('Each user in active users has a "Remove" button to remove that user.')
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
    const renamed = both([{ path: 'M.svelte', text: members.replace('  function exportCsv', `  function rename(id: number, name: string) { users = users.map((u) => (u.id === id ? { ...u, name } : u)) }\n  function exportCsv`).replace('removeUser(user.id)}>Remove', "rename(user.id, 'x')}>Rename") }])
    expect(renamed).toContain('has a "Rename" button to set name of that user to "x".')
  })
  test('pages that someone left halfway', () => {
    const team = made(read(text('team')), svelte)
    const pages = team.flatMap((x, i) => (x.path.endsWith('.svelte') ? [i] : []))
    for (let i = 0; i < 200; i++) {
      const at = pages[i % (pages.length * 2)]
      both(at === undefined ? [{ path: 'Members.svelte', text: spoiled(members, i) }] : team.map((x, k) => (k === at ? { ...x, text: spoiled(x.text, i) } : x)))
    }
  }, 60_000)
  test('a file that is not there, or is not code', () => {
    expect(both([{ path: 'A.svelte', text: '<ul>\n{#each' }])).toMatch(/^A\.svelte:\d+ can't be read as code: /)
    expect(both([{ path: 'a.ts', text: 'let users = [' }])).toMatch(/^a\.ts:1 can't be read as code: /)
    for (const command of [[program], [process.execPath, `${process.cwd()}/src/cli.ts`]]) expect(said([...command, 'lift', 'gone.ts'], '.')).toEqual({ out: '', err: 'There is no file gone.ts.\n', code: 1 })
  })
})

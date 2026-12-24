// Who may see what: how it is said, what there is for each person, what they can find out all the same, and what each target does.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ask as asked, attempt, build, check, given, hold, lift, read, ReadError, units, write, type Spec, type World } from './given'
import { dir, lock } from './helpers'
import { ask } from './ways/score'

const TEAM = `A user has a name, an email, a salary number and an admin flag.
A team has a title.
A membership belongs to a user and belongs to a team.
An issue has a title and a cost number and belongs to a user as author and belongs to a team.
Given the signed-in user as me.
Whenever a user is removed, remove memberships with user equals that user and remove issues with author equals that user.
Whenever a team is removed, remove memberships with team equals that team and remove issues with team equals that team.
Only add a user when its admin equals false or I am an admin.
Only change admin of a user when I am an admin.
`
const says = (s: Spec) => s.statements.flatMap((x) => x.says)
const trouble = (text: string) => { try { read(text) } catch (e) { if (e instanceof ReadError) return e.message; throw e } return '' }
/** What can be found out, each as it is told. */
const found = (text: string) => check(read(text)).filter((c) => c.title === 'Nobody finds out what they may not see').flatMap((c) => (c as { careful?: string[] }).careful ?? [])

describe('saying it', () => {
  test('in the clear form, which comes back as it is', () => {
    const all = ['Only show an issue when its author is me or I have a membership in its team.', 'Only show the email of a user when it is me.', 'Never show the salary of a user.',
      'Get issues with cost more than 100 as dear issues.', 'Everyone may know dear issues.', 'Everyone may know the number of issues.']
    const s = read(TEAM + all.join('\n'))
    expect(read(`${TEAM}${says(s).slice(-6).join('\n')}`).program).toEqual(s.program)
  })
  for (const [words, ...clear] of [
    ['Never show an email', 'Never show the email of a user.'],
    ['Only admins can see salaries', 'Only show the salary of a user when I am admin.'],
    ['Nobody but admins can see salaries', 'Only show the salary of a user when I am admin.'],
    ['Issues are only visible to their author', 'Only show an issue when its author equals me.'],
    ['Issues are private', 'Only show an issue when its author equals me.'],
    ["People can't see other people's salaries", 'Only show the salary of a user when it is me.'],
    ['Only show the email and salary of a user when it is me', 'Only show the email of a user when it is me.', 'Only show the salary of a user when it is me.'],
    ['A guest has a name and a secret password', 'A guest has a name and a password.', 'Never show the password of a guest.'],
  ] as const) test(words, () => expect(ask(TEAM, words).all).toMatchObject([{ says: clear }]))
  test('a membership in the thing itself', () => {
    expect(says(read(`${TEAM}Only show a team when I have a membership in it.`)).at(-1)).toBe('Only show a team when there is a membership with user equals me and team equals its id.')
  })
  test('it asks where that could mean two things', () => {
    const two = TEAM.replace('as author and', 'as author and belongs to a user as assignee and').replace('issues with author equals that user', 'issues with author equals that user and remove issues with assignee equals that user')
    expect(ask(two, 'Users can only see their own issues').all.map((x) => x.says)).toEqual([['Only show an issue when its author equals me.'], ['Only show an issue when its assignee equals me.']])
  })
  test('what is never shown is not on a page', () => {
    expect(trouble(`${TEAM}Never show the salary of a user.\nShow users as a list with name and salary.`)).toContain('salary')
    expect(trouble(`${TEAM}Show users as a list with name and salary.\nNever show the salary of a user.`)).toContain('salary')
  })
})

describe('what there is for someone', () => {
  const s = read(`${TEAM}Only show an issue when its author is me or I have a membership in its team.
Only show the salary of a user when it is me.
Get issues with cost more than 1 as dear issues.
Get issues with cost more than 1 as known issues.
Everyone may know known issues.
Get the number of issues as all issues.
Get the total salary of users as payroll.
Everyone may know payroll.
Get issues where their author's salary is not 5 as odd issues.`)
  const user = (id: number, salary: number) => ({ id, name: `n${id}`, email: '', salary, admin: false })
  const world: World = { users: [user(1, 5), user(2, 7), user(3, 9)], teams: [{ id: 1, title: 'a' }], memberships: [{ id: 1, user: 3, team: 1 }], issues: [{ id: 1, title: 'x', cost: 9, author: 1, team: 1 }] }
  const eyes = (me: number) => attempt(s.program, [{ world, me, change: { do: 'set', set: 'teams', id: 1, with: { title: 'b' } } }])[0]!.seen!
  test('is what they may see, and everything is worked out from that', () => {
    expect(eyes(1).world.issues!.length).toBe(1)
    expect(eyes(2).world.issues).toEqual([])
    expect(eyes(0).world.issues).toEqual([])
    expect(eyes(3).world.issues).toEqual([{ id: 1, title: 'x', cost: 9, author: 1, team: 1 }])
    expect(eyes(2).world.users!.map((u) => u.salary)).toEqual([null, 7, null])
    expect([1, 2, 3].map((me) => eyes(me).numbers)).toEqual([{ 'all issues': 1, payroll: 21 }, { 'all issues': 0, payroll: 21 }, { 'all issues': 1, payroll: 21 }])
    expect(eyes(2).sets).toEqual({ 'dear issues': [], 'known issues': [], 'odd issues': [] })
    expect(eyes(3).sets['odd issues']).toEqual([]) // what is hidden is not different from 5 either
  })
  test('a link to what they may not see leads nowhere, and they are still signed in', () => {
    const t = read(`${TEAM}Never show a user.`)
    const x = attempt(t.program, [{ world, me: 1, change: { do: 'set', set: 'teams', id: 1, with: { title: 'b' } } }])[0]!.seen!
    expect(x.world.users).toEqual([{ id: 1, name: null, email: null, salary: null, admin: null }])
    expect(x.world.issues!.map((i) => i.author)).toEqual([1])
    expect(attempt(t.program, [{ world, me: 2, change: { do: 'set', set: 'teams', id: 1, with: { title: 'b' } } }])[0]!.seen!.world.issues!.map((i) => i.author)).toEqual([null])
  })
})

describe('what someone can find out', () => {
  // Each of these is found with the sentences before it, and gone with the one after.
  const HIDES = 'Only show a user when it is me or I am an admin.\n'
  for (const [what, text, tells, answer] of [
    ['a refusal that goes by something hidden', `${TEAM}${HIDES}Refuse anything that leaves two users with the same email.\n`, "It refuses this, and says \"There can't be two users with the same email.\"", 'Everyone may know when statement 11 refuses.'],
    ['someone who can let themselves in', `${TEAM}Only show an issue when its author is me or I have a membership in its team.\n`, 'Someone can let themselves see what they may not, by adding a membership:', 'Only add a membership when I am an admin.'],
    ['a rule that writes it where it can be seen', `${TEAM.replace('A team has a title', 'A team has a title and a size number')}Only show a membership when its user is me.\nWhenever a membership is added, increase size of that membership's team by 1.\n`, 'about something they may not see:', 'Everyone may know the size of a team.'],
    ['a set that comes out wrong', `${TEAM}Only show a membership when its user is me.\nGet teams that have no memberships as free teams.\nShow free teams as a list with title.\n`, 'is in "free teams", which isn\'t so', 'Everyone may know free teams.'],
    ['something of theirs that goes with what they can\'t see', `${TEAM}A comment belongs to an issue and belongs to a user as author.\nWhenever an issue is removed, remove comments with issue equals that issue.\nWhenever a user is removed, remove comments with author equals that user.\nOnly show an issue when its author is me.\nOnly show a comment when its author is me.\n`, 'which comments there are', 'Everyone may know when comments come and go.'],
  ] as const) test(what, () => {
    const said = found(text)
    expect(said.join('\n')).toContain(tells)
    expect(said.length).toBe(1)
    expect(found(text + answer)).toEqual([])
  }, 180_000) // the last is half a minute of work with nothing else running
  test('nothing, when nothing gives it away', () => expect(found(`${TEAM}Only show the salary of a user when it is me.`)).toEqual([]))
  test('given check tells it, and stays right', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), 'A user has an email.\nGiven the signed-in user as me.\nOnly show a user when it is me.\nRefuse anything that leaves two users with the same email.\n')
    const r = given(['check', 'app.given'], at)
    expect(r.code).toBe(0)
    expect(r.out).toContain('careful Statement 4 lets')
    expect(r.out).toContain('Everyone may know when statement 4 refuses.')
    expect(given(['check', 'app.given'], at).out).toContain('careful Statement 4 lets') // also when it is remembered
  })
  test('nothing said about a password', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), 'A user has a name and a password.\n')
    expect(given(['check', 'app.given'], at).out).toContain('Nothing says who may see the password of a user')
  })
})

describe('targets', () => {
  const APP = `${TEAM}A charge has a card and belongs to a user.
Whenever a user is removed, remove charges with user equals that user.
Each charge is answered by @bank.charge with paid or failed.
Only show an issue when its author is me or I am an admin.
Only show the salary of a user when it is me or I am an admin.
Never show the card of a charge.
@bank.charge may know the card of a charge.
Get issues where their author's salary is not 1 as odd issues.
Get the number of issues as issues seen.
Get the total salary of users as payroll.
Everyone may know payroll.
Everyone may know the number of issues.
Show users as a list with name and salary, highest salary first.
Show issues as a list with title, author and cost.
Show teams as a list with title and the number of issues.
Show payroll.
Show issues seen.
Each user has an input for salary.
Show a form to add an issue with title, author and team.
`
  const app = read(APP)
  test('only what hides something is in the fourth version of the form', () => {
    expect([read(TEAM).program.given, app.program.given]).toEqual([3, 4])
    expect(read(TEAM).program).not.toHaveProperty('sees')
  })
  test('one that can\'t do it writes nothing, and says why', () => {
    for (const to of ['sqlite', 'postgres', 'mysql', 'blood']) expect(() => units(app, to)).toThrow(/can't keep anything from anyone yet[^]*Only show an issue[^]*Never show the card of a charge/)
  })
  test('a program that doesn\'t say it knows this version writes nothing, and one that shows too much is caught', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    const made = (name: string, js: string) => { const f = join(at, name); writeFileSync(f, `#!/usr/bin/env bun\nconst q = JSON.parse(await Bun.stdin.text())\n${js}\n`, { mode: 0o755 }); return f }
    expect(() => units(app, made('old', 'console.log(JSON.stringify({ files: [] }))'))).toThrow(/doesn't say that it knows version 4/)
    const d = dir()
    // It does everything right, and shows everyone everything.
    const open = made('open', `const { attempt } = await import(${JSON.stringify(join(import.meta.dir, 'given.ts'))})
      console.log(JSON.stringify(q.ask === 'generate' ? { knows: 4, files: [{ path: 'a', text: 'a' }] } : { results: attempt(q.program, q.cases).map((r) => ({ ...r, seen: { world: r.world, sets: r.sets, numbers: r.numbers } })) }))`)
    expect(build(app, open, d, lock(), 1).wrong).toContain('should see')
  }, 60_000)
  test('TypeScript and Svelte show what they should, after every change', () => {
    for (const to of ['typescript', 'svelte']) {
      const d = dir()
      const b = build(app, to, d, lock())
      expect(b.wrong).toBeUndefined()
      expect(b.cases).toBeGreaterThan(1000)
      const f = join(d, to === 'svelte' ? 'logic/who-sees.ts' : 'who-sees.ts')
      expect(readFileSync(f, 'utf8')).toContain('it protects nothing')
      // Without one of its sentences it shows too much, and that is found.
      writeFileSync(f, readFileSync(f, 'utf8').replace(/^onlyShow\(users.*$/m, ''))
      expect(hold(app, to, d).wrong).toContain('should see')
    }
  }, 120_000)
  test('a service gets what it may know, and nothing else that is hidden', async () => {
    for (const more of [true, false]) {
      const d = dir()
      write(read(more ? APP : APP.replace(/^@bank.*\n/m, '')), 'typescript', d)
      const c = await import(join(d, 'index.ts'))
      let got: Record<string, unknown> = {}
      c.answers('@bank.charge', (q: Record<string, unknown>) => { got = q; return 'paid' })
      c.users.add({ name: 'a' })
      c.charges.add({ user: 1, card: '1234' })
      await Bun.sleep(1)
      expect([got.id, got.card]).toEqual([1, more ? '1234' : undefined])
    }
  })
  test('all there is for one person can be sent to them', async () => {
    const d = dir()
    write(app, 'typescript', d)
    const c = await import(join(d, 'index.ts'))
    c.users.add({ name: 'a', salary: 3 }, { name: 'b', salary: 4 })
    c.teams.add({ title: 't' })
    c.issues.add({ title: 'x', author: 1, team: 1 })
    const [a, b, nobody] = [1, 2, 0].map((id) => c.me.as(id, c.shown))
    expect(a.world.issues.length).toBe(1)
    expect(b.world.issues).toEqual([])
    expect(b.world.users.map((u: { salary?: number }) => u.salary)).toEqual([undefined, 4])
    expect(JSON.stringify(nobody.world.users)).not.toContain('salary')
    expect(nobody).toMatchObject({ me: 0, numbers: { payroll: 7, 'issues seen': 0 }, counts: { issues: { all: 1, by: { team: { 1: 1 } } } } })
    expect([1, 2].map((id) => c.me.as(id, () => c.sees(c.issues, 1)))).toEqual([true, false])
  })
  test('what was written says the same as the sentences', () => {
    const made = units(app, 'svelte').filter((f) => !/(given|seen|shown|store|page)\.ts$|\.css$/.test(f.path))
    const back = lift(made)
    expect(back.unknown).toEqual([])
    const about = (ms: { kind: string }[]) => ms.filter((m) => ['see', 'known', 'show', 'tell', 'input'].includes(m.kind)).map((m) => JSON.stringify(m)).sort()
    expect(back.sentences.filter((x) => /^(Only show|Never show|Everyone may|@bank.charge may)/.test(x)).sort()).toEqual(says(app).filter((x) => /^(Only show|Never show|Everyone may|@bank.charge may)/.test(x)).sort())
    expect(about(back.meanings).length).toBeGreaterThan(10)
  })
})

test('two programs that differ only in who may see something are told apart', () => {
  const me = 'A user has a name and an email.\nGiven the signed-in user as me.\n'
  const compare = (a: string, b: string) => asked<{ apart: { steps: string[]; ends: string[] }[]; unsure: boolean }>({ ask: 'compare', files: [{ path: '/a.given', text: me + a }, { path: '/b.given', text: me + b }], path: '/a.given', other: '/b.given', upto: 2 })
  const own = 'Only show the email of a user when it is me.'
  expect(compare(own, own)).toEqual({ apart: [], unsure: false })
  const { apart } = compare(own, '')
  expect(apart.length).toBe(1)
  expect(apart[0].ends).toEqual(["someone who isn't signed in doesn't see the email of user 1", "someone who isn't signed in sees the email of user 1"])
  expect(compare('Only show a user when it is me.', own).apart[0].ends.join('\n')).toMatch(/doesn't see user 1\n.* sees user 1$/)
})

test('a target of patterns that hides nothing is not asked to, and one that can is', () => {
  const s = read('A user has a name and an email.\nGiven the signed-in user as me.\nOnly show the email of a user when it is me.')
  const made = (can: string[]) => asked<{ files: { path: string; text: string }[] }>({ ask: 'made', files: Object.entries(s.files).map(([path, text]) => ({ path, text })), path: s.path, name: 'x', on: [],
    folder: [{ path: 'target.json', text: JSON.stringify({ can, files: [{ write: 'a.txt', by: 'a' }] }) }, { path: 'patterns/a.txt', text: '«each x in logic.sees»\n«x.set.name» «x.field» «if x.never»never«else»«x.which.so.kind»«end»\n«end»\n' }] }).files
  expect(() => made(['rules'])).toThrow(/x can't keep anything from anyone yet, and would show what these hide:\n  Only show the email of a user when it is me\./)
  expect(made(['rules', 'hiding'])).toEqual([{ path: 'a.txt', text: 'users email am\n' }])
})

test('a hidden field can\'t be in an address', () => {
  const page = (by: string) => `A user has an email.\nRefuse anything that leaves more than 1 user per email.\nGiven the signed-in user as me.\nShow users as a list with email.\nEach user has a page at "/users/" followed by its ${by}.\nOnly show the email of a user when it is me.`
  expect(trouble(page('email'))).toBe('not everyone may see the email of a user, and this puts it in an address (statement 6)')
  expect(trouble(page('id'))).toBe('')
})

// People change a line, delete one, or put one in the middle, and build: design/editing/README.md.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { program } from './given'
import { dir, files } from './helpers'
import { worked } from './random'

const APP = `A guest has a name.
A guest has an age number.
Show guests as a list with name and age.
Never allow more than 4 guests.
When statement 4 refuses, say "The house is full."
Only add a guest when its age is more than 17.
Show a form to add a guest with name and age.`
/** Runs it as somebody at a terminal does. */
const TERMINAL = `import os,pty,sys
pid,fd=pty.fork()
if pid==0: os.execvp(sys.argv[1],sys.argv[1:])
out=b""
try:
  while True: out+=os.read(fd,9999)
except OSError: pass
sys.stdout.buffer.write(out)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid,0)[1]))`

/** A file that somebody works on. */
class Paper {
  at = dir()
  constructor(text = APP, more: Record<string, string> = {}) { mkdirSync(this.at, { recursive: true }); this.text = text; for (const [f, x] of Object.entries(more)) this.put(f, x) }
  get text() { return this.get('app.given') }
  set text(s: string) { this.put('app.given', s) }
  get lines() { return this.text.trim().split('\n') }
  set lines(all: string[]) { this.text = `${all.join('\n')}\n` }
  get(f: string) { return readFileSync(`${this.at}/${f}`, 'utf8') }
  put(f: string, text: string) { writeFileSync(`${this.at}/${f}`, text) }
  run(...words: string[]) { return this.ran([program, ...words]) }
  person(...words: string[]) { return this.ran(['python3', '-c', TERMINAL, program, ...words]) }
  build(to = 'typescript') { return this.run('build', 'app.given', '--to', to, '--out', to, '--upto', '1') }
  built(to = 'typescript') { const b = this.build(to); expect([b.code, b.out]).toEqual([0, expect.any(String)]); return b.out }
  made(to = 'typescript') { return files(`${this.at}/${to}`) }
  private ran(words: string[]) {
    const p = Bun.spawnSync(words, { cwd: this.at, stdin: 'ignore', env: { ...process.env, GIVEN_SOLVER: 'none', GIVEN_TARGETS: `${import.meta.dir}/../targets` } })
    return { code: p.exitCode, out: (p.stdout.toString() + p.stderr.toString()).replace(/\r|\x1b\[\d*m/g, '') }
  }
}
const wrote = (out: string) => [...out.matchAll(/^  (?:wrote|removed) (.*)$/gm)].map((x) => x[1]!)
const open = (p: Paper) => { const db = new Database(`${p.at}/app.db`); db.run('PRAGMA recursive_triggers = ON'); db.run('PRAGMA foreign_keys = ON'); return db }
/** What is said before the first check. */
const told = (out: string) => out.split('\n').filter((l) => /^(Line|Gone|Statement|[A-Z][a-z]+s are|An? \w+: |The |number|\S+\.given: )/.test(l) && !/^(The sentences)/.test(l))

describe('what a person does', () => {
  test('turns the 4 into a 6', () => {
    const p = new Paper()
    p.built()
    p.text = APP.replace('than 4', 'than 6')
    // A check says it too, and that doesn't use it up.
    for (let i = 0; i < 2; i++) expect(told(p.run('check', 'app.given').out)).toEqual(['Line 4 changed. It was: Never allow more than 4 guests. Now: Never allow more than 6 guests.'])
    const out = p.built()
    expect([told(out), wrote(out)]).toEqual([['Line 4 changed. It was: Never allow more than 4 guests. Now: Never allow more than 6 guests.'], ['rules/s004.ts']])
    expect(p.made()['rules/s004.ts']).toContain('6')
    expect(told(p.built())).toEqual([])
  })
  test('deletes a line', () => {
    const p = new Paper()
    p.built()
    p.lines = p.lines.filter((l) => !l.startsWith('Only add'))
    const out = p.built()
    expect([told(out), wrote(out).sort()]).toEqual([['Gone, it was statement 6: Only add a guest when its age is more than 17.'], ['index.ts', 'rules/s006.ts']])
  })
  test('puts two lines at the top, and one in the middle', () => {
    const p = new Paper(`${APP.replace(/When statement.*\n/, '')}\nThere are never more than 4 guests.`)
    p.built()
    const was = p.made()
    p.lines = ['A house has a street.', 'Never allow more than 2 houses.', ...p.lines.slice(0, 3), 'A guest has a phone.', ...p.lines.slice(3)]
    const check = p.run('check', 'app.given', '--upto', '1').out
    expect(check).toMatch(/^(holds|always).*unchanged$/m)
    const out = p.built()
    expect(told(out)).toEqual(['Line 1 is new: A house has a street.', 'Line 2 is new: Never allow more than 2 houses.', 'Line 6 is new: A guest has a phone.'])
    const now = p.made()
    for (const f of ['rules/s004.ts', 'rules/s005.ts']) expect([f, now[f]]).toEqual([f, was[f]])
    expect(wrote(out).filter((f) => f.startsWith('rules/'))).toEqual(['rules/s009.ts'])
    const read = p.run('read', 'app.given').out
    expect(read).toContain('  7  Never allow more than 4 guests.  [s004]')
    expect(p.run('why', 'app.given', 's004').out).toBe(p.run('why', 'app.given', '7').out)
    expect(p.run('why', 'app.given', 's99').out).toContain('There is no statement') // nothing is called that
  })
  test('swaps two lines', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    p.built()
    const l = p.lines
    p.lines = [l[0]!, l[1]!, l[2]!, l[4]!, l[3]!, l[5]!]
    const out = p.built()
    expect(told(out)).toEqual([expect.stringMatching(/^Line [45] was further (up|down): /)])
    expect(wrote(out).filter((f) => f.startsWith('rules/'))).toEqual([])
  })
  test('says it in other words, or moves it to another place in the text', () => {
    const p = new Paper()
    p.built()
    p.text = `# About guests\n\n${APP.replace('Only add a guest', 'Only  create\n  a guest')}`
    const out = p.built()
    expect([told(out), out]).toEqual([[], expect.stringContaining('0 written')])
  })
  test('edits a file by hand, and then puts a line above its sentence', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    p.built()
    appendFileSync(`${p.at}/typescript/rules/s004.ts`, '// mine\n')
    p.lines = ['A house has a street.', ...p.lines]
    expect(p.built()).toContain('left alone rules/s004.ts')
    expect(p.made()['rules/s004.ts']).toEndWith('// mine\n')
    expect(p.made()['rules/s005.ts']).toContain('17')
    // When its sentence changes it is held to the new one, and that is a mistake.
    p.text = p.text.replace('than 4', 'than 1')
    const r = p.build()
    expect([r.code, r.out]).toEqual([1, expect.stringContaining('does not do what the sentences say')])
    // When its sentence goes, the file stays.
    p.lines = p.lines.filter((l) => !l.startsWith('Never'))
    p.built()
    expect(p.made()['rules/s004.ts']).toEndWith('// mine\n')
  })
  test('a name is never given out again', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    p.built()
    p.lines = p.lines.slice(0, -1).filter((l) => !l.startsWith('Never'))
    p.built()
    p.lines = [...p.lines, 'Never allow more than 3 guests.']
    expect(wrote(p.built()).sort()).toEqual(['index.ts', 'rules/s007.ts'])
  })
})

describe('a sentence that points at another', () => {
  const TOP = 'A house has a street.'
  test('is followed, and only a person at a terminal, or fmt, has it written', () => {
    const p = new Paper()
    p.built()
    p.lines = [TOP, ...p.lines]
    const was = p.text
    const said = 'Line 6 said statement 4, which is statement 5 now.'
    for (const verb of ['check', 'read', 'now']) p.run(verb, 'app.given')
    expect(p.run('check', 'app.given').out).toContain(said)
    expect(p.run('why', 'app.given', '5').out).toContain('The house is full.')
    const no = p.build()
    expect([no.code, no.out, p.text]).toEqual([1, expect.stringContaining(`${said}\nThis puts it right: given fmt app.given`), was])
    expect(p.run('fmt', 'app.given', '--check')).toEqual({ code: 1, out: expect.stringContaining(said) })
    expect(p.text).toBe(was)
    expect(p.run('fmt', 'app.given').code).toBe(0)
    expect(p.lines[5]).toBe('When statement 5 refuses, say "The house is full.".')
    // And another above it before anything is built.
    p.lines = ['A shed has a door.', ...p.lines]
    const yes = p.person('build', 'app.given', '--to', 'typescript', '--out', 'typescript', '--upto', '1')
    expect([yes.code, yes.out]).toEqual([0, expect.stringContaining('Line 7 said statement 5, which is statement 6 now.\n        The right one is written in app.given now.')])
    expect(p.lines[6]).toStartWith('When statement 6 refuses')
    expect([p.made()['rules/s004.ts'], told(p.built())]).toEqual([expect.stringContaining('The house is full.'), []])
  })
  test('may be put right by hand, or made to point at another one', () => {
    const p = new Paper()
    p.built()
    p.lines = [TOP, ...p.lines.map((l) => l.replace('statement 4', 'statement 5'))]
    expect([told(p.built()), p.made()['rules/s004.ts']]).toEqual([[`Line 1 is new: ${TOP}`], expect.stringContaining('The house is full.')])
    const l = p.lines
    p.lines = [...l.slice(0, 5), l[6]!, l[5]!.replace('statement 5', 'statement 6'), l[7]!]
    expect(told(p.built())).toContainEqual(expect.stringContaining('It was: When statement 5 refuses, say "The house is full.". Now: When statement 6 refuses'))
    expect(p.made()['rules/s006.ts']).toContain('The house is full.')
  })
  test('two alike keep their own', () => {
    const two = 'A guest has a name.\nA house has a street.\nNever allow more than 4 guests.\nNever allow more than 4 houses.\nWhen statement 3 refuses, say "Full."\nWhen statement 4 refuses, say "Full."'
    const after = (from: number[], to: number[]) => {
      const p = new Paper(two)
      p.built()
      p.lines = ['A shed has a door.', ...p.lines.slice(0, 4), ...from.map((n) => `When statement ${n} refuses, say "Full."`)]
      p.run('fmt', 'app.given')
      expect(p.lines.slice(5).map((l) => Number(/\d+/.exec(l)![0]))).toEqual(to)
    }
    after([3, 4], [4, 5]) // nobody touched them
    after([4, 5], [4, 5]) // somebody put both right
    after([4, 4], [4, 5]) // or only the first
    after([3, 5], [4, 5]) // or only the last
  }, 20_000)
  test('stops when that one is gone, or comes after it', () => {
    const p = new Paper()
    p.built()
    const l = p.lines
    p.lines = l.filter((x) => !x.startsWith('Never'))
    for (const verb of ['check', 'fmt']) expect(p.run(verb, 'app.given')).toEqual({ code: 1, out: expect.stringContaining('Line 4 is about a statement that is gone: "When statement 4 refuses') })
    p.lines = [...l.filter((x) => !x.startsWith('Never')), l[3]!]
    expect(p.build().out).toContain('Line 4 is about statement 4, which comes after it now, in line 7. That one has to go first')
    const q = new Paper(APP.replace(/When statement.*\n/, '') + '\nInstead of statement 4, never allow more than 9 guests.')
    q.built()
    q.lines = q.lines.filter((x) => !x.startsWith('Never'))
    expect(q.build().out).toContain('Without it, it is a sentence of its own: "Never allow more than 9 guests."')
  })
  test('the history in the file goes on working', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    p.built()
    p.lines = [...p.lines, 'Instead of statement 4, never allow more than 6 guests, because we built a room.', 'Forget statement 5.']
    p.built()
    expect(p.run('why', 'app.given', '4').out).toContain('Statement 7 is there instead')
    p.lines = [TOP, ...p.lines]
    expect(p.person('build', 'app.given', '--to', 'typescript', '--out', 'typescript', '--upto', '1').code).toBe(0)
    expect(p.lines.slice(-2)).toEqual(['Instead of statement 5, never allow more than 6 guests, because we built a room.', 'Forget statement 6.'])
    expect(told(p.built())).toEqual([])
  })
})

describe('what is kept', () => {
  test('a database: a limit that got stricter, and a rule that moved', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    const data = (...more: string[]) => p.run('data', 'app.given', '--db', 'app.db', '--rules', ...more)
    p.built('sqlite')
    expect(data('--apply').code).toBe(0)
    let db = open(p)
    for (const n of ['Ann', 'Bo', 'Cy']) db.run('INSERT INTO guests (name, age) VALUES (?, 40)', [n])
    db.close()
    p.text = p.text.replace('than 4', 'than 2')
    expect(told(p.built('sqlite'))).toEqual(['Line 4 changed. It was: Never allow more than 4 guests. Now: Never allow more than 2 guests.'])
    expect(data('--apply')).toEqual({ code: 1, out: expect.stringMatching(/BREAKS There (is|are) never more than 2 guests, but .* already break/) })
    p.lines = ['A house has a street.', ...p.lines]
    p.built('sqlite')
    data('--apply')
    db = open(p)
    expect(db.query('SELECT name FROM guests ORDER BY id').all().map((x: any) => x.name)).toEqual(['Ann', 'Bo', 'Cy'])
    expect(() => db.run('INSERT INTO guests (name, age) VALUES (?, 40)', ['Di'])).toThrow()
    db.run('DELETE FROM guests WHERE id > 1')
    expect(() => db.run('INSERT INTO guests (name, age) VALUES (?, 4)', ['Ed'])).toThrow()
    db.run('INSERT INTO guests (name, age) VALUES (?, 40)', ['Fay'])
    db.close()
  })
  test('rules in a database are still these after a line in the middle that is only about the page', () => {
    const p = new Paper(APP.replace(/When statement.*\n/, ''))
    const data = (...more: string[]) => p.run('data', 'app.given', '--db', 'app.db', '--rules', ...more).out
    p.built('sqlite')
    data('--apply')
    p.lines = [...p.lines.slice(0, 2), 'The page is called "Guests".', ...p.lines.slice(2)]
    p.built('sqlite')
    expect(data()).not.toContain('from before')
    p.text = p.text.replace('than 4', 'than 2')
    expect(data()).toContain('from before')
  })
  // Each has files that are about everything at once, and those say what is new.
  for (const [to, shared] of [['sqlite', ['rules/_rounds.sql', 'rules/zz_refused.sql', 'schema.sql']], ['postgres', ['rules/zz_settle.sql', 'schema.sql']], ['mysql', ['rules/zz_settle.sql', 'schema.sql', 'tables/_given.sql']]] as const) test(`${to}: a rule in the middle leaves the files of the others as they are`, () => {
    const p = new Paper('A room has a name.\nA guest belongs to a room and has a name.\nNever allow more than 2 guests per room.\nWhenever a room is removed, remove guests with room equals that room.\nOnly add a guest when its name is not empty.\nEach guest has a "Leaves" button to remove that guest.')
    const build = () => { const b = p.build(to); expect([0, 2]).toContain(b.code); return wrote(b.out) }
    const before = build()
    p.lines = [p.lines[0]!, 'A lamp has a colour.', 'Never allow more than 3 lamps per colour.', ...p.lines.slice(1)]
    const after = build()
    expect(after.filter((f) => before.includes(f))).toEqual([...shared])
    expect(after.filter((f) => !before.includes(f)).length).toBeGreaterThan(1)
  })
  test('what was filled in under another name', () => {
    const p = new Paper()
    p.built('sqlite')
    const data = () => p.run('data', 'app.given', '--db', 'app.db', '--rules', '--apply')
    data()
    let db = open(p)
    db.run("INSERT INTO guests (name, age) VALUES ('Ann', 40)")
    db.close()
    p.text = APP.replaceAll('name', 'full-name')
    expect(told(p.built('sqlite'))).toContain("A guest: full-name is new, and name is gone. What people filled in as name already stays in the database, but isn't shown. Say name again to have it back.")
    expect(data().code).toBe(0)
    p.text = APP
    p.built('sqlite')
    expect(data().code).toBe(0)
    db = open(p)
    expect(db.query('SELECT name FROM guests').all()).toEqual([{ name: 'Ann' }])
    db.close()
    p.text = APP.replaceAll('guest', 'visitor')
    expect(told(p.built('sqlite'))).toContain("Visitors are new, and guests are gone. The guests that people added already stay in the database, but aren't shown.")
    p.text = APP.replaceAll('guest', 'visitor').replace('age number', 'age')
    expect(p.run('check', 'app.given').code).toBe(1) // 17 is no text
  })
  test('what a server keeps', () => {
    const p = new Paper(APP, { 'app.build.given': 'Build the page with Svelte.\nBuild the server with TypeScript.\n' })
    const built = () => { const b = p.run('build', 'app.given', '--out', 'made', '--upto', '1'); expect([b.code, b.out]).toEqual([0, expect.any(String)]) }
    /** Starts it on what is there, and says what it complains of. */
    const starts = () => Bun.spawnSync([process.execPath, '-e', "const { serve } = await import('./made/typescript/serve.ts'); await serve({ port: 0, file: 'app.sqlite' }); process.exit()"], { cwd: p.at }).stderr.toString()
    const guests = (sql = 'SELECT * FROM guests ORDER BY id') => { const db = new Database(`${p.at}/app.sqlite`); const all = db.query(sql).all(); db.close(); return all }
    built()
    expect(starts()).toBe('')
    for (const n of ['Ann', 'Bo', 'Cy']) guests(`INSERT INTO guests (name, age) VALUES ('${n}', 40)`)
    p.text = p.text.replace('than 4', 'than 2').replace('A guest has a name.', 'A guest has a name.\nA guest has a phone.').replace('statement 4', 'statement 5')
    built()
    expect(starts()).toContain('3 of what is in app.sqlite already break statement 4: The house is full.')
    p.text = p.text.replaceAll('name', 'full-name')
    built()
    starts()
    expect(guests()).toEqual(['Ann', 'Bo', 'Cy'].map((name, i) => ({ id: i + 1, name, age: 40, phone: '', full_name: '' })))
  }, 60_000)
  test('the names of constraints in Postgres and MySQL', () => {
    for (const to of ['postgres', 'mysql']) {
      const p = new Paper()
      const schema = () => { p.run('build', 'app.given', '--to', to, '--out', to, '--upto', '1'); return Object.values(Object.fromEntries([...new Bun.Glob('**/*.sql').scanSync(`${p.at}/${to}`)].map((f) => [f, p.get(`${to}/${f}`)]))).join('\n') }
      const was = schema()
      p.lines = ['A house has a street.', ...p.lines]
      p.run('fmt', 'app.given')
      const now = schema()
      const names = (s: string) => [...new Set([...s.matchAll(/statement (\d+)/g)].map((x) => x[1]))].sort()
      expect([to, names(now)]).toEqual([to, names(was)])
    }
  }, 30_000)
  test('a lock file from an older Given', () => {
    const p = new Paper()
    p.built()
    const old = () => { const { said, fields, last, names, seen, uses, ...rest } = JSON.parse(p.get('app.given.lock')); p.put('app.given.lock', JSON.stringify(rest)) }
    old()
    expect(p.built()).toContain('0 written')
    old()
    p.text = APP.replace('than 4', 'than 6')
    expect(told(p.built())).toEqual(["Line 4 changed. Now: Never allow more than 6 guests. What it was isn't known, as the lock file is from an older Given."])
    old()
    p.lines = [...p.lines.slice(0, 6), 'A guest has a phone.', p.lines[6]!]
    const out = p.built()
    expect([told(out), wrote(out)]).toEqual([['Line 7 is new: A guest has a phone.'], ['things/guest.ts']])
  })
})

test('several files', () => {
  const people = 'A user has a name.\nNever allow more than 3 users.\nA user has an age number.'
  const p = new Paper('Use users from ./people.\nA visit belongs to a user.\nWhen statement 2 of people refuses, say "No more."\nWhenever a user is removed, remove visits with user equals that user.', { 'people.given': people })
  p.built()
  p.put('people.given', `A house has a street.\n${people.replace('than 3', 'than 5')}`)
  const no = p.build()
  expect([no.code, told(no.out)]).toEqual([1, ['people.given: Line 1 is new: A house has a street.', 'people.given: Line 3 changed. It was: Never allow more than 3 users. Now: Never allow more than 5 users.', expect.stringContaining('')].slice(0, 2)])
  expect(no.out).toContain('Line 3 said statement 2, which is statement 3 now.')
  p.run('fmt', 'app.given')
  expect(p.lines[2]).toStartWith('When statement 3 of people refuses')
  expect(wrote(p.built()).filter((f) => f.startsWith('rules/'))).toEqual(['rules/people-s002.ts'])
  expect(told(p.built())).toEqual([])
}, 20_000)

test('a check after an edit says the same as one that knows nothing', () => {
  const plain = (s: string) => s.replace(/, unchanged$/gm, '').split('\n').filter((l) => !/^(Line \d+ (changed|is |was )|Gone, |[A-Z]\w+ (is|are) (gone|new)|An? \w+: |The \w+ of )/.test(l)).join('\n')
  let many = 0
  for (let i = 0; i < 40; i++) {
    const p = new Paper(worked(i))
    if (p.lines.length < 4 || /statement \d/.test(p.text)) continue
    p.run('check', 'app.given', '--upto', '1')
    const k = i % (p.lines.length - 1)
    const l = p.lines
    p.lines = i % 3 === 0 ? ['A shed has a door.', ...l] : i % 3 === 1 ? [...l.slice(0, k), 'A shed has a door.', l[k + 1]!, l[k]!, ...l.slice(k + 2)] : ['A shed has a door.', 'A shed has a lock flag.', ...l.slice(0, -1)]
    const known = p.run('check', 'app.given', '--upto', '1')
    const fresh = new Paper(p.text).run('check', 'app.given', '--upto', '1')
    expect([i, plain(known.out)]).toEqual([i, plain(fresh.out)])
    if (fresh.code < 2 && /statement/i.test(fresh.out)) many++
  }
  expect(many).toBeGreaterThan(3)
}, 100_000)

// Things that are kept elsewhere: a service that speaks JSON over HTTP, files, and programs that don't do what they say.
import { Database } from 'bun:sqlite'
import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given, read, write } from './given'
import { dir } from './helpers'

const [files, http] = [resolve('examples/sources/files'), resolve('examples/sources/http-json')]
const APP = `A user has a name, an age number, an active flag, a joined date and a plan of free or paid.
A session belongs to a user.
Given users from @crm.users.
Given sessions from @db.sessions.
Get users with active equals true as active users.
Whenever a user is removed from active users, remove that user's sessions.
Only add a session when its user is in active users.
Refuse anything that leaves more than 2 sessions per user.
There are never sessions whose user is not in active users.`
/** The same, with everything in one place. */
const ALL = APP.replace('@db.', '@crm.')
const place = () => { const d = dir(); mkdirSync(d, { recursive: true }); return d }
const program = (at: string, text: string) => { writeFileSync(at, text); chmodSync(at, 0o755); return at }
type Code = Record<string, any>
/** A program in a folder of its own, with what app.sources.json says. */
async function app(text: string, crm: object, d = place()): Promise<{ a: Code; d: string; start: () => void; look: () => Promise<void> }> {
  write(read(text), 'typescript', d)
  writeFileSync(join(d, 'app.given'), text)
  writeFileSync(join(d, 'app.sources.json'), JSON.stringify({ crm: { every: 0.15, seconds: 600, ...crm } }))
  const a = { ...(await import(join(d, 'index.ts'))), ...(await import(join(d, 'sources.ts'))) }
  let stop = () => {}
  stops.push(() => stop())
  return { a, d, start: () => { stop = a.sources(join(d, 'app.sources.json')) }, look: () => Bun.sleep(500) }
}
const stops: (() => void)[] = []
const until = async (so: () => boolean, what: string) => { for (const from = Date.now(); Date.now() - from < 300_000; await Bun.sleep(50)) if (so()) return; throw new Error(`never: ${what}`) }
const quiet = spyOn(console, 'error').mockImplementation(() => {})
afterAll(() => { for (const s of stops) s(); quiet.mockRestore() })

const USERS = 'id,name,age,active,joined,plan,Shoe size\n1,Ada,36,true,2020-02-29,paid,37\n2,"Bo, junior",3,false,,free,41\n'
const folder = (users = USERS, sessions = '[]') => { const d = place(); writeFileSync(join(d, 'users.csv'), users); writeFileSync(join(d, 'sessions.json'), sessions); return d }
const data = (d: string, ...more: string[]) => given(['data', 'app.given', ...more], d, process.env.CRM_KEY ? { CRM_KEY: process.env.CRM_KEY } : {})

describe('files', () => {
  test('a change is kept in them, with what nobody asked about, and what someone else writes arrives', async () => {
    const at = folder()
    const { a, start } = await app(ALL, { run: files, with: { folder: at } })
    start()
    expect(a.users.rows.map((u: Code) => [u.id, u.name, u.joined])).toEqual([[1, 'Ada', '2020-02-29'], [2, 'Bo, junior', '']])
    expect(a.change(() => { a.users.add({ name: 'Cy', active: true }); a.sessions.add({ user: 1 }); a.sessions.add({ user: a.users.rows.find((u: Code) => u.name === 'Cy').id }) })).toBe(true)
    expect(a.sessions.rows).toEqual([{ id: 1, user: 1 }, { id: 2, user: 3 }])
    expect(readFileSync(join(at, 'users.csv'), 'utf8')).toBe(`${USERS}3,Cy,0,true,,free,\n`)
    expect(JSON.parse(readFileSync(join(at, 'sessions.json'), 'utf8'))).toEqual([{ id: 1, user: 1 }, { id: 2, user: 3 }])
    // "Whenever" is about the data, so it acts on what someone does with a text editor.
    writeFileSync(join(at, 'users.csv'), USERS.replace('36,true', '36,false'))
    await until(() => a.users.rows.length === 2 && a.sessions.rows.length === 0, 'both disappear')
    await until(() => readFileSync(join(at, 'sessions.json'), 'utf8') === '[]\n', 'and are gone there')
    expect(a.troubles.value).toEqual([])
    // An id never comes to mean something else.
    a.change(() => a.users.add({ name: 'Di' }))
    expect(a.users.rows.at(-1)).toMatchObject({ id: 4, name: 'Di' })
  })
  test('a change on what is old there is done again on what is there now', async () => {
    const at = folder()
    const { a, start } = await app(ALL, { run: files, with: { folder: at }, every: 1000 })
    start()
    writeFileSync(join(at, 'users.csv'), USERS.replace('36,', '40,'))
    expect(a.change(() => a.users.set((u: Code) => u.id === 1, (u: Code) => ({ age: u.age + 1 })))).toBe(true)
    expect(readFileSync(join(at, 'users.csv'), 'utf8')).toContain('1,Ada,41,')
  })
  test('what breaks a promise is not taken, the rest is, and it catches up by itself', async () => {
    const at = folder(USERS, '[{"id":1,"user":1}]')
    const { a, start } = await app(ALL, { run: files, with: { folder: at } })
    start()
    writeFileSync(join(at, 'sessions.json'), '[{"id":1,"user":1},{"id":2,"user":2},{"id":3,"user":1}]')
    await until(() => a.troubles.value.length > 0, 'it says so')
    expect(a.sessions.rows.map((s: Code) => s.id)).toEqual([1, 3])
    const [t] = a.troubles.value
    expect(t.source).toBe('@crm')
    expect(t.since).toBeInstanceOf(Date)
    expect(t.why).toMatch(/^not everything can be taken: sessions 2 as it is there \(There are never sessions/)
    const told: string[] = []
    const stop = a.troubles.subscribe((all: Code[]) => told.push(all.map((x) => x.source).join()))
    writeFileSync(join(at, 'users.csv'), USERS.replace('3,false', '3,true'))
    await until(() => a.troubles.value.length === 0, 'it catches up')
    expect(a.sessions.rows.map((s: Code) => s.id)).toEqual([1, 2, 3])
    expect([told[0], told.at(-1)]).toEqual(['@crm', ''])
    stop()
  })
  test('a wrong shape turns the whole reading away, and an empty table has to be so twice', async () => {
    const at = folder()
    const { a, start } = await app(ALL, { run: files, with: { folder: at }, every: 0.4 })
    start()
    writeFileSync(join(at, 'users.csv'), `${USERS.replace('Ada', 'Eve')}3,Cy,1.5,true,,free,1\n`)
    await until(() => a.troubles.value.length > 0, 'it says so')
    expect(a.troubles.value[0].why).toBe('it can\'t be read: users 3: age is "1.5", and not a whole number')
    expect(a.users.rows[0].name).toBe('Ada')
    writeFileSync(join(at, 'users.csv'), USERS.split('\n')[0]! + '\n')
    await until(() => /no users left/.test(a.troubles.value[0]?.why), 'it doubts it')
    expect(a.users.rows).toHaveLength(2)
    await until(() => a.users.rows.length === 0, 'and then takes it')
    expect(a.troubles.value).toEqual([])
  })
  test('of two copies of a program, one can be told not to act', async () => {
    const at = folder()
    const text = `${ALL}\nA note has a name.\nGiven notes from @crm.notes.\nWhenever a user is removed, add a note with name equals that user's name.`
    writeFileSync(join(at, 'notes.json'), '[]')
    const how = { run: files, with: { folder: at } }
    const [one, two] = [await app(text, how), await app(text, { ...how, acts: false })]
    one.start()
    two.start()
    writeFileSync(join(at, 'users.csv'), USERS.replace(/^2.*\n/m, ''))
    await until(() => [one, two].every(({ a }) => a.users.rows.length === 1 && a.notes.rows.length === 1), 'both see one note')
    await Bun.sleep(400)
    expect(JSON.parse(readFileSync(join(at, 'notes.json'), 'utf8'))).toEqual([{ id: 1, name: 'Bo, junior' }])
  })
  test('a change that was written down and not finished is finished by whoever comes next', async () => {
    const at = folder()
    writeFileSync(join(at, '.given-next.json'), JSON.stringify({ 'users.csv': USERS.replace('Ada', 'Eve'), 'sessions.json': '[{"id":7,"user":1}]' }))
    const { a, start } = await app(ALL, { run: files, with: { folder: at } })
    start()
    expect([a.users.rows[0].name, a.sessions.rows[0].id]).toEqual(['Eve', 7])
    expect(existsSync(join(at, '.given-next.json'))).toBe(false)
  })
})

describe('a service that speaks JSON over HTTP', () => {
  let service: ReturnType<typeof Bun.spawn>
  let address = ''
  const KEY = 'sk+very/secret=1'
  const tell = async (how: object = {}) => (await fetch(`${address}/_`, { method: 'POST', body: JSON.stringify({ key: KEY, ...how }) })).json() as Promise<{ tables: Record<string, Code[]>; seen: string[] }>
  const crm = (more: object = {}, how: object = {}) => ({ run: http, with: { address, key: { env: 'CRM_KEY' }, writes: true, names: { users: { name: 'full_name' } }, ...more }, ...how })
  const ada = { id: '8f3a0000-0000-4000-8000-000000000001', full_name: 'Ada', age: 36, active: true, joined: null, plan: 'paid', shoe: 37 }
  const bo = { id: '8f3a0000-0000-4000-8000-000000000002', full_name: 'Bo', age: 3, active: false, joined: '2024-02-29', plan: 'free' }
  beforeAll(async () => {
    process.env.CRM_KEY = KEY
    service = Bun.spawn(['bun', resolve('tests/service.ts')], { stdout: 'pipe', stderr: 'inherit' })
    const { value } = await (service.stdout as ReadableStream<Uint8Array>).getReader().read()
    address = `http://127.0.0.1:${new TextDecoder().decode(value).trim()}`
  })
  afterAll(() => { service.kill(); delete process.env.CRM_KEY })

  test('ids are what the service says, in everything the change made, and are the same after a restart', async () => {
    await tell({ set: { users: [ada, bo] } })
    const d = place()
    const text = `${APP}\nWhenever a user is added, add a session with user equals that user.`.replace('Only add a session when its user is in active users.\n', '').replace('There are never sessions whose user is not in active users.', '')
    const { a, start } = await app(text, crm(), join(d, 'one'))
    // The database is made ready for what is kept in it, and nothing else.
    const made = given(['data', join(d, 'one', 'app.given'), '--db', join(d, 'app.db'), '--apply'], d)
    expect(made.out).toContain('sessions have nowhere to go yet')
    expect(made.out).not.toContain('users have nowhere')
    const db = () => new Database(join(d, 'app.db'))
    a.connect('db', a.sqlite(db()))
    start()
    expect(a.users.rows.map((u: Code) => [u.name, u.joined]).sort()).toEqual([['Ada', ''], ['Bo', '2024-02-29']])
    expect(a.change(() => a.users.add({ name: 'Cy', active: true }))).toBe(true)
    const cy = a.users.rows.find((u: Code) => u.name === 'Cy')
    expect(cy.id).toBeGreaterThan(2 ** 52)
    expect(a.sessions.rows).toEqual([{ id: 1, user: cy.id }]) // what "whenever" made has it too
    expect(db().query('SELECT user FROM sessions').all()).toEqual([{ user: cy.id }])
    const { tables } = await tell()
    expect(tables.users).toHaveLength(3)
    expect(tables.users![2]).toMatchObject({ full_name: 'Cy', active: true })
    expect(tables.users![2]!.id).toMatch(/^[0-9a-f-]{36}$/)
    // Another program, that starts after.
    const again = await app(text, crm(), join(d, 'two'))
    again.a.connect('db', again.a.sqlite(db()))
    again.start()
    expect(again.a.users.get(again.a.sessions.rows[0].user).name).toBe('Cy')
    expect(again.a.troubles.value).toEqual([])
    // Only what changed is sent, and what someone else changed at the same time stays.
    expect(a.change(() => a.users.set((u: Code) => u.name === 'Ada', { age: 37 }))).toBe(true)
    expect((await tell()).tables.users![0]).toEqual({ ...ada, age: 37 })
    // What the service won't have is told to whoever asked.
    expect(a.change(() => a.users.add({ name: 'nobody' }))).toBe(false)
    expect(a.refusal.value).toBe('The service says no (422): A name can not be nobody')
    // One thing at a time, and nothing is sent if it needs more.
    expect(a.change(() => a.users.set(() => true, { age: 1 }))).toBe(false)
    expect(a.refusal.value).toContain('can only keep one at a time')
    expect(a.users.rows.map((u: Code) => u.age).sort()).toEqual([0, 3, 37])
  })
  test('if something else can not be kept, what was added there is taken back', async () => {
    await tell({ set: { users: [ada] } })
    const { a, start } = await app(`${APP}\nWhenever a user is added to active users, add a session with user equals that user.`, crm({}, { every: 1000 }))
    let full = true
    a.connect('db', { load: () => ({ rows: [], last: 0 }), stale: () => false, save: () => { if (full) throw new Error('the disk is full') } })
    start()
    expect(() => a.change(() => a.users.add({ name: 'Cy', active: true }))).toThrow('the disk is full')
    expect((await tell()).tables.users).toEqual([ada])
    expect(a.users.rows).toHaveLength(1)
    full = false
    expect(a.change(() => a.users.add({ name: 'Cy', active: true }))).toBe(true)
    expect(a.sessions.rows).toHaveLength(1)
  })
  test('if something can not be removed there, what went with it here is put back', async () => {
    await tell({ set: { users: [ada] } })
    const { a, d, start } = await app(APP, crm({}, { every: 1000 }))
    given(['data', 'app.given', '--db', 'app.db', '--apply'], d)
    const other = new Database(join(d, 'app.db'))
    a.connect('db', a.sqlite(new Database(join(d, 'app.db'))))
    start()
    expect(a.change(() => a.sessions.add({ user: a.users.rows[0].id }))).toBe(true)
    const all = () => [a.users.rows.length, a.sessions.rows.length, other.query('SELECT * FROM sessions').all().length]
    await tell({ status: 503 })
    expect(a.change(() => a.users.remove(() => true))).toBe(false)
    expect(all()).toEqual([1, 1, 1])
    await tell()
    expect(a.change(() => a.users.remove(() => true))).toBe(true)
    expect(all()).toEqual([0, 0, 0])
    // If that can't be done either, it says where half of it is.
    await tell({ set: { users: [ada] } })
    const b = await app(APP, crm({}, { every: 1000 }))
    let saves = 0
    b.a.connect('db', { load: () => ({ rows: saves ? [] : [{ id: 1, user: b.a.users.rows[0]?.id }], last: 1 }), stale: () => false, save: () => { if (saves++) throw new Error('gone') } })
    b.start()
    b.a.sessions.rows = [{ id: 1, user: b.a.users.rows[0].id }]
    await tell({ status: 503 })
    expect(() => b.a.change(() => b.a.users.remove(() => true))).toThrow(/^Half of a change stays in @db, because the rest could not be kept: @crm did not say/)
  })
  test('an answer that got lost: what can be looked up is, and what can not is said', async () => {
    await tell({ set: { users: [ada] } })
    const { a, start } = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm({}, { every: 1000 }))
    start()
    // A change to what was there: it is there now, so it was kept.
    await tell({ lose: true })
    expect(a.change(() => a.users.set(() => true, { age: 50 }))).toBe(true)
    expect(a.users.rows[0].age).toBe(50)
    // Something new can't be told apart from what someone else added. It isn't added twice, and it says so.
    await tell({ lose: true })
    expect(a.change(() => a.users.add({ name: 'Cy' }))).toBe(false)
    expect(a.refusal.value).toContain('did not say whether it kept this')
    await until(() => a.users.rows.length === 2, 'it arrives, because it was')
    expect((await tell()).tables.users).toHaveLength(2)
  })
  test('with a service that does nothing twice, it is asked again', async () => {
    await tell({ set: { users: [ada] } })
    const { a, start } = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm({ idempotent: true }, { every: 1000 }))
    start()
    await tell({ lose: true })
    expect(a.change(() => a.users.add({ name: 'Cy' }))).toBe(true)
    expect(a.users.rows).toHaveLength(2)
    expect((await tell()).tables.users).toHaveLength(2)
  })
  test('slow, down and wrong: it goes on with what it had, and catches up', async () => {
    await tell({ set: { users: [ada, bo] } })
    // Long enough for what isn't slow, however busy this computer is: ten times what it takes now to start it and ask.
    const { d } = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm())
    const from = Date.now()
    data(d)
    const seconds = Math.ceil((Date.now() - from) / 100)
    const late = new RegExp(`did not answer within ${seconds} seconds?$`)
    await tell({ slow: true })
    const never = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm({}, { seconds }))
    expect(() => never.start()).toThrow(late)
    await tell()
    const { a, start } = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm({}, { seconds }))
    start()
    const why = async (how: object, what: RegExp) => {
      await tell(how)
      await until(() => what.test(a.troubles.value[0]?.why ?? ''), String(what))
      expect(a.users.rows).toHaveLength(2)
      await tell()
      await until(() => a.troubles.value.length === 0, 'it catches up')
    }
    await why({ slow: true }, late)
    await why({ status: 503 }, /GET \/users answered 503/)
    await why({ odd: [{ ...ada, id: 'x', plan: 'gold' }] }, /users "x": plan is "gold", and not one of free, paid$/)
    await why({ odd: [ada] }, /is there twice$/)
    // While it is down nothing can be changed there, and that is said.
    await tell({ status: 503 })
    await until(() => { expect(a.change(() => a.users.set((u: Code) => u.name === 'Bo', { age: 4 }))).toBe(false); return a.refusal.value.includes('answered 503') }, 'it says why')
    await tell()
    await until(() => a.troubles.value.length === 0, 'it catches up')
    expect(a.users.rows.map((u: Code) => u.age).sort()).toEqual([3, 36])
  })
  test('the key goes nowhere else, and in no message', async () => {
    await tell({ set: { users: [ada] } })
    const { d } = await app(ALL.replace('Given sessions from @crm.sessions.\n', ''), crm())
    const say = (how: object) => { writeFileSync(join(d, 'app.sources.json'), JSON.stringify({ crm: how })); const r = data(d); return r.out + r.err }
    // The service repeats what it was sent.
    await tell({ status: 500 })
    expect(say(crm())).toContain('answered 500: I was told Bearer …')
    // Not to another address, however it is sent there.
    const { seen } = await tell({ elsewhere: `${address.replace('127.0.0.1', 'localhost')}/elsewhere` })
    expect(seen[0]).toBe(`GET /users Bearer ${KEY}`)
    say(crm())
    const there = (await tell()).seen.filter((x) => x.includes('elsewhere'))
    expect(new Set(there)).toEqual(new Set(['GET /elsewhere no key']))
    // Not over plain http to another machine.
    expect(say(crm({ address: 'http://crm.example/api' }))).toContain('http://crm.example is not https, so anyone on the way could read the key. It is not sent.')
    // A program that is careless with it.
    const loud = program(join(d, 'loud'), `#!/bin/sh\necho "cannot sign in with $CRM_KEY" >&2\nexit 1\n`)
    expect(say({ run: loud, with: { key: { env: 'CRM_KEY' } } })).toContain('cannot sign in with (CRM_KEY)')
    for (const how of [crm(), { run: loud, with: { key: { env: 'CRM_KEY' } } }]) expect(say(how)).not.toContain(KEY)
    const loose = await app(ALL, { run: loud, with: { key: { env: 'CRM_KEY' } } })
    expect(() => loose.start()).toThrow('cannot sign in with (CRM_KEY)')
    // And not in the file.
    for (const how of [crm({ key: KEY }), crm({ address: 'https://me:pw@crm.example' })]) {
      expect(say(how)).toContain('looks like a secret')
      writeFileSync(join(loose.d, 'app.sources.json'), JSON.stringify({ crm: how }))
      expect(() => loose.start()).toThrow('looks like a secret')
    }
  })
  test('no part of the key is left where a long message is cut off', async () => {
    for (const [status, cut] of [[500, 300], [200, 100]] as const) {
      const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (r) => new Response(`${'.'.repeat(cut - 6)}${r.headers.get('authorization')!.slice(7)}`, { status }) })
      const p = Bun.spawn([http], { env: { ...process.env, CRM_KEY: KEY }, stdin: Buffer.from(JSON.stringify({ source: 1, ask: 'read', with: { address: server.url.href, key: { env: 'CRM_KEY' } }, tables: [{ table: 'users', set: 'users', fields: [] }] })), stdout: 'pipe', stderr: 'pipe' })
      const said = await new Response(p.stderr).text()
      expect(await p.exited).toBe(1)
      expect(said).toContain('......')
      expect(said).not.toContain(KEY.slice(0, 4))
      await server.stop(true)
    }
  })
  test('it does what it says, and without exact ETags it says that it can not', async () => {
    await tell({ set: { users: [], sessions: [] } })
    const { d } = await app(ALL, crm({ idempotent: true }))
    const r = data(d, '--try')
    expect(r.out).toMatch(/tried {2}@crm does what it says, in \d\d changes/)
    expect(r.code).toBe(0)
    expect((await tell()).tables).toEqual({ users: [], sessions: [] })
    await tell({ set: { users: [ada] }, loose: true })
    const { a, start } = await app(ALL, crm())
    start()
    expect(a.change(() => a.users.set(() => true, { age: 1 }))).toBe(false)
    expect(a.refusal.value).toContain('gives this no exact ETag')
  })
})

describe('given data', () => {
  test('says what it runs, and what is there that breaks a promise', async () => {
    const { d } = await app(ALL, { run: files, with: { folder: folder(USERS, '[{"id":1,"user":2},{"id":2,"user":1}]') } })
    const r = data(d)
    expect(r.out).toBe(`Running ${files} to reach @crm, as app.sources.json says.
BREAKS There are never sessions whose user is not in active users, but session 1 (belongs to user 2) already breaks it.
ready  Everything that comes from @crm is as these sentences need it.
`)
    expect(r.code).toBe(1)
    // The program that runs takes it, and says the same.
    const { a, start } = await app(ALL, { run: files, with: { folder: folder(USERS, '[{"id":1,"user":2},{"id":2,"user":1}]') } })
    start()
    expect(a.troubles.value).toEqual([{ source: '', why: '1 of what is here already breaks statement 9: There are never sessions whose user is not in active users.' }])
  })
  test('ids that are words are told as they are there', async () => {
    const { d } = await app(ALL, { run: files, with: { folder: folder(USERS.replace('2,"Bo', 'bo-1,"Bo'), '[{"id":"s","user":"bo-1"}]') } })
    expect(data(d).out).toContain('but session "s" (belongs to user "bo-1") already breaks it.')
  })
  test('nothing but given data runs what the file names', async () => {
    const { d } = await app(ALL, { run: './mine' })
    program(join(d, 'mine'), '#!/bin/sh\ntouch ran\necho "{}"\n')
    for (const words of [['read'], ['now'], ['check'], ['core'], ['fmt', '--check'], ['build', '--to', 'typescript']]) given([words[0]!, 'app.given', ...words.slice(1)], d)
    expect(existsSync(join(d, 'ran'))).toBe(false)
    // It is started as it is written there, and no shell looks at it.
    writeFileSync(join(d, 'app.sources.json'), JSON.stringify({ crm: { run: ['./mine; touch shell', '$(touch shell)'] } }))
    expect(data(d).out).toContain("@crm doesn't work: ./mine; touch shell can't be run")
    expect(existsSync(join(d, 'shell'))).toBe(false)
    writeFileSync(join(d, 'app.sources.json'), JSON.stringify({ crm: { run: './mine' } }))
    expect(data(d).out).toContain('answers in nothing')
    expect(existsSync(join(d, 'ran'))).toBe(true)
  })
  test('what does not fit is named', async () => {
    const what = async (users: string, sessions = '[]', more = {}) => { const { d } = await app(ALL, { run: files, with: { folder: folder(users, sessions) }, ...more }); const r = data(d); expect(r.code).toBe(1); return r.out + r.err }
    expect(await what(USERS.replace(',plan', ',kind'))).toContain('DISAGREES @crm lacks users, plan: users.csv has no column "plan".')
    const odd = await what(USERS.replace('2020-02-29', '2021-02-29').replace(',3,false', ',x,maybe'), '[{"id":1},{"id":0,"user":1},{"id":3,"user":1},{"id":3,"user":1}]')
    for (const x of ['the joined of 1 is "2021-02-29", and not a day such as 2026-12-23, or "".', 'the age of 2 is "x", and not a whole number.', 'the active of 2 is "maybe", and not true or false.', '1 has no user.', '0 is no id', '3 is there twice.']) expect(odd).toContain(x)
    expect(await what(USERS, '[]', { evry: 3 })).toContain('there is no setting "evry"')
    expect(await what(USERS, '[]', { seconds: 0 })).toContain('"seconds" is a number of seconds, up to a day')
    expect(await what(USERS, '[]', { run: program(join(place(), 'slow'), '#!/bin/sh\nexec sleep 600\n'), seconds: 0.5 })).toContain('it did not answer within 0.5 seconds')
  })
  test('what can only be read can not be changed', async () => {
    const d0 = place()
    const only = program(join(d0, 'only'), `#!/usr/bin/env python3\nimport json, sys\nm = json.load(sys.stdin)\nprint(json.dumps({"source": 1} if m["ask"] == "about" else {"rows": {t["table"]: [] for t in m["tables"]}}))\n`)
    const { a, d, start } = await app(ALL, { run: only })
    expect(data(d).out).toContain('DISAGREES Statement 6 removes sessions, and what is in @crm can only be read.')
    start()
    expect(a.change(() => a.users.add({ name: 'x' }))).toBe(false)
    expect(a.refusal.value).toBe('What is in @crm can only be read.')
  })
})

describe('a source is not trusted', () => {
  const like = (...changes: [string, string][]) => program(join(place(), 'files'), changes.reduce((was, [from, to]) => { expect(was).toContain(from); return was.replace(from, to) }, readFileSync(files, 'utf8')))
  const lies = async (...changes: [string, string][]) => { const { d } = await app(ALL, { run: like(...changes), with: { folder: folder(USERS.split('\n')[0]! + '\n') } }); const r = data(d, '--try'); expect(r.code).toBe(1); return r.out }
  test('one that overwrites what others wrote is found out', async () => {
    expect(await lies(['if message.get("since") != version(all.values()): return {"stale": True}', ''])).toMatch(/LIES .*no longer as it was, it should answer \{"stale":true\}, and answered \{"kept":true/)
  })
  test('one that lets two at once is found out', async () => {
    expect(await lies(['fcntl.flock(f, fcntl.LOCK_EX)', 'pass'], ['    files = {x.name', '    __import__("time").sleep(0.5)\n    files = {x.name'])).toMatch(/LIES .*(When 8 programs change the same one|It stopped)/)
  })
  test('one that changes what it is given is found out', async () => {
    expect(await lies(['else str(x)', 'else str(x).strip()'])).toMatch(/LIES .*After adding one of users, users should have .*" 1 "/)
    expect(await lies(['"ids": ids}', '"ids": {}}'])).toMatch(/LIES .*without "kept" and an id in "ids"/)
    expect(await lies(['"kept": True, ', ''])).toMatch(/LIES .*without "kept"/)
  })
  test('a place that has something in it is left alone', async () => {
    const at = folder()
    const { d } = await app(ALL, { run: files, with: { folder: at } })
    expect(data(d, '--try').out).toContain('so only reading was tried')
    expect(readFileSync(join(at, 'users.csv'), 'utf8')).toBe(USERS)
  })
})

test('many things: 20,000 rows, and what one change costs', async () => {
  const rows = Array.from({ length: 20_000 }, (_, i) => `${i + 1},u${i},1,true,,free,`).join('\n')
  const { a, d, start } = await app(ALL, { run: files, with: { folder: folder(`${USERS.split('\n')[0]}\n${rows}\n`) }, every: 1000 })
  const times = [performance.now()]
  start()
  times.push(performance.now())
  expect(a.users.rows).toHaveLength(20_000)
  expect(a.change(() => a.users.set((u: Code) => u.id === 7, { age: 2 }))).toBe(true)
  times.push(performance.now())
  if (process.env.TIMES) console.log(`start ${Math.round(times[1]! - times[0]!)} ms, one change ${Math.round(times[2]! - times[1]!)} ms`)
  expect(data(d).out).toContain('holds')
})

test.skipIf(!Bun.which('node'))('it runs in Node, with its own SQLite beside it', async () => {
  const at = folder()
  const { d } = await app(APP, { run: files, with: { folder: at } })
  expect(given(['data', 'app.given', '--db', 'app.db', '--apply'], d).code).toBe(0)
  writeFileSync(join(d, 'run.mjs'), `import { registerHooks } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(path + '.ts', from) } } })
const a = { ...(await import('./index.ts')), ...(await import('./sources.ts')) }
a.connect('db', a.sqlite(new DatabaseSync('app.db')))
a.sources('app.sources.json')
a.change(() => a.sessions.add({ user: 1 }))
a.change(() => a.users.add({ name: 'Cy' }))
console.log(JSON.stringify([a.users.rows.map((u) => u.name), a.sessions.rows]))`)
  const r = Bun.spawnSync(['node', 'run.mjs'], { cwd: d })
  expect(r.stdout.toString()).toBe('[["Ada","Bo, junior","Cy"],[{"id":1,"user":1}]]\n') // and it ends by itself
})

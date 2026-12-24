// Signing in, as design/signing-in/README.md has it: what the sentences say, what the server gives and believes, and that nothing that was built can be anyone.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { copied, given, SIGNING_FORMS } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const WHO = `A person has a name, an email and an admin flag.
Given the signed-in person as me.
People sign in with their email.
The first person to sign in is an admin.
Only add a person when I am an admin.
Only remove a person when I am an admin.
Only invite a person when I am an admin.
`
const APP = `${WHO}A task has a title and a private flag.
A task belongs to a person as owner.
Whenever a person is removed, remove tasks with owner equals that person.
Only add a task when its owner is me.
Only remove a task when I am signed in.
Only show a task when its private is false or its owner is me.
Show people as a list with name.
Show tasks as a list with title and owner.
Show a form to add a person with name and email.
Show a form to add a task with title, private and owner.
Each person has an "Invite" button to invite that person.
Each person has a "Forget" button to remove that person.
Each task has a "Done" button to remove that task.
`
// Without "Only people who are signed in may use this." the first two would be there for everyone, and the last is said to be.
const SHUT = `${WHO}Only people who are signed in may use this.
A task has a title.
A task belongs to a person as owner.
Whenever a person is removed, remove tasks with owner equals that person.
Get the number of tasks as work.
Everyone may know the work.
Show the work.
Show people as a list with name.
Show a form to sign in.
Show tasks as a list with title.
Show a form to add a task with title and owner.
Show a form to add a person with name and email.
Each person has an "Invite" button to invite that person.
Each task has a "Done" button to remove that task.
`
// What is done here by nobody: what follows from something else, and what the clock does.
const LATE = `${WHO}Only people who are signed in may use this.
A task has a title and a due date.
A task belongs to a person as owner.
Today is the day in "Europe/Amsterdam".
Get tasks whose due is before today as late tasks.
Whenever a task is added to late tasks, remove that task.
Whenever a person is removed, remove tasks with owner equals that person.
Show people as a list with name.
Show tasks as a list with title and due.
Show a form to add a task with title, due and owner.
Show a form to add a person with name and email.
Each person has a "Forget" button to remove that person.
Each task has a "Done" button to remove that task.
`
const SMALL = {
  'shelf/small/target.json': JSON.stringify({ name: 'small', version: '0.1.0', form: 4, can: ['rules', 'pages', 'finding', 'hiding', 'signing'], on: { typescript: { version: '0.1', at: 'logic' } }, patterns: 'patterns', files: [{ write: 'page.txt', by: 'page' }] }),
  'shelf/small/patterns/page.txt': '«each p in page.pieces»«p.label»\n«end»',
}
const put = (at: string, files: Record<string, string>) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) } }
function place(text: string, page = 'Small', password = false) {
  const at = dir()
  copied(resolve('targets/typescript'), join(at, 'shelf/typescript'))
  copied(resolve('targets/svelte'), join(at, 'shelf/svelte'))
  if (password) copied(resolve('targets/password'), join(at, 'shelf/password'))
  put(at, { 'app.given': text, 'app.build.given': `Build the page with ${page}.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n${password ? 'People sign in with a password.\n' : ''}`, ...SMALL })
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: join(at, 'shelf') })
  return { at, says, add: () => { for (const t of ['typescript', page.toLowerCase(), ...(password ? ['password'] : [])]) expect(says('add', t).err).toBe('') } }
}
const free = () => new Promise<number>((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)) }) })
const until = async (what: string, done: () => unknown, within = 20_000) => { for (const stop = Date.now() + within; Date.now() < stop; await Bun.sleep(20)) if (await done()) return; throw new Error(`never: ${what}`) }
/** What a program says for a file with this in it. */
const reads = (text: string, ...words: string[]) => { const at = dir(); put(at, { 'app.given': text }); return given([...(words.length ? words : ['now']), 'app.given'], at) }

describe('the sentences', () => {
  test('are said back as they were said', () => {
    const { out, err } = reads(`${WHO}Signing in lasts 14 days.\nShow people as a list with name.\nEach person has an "Invite" button to invite that person.\n`)
    expect(err).toBe('')
    for (const x of ['People sign in with their email.', 'The first person to sign in is admin.', 'Only invite a person when I am admin.', 'Signing in lasts 14 days.', 'to invite that person.']) expect(out).toContain(x)
    expect(out).not.toMatch(/invited/)
  })
  test('each kind that "given forms" lists is read, and "given fmt" leaves it alone', () => {
    const at = dir(), text = `A user has a name, an email and an admin flag.\n${SIGNING_FORMS.join('\n')}\n`
    put(at, { 'app.given': text })
    expect(given(['now', 'app.given'], at)).toMatchObject({ code: 0, err: '' })
    expect(given(['fmt', 'app.given'], at)).toMatchObject({ code: 0, err: '' })
    expect(readFileSync(join(at, 'app.given'), 'utf8')).toBe(text)
  })
  test.each([
    ['Users log in with their email address.', 'People sign in with their email.'],
    ['People can sign in with their email.', 'People sign in with their email.'],
    ['Everyone signs in by email.', 'People sign in with their email.'],
  ])('%s', (said, is) => {
    const { out, err } = reads(`A person has a name, an email and an admin flag.\nGiven the signed-in person as me.\n${said}\n`)
    expect(err).toBe('')
    expect(out).toContain(is)
  })
  test.each([
    ['The first person to sign up is an admin.', 'The first person to sign in is admin.'],
    ['The first person becomes an admin.', 'The first person to sign in is admin.'],
    ['People stay signed in for 2 weeks.', 'Signing in lasts 14 days.'],
    ['Sessions last 7 days.', 'Signing in lasts 7 days.'],
    ...['Only people who are signed in may use this.', 'Only signed-in people can use this app.', 'Only users who are logged in can use the app.', 'Everyone has to sign in first.', 'You must be signed in to use this.', 'People need to log in before they can use the app.', 'Nobody can use this without signing in.', 'No one may see the app unless they are signed in.']
      .map((said): [string, string] => [said, 'Only people who are signed in may use this.']),
    ['Only admins can invite people.', 'Only invite a person when I am admin.'],
    ...['Everyone can sign up.', 'Let anyone create an account.', 'New users can register.', 'People can sign up by themselves.', 'Users can sign themselves up.'].map((said): [string, string] => [said, 'Anyone may sign up.']),
    ...['Show a login form.', 'Add a sign-in form.', 'There should be a way to log in.'].map((said): [string, string] => [said, 'Show a form to sign in.']),
  ])('%s', (said, is) => {
    const { out, err } = reads(`A person has a name, an email and an admin flag.\nGiven the signed-in person as me.\nPeople sign in with their email.\n${said}\n`)
    expect(err).toBe('')
    expect(out).toContain(is)
  })
  test.each([
    ['A person has an email.\nA team has a name.\nGiven the signed-in person as me.\nTeams sign in with their name.', /whoever is signed in is a person/],
    ['A person has an email.\nA team has a name.\nGiven the signed-in person as me.\nOnly teams who are signed in may use this.', /whoever is signed in is a person/],
    ['A person has an email.\nOnly people who are signed in may use that.', /I expected "this"/],
    ['A person has an email and an age number.\nPeople sign in with their age.', /age is not a text/],
    ['A person has an email.\nPeople sign in with their name.', /has no "name"/],
    ['A person has an email.\nAnyone may sign up.', /nothing says what anyone signs in with/],
    ['A person has an email.\nShow a form to sign in.', /nothing says what anyone signs in with/],
    ['A person has an email.\nPeople sign in with their email.\nShow a form to sign in.\nShow a form to sign in.', /has a form to sign in already \(statement 3\)/],
    ['A person has an email.\nEach person has an "In" button to invite that person.', /nothing says how anyone signs in/],
    ['A person has an email.\nPeople sign in with their email.\nEvery hour, invite all people.', /only a button can invite/],
    ['A person has an email.\nPeople sign in with their email.\nSigning in lasts 5 minutes.', /whole days/],
  ])('%s', (text, why) => { const { code, err, out } = reads(`${text}\n`); expect(code).not.toBe(0); expect(err + out).toMatch(why) })

  test('"given check" says who can become anyone, and what works for someone who is not signed in', () => {
    const { out } = reads(APP.replace('Only remove a task when I am signed in.\n', ''), 'check')
    expect(out).toContain('they can become any person that they may invite')
    expect(out).toMatch(/Nothing stops someone who isn't signed in from pressing "Done"\. If something should:\n\s+Only remove a task when I am signed in\./)
    expect(out).not.toMatch(/isn't signed in from (adding|pressing "(Invite|Forget)")/)
    expect(out).not.toContain('gave up')
  }, 60_000)
  test('nothing is built when nobody could ever come in, or anyone could invite', () => {
    for (const [without, why] of [['The first person to sign in is an admin.\n', /nobody could ever come in/], ['Only invite a person when I am an admin.\n', /whoever may invite a person can become anyone, and nothing says who may/]] as const) {
      const x = place(APP.replace(without, ''))
      x.add()
      expect(x.says('build', 'app.given').err).toMatch(why)
      expect(existsSync(join(x.at, 'out'))).toBe(false)
    }
  }, 60_000)
  test('nothing is built without a server, or by what cannot sign anyone in', () => {
    const x = place(APP)
    x.add()
    for (const to of ['typescript', 'mysql', 'postgres', 'sqlite', 'blood']) expect(x.says('build', 'app.given', '--to', to).err).toMatch(new RegExp(`^Statement 3 has people sign in, .* and ${to} alone isn't one\\. So nothing was written`))
    const y = place(APP)
    const at = join(y.at, 'shelf/small/target.json')
    writeFileSync(at, readFileSync(at, 'utf8').replace(',"signing"', ''))
    y.add()
    expect(y.says('build', 'app.given').err).toMatch(/small can't sign people in/)
  }, 60_000)
})

type Client = { cookie: string; get(path: string): Promise<Response>; post(path: string, what?: object): Promise<any>; ask(what: object): Promise<any>; view(): Promise<any>; enter(link: string, with_?: object): Promise<any> }
/** Somebody with a browser of their own, which keeps what it is given. */
function client(url: string, cookie = ''): Client {
  const c: Client = {
    cookie,
    get: (path) => fetch(url + path, { headers: { cookie: c.cookie } }),
    async post(path, what = {}) {
      const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: c.cookie }, body: JSON.stringify(what) })
      const jar = new Map(c.cookie.split('; ').filter((x) => x).map((x) => [x.split('=')[0]!, x]))
      for (const set of r.headers.getSetCookie()) { const said = set.split(';')[0]!, name = said.split('=')[0]!; if (/Max-Age=0/.test(set)) jar.delete(name); else jar.set(name, said) }
      c.cookie = [...jar.values()].join('; ')
      return r.json()
    },
    ask: (what) => c.post('/given/ask', { ask: what, once: crypto.randomUUID() }),
    view: async () => (await (await c.get('/given/view')).json() as any).view,
    enter: (link, with_) => c.post('/given/enter', { link, ...(with_ && { with: with_ }) }),
  }
  return c
}

/** What starts it, each time with a file and a port of its own. */
function starter(x: ReturnType<typeof place>) {
  const running: Bun.Subprocess[] = []
  /** Starts it from what was built, as whoever puts it online would. */
  async function start(name: string, ...more: string[]) {
    const port = await free(), data = join(x.at, `${name}.data`)
    mkdirSync(data, { recursive: true })
    put(x.at, { [`${name}.mjs`]: `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
const { signs } = await import('./out/app/typescript/sign.ts')
const { signs: s } = await serve({ port: ${port}, file: ${JSON.stringify(join(data, 'app.sqlite'))}, signs: signs(${JSON.stringify(name)}) })
console.log('first:' + s.first() + ':')
` })
    const late = join(x.at, `${name}.clock`), clock = existsSync(late) ? ['--import', resolve('tests/clock.mjs')] : []
    const p = Bun.spawn(['node', ...clock, `${name}.mjs`, ...more], { cwd: x.at, env: { ...process.env, GIVEN_CLOCK: late }, stdout: 'pipe', stderr: Bun.file(join(x.at, `${name}.wrong`)) })
    running.push(p)
    let said = ''
    void (async () => { for await (const part of p.stdout) said += new TextDecoder().decode(part) })()
    const url = `http://127.0.0.1:${port}`
    await until('a server', () => /first:.*:/.test(said))
    return { url, wrong: () => readFileSync(join(x.at, `${name}.wrong`), 'utf8'), first: /first:(.*):/.exec(said)![1]!, stop: async () => { p.kill(9); await p.exited }, file: join(data, 'app.sqlite') }
  }
  return { start, running }
}

describe('the server', () => {
  const x = place(APP)
  const { start, running } = starter(x)
  let built: ReturnType<typeof x.says>
  let one: Awaited<ReturnType<typeof start>>
  let ada: Client
  beforeAll(async () => {
    x.add()
    built = x.says('build', 'app.given')
    if (built.code) throw new Error(built.out + built.err)
    one = await start('one')
    ada = client(one.url)
  }, 300_000)
  afterAll(async () => { for (const p of running) { p.kill(9); await p.exited } })
  const invited = async (by: Client, id: number): Promise<string> => { const r = await by.ask({ do: 'press', button: 'invite person', id }); if (!r.links) throw new Error(JSON.stringify(r)); return r.links[0].link }

  test('is tried with cookies when it is built', () => {
    expect(built.out).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
    expect(built.out).toContain('one that ended or was made up was worth nothing')
  })
  test('is TypeScript without a mistake', () => {
    put(x.at, { 'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'esnext', module: 'preserve', strict: true, noUncheckedIndexedAccess: true, noUnusedLocals: true, lib: ['esnext', 'dom', 'dom.iterable'], types: ['node'], typeRoots: [resolve('node_modules/@types')], skipLibCheck: true, noEmit: true, allowImportingTsExtensions: true }, include: ['out/**/*.ts'] }) })
    const p = Bun.spawnSync([process.execPath, 'x', '--package', 'typescript@6.0.3', 'tsc', '-p', x.at])
    expect(p.stdout.toString()).toBe('')
  }, 120_000)

  test('the first link makes the first person, once, and nothing else can while there is nobody', async () => {
    const stranger = client(one.url)
    expect((await stranger.ask({ do: 'add', set: 'people', with: { name: 'Eve', email: 'eve@x.org' } })).over).toMatch(/Nobody is here yet/)
    expect((await stranger.enter('nonsense')).cannot).toMatch(/of no use/)
    expect(await stranger.post('/given/enter', { link: one.first, look: true })).toEqual({ first: [{ name: 'name', type: 'text' }, { name: 'email', type: 'text' }] })
    expect((await ada.enter(one.first, { name: 'Ada' })).refused).toMatch(/Say the email/)
    expect((await ada.enter(one.first, { name: 'Ada', email: 'a@x.org', admin: false })).cannot).toMatch(/"admin" can't be said/)
    const [a, b] = await Promise.all([ada.enter(one.first, { name: 'Ada', email: ' Ada@x.org ' }), stranger.enter(one.first, { name: 'Eve', email: 'eve@x.org' })])
    expect([a.done, b.cannot]).toEqual([true, expect.stringMatching(/of no use/)])
    const view = await ada.view()
    expect(view.signing).toEqual({ in: true, name: 'Ada', anyone: true, open: false, notices: [], came: [] })
    expect(view.world.people.length).toBe(1)
    expect((await stranger.view()).signing.in).toBe(false)
    expect(new Database(one.file, { readonly: true }).query('SELECT email, admin FROM people').all()).toEqual([{ email: 'Ada@x.org', admin: 1 }])
  })
  test('the cookie is one that no script can read, that no other site brings, and that is only kept as a hash', async () => {
    await ada.ask({ do: 'add', set: 'people', with: { name: 'Bob', email: 'bob@x.org' } })
    const link = await invited(ada, 2)
    const r = await fetch(`${one.url}/given/enter`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link }) })
    const set = r.headers.get('set-cookie')!
    expect(set).toMatch(/^given-one-[0-9a-f]{6}=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=2592000$/)
    const kept = readFileSync(one.file, 'latin1') + readFileSync(`${one.file}-wal`, 'latin1')
    for (const secret of [link, /=([^;]+)/.exec(set)![1]!, ada.cookie.split('=')[1]!, one.first]) expect(kept).not.toContain(secret)
  })
  test('nobody else can invite, a link works once, a new one ends the last, and the one it is about is told', async () => {
    const bob = client(one.url), stranger = client(one.url)
    expect((await stranger.ask({ do: 'press', button: 'invite person', id: 1 })).refused).toBeTruthy()
    const old = await invited(ada, 2), link = await invited(ada, 2)
    expect((await bob.enter(old)).cannot).toMatch(/of no use/)
    expect((await bob.enter(link)).done).toBe(true)
    expect((await stranger.enter(link)).cannot).toMatch(/of no use/)
    const no = await bob.ask({ do: 'press', button: 'invite person', id: 1 })
    expect([no.links, no.done, typeof no.refused]).toEqual([undefined, undefined, 'string'])
    const { signing } = await bob.view()
    expect(signing.notices.map((n: any) => [n.by, n.used])).toEqual([['Ada', true], ['Ada', false], ['Ada', true]])
    expect((await ada.view()).signing.notices).toEqual([])
    // She made them, so she hears which were used. What one of them has read stays for the other, though it is about the same link.
    const came = async () => (await ada.view()).signing.came
    const both = await came()
    expect(both.map((c: any) => c.name)).toEqual(['Bob', 'Bob'])
    await stranger.post('/given/known', { id: both[0].id })
    expect((await came()).length).toBe(2)
    await ada.post('/given/known', { id: both[0].id })
    expect((await came()).map((c: any) => c.id)).toEqual([both[1].id])
    expect((await bob.view()).signing.notices.length).toBe(3)
    for (const n of signing.notices) await bob.post('/given/known', { id: n.id })
    expect((await bob.view()).signing.notices).toEqual([])
    expect((await came()).map((c: any) => c.id)).toEqual([both[1].id])
    await ada.post('/given/known', { id: both[1].id })
    expect(await came()).toEqual([])
  })
  test('two who are signed in each get what is theirs, and one is never taken for the other', async () => {
    const bob = client(one.url)
    await bob.enter(await invited(ada, 2))
    expect((await ada.ask({ do: 'add', set: 'tasks', with: { title: 'hers', private: true, owner: 1 } })).done).toBe(true)
    expect((await bob.ask({ do: 'add', set: 'tasks', with: { title: 'his', private: true, owner: 2 } })).done).toBe(true)
    expect((await bob.ask({ do: 'add', set: 'tasks', with: { title: 'forged', private: false, owner: 1 } })).refused).toBeTruthy()
    const seen = async (c: Client) => (await c.view()).world.tasks.map((t: any) => t.title)
    for (let i = 0; i < 3; i++) expect(await Promise.all([seen(ada), seen(bob), seen(client(one.url))])).toEqual([['hers'], ['his'], []])
    const as = await fetch(`${one.url}/given/view?as=1`, { headers: { cookie: bob.cookie } })
    expect(await as.text()).not.toContain('hers')
  })
  test('nobody gets what another one has to sign in with, however it is written', async () => {
    for (const email of ['BOB@x.org', ' bob@x.org ', 'Bob@X.ORG']) expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Bob 2', email } })).refused).toMatch(/email/)
    expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Zoë', email: 'zo\u00eb@x.org' } })).done).toBe(true)
    expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Zoë 2', email: 'zoe\u0308@x.org' } })).refused).toBeTruthy()
    expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Zoe', email: 'zoe@x.org' } })).done).toBe(true)
    await ada.ask({ do: 'add', set: 'people', with: { name: 'No email' } })
    const id = (await ada.view()).world.people.find((p: any) => p.name === 'No email').id
    expect((await ada.ask({ do: 'press', button: 'invite person', id })).refused).toBeTruthy()
  })
  test('signing out, everywhere, and being removed end what is followed at once', async () => {
    const here = client(one.url), there = client(one.url)
    await here.enter(await invited(ada, 2)); await there.enter(await invited(ada, 2))
    const follow = async (c: Client) => { const r = await c.get('/given/changes'); let over = false; void (async () => { try { for await (const _ of r.body as any) { /* news */ } } catch { /* it ended */ } over = true })(); return () => over }
    const [a, b] = [await follow(here), await follow(there)]
    const was = here.cookie
    await here.post('/given/leave')
    await until('its end', a)
    expect([(await client(one.url, was).view()).signing.in, (await there.view()).signing.in, b()]).toEqual([false, true, false])
    const again = client(one.url)
    await again.enter(await invited(ada, 2))
    const waiting = await invited(ada, 2)
    await again.post('/given/leave', { everywhere: true })
    await until('its end', b)
    expect((await there.view()).signing.in).toBe(false)
    expect((await client(one.url).enter(waiting)).cannot).toMatch(/of no use/)
    await there.enter(await invited(ada, 2))
    const c = await follow(there)
    expect((await ada.ask({ do: 'press', button: 'forget person', id: 2 })).done).toBe(true)
    await until('its end', c)
    expect((await there.view()).signing.in).toBe(false)
  })
  test('another site, a form, and one that is too long get nowhere', async () => {
    const ask = (headers: Record<string, string>, body = '{}') => fetch(`${one.url}/given/leave`, { method: 'POST', headers: { cookie: ada.cookie, 'content-type': 'application/json', ...headers }, body })
    expect((await ask({ origin: 'http://evil.example' })).status).toBe(403)
    expect((await ask({ 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await ask({ 'content-type': 'text/plain' })).status).toBe(415)
    for (const path of ['ask', 'enter', 'leave', 'known']) {
      const send = async (body: string) => { const r = await fetch(`${one.url}/given/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); return [path, r.status, await r.json()] }
      expect(await send('{"ask":')).toEqual([path, 400, { cannot: 'That is not JSON.' }])
      expect(await send('')).toEqual([path, 400, { cannot: 'That is not JSON.' }])
      expect(await send(`"${'x'.repeat(5 << 20)}"`)).toEqual([path, 413, { cannot: 'That is too much at once.' }])
      expect((await fetch(`${one.url}/given/view`)).status).toBe(200)
    }
    expect(one.wrong()).toBe('') // nothing of that is for whoever runs this
    const opens = { cookie: ada.cookie, 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }
    expect((await fetch(`${one.url}/given/enter`, { headers: opens })).status).toBe(200) // a link may lead here
    // Sent as it stands here, as "fetch" would tidy it up first.
    const raw = (path: string, method = 'GET', more = {}) => new Promise<number>((done, fail) => httpRequest({ host: '127.0.0.1', port: new URL(one.url).port, path, method, headers: { ...opens, ...more } }, (a) => { a.resume(); done(a.statusCode!) }).on('error', fail).end())
    expect(await raw('/given/enter')).toBe(200)
    for (const path of ['/given/view', '/given/changes', '/given/enter.js', '/given/ask', '/given/leave', '/given/', '/given', '/given/enter/', '/given/enter/x', '/given/enter?x', '/given/enter?', '//given/enter', '/given//enter', '/given/%65nter', '/%67iven/enter', '/given%2fenter', '/given/%2e/enter',
      '/given/%2e%2e/given/enter', '/x/../given/enter', '/given/./enter', '/Given/enter', '/given/Enter', '/GIVEN/ENTER', '/given/enter%00', '/given/enter.', 'http://x/given/enter']) expect([path, await raw(path)]).toEqual([path, 403])
    for (const method of ['POST', 'HEAD', 'PUT']) expect([method, await raw('/given/enter', method)]).toEqual([method, 403])
    for (const more of [{ 'sec-fetch-dest': 'iframe' }, { 'sec-fetch-mode': 'cors' }, { host: 'example.com' }, { origin: 'http://evil.example' }]) expect([more, await raw('/given/enter', 'GET', more)]).toEqual([more, 403])
    const enters = await fetch(`${one.url}/given/enter`)
    expect(enters.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    expect(enters.headers.get('x-frame-options')).toBe('DENY')
    expect((await client(one.url, `${ada.cookie.split('=')[0]}=${'x'.repeat(5000)}`).view()).signing.in).toBe(false)
    expect((await ada.view()).signing.in).toBe(true)
  })
  test('two apps on one computer: neither knows the cookies of the other, and signing out of one does nothing to the other', async () => {
    const two = await start('two')
    const both = client(two.url)
    await both.enter(two.first, { name: 'Tom', email: 'tom@x.org' })
    const jar = `${ada.cookie}; ${both.cookie}`
    expect([(await client(one.url, jar).view()).signing.name, (await client(two.url, jar).view()).signing.name]).toEqual(['Ada', 'Tom'])
    expect((await client(two.url, ada.cookie).view()).signing.in).toBe(false)
    const [name] = both.cookie.split('=')
    expect((await client(two.url, `${name}=${ada.cookie.split('=')[1]}`).view()).signing.in).toBe(false)
    await client(two.url, jar).post('/given/leave')
    expect([(await client(one.url, jar).view()).signing.in, (await client(two.url, jar).view()).signing.in]).toEqual([true, false])
    await two.stop()
  }, 40_000)
  test('sessions last when it is started again, and a first link does not', async () => {
    const three = await start('three')
    await three.stop()
    const again = await start('three')
    expect(again.first).not.toBe(three.first)
    expect((await client(again.url).enter(three.first, { name: 'x', email: 'x' })).cannot).toMatch(/of no use/)
    const c = client(again.url)
    await c.enter(again.first, { name: 'Tim', email: 'tim@x.org' })
    await again.stop()
    const third = await start('three')
    expect(third.first).toBe('')
    expect((await client(third.url, c.cookie).view()).signing.name).toBe('Tim')
    const db = new Database(third.file)
    db.run('PRAGMA busy_timeout = 5000'); db.run('UPDATE given_sessions SET until = 1'); db.close()
    expect((await client(third.url, c.cookie).view()).signing.in).toBe(false)
    await third.stop()
  }, 60_000)
  test('what was built cannot be anyone, with every word that "given run" uses', async () => {
    const files = [...new Bun.Glob('**/*').scanSync(join(x.at, 'out'))]
    expect(files.filter((f) => /anyone/.test(f))).toEqual([])
    for (const f of files) expect([f, readFileSync(join(x.at, 'out', f), 'utf8').match(/anyone\.|pretend|\bas=|get\('as'\)/g)]).toEqual([f, null])
    const four = await start('four', 'making', '--anyone', '--pretend', 'as=1')
    const c = client(four.url)
    await c.enter(four.first, { name: 'Uma', email: 'uma@x.org' })
    for (const path of ['/given/view?as=1', '/given/view?me=1']) expect(((await (await fetch(four.url + path, { headers: { cookie: 'as=1' } })).json()) as any).view.signing.in).toBe(false)
    await four.stop()
  }, 40_000)
  test('"given run" lets you in as each of them, by a link like any other', async () => {
    const p = Bun.spawnSync(['node', resolve('targets/typescript/anyone.mjs'), one.file, `${one.url}/`, 'people', 'name', 'email'])
    expect(p.stderr.toString()).toBe('')
    const link = /Ada: .*#(\S+)/.exec(p.stdout.toString())![1]!
    const c = client(one.url)
    expect((await c.enter(link)).done).toBe(true)
    expect((await c.view()).signing.name).toBe('Ada')
  })
})

// A file that somebody kept tasks in before they belonged to anybody, and that another program writes to as well. No sentence ever makes one of these.
describe('what belongs to nobody', () => {
  const x = place(SHUT), { start, running } = starter(x)
  const before = (path: string) => {
    const db = new Database(path, { create: true })
    db.run("CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL DEFAULT '')")
    db.run("INSERT INTO tasks (title) VALUES ('from before'), ('of somebody who is gone')")
    return db
  }
  beforeAll(() => { x.add(); const r = x.says('build', 'app.given'); if (r.code) throw new Error(r.out + r.err) }, 300_000)
  afterAll(async () => { for (const p of running) { p.kill(9); await p.exited } })
  test('is there for those who are signed in, and nobody else can remove it by asking the server', async () => {
    mkdirSync(join(x.at, 'old.data'), { recursive: true })
    const db = before(join(x.at, 'old.data/app.sqlite')), old = await start('old')
    db.run('PRAGMA busy_timeout = 5000'); db.run('PRAGMA foreign_keys = OFF')
    db.run('UPDATE tasks SET owner = 77 WHERE id = 2')
    expect(db.query('SELECT owner FROM tasks').all()).toEqual([{ owner: 0 }, { owner: 77 }])
    const nobody = client(old.url), ada = client(old.url)
    const left = () => db.query('SELECT id FROM tasks').all().length
    const tries = async () => { for (const id of [1, 2]) for (const dry of [true, false]) { const { done, cannot } = await nobody.post('/given/ask', { ask: { do: 'press', button: 'done task', id }, dry }); expect([done, cannot]).toEqual([undefined, undefined]) } }
    await tries() // while there is nobody at all
    expect((await ada.enter(old.first, { name: 'Ada', email: 'ada@x.org' })).done).toBe(true)
    await tries()
    expect(left()).toBe(2)
    expect((await ada.view()).world.tasks.length).toBe(2)
    for (const id of [1, 2]) { const { view, ...said } = await ada.ask({ do: 'press', button: 'done task', id }); expect(said).toMatchObject({ done: true }) }
    expect(left()).toBe(0)
  }, 60_000)
  test('and nobody else can remove it in a database that keeps to the sentences itself', () => {
    const db = before(join(x.at, 'rules.sqlite'))
    expect(x.says('data', 'app.given', '--db', join(x.at, 'rules.sqlite'), '--rules', '--apply').err).toBe('')
    db.run('PRAGMA recursive_triggers = ON'); db.run('PRAGMA foreign_keys = ON')
    db.run("INSERT INTO people (name, email, admin) VALUES ('Ada', 'ada@x.org', 1)") // the first one of all, who has nobody to ask
    expect(() => db.run("INSERT INTO people (name, email, admin) VALUES ('Eve', 'eve@x.org', 1)")).toThrow(/signed in|be an admin/)
    expect(() => db.run('DELETE FROM people')).toThrow(/signed in|be an admin/)
    const as = (who: number | null, sql: string) => { try { db.run(`BEGIN; UPDATE given_me SET who = ${who}; ${sql}; UPDATE given_me SET who = NULL; COMMIT`); return '' } catch (e) { if (db.inTransaction) db.run('ROLLBACK'); return (e as Error).message } }
    for (const id of [1, 2]) expect(as(null, `DELETE FROM tasks WHERE id = ${id}`)).toMatch(/signed in/)
    expect(as(1, 'DELETE FROM tasks WHERE id = 1')).toBe('')
    expect(db.query('SELECT id FROM tasks').all()).toEqual([{ id: 2 }])
  })
})

describe('what nobody asks for, where only people who are signed in may ask', () => {
  const x = place(LATE), { start, running } = starter(x)
  let built = ''
  beforeAll(() => { x.add(); const r = x.says('build', 'app.given'); built = r.out + r.err; if (r.code) throw new Error(built) }, 900_000)
  afterAll(async () => { for (const p of running) { p.kill(9); await p.exited } })
  test('midnight, and what goes with whoever goes, are refused by nothing', () => {
    expect(built).toMatch(/holds {2}The sentences finish/)
    expect(built).toMatch(/holds {2}Nobody finds out what they may not see/)
    expect(built).not.toMatch(/BREAKS|careful Statement 8/)
    expect(built).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
  })
  test('nor is what happens every day', () => {
    const y = place(LATE.replace('Get tasks whose due is before today as late tasks.\nWhenever a task is added to late tasks, remove that task.\n', 'Every day, remove tasks with title equals "for today".\n'))
    y.add()
    const { code, out, err } = y.says('build', 'app.given')
    expect([code, err]).toEqual([0, ''])
    expect(out).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
  }, 900_000)
  test('a server does so with nobody signed in, and whose time is up is told of it', async () => {
    const clock = (at: string) => writeFileSync(join(x.at, 'late.clock'), at)
    clock('2027-03-01T12:00:00Z')
    const it = await start('late'), ada = client(it.url), nobody = client(it.url), db = new Database(it.file, { readonly: true })
    const left = () => db.query<{ title: string }, []>('SELECT title FROM tasks ORDER BY id').all().map((r) => r.title)
    await ada.enter(it.first, { name: 'Ada', email: 'ada@x.org' })
    for (const [title, due] of [['soon', '2027-03-02'], ['later', '2027-05-02']]) expect((await ada.ask({ do: 'add', set: 'tasks', with: { title, due, owner: 1 } })).done).toBe(true)
    const heard: string[] = [], open = await ada.get('/given/changes')
    void (async () => { for await (const part of open.body!) heard.push(new TextDecoder().decode(part as Uint8Array)) })()
    await until('what there is', () => heard.join('').includes('later'))
    clock('2027-03-03T12:00:00Z')
    await until('a midnight', () => left().join() === 'later')
    expect((await nobody.ask({ do: 'press', button: 'done task', id: 2 })).refused).toBe('You have to be signed in for that.')
    expect(heard.join('')).not.toContain('event: over')
    clock('2027-04-15T12:00:00Z') // signing in lasts 30 days
    await until('that she is signed out', () => heard.join('').includes('event: over'), 40_000)
    expect(await ada.view()).toMatchObject({ me: 0, world: {} })
    expect((await ada.ask({ do: 'press', button: 'done task', id: 2 })).refused).toBe('You have to be signed in for that.')
    expect(left()).toEqual(['later'])
    db.close()
  }, 120_000)
  test('whoever removes themselves takes along what goes with them', async () => {
    const it = await start('gone'), ada = client(it.url), db = new Database(it.file, { readonly: true })
    await ada.enter(it.first, { name: 'Ada', email: 'ada@x.org' })
    expect((await ada.ask({ do: 'add', set: 'tasks', with: { title: 'hers', due: '', owner: 1 } })).done).toBe(true)
    expect((await ada.ask({ do: 'press', button: 'forget person', id: 1 })).done).toBe(true)
    expect(db.query('SELECT * FROM tasks').all()).toEqual([])
    expect(await ada.view()).toMatchObject({ me: 0, signing: { anyone: false } })
    db.close()
  }, 60_000)
  test('so does a database that keeps to the sentences itself', () => {
    const file = join(x.at, 'rules.sqlite'), db = new Database(file, { create: true })
    const { code, err } = x.says('data', 'app.given', '--db', file, '--rules', '--apply')
    expect([code, err]).toEqual([0, ''])
    db.run('PRAGMA recursive_triggers = ON'); db.run('PRAGMA foreign_keys = ON')
    const as = (who: number | null, sql: string) => { try { db.run(`BEGIN; UPDATE given_me SET who = ${who}; ${sql}; UPDATE given_me SET who = NULL; COMMIT`); return '' } catch (e) { if (db.inTransaction) db.run('ROLLBACK'); return (e as Error).message } }
    const left = () => db.query<{ title: string }, []>('SELECT title FROM tasks ORDER BY id').all().map((r) => r.title)
    db.run("UPDATE today SET day = '2027-03-01'")
    db.run("INSERT INTO people (name, email, admin) VALUES ('Ada', 'ada@x.org', 1)")
    for (const [title, due] of [['soon', '2027-03-01'], ['later', '2027-05-02']]) expect(as(1, `INSERT INTO tasks (title, due, owner) VALUES ('${title}', '${due}', 1)`)).toBe('')
    for (const sql of ["INSERT INTO tasks (title, due, owner) VALUES ('x', '', 1)", "UPDATE tasks SET title = 'x'", 'DELETE FROM tasks', 'DELETE FROM people']) expect(as(null, sql)).toMatch(/signed in/)
    db.run("UPDATE today SET day = '2027-03-02'")
    expect(left()).toEqual(['later'])
    expect(as(1, 'DELETE FROM people WHERE id = 1')).toBe('')
    expect(left()).toEqual([])
    expect(db.query('SELECT * FROM given_follows').all()).toEqual([])
  })
})

/** Builds it with Svelte, and starts it with the page as it is handed out. */
function shown(x: ReturnType<typeof place>) {
  const clock = join(x.at, 'clock')
  const it = { later: (days: number) => writeFileSync(clock, new Date(Date.now() + days * 86_400_000).toISOString()), url: '', first: '', built: '', open: undefined as Awaited<ReturnType<typeof browser>> }
  let p: Bun.Subprocess | undefined, said = ''
  beforeAll(async () => {
    x.add()
    const r = x.says('build', 'app.given')
    if (r.code) throw new Error(r.out + r.err)
    it.built = r.out
    it.open = await browser()
    const [, before, script, after] = /^([^]*<script type="module")>([^]*)(<\/script>[^]*)$/.exec(await pageOf(join(x.at, 'out/app/svelte')))!
    const port = await free()
    put(x.at, { 'dist/index.html': `${before} src="/app.js">${after}`, 'dist/app.js': script!.replaceAll('<\\/script', '</script'), 'start.mjs': `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { return next(path + '.ts', from) } } })
const { serve } = await import('./out/app/typescript/serve.ts')
const { signs } = await import('./out/app/typescript/sign.ts')
const { signs: s } = await serve({ port: ${port}, file: 'kept.sqlite', page: 'dist', signs: signs('app') })
console.log('first:' + s.first() + ':')
` })
    it.url = `http://127.0.0.1:${port}`
    it.later(0)
    p = Bun.spawn(['node', '--import', resolve('tests/clock.mjs'), 'start.mjs'], { cwd: x.at, env: { ...process.env, GIVEN_CLOCK: clock }, stdout: 'pipe', stderr: 'inherit' })
    void (async () => { for await (const part of p!.stdout as ReadableStream<Uint8Array>) said += new TextDecoder().decode(part) })()
    await until('a server', () => /first:.*:/.test(said))
    it.first = /first:(.*):/.exec(said)![1]!
  }, 900_000) // building it takes as long as the computer needs. This only ends what would never end
  afterAll(async () => { p?.kill(9); await it.open?.close() }, 60_000)
  return it
}

describe('only people who are signed in', () => {
  const it = shown(place(SHUT, 'Svelte'))
  test('it is checked, and there is nothing left to be careful about for someone who is not signed in', () => {
    expect(it.built).toMatch(/holds {2}Nobody finds out what they may not see/)
    expect(it.built).not.toMatch(/isn't signed in from/)
  })
  let ada: Client
  test('nobody else is told anything, and nothing can be asked for', async () => {
    const nobody = client(it.url)
    ada = client(it.url)
    const none = { me: 0, world: {}, sets: {}, numbers: {} }
    expect(await nobody.view()).toEqual({ ...none, signing: { in: false, name: '', anyone: false, open: false, notices: [], came: [] } })
    expect((await ada.enter(it.first, { name: 'Ada', email: 'ada@x.org' })).done).toBe(true)
    expect((await ada.ask({ do: 'add', set: 'tasks', with: { title: 'Secret plan', owner: 1 } })).done).toBe(true)
    expect((await ada.view()).numbers).toEqual({ work: 1 })
    expect({ ...(await nobody.view()), signing: 0 }).toEqual({ ...none, signing: 0 }) // not even how many there are, which everyone may know
    for (const what of [{ do: 'add', set: 'tasks', with: { title: 'x', owner: 1 } }, { do: 'add', set: 'people', with: { name: 'Eve', email: 'eve@x.org' } }, { do: 'press', button: 'done task', id: 1 }, { do: 'press', button: 'done task', id: 99 }]) {
      const said = await nobody.ask(what)
      expect([what, said.done, JSON.stringify(said).includes('Secret')]).toEqual([what, undefined, false])
      expect(said.cannot).toBeUndefined() // it is something that the page asks for, so it is refused for who asks it
    }
    const same = async (id: number) => { const { run, turn, view, ...rest } = await nobody.ask({ do: 'press', button: 'done task', id }); return rest }
    expect(await same(1)).toEqual(await same(99))
    expect((await nobody.ask({ do: 'add', set: 'tasks', with: { title: 'x', owner: 1 } })).refused).toBe('You have to be signed in for that.')
    expect((await ada.view()).numbers).toEqual({ work: 1 })
  })
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('the page has only the way in, until they come in and after they go', async () => {
    const { open, url } = it
    if (!open) return
    const wrong: string[] = []
    const page = async (at: string) => { const tab = await open.newPage({}); tab.on('pageerror', (e) => wrong.push(e.message)); await tab.goto(at); return tab }
    const has = (tab: Tab, what: string) => until(what, async () => (await tab.evaluate(() => document.body.innerText).catch(() => '')).includes(what))
    const things = (tab: Tab) => tab.locator('main, form, h1, h2, ul, li, table').count()
    const tab = await page(url)
    await has(tab, 'You aren’t signed in')
    expect(await things(tab)).toBe(0)
    if (!(await ada.view()).world.people.some((x: any) => x.name === 'Bob')) await ada.ask({ do: 'add', set: 'people', with: { name: 'Bob', email: 'bob@x.org' } })
    const bob = (await ada.view()).world.people.find((x: any) => x.name === 'Bob').id
    await tab.goto(`${url}/given/enter#${(await ada.ask({ do: 'press', button: 'invite person', id: bob })).links[0].link}`)
    await tab.getByRole('button', { name: 'Come in as Bob' }).click()
    await has(tab, 'Signed in as Bob')
    await until('all of it', async () => (await tab.locator('form').count()) > 0 && (await tab.locator('main').count()) === 1)
    expect([await tab.getByText('Signed in as').count(), await tab.locator('main').getByText('Signed in as').count()]).toEqual([1, 1]) // where the sentence puts it, and nowhere else
    await tab.getByRole('button', { name: 'Sign out' }).nth(0).click()
    await has(tab, 'You aren’t signed in')
    expect(await things(tab)).toBe(0)
    // A page that nobody touches, until signing in has lasted its 30 days.
    await tab.goto(`${url}/given/enter#${(await ada.ask({ do: 'press', button: 'invite person', id: bob })).links[0].link}`)
    await tab.getByRole('button', { name: 'Come in as Bob' }).click()
    await has(tab, 'Signed in as Bob')
    it.later(29)
    await Bun.sleep(16_000) // it looks every 15 seconds whose time is up
    await has(tab, 'Signed in as Bob')
    it.later(31)
    await until('that his time is up', async () => (await tab.evaluate(() => document.body.innerText)).includes('You aren’t signed in'), 40_000)
    expect(await things(tab)).toBe(0)
    expect(wrong).toEqual([])
  }, 150_000)
})

// With pages of their own, a header, and nobody who has to let them in.
const OPEN = `A person has a name, an email and an admin flag.
Given the signed-in person as me.
People sign in with their email.
The first person to sign in is an admin.
Only people who are signed in may use this.
Anyone may sign up.
Only add a person when its admin equals false or I am an admin.
Only change admin of a person when I am an admin.
A note has a text and belongs to a person as owner.
Only add a note when its owner is me.
Whenever a person is removed, remove notes with owner equals that person.
Show a header at the top.
Show a form to sign in.
Put the form to sign in in the header.
Show a page called "Notes" at "/".
Show a page called "People" at "/people".
Show notes as a list with text.
Show people as a list with name.
Show a form to add a person with name and email.
Put the notes on the page "Notes".
Put the people and the form to add a person on the page "People".
`
describe('anyone may sign up', () => {
  const it = shown(place(OPEN, 'Svelte'))
  let ada: Client
  test('it says who can come in, and that nobody makes a way back', () => {
    expect(it.built).toMatch(/lets anyone in who says an email\. Nobody checks that it is theirs/)
    expect(it.built).toMatch(/for 30 days in the same browser, and then nothing lets them in again/)
    expect(it.built).not.toMatch(/isn't signed in from adding a person|is able to hand that out/)
  })
  test('nobody signs up before the first one, who has a link', async () => {
    ada = client(it.url)
    expect((await ada.enter('', { name: 'Eve', email: 'eve@x.org' })).cannot).toMatch(/of no use/)
    expect((await ada.enter(it.first, { name: 'Ada', email: 'ada@x.org' })).done).toBe(true)
    expect((await ada.view()).world.people.length).toBe(1)
  })
  test('someone adds themselves, and is in, as nobody but themselves', async () => {
    const eve = client(it.url), other = client(it.url)
    expect((await eve.view()).signing).toMatchObject({ in: false, anyone: true, open: true })
    expect((await eve.post('/given/enter', { link: '', look: true })).up.map((f: any) => f.name)).toEqual(['name', 'email'])
    expect((await eve.enter('', { name: 'Eve', email: '' })).refused).toMatch(/what you sign in with/)
    expect((await eve.enter('', { name: 'Eve', email: ' ADA@x.org' })).refused).toMatch(/email/)
    expect((await eve.enter('', { name: 'Eve', email: 'eve@x.org', admin: true })).done).toBeUndefined()
    expect((await eve.ask({ do: 'add', set: 'people', with: { name: 'Eve', email: 'eve@x.org', admin: true } })).done).toBeUndefined()
    expect(eve.cookie).toBe('')
    expect((await eve.enter('', { name: 'Eve', email: 'eve@x.org' })).done).toBe(true)
    expect((await eve.view()).signing.name).toBe('Eve')
    expect((await other.enter('made-up')).cannot).toMatch(/of no use/) // a link that is wrong is not a sign-up
    expect((await other.view()).world).toEqual({})
    expect((await ada.view()).world.people.map((p: any) => p.name)).toEqual(['Ada', 'Eve'])
  })
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('in a browser, from the first page to being in', async () => {
    if (!it.open) return
    const tab = await it.open.newPage({}), wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    const has = (what: string) => until(what, async () => (await tab.evaluate(() => document.body.innerText).catch(() => '')).includes(what))
    await tab.goto(it.url)
    await has('You aren’t signed in')
    await tab.getByRole('link', { name: 'sign up' }).nth(0).click()
    await has('Were you given a link?')
    await tab.locator('input').nth(0).fill('Bob')
    await tab.locator('input').nth(1).fill('bob@x.org')
    await tab.getByRole('button', { name: 'Sign up' }).click()
    await has('Signed in as Bob')
    expect([await tab.getByText('Signed in as').count(), await tab.locator('header').getByText('Signed in as').count()]).toEqual([1, 1])
    await tab.goto(`${it.url}/people`) // the header is on each page
    await has('Eve')
    await has('Signed in as Bob')
    await tab.getByRole('button', { name: 'Sign out' }).nth(0).click()
    await has('You aren’t signed in')
    expect(wrong).toEqual([])
  }, 60_000)
})

/** Two that will do. */
const TEAPOTS = 'four teapots on Tuesday', FERRY = 'the ferry left without its band'
const typed = (password: string) => ({ way: 'password', password })
describe('people sign in with a password', () => {
  const x = place(`${OPEN}Only remove a person when I am an admin.\nEach person has a "Forget" button to remove that person.\n`, 'Svelte', true), it = shown(x)
  const NOT = { refused: 'That isn’t right.' }
  let ada: Client
  const raw = (path: string, what: object, cookie = '') => fetch(it.url + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(what) })
  const back = (c: Client, who: string, password: string) => c.post('/given/enter', { who, proof: typed(password) })
  let hours = 0
  /** Counts of wrong ones are forgotten after an hour. The server has to have seen that it is later, as what is asked before then is counted with what was. */
  const later = async (by = 2) => {
    it.later((hours += by) / 24)
    const to = Date.parse(readFileSync(join(x.at, 'clock'), 'utf8'))
    await until('a later clock', () => { try { return Number(readFileSync(join(x.at, 'clock.seen'), 'utf8')) >= to } catch { return false } })
  }

  test('it is built, and no longer says that nobody has a way back', () => {
    expect(it.built).toMatch(/and one that ended or was made up was worth nothing/)
    expect(it.built).not.toMatch(/nothing lets them in again/)
  })
  test('the first one chooses one, and it has to be one that nobody guesses', async () => {
    ada = client(it.url)
    const start = { name: 'Ada', email: 'ada@x.org' }, tries = (password?: string) => ada.post('/given/enter', { link: it.first, with: start, ...(password !== undefined && { proof: typed(password) }) })
    expect(await ada.post('/given/enter', { link: it.first, look: true })).toMatchObject({ must: true, chooses: [{ way: 'password' }] })
    expect((await tries()).done).toBeUndefined()
    for (const [password, why] of [['short', /15 letters or more, and this has 5/], ['ada@x.org ada@x.org', /easy to guess/], ['correct horse battery staple', /easy to guess/], ['aaaaaaaaaaaaaaaaaaaa', /easy to guess/], ['y'.repeat(257), /256 letters at most/]] as const) expect((await tries(password)).refused).toMatch(why)
    expect(ada.cookie).toBe('')
    expect((await ada.view()).signing).toMatchObject({ in: false, anyone: false }) // and nobody was added by any of these
    expect((await tries(TEAPOTS)).done).toBe(true)
    expect((await ada.view()).signing).toMatchObject({ in: true, name: 'Ada', proves: true, has: true })
  }, 60_000)
  test('she comes back with it, from another browser too, and with nothing else', async () => {
    await ada.post('/given/leave')
    expect((await ada.view()).signing.in).toBe(false)
    for (const password of ['four teapots on tuesday', '', `${TEAPOTS} `, TEAPOTS + TEAPOTS]) expect(await back(ada, 'ada@x.org', password)).toEqual(NOT)
    expect((await ada.view()).signing.in).toBe(false)
    expect((await back(ada, ' ADA@x.org', TEAPOTS)).done).toBe(true)
    const phone = client(it.url)
    expect((await back(phone, 'ada@x.org', TEAPOTS)).done).toBe(true)
    expect((await phone.view()).signing.name).toBe('Ada')
    for (const what of [{ who: 'ada@x.org' }, { who: 'ada@x.org', proof: { way: 'made-up', password: TEAPOTS } }, { who: ['ada@x.org'], proof: typed(TEAPOTS) }, { who: 'ada@x.org', proof: { way: 'password', password: [TEAPOTS] } }, { proof: typed(TEAPOTS) }]) {
      const eve = client(it.url)
      expect((await eve.post('/given/enter', what)).done).toBeUndefined()
      expect((await eve.view()).signing.in).toBe(false)
    }
  }, 60_000)
  test('whether somebody is here is not said, by the answer or by how long it takes', async () => {
    await later()
    const took: Record<string, number[]> = { 'ada@x.org': [], 'nobody@x.org': [] }, answers = new Set<string>()
    for (let i = 0; i < 4; i++) for (const who in took) {
      const at = performance.now(), r = await raw('/given/enter', { who, proof: typed(FERRY) })
      took[who]!.push(performance.now() - at)
      answers.add(`${r.status} ${[...r.headers.keys()].sort()} ${await r.text()}`)
    }
    expect([...answers].length).toBe(1)
    const [known, not] = Object.values(took).map((all) => Math.min(...all)) as [number, number]
    expect(not).toBeGreaterThan(known / 4) // without the work it would be about a hundredth
  }, 60_000)
  test('whoever signs up chooses one too, and an address that is taken gives nobody a new password', async () => {
    const eve = client(it.url), up = (email: string, password?: string) => eve.post('/given/enter', { link: '', with: { name: 'Eve', email }, ...(password && { proof: typed(password) }) })
    expect((await up('eve@x.org')).done).toBeUndefined()
    expect((await up('ada@x.org', FERRY)).refused).toMatch(/email/)
    await later()
    expect(await back(client(it.url), 'ada@x.org', FERRY)).toEqual(NOT)
    expect((await up('eve@x.org', FERRY)).done).toBe(true)
    await eve.post('/given/leave')
    expect((await back(eve, 'eve@x.org', FERRY)).done).toBe(true)
    expect((await ada.view()).world.people.map((p: any) => p.name)).toEqual(['Ada', 'Eve'])
  }, 60_000)
  test('another one asks for the one there was, and ends what the old one opened', async () => {
    const eve = client(it.url), too = client(it.url)
    for (const c of [eve, too]) expect((await back(c, 'eve@x.org', FERRY)).done).toBe(true)
    const change = (c: Client, old: string | undefined, now: string) => c.post('/given/another', { ...(old && { old: typed(old) }), proof: typed(now) })
    expect((await change(client(it.url), FERRY, 'seven otters at breakfast')).refused).toMatch(/signed in/)
    expect((await change(eve, undefined, 'seven otters at breakfast')).done).toBeUndefined()
    expect(await change(eve, TEAPOTS, 'seven otters at breakfast')).toEqual(NOT)
    expect((await change(eve, FERRY, 'eve eve eve eve eve')).refused).toMatch(/easy to guess/)
    expect((await too.view()).signing.in).toBe(true)
    expect((await change(eve, FERRY, 'seven otters at breakfast')).done).toBe(true)
    expect([(await eve.view()).signing.in, (await too.view()).signing.in]).toEqual([true, false])
    await later()
    expect(await back(client(it.url), 'eve@x.org', FERRY)).toEqual(NOT)
    expect((await back(client(it.url), 'eve@x.org', 'seven otters at breakfast')).done).toBe(true)
  }, 60_000)
  test('many at once are not more tries than one after another, and a stranger who guesses keeps only strangers out', async () => {
    await later()
    const all = await Promise.all(Array.from({ length: 30 }, () => raw('/given/enter', { who: 'ada@x.org', proof: typed(FERRY) })))
    expect(all.filter((r) => r.status === 409).length).toBe(5)
    const [late] = all.filter((r) => r.status === 429)
    expect(Number(late!.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await late!.json() as any).cannot).toMatch(/tried too often\. Try again in/)
    for (let i = 0; i < 4; i++) { await later(1 / 60); expect(await back(client(it.url), 'ada@x.org', FERRY)).toEqual(NOT) } // each makes the wait twice as long
    expect((await raw('/given/enter', { who: 'ada@x.org', proof: typed(TEAPOTS) })).status).toBe(429) // the right one waits as well
    await ada.post('/given/leave')
    expect((await back(ada, 'ada@x.org', TEAPOTS)).done).toBe(true) // she was here before, in this browser
    await later()
    expect((await back(client(it.url), 'ada@x.org', TEAPOTS)).done).toBe(true)
  }, 60_000)
  test('going through everybody from one place is slowed down as well', async () => {
    await later()
    const all = await Promise.all(Array.from({ length: 40 }, (_, i) => raw('/given/enter', { who: `p${i}@x.org`, proof: typed(FERRY) })))
    expect(all.filter((r) => r.status === 409).length).toBe(20)
    expect(all.filter((r) => r.status === 429).length).toBe(20)
  }, 60_000)
  test('after a hundred wrong ones the right one is enough only where she was before', async () => {
    for (let i = 0; i < 20; i++) {
      await later()
      const all = await Promise.all(Array.from({ length: 5 }, () => raw('/given/enter', { who: 'ada@x.org', proof: typed(FERRY) })))
      expect(all.map((r) => r.status)).toEqual([409, 409, 409, 409, 409])
    }
    await later()
    expect(await back(client(it.url), 'ada@x.org', TEAPOTS)).toEqual(NOT)
    await ada.post('/given/leave')
    expect((await back(ada, 'ada@x.org', TEAPOTS)).done).toBe(true)
    expect((await back(client(it.url), 'ada@x.org', TEAPOTS)).done).toBe(true) // and then they start anew
  }, 600_000)
  test('a link that "given run" makes asks for nothing, and one of someone who has none does', async () => {
    const p = Bun.spawnSync(['node', '--import', resolve('tests/clock.mjs'), resolve('targets/typescript/anyone.mjs'), join(x.at, 'kept.sqlite'), `${it.url}/`, 'people', 'name', 'email'], { env: { ...process.env, GIVEN_CLOCK: join(x.at, 'clock') } })
    const link = /Ada: \S+#(\S+)/.exec(p.stdout.toString())![1]!, tab = client(it.url)
    expect(await tab.post('/given/enter', { link, look: true })).toEqual({ name: 'Ada' })
    expect((await tab.post('/given/enter', { link })).done).toBe(true)
    // Someone an admin added has no password, so theirs lets nobody in, whatever is typed.
    await later()
    expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Cy', email: 'cy@x.org' } })).done).toBeDefined()
    for (const password of ['', TEAPOTS]) expect(await back(client(it.url), 'cy@x.org', password)).toEqual(NOT)
  }, 60_000)
  test('signing out everywhere ends what this browser is known by', async () => {
    const eve = client(it.url)
    await later()
    expect((await back(eve, 'eve@x.org', 'seven otters at breakfast')).done).toBe(true)
    const knows = eve.cookie.split('; ').find((c) => c.includes('-knows='))!
    const db = new Database(join(x.at, 'kept.sqlite'), { readonly: true }), marks = () => (db.query("SELECT count(*) AS n FROM given_marks WHERE person = (SELECT id FROM people WHERE email = 'eve@x.org')").get() as { n: number }).n
    expect(knows).toBeTruthy()
    expect(marks()).toBeGreaterThan(0)
    await eve.post('/given/leave', { everywhere: true })
    expect(marks()).toBe(0)
    db.close()
    expect((await eve.view()).signing.in).toBe(false)
  }, 60_000)
  test('whoever is removed can no longer come in, and what was kept of their password goes', async () => {
    const db = new Database(join(x.at, 'kept.sqlite'), { readonly: true }), n = () => (db.query('SELECT count(*) AS n FROM given_proofs').get() as { n: number }).n
    const { id } = (await ada.view()).world.people.find((p: any) => p.name === 'Eve')
    expect(n()).toBe(2)
    expect((await ada.ask({ do: 'press', button: 'forget person', id })).done).toBe(true)
    await later()
    expect(await back(client(it.url), 'eve@x.org', 'seven otters at breakfast')).toEqual(NOT)
    expect((await back(client(it.url), 'ada@x.org', TEAPOTS)).done).toBe(true)
    expect(n()).toBe(1)
    db.close()
  }, 60_000)
  test('nothing that was typed is in what is kept', () => {
    const db = new Database(join(x.at, 'kept.sqlite'), { readonly: true })
    const proofs = db.query('SELECT person, way, kept FROM given_proofs').all() as { kept: string }[]
    expect(proofs.length).toBe(1)
    for (const { kept } of proofs) expect(kept).toMatch(/^scrypt 17 8 1 [\w-]{22} [\w-]{43}$/)
    db.close()
    for (const f of ['kept.sqlite', 'kept.sqlite-wal']) if (existsSync(join(x.at, f))) { const all = readFileSync(join(x.at, f), 'latin1'); for (const t of [TEAPOTS, FERRY, 'seven otters']) expect(all).not.toContain(t) }
  })
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('in a browser: signing up, coming back, and choosing another', async () => {
    if (!it.open) return
    await later()
    const tab = await it.open.newPage({}), wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    const has = (what: string) => until(what, async () => (await tab.evaluate(() => document.body.innerText).catch(() => '')).includes(what))
    const press = (name: string) => tab.getByRole('button', { name }).nth(0).click(), box = (n: number) => tab.locator('input:not([type=checkbox])').nth(n)
    await tab.goto(it.url)
    await tab.getByRole('link', { name: 'sign up' }).nth(0).click()
    await has('Sign in instead')
    await box(0).fill('Bob')
    await box(1).fill('bob@x.org')
    await box(2).fill('too short')
    await press('Sign up')
    await has('this has 9')
    await box(2).fill(TEAPOTS)
    await press('Sign up')
    await has('Signed in as Bob')
    await press('Sign out')
    await has('You aren’t signed in')
    await tab.getByRole('link', { name: 'Sign in' }).nth(0).click()
    await has('Sign up instead')
    await box(0).fill('bob@x.org')
    await box(1).fill(FERRY)
    await press('Sign in')
    await has('That isn’t right.')
    await box(1).fill(TEAPOTS)
    await press('Sign in')
    await has('Signed in as Bob')
    await tab.getByRole('link', { name: 'Change how you come in' }).nth(0).click()
    await has('Choose another way in, Bob')
    await box(0).fill(TEAPOTS)
    await box(1).fill(FERRY)
    await press('Save')
    await has('Signed in as Bob')
    expect((await back(client(it.url), 'bob@x.org', FERRY)).done).toBe(true)
    expect(wrong).toEqual([])
  }, 120_000)
})

describe('a way to sign in that is wrong', () => {
  test.each([
    ['takes anything', 'if (!right) return false', 'if (!right) return !!its', /it takes another one/],
    ['takes anything for someone who has none', 'if (!right) return false', 'if (!its) return true\n    if (!right) return false', /someone who chose none/],
    ['keeps what was typed', 'return written(COST, salt, await worked(password, salt, COST))', "return written(COST, salt, await worked(password, salt, COST)) + ' ' + password", /can be read in what it keeps/],
    ['has no salt', 'const salt = randomBytes(16)', 'const salt = Buffer.alloc(16)', /two people who chose the same/],
    ['doesn’t mind what follows', "const letters = (x: string) => x.normalize('NFC')", "const letters = (x: string) => x.normalize('NFC').slice(0, 23)", /it takes/],
    ['never takes what was chosen', 'if (!right) return false', 'return false', /doesn't take what was chosen/],
  ])('that %s is found when it is built, and nothing is written', (_, from, to, why) => {
    const x = place(OPEN, 'Small', true), f = join(x.at, 'shelf/password/typescript/password.ts'), text = readFileSync(f, 'utf8')
    expect(text.split(from).length).toBe(2)
    writeFileSync(f, text.replace(from, () => to))
    x.add()
    const { code, err } = x.says('build', 'app.given')
    expect(err).toMatch(why)
    expect(code).not.toBe(0)
    expect(existsSync(join(x.at, 'out/app/typescript'))).toBe(false)
  }, 900_000)
  test.each([
    ['Users sign in with a password.', /In the app, people sign in, and not users\. Say "People sign in with a password\."/],
    ['People sign in with a fingerprint.', /fingerprint/],
    ['People sign in with a password or a password.', /already says that/],
  ])('%s', (line, why) => {
    const x = place(OPEN, 'Small', true)
    x.add()
    put(x.at, { 'app.build.given': `Build the page with Small.\nBuild the server with TypeScript.\n${line}\n` })
    expect(x.says('build', 'app.given').err).toMatch(why)
  }, 60_000)
  test('an app that nobody signs in to has no use for one', () => {
    const x = place('A note has a text.\nShow notes as a list with text.\n', 'Small', true)
    x.add()
    expect(x.says('build', 'app.given').err).toMatch(/The app doesn't say that anyone signs in/)
  }, 60_000)
})

// Of a long list a page has only a part, says which, and remembers the parts it had, so that Back shows them at once.
const LONG = `${WHO}Only people who are signed in may use this.
A task has a title and belongs to a person as owner.
Whenever a person is removed, remove tasks with owner equals that person.
Only show a task when its owner is me.
Each task has a page at "/tasks/" followed by its id.
Show the title of each task on its page.
Show a search box for tasks by title.
Show 3 tasks at a time.
Show tasks as a list with title, newest first.
Show people as a list with name.
Show a form to add a task with title and owner.
Show a form to add a person with name and email.
Each person has an "Invite" button to invite that person.
`
describe('a part of a long list', () => {
  const it = shown(place(LONG, 'Svelte'))
  let ada: Client
  const add = (who: Client, owner: number, title: string) => who.ask({ do: 'add', set: 'tasks', with: { title, owner } })
  const link = async (id: number): Promise<string> => (await ada.ask({ do: 'press', button: 'invite person', id })).links[0].link
  test('somebody who is not signed in is told the same whatever they look for, and however much there is', async () => {
    const nobody = client(it.url)
    const part = { search: '', by: {}, sort: '', shown: 3 }
    const looks = [undefined, { parts: { tasks: part } }, { parts: { tasks: { ...part, search: 'secret', shown: 100 } } }, { parts: { tasks: part }, in: 'nl' }, { ones: { tasks: '1' } }, { parts: { tasks: part }, ones: { tasks: '99' } }]
    const told = async (who: Client, dry = false) => {
      const out: string[] = []
      for (const look of looks) {
        const { run, turn, ...view } = await (await who.get(`/given/view${look ? `?look=${encodeURIComponent(JSON.stringify(look))}` : ''}`)).json() as any
        const { run: _, turn: __, ...answer } = await who.post('/given/ask', { ask: { do: 'add', set: 'tasks', with: { title: 'x', owner: 1 } }, ...(look && { look }), dry })
        const open = await who.get(`/given/changes${look ? `?look=${encodeURIComponent(JSON.stringify(look))}` : ''}`), from = open.body!.getReader()
        const first = JSON.parse(new TextDecoder().decode((await from.read()).value).replace(/^data: /, ''))
        await from.cancel()
        out.push(JSON.stringify([view, answer, first.view]))
      }
      return out
    }
    ada = client(it.url)
    expect((await ada.enter(it.first, { name: 'Ada', email: 'ada@x.org' })).done).toBe(true)
    const none = await told(nobody)
    expect(none).toEqual(none.map(() => none[0]!))
    for (let i = 1; i <= 40; i++) expect((await add(ada, 1, `secret ${i}`)).done).toBe(true)
    expect(await told(nobody)).toEqual(none)
    expect(none[0]).not.toMatch(/parts|found|secret/)
    expect(new Set(await told(ada, true)).size).toBeGreaterThan(3) // and those are things that can be looked for
    expect((await nobody.get('/given/view?look=%7B%22parts%22%3A%7B%22others%22%3A%7B%7D%7D%7D')).status).toBe(400)
  }, 60_000)
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('Back shows nothing of whoever was signed in before', async () => {
    if (!it.open) return
    expect((await ada.ask({ do: 'add', set: 'people', with: { name: 'Bob', email: 'bob@x.org' } })).done).toBe(true)
    const wrong: string[] = []
    const tab = await it.open.newPage({})
    tab.on('pageerror', (e) => wrong.push(e.message))
    const text = () => tab.evaluate(() => document.body.innerText)
    const has = (what: string) => until(what, async () => (await text().catch(() => '')).includes(what)).catch(async (e) => { throw new Error(`${e.message}, but\n${await text()}`) })
    /** From here on, whether anything of hers is there for as short as it may be. */
    const watches = () => tab.evaluate(() => {
      const seen = ((globalThis as any).seen = [] as string[]), look = () => { const now = document.body.innerText; if (now.includes('secret')) seen.push(now) }
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
      look()
    })
    const seen = () => tab.evaluate(() => (globalThis as any).seen as string[])
    /** Ada comes in, looks around, has the second part of a search, and opens one of those. */
    const looksAround = async () => {
      await tab.goto(`${it.url}/given/enter#${await link(1)}`)
      await tab.getByRole('button', { name: 'Come in as Ada' }).click()
      await has('secret 40')
      await tab.getByRole('link', { name: 'secret 40' }).nth(0).click()
      await until('its page', async () => tab.url().includes('/tasks/'))
      await tab.goBack()
      await has('secret 39')
      await tab.locator('input[type=search]').nth(0).fill('cret 1')
      await has('secret 19')
      await tab.getByRole('button', { name: 'Show 3 more' }).nth(0).click()
      await has('secret 16')
      await tab.getByRole('link', { name: 'secret 31' }).nth(0).click()
      await until('its page', async () => tab.url().includes('/tasks/'))
    }
    await looksAround()
    await tab.getByRole('button', { name: 'Sign out' }).nth(0).click()
    await has('You aren’t signed in')
    await watches()
    await add(ada, 1, 'secret 500') // which she would have been told of
    await tab.goBack()
    await until('the search', async () => tab.url().includes('cret'))
    await Bun.sleep(700)
    expect(await seen()).toEqual([])
    // And when somebody else signs in while the page stays as it is, as from another tab.
    await looksAround()
    const his = await link((await ada.view()).world.people.find((x: any) => x.name === 'Bob').id)
    await tab.evaluate(async (link) => { for (const [path, what] of [['leave', {}], ['enter', { link }]] as const) await fetch(`/given/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) }) }, his)
    await has('Signed in as Bob')
    await until('nothing of hers', async () => !(await text()).includes('secret'))
    await watches()
    await add(ada, 1, 'secret 501')
    await tab.goBack()
    await until('the search', async () => tab.url().includes('cret'))
    await Bun.sleep(700)
    await tab.goForward()
    await Bun.sleep(700)
    expect(await seen()).toEqual([])
    await has('Signed in as Bob')
    expect(wrong).toEqual([])
  }, 150_000)
  test('someone who signs out while they follow parts of it hears nothing more, and what they had is worth nothing', async () => {
    const late = client(it.url), part = { search: '', by: {}, sort: '', shown: 3 }
    expect((await late.enter(await link(1))).done).toBe(true)
    const old = client(it.url, late.cookie) // which someone may have kept
    const as = (look: object, path = 'view') => old.get(`/given/${path}?look=${encodeURIComponent(JSON.stringify(look))}`)
    const looks = [part, { ...part, search: 'secret', shown: 6 }, { ...part, search: 'none of them' }].map((tasks) => ({ parts: { tasks } }))
    const heard = looks.map(() => ''), ended = looks.map(() => false)
    looks.forEach(async (look, i) => { for await (const x of (await as(look, 'changes')).body!) heard[i] += new TextDecoder().decode(x); ended[i] = true })
    await until('what there is', async () => heard.every((x) => x.includes('"view"')))
    expect(heard[1]).toContain('secret')
    await late.post('/given/leave', {})
    await until('the end of each', async () => ended.every((x) => x))
    const had = [...heard]
    for (const x of had) expect(x).toEndWith('event: over\ndata: \n\n')
    expect((await add(ada, 1, 'secret 99')).done).toBe(true)
    const nobody = client(it.url)
    for (const look of looks) expect(((await (await as(look)).json()) as any).view).toEqual(await nobody.view())
    expect(heard).toEqual(had)
  }, 60_000)
})

describe('in a browser', () => {
  const it = shown(place(APP, 'Svelte'))
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('the first one comes in, invites another, and hears of a link that was made', async () => {
    const { url, open } = it
    if (!open) return
    const wrong: string[] = []
    const page = async (at: string) => { const tab = await open!.newPage({}); tab.on('pageerror', (e) => wrong.push(e.message)); await tab.goto(at); return tab }
    const has = (tab: Tab, what: string) => until(what, async () => (await tab.evaluate(() => document.body.innerText).catch(() => '')).includes(what)) // it may be on its way to another page
    const ada = await page(url)
    await has(ada, 'Nobody is here yet')
    await ada.goto(`${url}/given/enter#${it.first}`)
    await has(ada, 'You are the first one here')
    await ada.locator('input').nth(0).fill('Ada')
    await ada.locator('input').nth(1).fill('ada@x.org')
    await ada.getByRole('button', { name: 'Start' }).click()
    await has(ada, 'Signed in as Ada')
    expect(await ada.evaluate(() => document.cookie)).toBe('')
    const form = ada.locator('form').nth(0)
    await form.locator('input').nth(0).fill('Bob')
    await form.locator('input').nth(1).fill('bob@x.org')
    await form.getByRole('button').nth(0).click()
    await has(ada, 'Bob')
    await ada.locator('li, article, tr').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).nth(0).click()
    await has(ada, 'This lets someone in as Bob')
    const link = await ada.locator('.signing input').nth(0).inputValue()
    expect(link).toStartWith(`${url}/given/enter#`)
    // Whatever looks at a link before the one it is for doesn't use it up, and the browser doesn't keep it.
    await fetch(link)
    const early = await page(link)
    await has(early, 'You were invited as Bob')
    expect(early.url()).toBe(`${url}/given/enter`)
    await early.goto(url)
    await early.goBack()
    await has(early, 'Open the link that you were given once more')
    expect(early.url()).toBe(`${url}/given/enter`)
    await early.evaluate((l) => { location.href = l }, link) // the same page, with another end
    await has(early, 'You were invited as Bob')
    await early.close()
    const bob = await page(link)
    await has(bob, 'You were invited as Bob')
    await bob.getByRole('button', { name: 'Come in as Bob' }).click()
    await has(bob, 'Signed in as Bob')
    const late = await page(link)
    await has(late, 'This link is of no use any more. A link works once, and not for long. Whoever gave it to you can make a new one.')
    expect(await late.locator('button').count()).toBe(0)
    await late.close()
    await has(bob, 'Ada made a link on')
    await bob.getByRole('button', { name: 'I know' }).click()
    await until('it is gone', async () => !(await bob.evaluate(() => document.body.innerText)).includes('made a link'))

    // Somebody who follows a link from another site is still signed in, though the browser leaves the cookie out of that first request.
    const port = await free()
    const other = Bun.serve({ port, hostname: 'localhost', fetch: () => new Response(`<a href="${url}/">app</a>`, { headers: { 'content-type': 'text/html' } }) })
    await bob.goto(`http://localhost:${port}/`)
    await bob.locator('a').nth(0).click()
    await has(bob, 'Signed in as Bob')
    void other.stop(true)
    await bob.getByRole('button', { name: 'Sign out' }).nth(0).click()
    await has(bob, 'You aren’t signed in')
    await has(ada, 'Signed in as Ada')
    // Who is removed while the page is open doesn't go on seeing what they saw.
    await ada.locator('li, article, tr').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).nth(0).click()
    await until('another link', async () => (await ada.locator('.signing input').nth(0).inputValue()) !== link)
    await bob.goto(await ada.locator('.signing input').nth(0).inputValue())
    await bob.getByRole('button', { name: 'Come in as Bob' }).click()
    await has(bob, 'Signed in as Bob')
    await ada.locator('li, article, tr').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Forget' }).nth(0).click()
    await has(bob, 'You aren’t signed in')
    expect(wrong).toEqual([])
  }, 90_000)
})

// "given run": the app as people will see it, started as its target says.
import { afterEach, describe, expect, test } from 'bun:test'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { copied, given, program } from './given'
import { dir } from './helpers'
import { browser, type Tab } from './tab'

const APP = 'A todo has a title and a done flag.\nWhenever a todo is added, mark that todo as not done.\n'
const running: { kill(signal?: number): void }[] = []
afterEach(() => { for (const p of running.splice(0)) p.kill(9) })
const until = async (what: string, done: () => unknown, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(50)) if (await done()) return; throw new Error(`never: ${what}`) }
const put = (at: string, files: Record<string, string>) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) } }

/** A target that knows no Svelte: it writes a list of what there is, and a server of a few lines hands that out as it was when it started. */
const tiny = (run: object = {}, server = SERVER) => ({
  'shelf/tiny/target.json': JSON.stringify({ name: 'tiny', version: '0.1.0', form: 3, can: ['rules', 'running'], on: { typescript: { version: '0.1', at: 'logic' } }, patterns: 'patterns', files: [{ write: 'list.txt', by: 'list' }], needs: [{ program: 'node', least: '18' }],
    run: { files: [{ write: 'server.mjs', copy: 'server.mjs' }], start: ['node', './server.mjs', '«port»', '«app»'], address: 'http://127.0.0.1:«port»/', reloads: false, ...run } }),
  'shelf/tiny/patterns/list.txt': '«each t in logic.things»«t.list.name»\n«end»',
  'shelf/tiny/server.mjs': server,
})
const SERVER = `import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
const text = process.argv[3] + ': ' + readFileSync('tiny/list.txt', 'utf8')
process.stdin.on('end', () => process.exit()).resume()
createServer((_, r) => r.end(text)).listen(Number(process.argv[2]), '127.0.0.1')
`
function app(files: Record<string, string>, target = 'tiny') {
  const at = dir()
  put(at, { 'app.given': APP, ...files })
  copied(resolve('targets/typescript'), join(at, 'shelf/typescript'))
  if (target === 'svelte') copied(resolve('targets/svelte'), join(at, 'shelf/svelte'))
  const env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: join(at, 'shelf') }
  const add = given(['add', target], at, env)
  expect(add.err).toBe('')
  const start = () => {
    const p = Bun.spawn([program, 'run', 'app.given'], { cwd: at, env: { ...process.env, ...env }, stdin: 'ignore', stdout: Bun.file(join(at, 'said')), stderr: Bun.file(join(at, 'wrong')) })
    running.push(p)
    return p
  }
  const said = () => (existsSync(join(at, 'said')) ? readFileSync(join(at, 'said'), 'utf8') : '')
  const address = async (ms?: number) => { await until(`an address in ${said()}`, () => /is at http/.test(said()), ms); return /is at (http\S+)/.exec(said())![1]! }
  return { at, env, add, start, said, address, wrong: () => readFileSync(join(at, 'wrong'), 'utf8'), says: (text: string) => appendFileSync(join(at, 'app.given'), `${text}\n`), run: (...more: string[]) => given(['run', 'app.given', ...more], at, env) }
}
/** What is there, or nothing when nothing answers any more. */
const page = async (at: string) => { try { return await (await fetch(at)).text() } catch (e) { if (/ECONNRE|ConnectionRe|Unable to connect|socket/.test(`${(e as { code?: string }).code} ${e}`)) return ''; throw e } }

describe('running an app', () => {
  test('it is built, started and shown, changes with the sentences, and stays as it was when one is wrong', async () => {
    const x = app(tiny())
    const p = x.start()
    const at = await x.address()
    expect(at).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/)
    expect(await page(at)).toBe('app: todos\n')
    x.says('A note has a title.')
    await until('notes', async () => (await page(at)) === 'app: todos\nnotes\n' || (await page(at)) === 'app: notes\ntodos\n')
    const good = await page(at)
    x.says('Flurb the gromp sideways.')
    await until('the reason', () => /I don't know this kind of sentence.*Flurb[^]*The app stays as it was/.test(x.said()))
    expect(await page(at)).toBe(good)
    writeFileSync(join(x.at, 'app.given'), `${APP}A note has a title.\nA label has a title.\n`)
    await until('labels', async () => (await page(at)).includes('labels'))
    p.kill(9) // however it ends, what it started ends too
    await until('the end of the server', async () => (await page(at)) === '')
  }, 60000)

  test('a line put above others says what is new, and nobody writes a number in the file but a person', async () => {
    const x = app({ ...tiny(), 'app.given': 'A todo has a title.\nNever allow more than 3 todos.\nWhen statement 2 refuses, say "Enough."\n' })
    const p = x.start()
    const at = await x.address()
    const now = `A note has a title.\n${readFileSync(join(x.at, 'app.given'), 'utf8')}`
    writeFileSync(join(x.at, 'app.given'), now)
    await until('the number', () => /^Line 1 is new: A note has a title\.$[^]*Line 4 said statement 2, which is statement 3 now\.[^]*given fmt app\.given[^]*The app stays as it was/m.test(x.said()))
    expect([await page(at), readFileSync(join(x.at, 'app.given'), 'utf8')]).toEqual(['app: todos\n', now])
    given(['fmt', 'app.given'], x.at, x.env)
    await until('notes', async () => (await page(at)).includes('notes'))
    p.kill(9)
  }, 60000)
  test('at a terminal it puts the number right itself, and builds once', async () => {
    const x = app({ ...tiny(), 'app.given': 'A todo has a title.\nNever allow more than 3 todos.\nWhen statement 2 refuses, say "Enough."\n' })
    const p = Bun.spawn(['python3', '-c', 'import pty,sys\npty.spawn(sys.argv[1:])', program, 'run', 'app.given'], { cwd: x.at, env: { ...process.env, ...x.env }, stdin: 'pipe', stdout: Bun.file(join(x.at, 'said')), stderr: 'ignore' })
    running.push(p)
    await x.address()
    writeFileSync(join(x.at, 'app.given'), `A note has a title.\n${readFileSync(join(x.at, 'app.given'), 'utf8')}`)
    await until('the page', () => /built again/.test(x.said()))
    expect(readFileSync(join(x.at, 'app.given'), 'utf8')).toContain('When statement 3 refuses')
    await Bun.sleep(1500)
    expect(x.said().match(/built again/g)).toHaveLength(1)
  }, 60000)

  test('what nobody could settle is said first, and the app starts; what breaks stops it', async () => {
    const flags = [...'abcdefghijklmnopqrs'].map((x) => `s${x}`)
    const BOXES = `A box has ${flags.map((x) => `a ${x} flag`).join(' and ')}.\nThere are never boxes with ${flags.map((x) => `${x} equals true`).join(' and ')}.\nRefuse anything that would break statement 2.\n`
    const x = app({ ...tiny(), 'app.given': BOXES })
    Object.assign(x.env, { GIVEN_SOLVER: 'none' }) // one would settle it
    x.start()
    expect(await page(await x.address(60000))).toBe('app: boxes\n')
    expect(x.said()).toMatch(/^GAVE UP There are never boxes [^\n]*\. It may hold or not\.\nbuilt  app\.given/m)
    // "given build" says it in the same words, and does nothing.
    const built = given(['build', 'app.given', '--to', 'tiny', '--out', 'there'], x.at, x.env)
    expect([built.code, built.out]).toEqual([1, expect.stringMatching(/^GAVE UP There are never boxes [^\n]*\. It may hold or not\.$[^]*Nothing was built/m)])
    x.says('A pen has a red flag.\nThere are never pens with red equals true.')
    await until('what breaks', () => /BREAKS[^]*The app stays as it was/.test(x.said()), 60000)
  }, 180000)

  test('what is around the app is made once, and stays as somebody changed it', async () => {
    const x = app(tiny())
    const p = x.start()
    const at = await x.address()
    p.kill(9)
    await until('the end of the server', async () => (await page(at)) === '')
    const f = join(x.at, 'out/app/server.mjs')
    writeFileSync(f, readFileSync(f, 'utf8').replace("+ ': ' +", "+ ', by me: ' +"))
    writeFileSync(join(x.at, 'said'), '')
    x.start()
    expect(await page(await x.address())).toBe('app, by me: todos\n')
  }, 60000)

  test('a file that was there before is not written over', async () => {
    const x = app({ ...tiny(), 'out/app/server.mjs': SERVER.replace("': '", "' was here: '") })
    x.start()
    expect(await page(await x.address())).toBe('app was here: todos\n')
  }, 60000)

  test('getting what it needs is done once', async () => {
    const x = app(tiny({ install: ['node', '-e', "require('fs').appendFileSync('got', 'x')"], installs: 'got' }))
    for (const _ of [1, 2]) { writeFileSync(join(x.at, 'said'), ''); const p = x.start(); const at = await x.address(); p.kill(9); await until('its end', async () => (await page(at)) === '') }
    expect(readFileSync(join(x.at, 'out/app/got'), 'utf8')).toBe('x')
  }, 60000)

  // Vite does the first of these, to see whether the port is free. It was once taken for the app.
  test('its address is said once there is a page, and not when something only opens the port', async () => {
    const x = app(tiny({}, `import { createServer } from 'node:http'
import net from 'node:net'
process.stdin.on('end', () => process.exit()).resume()
const port = Number(process.argv[2])
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const opened = net.createServer((c) => c.destroy())
await new Promise((r) => opened.listen(port, '0.0.0.0', r))
await wait(300)
await new Promise((r) => opened.close(r))
await wait(500)
const from = Date.now()
createServer((_, r) => { r.statusCode = Date.now() - from < 500 ? 503 : 200; r.end(r.statusCode === 200 ? 'here' : 'not yet') }).listen(port, '127.0.0.1')
`))
    x.start()
    expect(await page(await x.address())).toBe('here')
  }, 60000)
  test('when no page comes, that is said, and it is still there when one does', async () => {
    const x = app(tiny({}, `import { createServer } from 'node:http'
process.stdin.on('end', () => process.exit()).resume()
const from = Date.now()
createServer((_, r) => { r.statusCode = Date.now() - from < 24000 ? 500 : 404; r.end('x') }).listen(Number(process.argv[2]), '127.0.0.1')
`))
    x.start()
    await x.address(50000)
    expect(x.said()).toMatch(/There is no page at http:\S+ yet, which is where tiny said the app would be: it answers with 500\. I keep trying\.\napp is at/)
  }, 60000)

  test('what goes wrong is said', () => {
    expect(app(tiny({ install: ['node', '-e', 'process.exit(3)'] })).run().err).toMatch(/What tiny needs could not be installed/)
    expect(app(tiny({}, 'process.exit(1)')).run().err).toMatch(/What showed the app has stopped by itself: node \.\/server\.mjs/)
    const bare = dir()
    put(bare, { 'app.given': APP })
    const none = (...words: string[]) => given(['run', 'app.given', ...words], bare, { GIVEN_HOME: join(bare, 'home') }).err
    expect(none()).toMatch(/^This app needs a target\. To get svelte, from .*: given add svelte\n$/)
    expect(none('--to', 'sqlite')).toMatch(/sqlite doesn't say how to run what it writes/)
  }, 60000)

  test.skipIf(process.platform === 'win32')('a link that came with an app is not followed', () => {
    for (const at of ['.given', 'tiny', 'server.mjs']) {
      const x = app({ ...tiny(), 'elsewhere/tiny/mine.txt': 'mine', 'out/app/a.txt': '' })
      symlinkSync(join(x.at, 'elsewhere'), join(x.at, 'out/app', at))
      expect(x.run().err).toMatch(/is a link that leads somewhere else/)
      expect(readdirSync(join(x.at, 'elsewhere'), { recursive: true }).sort()).toEqual(['tiny', 'tiny/mine.txt'])
    }
  })

  test('a target that wants to write outside, or to be shown elsewhere, does neither', () => {
    const x = dir()
    for (const [run, why] of [[{ files: [{ write: '../../server.mjs', copy: 'server.mjs' }] }, /outside the folder/], [{ address: 'http://example.com:«port»/' }, /on this computer/]] as const) {
      put(x, { 'app.given': APP, ...tiny(run) })
      expect(given(['add', './shelf/tiny'], x, { GIVEN_HOME: join(x, 'home') }).err).toMatch(why)
    }
  })
})

test('Svelte: the page of an app is there, from what npm has', async () => {
  const x = app({ 'app.given': `${APP}Show todos as a list with title.\n` }, 'svelte')
  const p = x.start()
  const at = await x.address(90000)
  expect(await page(at)).toContain('<title>app</title>')
  expect(await page(`${at}main.ts`)).toContain('svelte/App.svelte')
  expect((await fetch(`${at}svelte/App.svelte`)).status).toBe(200)
  // An edited page that can't be made into one is noticed, by both.
  const f = join(x.at, 'out/app/svelte/App.svelte')
  const good = readFileSync(f, 'utf8')
  writeFileSync(f, `${good}\n{#if}`)
  const b = given(['build', 'app.given'], x.at, x.env)
  expect([b.code, b.err]).toEqual([1, expect.stringMatching(/can't be made into an app:\n  App\.svelte:\d+/)])
  x.says('A note has a title.')
  await until('the reason', () => /would write can't be made into an app:\s+App\.svelte/.test(x.said()))
  writeFileSync(f, good)
  expect(given(['build', 'app.given'], x.at, x.env).out).toContain('  can be made into an app')
  p.kill(9)
  await until('the end of Vite', async () => (await page(at)) === '')
}, 120000)

// What people see first, all of it as it comes from "given run": Vite, the page, the server behind it, and the link that is said here.
describe('Svelte beside a server, in a browser', () => {
  const MADE = 'Build the page with Svelte.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n'
  const TASKS = 'A task has a title.\nShow tasks as a list with title.\nShow a form to add a task with title.\n'
  const has = (tab: Tab, what: string) => until(`${what} on the page`, async () => (await tab.evaluate(() => document.body.innerText).catch(() => '')).includes(what), 30000) // it may be on its way to another page
  const started = async (text: string, look: (tab: Tab, x: ReturnType<typeof app>, at: string) => Promise<void>) => {
    const open = await browser()
    if (!open) return
    try {
      const x = app({ 'app.given': text, 'app.build.given': MADE }, 'svelte')
      copied(resolve('targets/sqlite'), join(x.at, 'shelf/sqlite'))
      expect(given(['add', 'sqlite'], x.at, x.env).err).toBe('')
      x.start()
      await until('an address, or why not', () => /is at http/.test(x.said()) || x.wrong(), 200000)
      expect(x.wrong()).toBe('')
      const tab = await open.newPage({}), wrong: string[] = []
      tab.on('pageerror', (e) => wrong.push(e.message))
      await look(tab, x, await x.address())
      expect(wrong).toEqual([])
    } finally { await open.close() }
  }
  const adds = async (tab: Tab, title: string) => {
    const form = tab.locator('form').nth(0)
    await form.locator('input').nth(0).fill(title)
    await form.getByRole('button').nth(0).click()
    await until(title, async () => (await tab.locator('main').nth(0).textContent())?.includes(title))
  }
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('where nobody signs in', () => started(TASKS, async (tab, _, at) => {
    await tab.goto(at)
    await adds(tab, 'Buy milk')
    await tab.reload()
    await has(tab, 'Buy milk')
  }), 300000)
  test.skipIf(!process.env.NODE_PATH && !existsSync('/opt/pw-browsers'))('where people sign in: the first link is said, and lets one in', () => started(`A person has a name and an email and an admin flag.
People sign in with their email.
The first person to sign in is an admin.
Only people who are signed in may use this.
Only add a person when I am an admin.
Only invite a person when I am an admin.
Show people as a list with name.
Show a form to add a person with name and email.
Each person has an "Invite" button to invite that person.
`, async (tab, x, at) => {
    await tab.goto(at)
    await has(tab, 'Nobody is here yet')
    const links = () => x.said().match(/http\S+\/given\/enter#\S+/g) ?? []
    await until('the first link', () => links().length)
    await tab.goto(links()[0]!)
    await has(tab, 'You are the first one here')
    await tab.locator('input').nth(0).fill('Ada')
    await tab.locator('input').nth(1).fill('ada@example.com')
    await tab.getByRole('button', { name: 'Start' }).click()
    await has(tab, 'Signed in as Ada')
    await tab.locator('main form input').nth(0).fill('Bob')
    await tab.locator('main form input').nth(1).fill('bob@example.com')
    await tab.locator('main form button').nth(0).click()
    await until('Bob', async () => (await tab.locator('main').nth(0).textContent())?.includes('Bob'))
    await tab.locator('main li, main tr, main article').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).nth(0).click()
    await has(tab, 'This lets someone in as Bob')
    const bob = await tab.locator('.signing input').nth(0).inputValue()
    expect(bob).toStartWith(`${at}given/enter#`) // where the page is, and not where the server is
    await tab.goto(bob)
    await tab.getByRole('button', { name: 'Come in as Bob' }).click()
    await has(tab, 'Signed in as Bob')
  }), 300000)
})

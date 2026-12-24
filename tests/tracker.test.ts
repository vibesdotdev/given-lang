// examples/tracker, a whole app that keeps its things in the browser: used as somebody would, over midnight, without a connection, and with its rules taken out.
import { afterAll, describe, expect, test } from 'bun:test'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { given, program, TARGETS } from './given'
import { dir } from './helpers'
import { browser, type Tab } from './tab'

const HERE = join(import.meta.dir, '../examples/tracker')
const at = dir()
mkdirSync(at, { recursive: true })
for (const f of ['tracker.given', 'tracker.build.given']) cpSync(join(HERE, f), join(at, f))
const text = readFileSync(join(HERE, 'tracker.given'), 'utf8')
const readme = readFileSync(join(HERE, 'README.md'), 'utf8')
const env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS }
const until = async (what: string, done: () => unknown, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(50)) if (await done()) return; throw new Error(`never: ${what}`) }

test('it is written clearly, and all it promises holds', () => {
  for (const f of ['tracker.given', 'tracker.build.given']) expect([f, given(['fmt', f, '--check'], at).code]).toEqual([f, 0])
  const r = given(['check', 'tracker.given'], at)
  expect([r.code, r.out.match(/^(holds|always|BREAKS|GAVE UP)/gm)]).toEqual([0, ['holds', 'always']])
}, 300_000)
test('without one of its rules it says what goes wrong, as the README does', () => {
  const without = dir()
  mkdirSync(without, { recursive: true })
  const said = (text: string) => { writeFileSync(join(without, 'tracker.given'), text); const r = given(['check', 'tracker.given'], without); return [r.code, r.out + r.err] as const }
  const told = [...readme.matchAll(/^```\n((?:BREAKS|tracker\.given:)[^`]*?)\n```/gm)].map((x) => x[1]!)
  expect(told).toHaveLength(2)
  const [cascade, once] = ["Whenever a habit is removed from habits, remove checks with habit equals that habit.\n", /Refuse anything that leaves more than 1 check .*\nWhen statement 9 .*\n/.exec(text)![0]]
  expect(text).toContain(cascade)
  const a = said(text.replace(cascade, 'Show "Without it".\n'))
  expect([a[0], a[1]]).toEqual([1, expect.stringContaining(told[0]!)])
  const b = said(text.replace(once, 'Show "Without it".\nShow "Nor this".\n'))
  expect([b[0], b[1]]).toEqual([1, expect.stringContaining(told[1]!)])
}, 300_000)

const open = await browser()
afterAll(async () => { await open?.close() }, 60_000)
type Clocked = Tab & { clock: { install(o: object): Promise<void>; runFor(ms: number): Promise<void> } }

describe.skipIf(!open)('in a browser, as it is built', () => {
  const out = join(at, 'out/tracker')
  let site: ReturnType<typeof Bun.serve> | undefined
  afterAll(async () => { await site?.stop(true) })
  /** What a host that knows no more than files does, with index.html for an address that is no file. */
  const host = (port = 0) => { site = Bun.serve({ port, hostname: '127.0.0.1', fetch: (r) => { const f = join(out, 'dist', new URL(r.url).pathname); return new Response(Bun.file(/\.\w+$/.test(f) && existsSync(f) ? f : join(out, 'dist/index.html'))) } }); return `http://127.0.0.1:${site.port}` }
  test('it can be used over midnight, and goes on without a connection', async () => {
    expect(given(['add', 'svelte'], at, env).err).toBe('')
    const p = Bun.spawn([program, 'run', 'tracker.given'], { cwd: at, env: { ...process.env, ...env }, stdin: 'ignore', stdout: Bun.file(join(at, 'said')), stderr: 'ignore' })
    try { await until('an address', () => existsSync(join(at, 'said')) && /is at http/.test(readFileSync(join(at, 'said'), 'utf8')), 90_000) } finally { p.kill(9); await p.exited }
    const built = Bun.spawnSync(['npm', 'run', 'build'], { cwd: out, stderr: 'pipe' })
    expect([built.exitCode, built.stderr.toString()]).toEqual([0, expect.not.stringMatching(/error/i)])

    const url = host()
    const tab = (await open!.newPage({ timezoneId: 'Asia/Tokyo' })) as Clocked
    const wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    const button = (name: string) => tab.getByRole('button', { name, exact: true })
    const streak = async (name: string) => /Streak\s*(\d+)/.exec((await tab.locator('li, tr').filter({ hasText: name }).nth(0).textContent())!)?.[1]
    await tab.clock.install({ time: new Date('2028-02-28T21:00:00Z') }) // ten in the evening in Amsterdam
    await tab.goto(`${url}/habits`)
    for (const name of ['Walk', 'Read']) {
      await button('New habit').click()
      await tab.getByRole('textbox', { name: 'Name' }).fill(name)
      await button('Add habit').click()
      await until(name, async () => (await tab.getByRole('link', { name, exact: true }).count()) === 1)
    }
    await tab.getByRole('link', { name: 'Walk', exact: true }).click()
    expect(await tab.evaluate(() => location.href)).toBe(`${url}/habits/1`)
    const add = async (day: string) => { await tab.locator('input[type=date]').fill(day); await button('Add check').click() }
    await add('2028-02-27')
    await add('2028-02-27')
    await until('a second one refused', async () => (await tab.locator('main').textContent())!.includes('That day is done already.'))
    await add('2028-02-29')
    await until('tomorrow refused', async () => (await tab.locator('main').textContent())!.includes('That day still has to come.'))
    await tab.getByRole('link', { name: 'Today', exact: true }).click()
    expect(await streak('Walk')).toBe('1') // yesterday, as today isn't over
    await button('Done').nth(0).click()
    expect([await streak('Walk'), await button('Done').count(), await button('Take back').count()]).toEqual(['2', 1, 1])

    // From here on nobody answers: not the host, nor anyone else.
    await tab.evaluate(async () => { await navigator.serviceWorker.ready })
    await site!.stop(true)
    expect(await fetch(url).then(() => 'answers', () => 'nobody')).toBe('nobody')
    await tab.reload()
    expect([await streak('Walk'), await button('Take back').count()]).toEqual(['2', 1])
    await tab.goto(`${url}/habits/1`)
    expect(await tab.title()).toContain('Walk')
    await tab.goto(`${url}/`)
    await tab.clock.runFor(2 * 3_600_000 + 1000) // midnight in Amsterdam, on a 29th of February
    await until('a new day', async () => (await button('Done').count()) === 2)
    expect(await streak('Walk')).toBe('2')
    await button('Done').nth(0).click()
    expect(await streak('Walk')).toBe('3')
    await tab.reload()
    expect(await streak('Walk')).toBe('3')

    // A new version is there the time after somebody opens the app with a connection.
    const index = join(out, 'dist/index.html')
    writeFileSync(index, readFileSync(index, 'utf8').replace('</body>', '<p id="newer"></p></body>'))
    const offline = join(out, 'dist/offline.js')
    writeFileSync(offline, readFileSync(offline, 'utf8').replace(/given [0-9a-f]{16}/, 'given 0123456789abcdef'))
    host(Number(new URL(url).port))
    // Opened once and then again, as people do: with every page that opens, a browser waits a little longer before it asks for a new version.
    await tab.goto(`${url}/`)
    await until('the new version', () => tab.evaluate(async () => (await caches.keys()).join() === 'given 0123456789abcdef'), 60_000)
    await tab.goto(`${url}/`)
    expect(await tab.locator('#newer').count()).toBe(1)
    expect([await streak('Walk'), await tab.evaluate(async () => (await caches.keys()).join())]).toEqual(['3', 'given 0123456789abcdef'])
    expect(wrong).toEqual([])
    await tab.close()
  }, 600_000) // 14 s of processor time, and room for a machine that is busy
})

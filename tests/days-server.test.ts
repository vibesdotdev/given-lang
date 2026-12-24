// Whose midnight it is when a server has the rules: there is one clock, that of the server, every open page sees what it brings, and a server
// that was off goes through the days it missed before it answers anyone. The clock is tests/clock.mjs.
import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { given, TARGETS } from './given'
import { dir } from './helpers'

const APP = `An issue has a title and a due date.
A note has a title and a day date.
Today is the day in "Europe/Amsterdam".
Get issues whose due is before today as late issues.
Whenever an issue is added to late issues, add a note with title equals that issue's title and day equals today.
Get the number of late issues as late in all.
Show late in all.
Show late issues as a list with title and due.
Show notes as a list with title and day.
Show a form to add an issue with title and due.
Show a search box for late issues by title and due.
`
const at = dir()
const out = join(at, 'out/app')
beforeAll(() => {
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), APP)
  writeFileSync(join(at, 'app.build.given'), 'Build the page with Svelte.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n')
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: TARGETS })
  for (const t of ['typescript', 'svelte']) expect(says('add', t).err).toBe('')
  const built = says('build', 'app.given')
  expect(built.out + built.err).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
  // As server.mjs starts it, which "given run" writes.
  writeFileSync(join(out, 'start.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(path + '.ts', from) } } })
const { serve } = await import('./typescript/serve.ts')
await serve({ port: Number(process.argv[2]), file: process.argv[3] })
`)
}, 180_000)

const running: { kill(signal?: number): void; exited: Promise<number> }[] = []
const end = async () => { for (const p of running.splice(0)) { p.kill(9); await p.exited } }
afterEach(end)
const until = async (what: string, done: () => unknown, ms = 20_000) => { for (const stop = Date.now() + ms; Date.now() < stop; await Bun.sleep(20)) if (await done()) return; throw new Error(`never: ${what}`) }
type View = { world: Record<string, { id: number; title: string; due?: string; day?: string }[]>; sets: Record<string, number[]>; numbers: Record<string, number> }
let files = 0
/** What time it is for the server. */
const clock = join(at, 'clock')
const is = (when: string) => writeFileSync(clock, when)
async function started(file: string) {
  const port = await new Promise<number>((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)) }) })
  // Where the machine is has nothing to do with it.
  const p = Bun.spawn(['node', '--import', resolve('tests/clock.mjs'), 'start.mjs', String(port), file], { cwd: out, stdout: 'ignore', stderr: 'pipe', env: { ...process.env, TZ: 'Pacific/Kiritimati', GIVEN_CLOCK: clock } })
  running.push(p)
  const url = `http://127.0.0.1:${port}`
  const first: View[] = []
  await until('a server', async () => { if (p.exitCode !== null) throw new Error(await new Response(p.stderr).text()); return fetch(`${url}/given/view`).then(async (r) => first.push(((await r.json()) as { view: View }).view), () => false) })
  const ask = async (what: object) => (await fetch(`${url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what }) })).json() as Promise<{ done?: true }>
  /** A page that is open: all it was told, the last of it last. */
  const page = () => {
    const told: View[] = []
    void (async () => {
      let text = ''
      for await (const part of (await fetch(`${url}/given/changes`)).body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) {
        const all = (text + part).split('\n\n')
        text = all.pop()!
        for (const x of all) if (x.startsWith('data: {')) told.push(JSON.parse(x.slice(6)).view)
      }
    })().catch(() => {})
    return told
  }
  return { first: first[0]!, page, add: (title: string, due: string) => ask({ do: 'add', set: 'issues', with: { title, due } }) }
}
const notes = (v: View) => v.world.notes!.map((n) => `${n.title} ${n.day}`)

describe('midnight on a server', () => {
  test('comes once, by its own clock in the place that was said, and every open page sees it without asking', async () => {
    is('2028-02-28T12:00:00Z')
    const s = await started(join(at, `${++files}.sqlite`))
    const pages = [s.page(), s.page(), s.page()]
    expect((await s.add('Rent', '2028-02-28')).done).toBe(true)
    await until('the issue', () => pages.every((p) => p.length))
    expect(pages.map((p) => p.at(-1)!.numbers['late in all'])).toEqual([0, 0, 0])
    is('2028-02-28T22:59:30Z')
    await Bun.sleep(300)
    expect(pages.map((p) => p.at(-1)!.numbers['late in all'])).toEqual([0, 0, 0]) // half a minute before
    is('2028-02-28T23:00:00Z')
    await until('midnight', () => pages.every((p) => p.at(-1)!.numbers['late in all'] === 1), 5000)
    for (const p of pages) expect(notes(p.at(-1)!)).toEqual(['Rent 2028-02-29'])
    // What day it is isn't told to a page that doesn't show it.
    expect(JSON.stringify(pages[0]!.at(-1))).not.toContain('"today"')
  }, 60_000)
  test('leaves nothing to the page: it has no clock, and no rule about days', () => {
    const page = readdirSync(join(out, 'svelte'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|svelte)$/.test(f))
    expect(page.length).toBeGreaterThan(5)
    for (const f of page) expect([f, /startClock|calendar\(|today\.rows|new Date|Date\.now/.exec(readFileSync(join(out, 'svelte', f), 'utf8'))?.[0]]).toEqual([f, undefined])
  })
  test('that went by while it was off comes before the first answer, day by day and once', async () => {
    const file = join(at, `${++files}.sqlite`)
    is('2028-02-27T12:00:00Z')
    const s = await started(file)
    await s.add('Rent', '2028-02-28')
    await s.add('Gas', '2028-03-01')
    await s.add('Later', '2028-03-20')
    await end() // killed, and not asked to stop
    is('2028-03-05T12:00:00Z')
    const week = ['Rent 2028-02-29', 'Gas 2028-03-02']
    expect(notes((await started(file)).first)).toEqual(week)
    await end()
    expect(notes((await started(file)).first)).toEqual(week)
    await end()
    is('2028-03-01T12:00:00Z') // a clock that was put back brings nothing back
    const back = await started(file)
    expect([notes(back.first), back.first.numbers['late in all']]).toEqual([week, 2])
  }, 60_000)
})

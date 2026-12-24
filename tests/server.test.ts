// A page made with one target, and a server made with another: what is built, what the server keeps, refuses and tells, and what goes wrong.
import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { copied, given, program } from './given'
import { dir } from './helpers'

const SHOP = `A person has a name.
A repair has a bike, a damage, a price number and a done flag.
A repair belongs to a person.
Whenever a repair is added, mark that repair as not done.
Get repairs with done equals false as open repairs.
Get the number of open repairs as waiting.
Get the total price of repairs as takings.
Refuse anything that leaves more than 3 open repairs.
Whenever a person is removed, remove repairs with person equals that person.
Show the waiting.
Show the takings.
Show people as a list with name.
Show open repairs as a list with bike, price and person.
Show a form to add a person with name.
Show a form to add a repair with bike, price and person.
Show a form to change an open repair with bike and price.
Each repair in open repairs has a "Finish" button to mark that repair as done.
Each repair in open repairs has a "Scrap" button to remove that repair.
`
/** Fewer things to try, for what is found out at once or not at all. */
const LITTLE = SHOP.replace('a damage, a price number and', 'and').replace('a bike, and', 'a bike and').replace(/^.*(takings|to change an|Scrap).*\n/gm, '').replaceAll('bike, price and person', 'bike and person').replace('more than 3', 'more than 1')
const MADE = 'Build the page with Small.\nBuild the server with TypeScript.\nKeep everything in SQLite.\n'
const put = (at: string, files: Record<string, string>) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) } }

/** A target for pages that has nothing to install. It says what the page has, and hands on what is asked of the server. */
const SMALL = {
  'shelf/small/target.json': JSON.stringify({ name: 'small', version: '0.1.0', form: 4, can: ['rules', 'pages', 'running'], on: { typescript: { version: '0.1', at: 'logic' } }, patterns: 'patterns', files: [{ write: 'page.txt', by: 'page' }], needs: [{ program: 'node', least: '18' }],
    run: { files: [{ write: 'start.mjs', copy: 'start.mjs' }], start: ['node', './start.mjs', '«port»', '«server»'], address: 'http://127.0.0.1:«port»/', reloads: true } }),
  'shelf/small/patterns/page.txt': '«each p in page.pieces»«p.label»\n«end»',
  'shelf/small/start.mjs': `import { readFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
const [port, server] = process.argv.slice(2)
process.stdin.on('end', () => process.exit()).resume()
createServer((q, r) => q.url.startsWith('/given/') ? q.pipe(request(server + q.url, { method: q.method, headers: q.headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r) }).on('error', () => r.writeHead(502).end())) : r.end(readFileSync('small/page.txt'))).listen(Number(port), '127.0.0.1')
`,
}
function place(text = SHOP, made = MADE, more: Record<string, string> = {}) {
  const at = dir()
  put(at, { 'app.given': text, 'app.build.given': made, ...SMALL })
  copied(resolve('targets/typescript'), join(at, 'shelf/typescript'))
  copied(resolve('targets/svelte'), join(at, 'shelf/svelte'))
  put(at, more)
  const env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: join(at, 'shelf') }
  const says = (...words: string[]) => given(words, at, env)
  for (const t of ['typescript', 'small', 'svelte']) expect(says('add', t).err).toBe('')
  return { at, env, says }
}
const running: { kill(signal?: number): void; exited: Promise<number> }[] = []
const end = async () => { for (const p of running.splice(0)) { p.kill(9); await p.exited } }
const until = async (what: string, done: () => unknown, ms = 30000) => { for (const stop = Date.now() + ms; Date.now() < stop; await Bun.sleep(30)) if (await done()) return; throw new Error(`never: ${what}`) }
const free = () => new Promise<number>((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)) }) })

type Said = { done?: true; refused?: string; gone?: string; cannot?: string; failed?: string; view: { world: Record<string, { id: number; [f: string]: unknown }[]>; sets: Record<string, number[]>; numbers: Record<string, number> } }
const talk = (at: string) => {
  const ask = async (what: object, once: string = crypto.randomUUID(), headers: Record<string, string> = {}) => { const r = await fetch(`${at}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ ask: what, once }) }); return { status: r.status, ...((await r.json()) as Said) } }
  return { ask, add: (set: string, what: object) => ask({ do: 'add', set, with: what }), press: (button: string, id?: number) => ask({ do: 'press', button, id }), view: async () => ((await (await fetch(`${at}/given/view`)).json()) as Said).view }
}
/** The server alone, as it is started from its folder. */
async function started(at: string, how: string[] = ['node', 'server.mjs']) {
  const port = await free()
  const p = Bun.spawn([...how, String(port), '--data', '../../app.data'], { cwd: join(at, 'out/app'), stdout: 'ignore', stderr: 'pipe' })
  running.push(p)
  const url = `http://127.0.0.1:${port}`
  await until('a server', async () => { if (p.exitCode !== null) throw new Error(await new Response(p.stderr).text()); return fetch(`${url}/given/view`).then(() => true, () => false) })
  return { url, ...talk(url) }
}

describe('a server in TypeScript', () => {
  let shop: ReturnType<typeof place>
  let built: ReturnType<ReturnType<typeof place>['says']>
  beforeAll(() => { shop = place(); built = shop.says('build', 'app.given') }, 120_000)
  afterEach(end)

  test('is built beside a page, and together they are held to the sentences', () => {
    expect(built.out + built.err).toMatch(/together/)
    expect(built.out).toMatch(/together they behave as the sentences say in all \d+ changes tried/)
    for (const f of ['small/page.txt', 'small/logic/given.ts', 'typescript/serve.ts', 'typescript/who.ts']) expect([f, existsSync(join(shop.at, 'out/app', f))]).toEqual([f, true])
    expect(existsSync(join(shop.at, 'out/app/small/logic/rules'))).toBe(false) // the page decides nothing
    const again = shop.says('build', 'app.given')
    expect(again.out).toMatch(/0 written/)
  }, 120_000)

  test('and its page are started by "given run", and a new sentence keeps what there is', async () => {
    const p = Bun.spawn([program, 'run', 'app.given'], { cwd: shop.at, env: { ...process.env, ...shop.env }, stdin: 'ignore', stdout: Bun.file(join(shop.at, 'said')), stderr: Bun.file(join(shop.at, 'wrong')) })
    running.push(p)
    const said = () => readFileSync(join(shop.at, 'said'), 'utf8') + readFileSync(join(shop.at, 'wrong'), 'utf8')
    await until('an address', () => { if (p.exitCode !== null) throw new Error(said()); return /is at http/.test(said()) }, 60_000)
    const at = /is at (http\S+)\//.exec(said())![1]!
    const s = talk(at)
    expect(await (await fetch(at)).text()).toContain('Add person')
    expect((await s.ask({ do: 'add', set: 'people', with: { name: 'Eve' } }, 'a', { origin: at })).done).toBe(true) // as a browser does, by way of the page's address
    expect((await s.add('people', { name: 'Ada' })).view.world.people).toHaveLength(2)
    appendFileSync(join(shop.at, 'app.given'), 'Each person in people has a "Forget" button to remove that person.\n')
    await until('a server that knows the button', async () => { await Bun.sleep(500); return (await s.press('forget person', 1).catch(() => undefined))?.done }, 150_000)
    expect((await s.view()).world.people!.map((r) => r.name)).toEqual(['Ada'])
  }, 240_000)

  test('adds, refuses in the words of the sentences, and does nothing twice', async () => {
    const s = await started(shop.at)
    const [ada] = (await s.view()).world.people!
    const one = { do: 'add', set: 'repairs', with: { bike: 'Red', price: 5, person: ada!.id } }
    expect((await s.ask(one, 'x')).done).toBe(true)
    expect((await s.ask(one, 'x')).done).toBe(true) // asked again, as the answer got lost
    expect((await s.view()).numbers).toEqual({ waiting: 1, takings: 5 })
    for (const bike of ['Blue', 'Green']) expect((await s.add('repairs', { bike, price: 1, person: ada!.id })).done).toBe(true)
    expect(await s.add('repairs', { bike: 'Black', price: 1, person: ada!.id })).toMatchObject({ status: 409, refused: "There can't be more than 3 open repairs." })
    const [red] = (await s.view()).sets['open repairs']!
    expect((await s.ask({ do: 'set', set: 'repairs', id: red, with: { bike: 'Pink', price: 6 } })).view.world.repairs!.find((r) => r.id === red)).toMatchObject({ bike: 'Pink', price: 6 }) // the form to change one
    expect((await s.press('finish repair', red)).view.numbers.waiting).toBe(2)
    expect(await s.press('finish repair', red)).toMatchObject({ status: 409, gone: 'That is no longer there.' }) // the page doesn't show it any more
  }, 60_000)

  test('only sends what the page shows, and only does what the page has something for', async () => {
    const s = await started(shop.at)
    const view = await s.view()
    expect(JSON.stringify(view)).not.toMatch(/damage|done/)
    expect(view.world.repairs!.map((r) => r.id).sort()).toEqual([...view.sets['open repairs']!].sort()) // and not the finished one
    const id = view.sets['open repairs']![0]!
    for (const [what, ask] of Object.entries({
      'a field with no box': { do: 'set', set: 'repairs', id, with: { done: true } }, 'a field the form leaves out': { do: 'add', set: 'repairs', with: { damage: 'x' } }, 'a list without a box': { do: 'set', set: 'people', id: 1, with: { name: 'x' } },
      'a button there is not': { do: 'press', button: 'toString' }, 'what is in every object': { do: 'add', set: 'people', with: { constructor: 1 } }, 'a word for a number': { do: 'add', set: 'repairs', with: { price: '5' } }, 'half a cent too much': { do: 'add', set: 'repairs', with: { price: 2 ** 53 } }, nothing: null,
    })) expect([what, (await s.ask(ask as object)).status]).toEqual([what, 400])
  }, 60_000)

  // A page can have a button off that would change nothing for this one. It only does where the page shows that anyway: nobody would guess that
  // a "Packed" button makes the stage of an order known. The page made with Svelte is the one that has them off, and it lets the server look for things.
  describe('sends the same with a button that sets something as without', () => {
    const ORDERS = 'An order has a customer, a paid flag and a stage of new, packed or sent.\nShow orders as a list with customer.\nShow a form to add an order with customer.\n'
    const BUTTONS = 'Each order has a "Packed" button to set stage of that order to "packed".\nEach order has an "Unpaid" button to set paid of that order to false.\n'
    const sent = async (text: string, page: string, look = '') => {
      const { at, says } = place(text, MADE.replace('Small', page))
      const r = says('build', 'app.given')
      expect(r.err).toBe('')
      writeFileSync(join(at, 'out/app/alone.mjs'), `import * as module from 'node:module'
module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch { return next(path + '.ts', from) } } })
const { serve } = await import('./typescript/serve.ts')
await serve({ port: Number(process.argv[2]), file: ':memory:', page: '.' })
`)
      const s = await started(at, ['node', 'alone.mjs'])
      expect((await s.add('orders', { customer: 'Mo' })).done).toBe(true)
      return { at, s, view: async () => ((await (await fetch(`${s.url}/given/view${look}`)).json()) as Said).view }
    }
    for (const [how, page, more, look] of [['a whole list', 'Small', '', ''], ['a whole list, for a page that has buttons off', 'Svelte', '', ''], ['what is on the screen', 'Svelte', 'Show 3 orders at a time.\n', `?look=${encodeURIComponent('{"parts":{"orders":{"search":"","by":{},"sort":"","shown":3}}}')}`]] as const) test(how, async () => {
      const without = await sent(ORDERS + more, page, look)
      const shown = await without.view()
      expect(shown.world.orders).toEqual([{ id: 1, customer: 'Mo' }])
      const { at, s, view } = await sent(ORDERS + more + BUTTONS, page, look)
      expect(await view()).toEqual(shown)
      expect((await s.press('packed order', 1)).done).toBe(true)
      expect(await view()).toEqual(shown)
      if (page === 'Svelte') expect(readFileSync(join(at, 'out/app/svelte/Orders.svelte'), 'utf8')).not.toContain('aria-disabled')
    }, 240_000)
  })

  test('answers no other site, and no other name for this computer', async () => {
    const s = await started(shop.at)
    const add = { do: 'add', set: 'people', with: { name: 'Mallory' } }
    expect(await s.ask(add, 'a', { origin: 'https://example.com' })).toMatchObject({ status: 403 })
    expect(await s.ask(add, 'b', { 'sec-fetch-site': 'cross-site' })).toMatchObject({ status: 403 })
    expect(await s.ask(add, 'c', { host: 'example.com' })).toMatchObject({ status: 403 })
    expect((await fetch(`${s.url}/given/ask`, { method: 'POST', body: JSON.stringify({ ask: add }) })).status).toBe(415) // what a form of another site can send
    expect((await fetch(`${s.url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: `"${'x'.repeat(2 << 20)}"` }).then((r) => r.status, () => 413))).toBe(413)
    expect((await fetch(`${s.url}/given/view?as=2`).then((r) => r.json()) as { view: { me: number } }).view.me).toBe(0) // nobody says who they are
    expect(JSON.stringify(await s.view())).not.toContain('Mallory')
  }, 60_000)

  test('tells every open page', async () => {
    const s = await started(shop.at)
    const stop = new AbortController()
    let heard = ''
    void (async () => { for await (const part of (await fetch(`${s.url}/given/changes`, { signal: stop.signal })).body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) heard += part })().catch(() => {})
    await until('what there is', () => heard.includes('"view"'))
    await s.add('people', { name: 'Bob' })
    await until('Bob', () => heard.includes('Bob'), 2000)
    const so = heard.length
    await s.press('scrap repair', 9999)
    await Bun.sleep(200)
    expect(heard.length).toBe(so) // nothing changed, so nothing is said
    stop.abort()
  }, 60_000)

  test('what people put in it is not in "out", and stays when that goes away', async () => {
    expect(readFileSync(join(shop.at, 'said'), 'utf8')).toContain('What people put in it is kept in app.data/, and never in out/.')
    expect([existsSync(join(shop.at, 'app.data/app.sqlite')), existsSync(join(shop.at, 'out/app/app.sqlite')), readFileSync(join(shop.at, 'app.data/.gitignore'), 'utf8')]).toEqual([true, false, expect.stringMatching(/kept in this folder[^]*\n\*\n/)])
    const before = await (await started(shop.at)).view()
    await end()
    const server = readFileSync(join(shop.at, 'out/app/server.mjs'), 'utf8')
    rmSync(join(shop.at, 'out'), { recursive: true })
    expect(shop.says('build', 'app.given').err).toBe('')
    writeFileSync(join(shop.at, 'out/app/server.mjs'), server) // which "given run" makes again
    expect(await (await started(shop.at)).view()).toEqual(before)
    await end()
    // It was kept in out/ once. That is found, also what was only in the journal.
    for (const f of ['app.sqlite', 'app.sqlite-wal']) if (existsSync(join(shop.at, 'app.data', f))) renameSync(join(shop.at, 'app.data', f), join(shop.at, 'out/app', f))
    rmSync(join(shop.at, 'app.data/app.sqlite-shm'), { force: true })
    expect(await (await started(shop.at)).view()).toEqual(before)
  }, 150_000)

  for (const how of [['node'], ['bun']]) test(`keeps everything, and never uses an id again, with ${how}`, async () => {
    const x = await started(shop.at, [...how, 'server.mjs'])
    const before = await x.view()
    await x.add('repairs', { bike: 'Last', price: 2, person: 2 })
    const last = Math.max(...(await x.view()).sets['open repairs']!)
    expect((await x.press('scrap repair', last)).done).toBe(true)
    await end() // killed, and not asked to stop
    const y = await started(shop.at, [...how, 'server.mjs'])
    expect(await y.view()).toEqual(before)
    await y.add('repairs', { bike: 'Next', price: 2, person: 2 })
    const next = Math.max(...(await y.view()).sets['open repairs']!)
    expect(next).toBeGreaterThan(last)
    await y.press('scrap repair', next)
  }, 60_000)

  test('says of a number that it is not whole, or that it is too big, whichever is so', async () => {
    const s = await started(shop.at)
    const add = async (json: string) => { const r = await fetch(`${s.url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: `{"ask":{"do":"add","set":"repairs","with":{"price":${json}}},"once":"${crypto.randomUUID()}"}` }); return [json, r.status, ((await r.json()) as Said).cannot] }
    for (const x of ['1.5', '"3"', 'null', 'true']) expect(await add(x)).toEqual([x, 400, 'Numbers here are whole, such as 1 or 2.'])
    for (const x of ['1e21', '9007199254740992', '-9007199254740992']) expect(await add(x)).toEqual([x, 400, 'That makes a number too big to go on with.'])
    expect(await add('NaN')).toEqual(['NaN', 400, 'That is not JSON.'])
  }, 60_000)

  test('refuses a sum that is too big to be right', async () => {
    const s = await started(shop.at)
    for (const id of (await s.view()).sets['open repairs']!) await s.press('scrap repair', id)
    expect((await s.add('repairs', { bike: 'Gold', price: Number.MAX_SAFE_INTEGER, person: 2 }))).toMatchObject({ refused: 'That makes a number too big to go on with.' }) // with the finished one
  }, 60_000)

  test('and its page are TypeScript without a mistake', () => {
    put(shop.at, { 'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'esnext', module: 'preserve', strict: true, noUncheckedIndexedAccess: true, noUnusedLocals: true, lib: ['esnext', 'dom', 'dom.iterable'], types: ['node'], typeRoots: [resolve('node_modules/@types')], noEmit: true }, include: ['out/app/typescript/**/*.ts', 'out/app/small/logic/**/*.ts'] }) })
    const p = Bun.spawnSync([process.execPath, 'x', '--package', 'typescript@6.0.3', 'tsc', '-p', shop.at])
    expect(p.stdout.toString()).toBe('')
  }, 120_000)
})

describe('what is not held to the sentences', () => {
  const lies: [string, string, string, string, RegExp][] = [
    ['a server that forgets to refuse', 'files/serve.ts', '{ refused: refusal.value, statement: refusal.statement }', '{ done: true }', /repair \d is added .* expected it to be refused/],
    ['a page that adds something else', 'files/asks.ts', "{ do: 'add', set: this.name, with: this.said(values) }", "{ do: 'add', set: this.name, with: {} }", /repair 1 is added .* but it is refused/],
    ['a server that sends too few', 'files/who.ts', 'all.some((s) => s.has(r.id))', 'r.id < 2', /expected open repairs to be 2, got/],
  ]
  for (const [what, file, from, to, why] of lies) test(`${what} is found, and nothing is written`, () => {
    const text = readFileSync(resolve('targets/typescript', file), 'utf8')
    expect(text).toContain(from)
    const x = place(LITTLE, MADE, { [`shelf/typescript/${file}`]: text.replace(from, to) })
    const r = x.says('build', 'app.given')
    expect(r.err).toMatch(why)
    expect([r.code, existsSync(join(x.at, 'out/app/typescript')), existsSync(join(x.at, 'out/app/small'))]).toEqual([1, false, false])
  }, 120_000)
  test('parts that nothing puts together yet are said, and nothing is written', () => {
    const x = place(LITTLE, `${MADE}Build the "Finish" button on the server with Small.\n`)
    expect(x.says('build', 'app.given').err).toMatch(/yet/)
    const y = place(LITTLE, 'Build the server with TypeScript.\n')
    expect(y.says('build', 'app.given').err).toMatch(/A server is asked by a page/)
    for (const z of [x, y]) expect(existsSync(join(z.at, 'out'))).toBe(false)
  }, 60_000)
})

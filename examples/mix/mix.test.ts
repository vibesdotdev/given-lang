// The whole repair shop, in two browsers: bun test examples/mix/mix.test.ts, after bun examples/mix/start.ts --only-build
// What does a button in TypeScript is replaced by ones that do it wrong, to see that none of them can get around a sentence.

import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hold } from './hold'
import { build, start } from './start'

const built = join(import.meta.dir, 'built')
const dir = mkdtempSync(join(tmpdir(), 'given-mix-test-'))
const root = Bun.spawnSync(['npm', 'root', '-g']).stdout.toString().trim()
const { chromium } = createRequire(`${root}/x.js`)('playwright')
let browser: any
let port = 4340

type App = { server: Bun.Subprocess; url: string; stop: () => Promise<void> }
/** The app as it was built, but with this in the place of what does "Collected" in TypeScript, if anything. */
async function open(name: string, instead = '', more: string[] = []): Promise<App> {
  const out = join(dir, `${name}-${port}`)
  for (const what of ['site', 'desk']) { if (!existsSync(out)) cpSync(join(built, 'errands'), join(out, 'errands'), { recursive: true }); symlinkSync(join(built, what), join(out, what)) }
  if (instead) writeFileSync(join(out, 'errands/serve.ts'), `const back = process.argv[2]!
const errand = (ticket: string, of: unknown[]) => fetch(back + '/given/errand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket, of }) }).then((r) => r.json())
const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) { const { ticket, id } = (await request.json()) as any; ${instead} } })
console.log('Ready on ' + server.url)
`)
  return start(out, port++, [`--db=${join(dir, `${name}.db`)}`, ...more])
}
const ask = (app: App, what: object, once = ''): Promise<any> => fetch(`${app.url}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what, once }) }).then((r) => (r.status === 502 ? { failed: 'Nobody does that now.' } : r.json())) as any
const view = async (app: App) => ((await (await fetch(`${app.url}/given/view`)).json()) as any).view
const customer = { do: 'add', set: 'customers', with: { name: 'Ann', phone: '1' } }
const repair = { do: 'add', set: 'repairs', with: { customer: 1, bike: 'Red', problem: 'Flat' } }
const start_ = 0, finish = 1, collected = 2
/** Two repairs: the first is ready, and the second waits. */
const busy = async (app: App) => { for (const x of [customer, repair, repair, { do: 'press', button: start_, id: 1 }, { do: 'press', button: finish, id: 1 }]) expect(await ask(app, x)).toHaveProperty('done') }

beforeAll(async () => { browser = await chromium.launch() })
afterAll(async () => { await browser?.close(); rmSync(dir, { recursive: true }) })

test('two people at two pages', async () => {
  let app = await open('two')
  try {
    const wrong: string[] = []
    const page = async () => { const p = await (await browser.newContext()).newPage(); p.on('pageerror', (e: Error) => wrong.push(e.message)); await p.goto(app.url); return p }
    const [one, two] = [await page(), await page()]

    // The form is in Blood, and the list beside it on the other page hears of it.
    const add = one.getByRole('form', { name: 'Add customer' })
    for (const [name, phone] of [['Zoe', '1'], ['éva', '2'], ['<b>Bob</b>', '3']]) {
      await add.getByLabel('Name').fill(name)
      await add.getByLabel('Phone').fill(phone)
      await two.getByLabel('Problem').fill('Typed, and not sent yet') // news of others takes nothing away
      await add.getByRole('button').click()
      await two.getByRole('region', { name: 'Customers' }).getByText(name, { exact: true }).waitFor()
      await one.waitForFunction(() => !(document.querySelector('[data-field=name]') as HTMLInputElement).value) // the other page can hear of it first
    }
    expect(await two.getByLabel('Problem').inputValue()).toBe('Typed, and not sent yet')
    const customers = two.getByRole('region', { name: 'Customers' }).getByRole('listitem')
    expect(await customers.locator('span').allTextContents()).toEqual(['<b>Bob</b>', 'éva', 'Zoe']) // by name, as people in this language sort

    // The form is in Svelte, and its list of customers comes over the same seam.
    const work = two.getByRole('form', { name: 'Add repair' })
    for (const bike of ['One', 'Two', 'Three']) {
      await work.getByLabel('Customer').selectOption({ label: 'éva' })
      await work.getByLabel('Bike').fill(bike)
      await work.getByRole('button').click()
      await one.getByRole('region', { name: 'Waiting repairs' }).getByText(bike).waitFor()
    }
    // Two are started, on two pages, and a third can't be.
    await one.getByRole('region', { name: 'Waiting repairs' }).getByRole('button').first().click()
    await one.getByRole('region', { name: 'Repairs in progress' }).getByText('One').waitFor()
    await two.getByRole('region', { name: 'Waiting repairs' }).getByRole('button').first().click()
    await two.getByRole('region', { name: 'Repairs in progress' }).getByText('Two').waitFor()
    await one.getByRole('region', { name: 'Waiting repairs' }).getByRole('button').first().click()
    await one.getByRole('alert').getByText("There can't be more than 2 repairs in progress.").waitFor()

    // The button that is done in Blood on the page is refused in the words of the sentences.
    await customers.filter({ hasText: 'éva' }).getByRole('button', { name: 'Remove' }).click()
    await two.getByRole('alert').getByText('A customer can only be removed when they have no repairs.').waitFor()

    // "Collected" is done in TypeScript, and both pages hear of it.
    await one.getByRole('region', { name: 'Repairs in progress' }).getByRole('button', { name: 'Finish' }).first().click()
    await two.getByRole('region', { name: 'Repairs to collect' }).getByRole('button', { name: 'Collected' }).click()
    await one.getByRole('region', { name: 'Repairs to collect' }).getByText('Nothing here.').waitFor()
    expect((await view(app)).things.repairs.map((r: any) => r.bike)).toEqual(['Two', 'Three'])

    // It is all still there when the server starts again, and the pages go on by themselves.
    const before = await view(app)
    await app.stop()
    port--
    rmSync(join(dir, `two-${port}`), { recursive: true })
    app = await open('two')
    expect(await view(app)).toEqual(before)
    await ask(app, { ...customer, with: { name: 'Late', phone: '4' } })
    await one.getByRole('region', { name: 'Customers' }).getByText('Late', { exact: true }).waitFor({ timeout: 15000 })
    // An id is never used again, not even that of the last one after a restart.
    expect((await view(app)).things.customers.map((c: any) => c.id)).toEqual([1, 2, 3, 4])
    expect(wrong).toEqual([])
  } finally { await app.stop() }
}, 60000)

const cheats: Record<string, { does: string; says?: string; left: number[]; stays?: boolean }> = {
  'removes one that is not ready': { does: "await errand(ticket, [{ do: 'remove', set: 'repairs', id: 2 }]); return new Response('{}')", says: 'A repair can only be removed when its stage is ready.', left: [1, 2] },
  'removes the right one and one that is not ready': { does: "await errand(ticket, [{ do: 'remove', set: 'repairs', id }, { do: 'remove', set: 'repairs', id: 2 }]); return new Response('{}')", says: 'A repair can only be removed when its stage is ready.', left: [1, 2] },
  'changes what it was not asked to': { does: "await errand(ticket, [{ do: 'set', set: 'repairs', id: 2, with: { stage: 'ready' } }]); return new Response('{}')", left: [1, 2] },
  'removes a customer': { does: "await errand(ticket, [{ do: 'remove', set: 'customers', id: 1 }]); return new Response('{}')", left: [1, 2] },
  'says that it did it, and did not': { does: 'return Response.json({ done: true, run: "x", turn: 99, view: { things: {}, sets: {}, numbers: {} } })', left: [1, 2] },
  'asks twice with one ticket': { does: "const [a] = await Promise.all([errand(ticket, [{ do: 'remove', set: 'repairs', id }]), errand(ticket, [{ do: 'remove', set: 'repairs', id: 2 }])]); return new Response('{}')", left: [2], stays: true },
  'makes up a ticket': { does: "await errand('0'.repeat(32), [{ do: 'remove', set: 'repairs', id }]); return new Response('{}')", left: [1, 2] },
  'stops with an error': { does: "throw new Error('Oh no')", left: [1, 2] },
  'stops altogether': { does: 'process.exit(1)', left: [1, 2] },
}
for (const [name, { does, says, left, stays }] of Object.entries(cheats)) {
  test(`TypeScript that ${name}`, async () => {
    const app = await open(name.replace(/\W+/g, '-'), does)
    try {
      await busy(app)
      const before = await view(app)
      const answer = await ask(app, { do: 'press', button: collected, id: 1 })
      const after = await view(app)
      expect(after.things.repairs.map((r: any) => r.id)).toEqual(left)
      if (stays) return expect(answer.done).toBe(true)
      expect(after).toEqual(before)
      expect(answer.done).toBeUndefined()
      if (says) expect(answer.refused).toBe(says)
      else expect(answer.failed ?? answer.cannot).toBeString()
    } finally { await app.stop() }
  }, 40000)
}

test('TypeScript that takes for ever, or whose answer gets lost', async () => {
  const app = await open('late', "if (id === 3) return new Promise(() => {}); await errand(ticket, [{ do: 'remove', set: 'repairs', id }]); throw new Error('Lost')")
  try {
    await busy(app)
    for (const x of [repair, { do: 'press', button: start_, id: 3 }, { do: 'press', button: finish, id: 3 }]) await ask(app, x)
    const never = ask(app, { do: 'press', button: collected, id: 3 }).catch(() => {})
    expect(await ask(app, { ...customer, with: { name: 'Bob', phone: '2' } })).toHaveProperty('done') // nobody else waits for it
    // It was done, and nobody heard of it. Asking again says so, and does nothing twice.
    const [first, again] = [await ask(app, { do: 'press', button: collected, id: 1 }, 'a'), await ask(app, { do: 'press', button: collected, id: 1 }, 'a')]
    expect(first.view.things.repairs.map((r: any) => r.id)).toEqual([2, 3])
    expect(again).toEqual(first)
    await app.stop()
    await never
  } finally { await app.stop() }
}, 40000)

test('only what is on the page can be asked for, and only by it', async () => {
  const app = await open('asked')
  try {
    await busy(app)
    const before = await view(app)
    expect(JSON.stringify(before)).not.toContain('stage') // the page never shows it, so it isn't sent
    for (const x of [
      { do: 'remove', set: 'repairs', id: 1 }, { do: 'set', set: 'repairs', id: 2, with: { stage: 'ready' } }, { do: 'add', set: 'repairs', with: { ...repair.with, stage: 'ready' } },
      { do: 'add', set: 'customers', id: 900, with: customer.with }, { do: 'all', of: [customer] }, { do: 'press', button: 99 }, { do: 'tick', every: 0 }, {}, [], 7,
      { do: 'add', set: 'customers', with: { name: 1 } }, { do: 'press', button: 0, id: -1 }, { do: 'press', button: 0 }, { do: 'press', button: 0, id: 1e300 },
    ]) expect([x, Object.keys(await ask(app, x as object))]).toEqual([x, [expect.stringMatching(/^cannot$/)]] as any)
    // What isn't there and what never was say the same.
    expect(await ask(app, { do: 'press', button: start_, id: 1 })).toEqual(await ask(app, { do: 'press', button: start_, id: 77 }))
    const post = (path: string, headers: Record<string, string>, body = JSON.stringify({ ask: customer })) => fetch(app.url + path, { method: 'POST', headers, body }).then((r) => r.status)
    expect(await post('/given/ask', { 'content-type': 'application/json', origin: 'http://elsewhere.example' })).toBe(403)
    expect(await post('/given/ask', { 'content-type': 'application/json', host: 'elsewhere.example' })).toBe(403)
    expect(await post('/given/ask', { 'content-type': 'text/plain' })).toBe(415)
    expect(await post('/given/situation', { 'content-type': 'application/json' }, '{}')).toBe(404)
    expect(await view(app)).toEqual(before)
    const elsewhere = Bun.spawnSync([join(built, 'desk'), '--host=0.0.0.0'])
    expect([elsewhere.exitCode, elsewhere.stderr.toString()]).toEqual([2, expect.stringContaining('only answers this machine')] as any)
  } finally { await app.stop() }
}, 40000)

test('another app, with a page in Svelte and nothing said about the rest', async () => {
  const out = join(built, 'todo')
  mkdirSync(out, { recursive: true })
  cpSync(join(import.meta.dir, '../../samples/todo.given'), join(out, 'todo.given'))
  await build(join(out, 'todo.given'), out, true)
  const app = await start(out, port++, [`--db=${join(dir, 'todo.db')}`])
  try {
    const [one, two] = [await browser.newPage(), await browser.newPage()]
    for (const p of [one, two]) await p.goto(app.url)
    const form = one.getByRole('form')
    for (const title of ['Milk', 'Eggs']) { await form.getByRole('textbox').fill(title); await form.getByRole('button').click(); await two.getByText(title).waitFor() }
    await form.getByRole('button').click()
    await one.getByRole('alert').getByText('A todo can only be added when its title is not empty.').waitFor()
    const ticked = (p: any) => p.getByRole('checkbox').evaluateAll((all: HTMLInputElement[]) => all.map((x) => x.checked))
    for (const [left, boxes] of [[1, [true, false]], [2, [false, false]], [1, [true, false]]] as const) {
      await one.getByRole('checkbox').first().click()
      for (const p of [one, two]) { await p.getByText(`Items left: ${left}`).waitFor(); expect(await ticked(p)).toEqual(boxes) }
    }
    await two.getByRole('button', { name: 'Clear finished' }).click()
    await one.getByText('Eggs').waitFor({ state: 'detached' })
    expect(await one.getByRole('listitem').count()).toBe(1)
  } finally { await app.stop() }
}, 900000)

test('forty people at once, and then the power goes', async () => {
  let app = await open('crowd')
  const file = join(dir, 'crowd.db')
  try {
    await ask(app, customer)
    await Promise.all(Array.from({ length: 40 }, () => ask(app, repair)))
    const begun = await Promise.all(Array.from({ length: 40 }, (_, i) => ask(app, { do: 'press', button: start_, id: i + 1 })))
    expect(begun.filter((a) => a.done).length).toBe(2)
    expect(begun.filter((a) => a.refused === "There can't be more than 2 repairs in progress.").length).toBe(38)
    const said: number[] = []
    const asking = Promise.all(Array.from({ length: 40 }, async (_, i) => { for (let j = 0; ; j++) { const a = await ask(app, { ...customer, with: { name: `${i}-${j}`, phone: '' } }).catch(() => undefined); if (!a) return; said.push(...a.view.things.customers.filter((c: any) => c.name === `${i}-${j}`).map((c: any) => c.id)) } }))
    await Bun.sleep(300)
    app.server.kill('SIGKILL')
    await asking
    await app.stop()
    // Real SQLite reads the file too, and finds in it all that anyone was told is done.
    const db = new Database(file)
    expect(db.query('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' })
    const there = new Set(db.query('SELECT id FROM customers').values().map(([id]) => id))
    expect(said.length).toBeGreaterThan(40)
    expect(said.filter((id) => !there.has(id))).toEqual([])
    expect(db.query("SELECT count(*) AS n FROM repairs WHERE stage = 'started'").get()).toEqual({ n: 2 })
    db.close()
    app = await open('crowd')
    expect((await view(app)).things.customers.length).toBe(there.size)
  } finally { await app.stop() }
}, 40000)

test('TypeScript when there is a lot', async () => {
  const app = await open('lot', '', ['--pretend'])
  try {
    const repairs = Array.from({ length: 6000 }, (_, i) => ({ id: i + 1, bike: `Bike ${i}`, problem: 'Flat', stage: 'ready', customer: 1 }))
    const put = await fetch(`${app.url}/given/situation`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ customers: [{ id: 1, name: 'Ann', phone: '1' }], repairs }) })
    expect(put.status).toBe(200)
    expect(await ask(app, { do: 'press', button: collected, id: 5 })).toEqual({ done: true, look: true })
    expect((await view(app)).things.repairs.length).toBe(5999)
  } finally { await app.stop() }
}, 40000)

test('a wrong one is found out', async () => {
  // Without the sentence about two repairs in progress, what runs in Chromium is no longer what the sentences say.
  const spoil = (where: string) => { const at = join(where, 'settle.blood'); const text = readFileSync(at, 'utf8'); const less = text.replace(/^ *for id in s011.*\n/m, ''); expect(less).not.toBe(text); writeFileSync(at, less) }
  await expect(hold(join(import.meta.dir, 'desk.given'), 'in a browser', spoil)).rejects.toThrow('expected it to be refused')
}, 100000)

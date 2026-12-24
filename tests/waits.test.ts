// Waits that are longer than a timer in JavaScript can be, which is almost 25 days. The clock is moved here, and nobody waits.
import { afterEach, describe, expect, test } from 'bun:test'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, given, read, TARGETS } from './given'
import { dir, lock } from './helpers'

const DAY = 86400
const EVERY = (often: string) => `A log has a text.\nEvery ${often}, add a log with text equals "ran".`
const ASKS = (after: string) => `An order has a total number.\nEach order is answered by @bank.charge with paid or failed after ${after}.`

const real = { setTimeout, setInterval, clearTimeout, clearInterval }
afterEach(() => void Object.assign(globalThis, real))
/** Timers that do as those of Node and of browsers do: one that is asked to wait longer than it can doesn't wait at all. */
function moved() {
  let now = 0, last = 0
  const due = new Map<number, { at: number; ms: number; again: boolean; does: () => void }>()
  const set = (again: boolean) => (does: () => void, ms = 0) => { ms = ms >= 1 && ms <= 0x7fffffff ? Math.trunc(ms) : 1; due.set(++last, { at: now + ms, ms, again, does }); return last }
  const clear = (id: number) => void due.delete(id)
  Object.assign(globalThis, { setTimeout: set(false), setInterval: set(true), clearTimeout: clear, clearInterval: clear })
  return {
    waiting: () => due.size,
    /** `most`: how often something may go off, as a timer that doesn't wait would keep this going for ever. */
    to(seconds: number, most = 1000) {
      for (; most; most--) {
        const next = [...due].filter(([, x]) => x.at <= seconds * 1000).sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        const [id, x] = next
        now = x.at
        if (x.again) x.at += x.ms
        else due.delete(id)
        x.does()
      }
      now = seconds * 1000
    },
  }
}
const program = async (text: string) => {
  const d = dir(), b = build(read(text), 'typescript', d, lock(), 1)
  expect(b.wrong ?? b.untried).toBeUndefined()
  return import(join(d, 'index.ts'))
}

describe('goes off on time, not before and not twice', () => {
  for (const days of [1, 24, 25, 30, 365]) {
    test(`every ${days} days`, async () => {
      const { logs, startClock } = await program(EVERY(`${days} days`))
      const clock = moved()
      const stop = startClock()
      for (const n of [1, 2, 3]) {
        clock.to(n * days * DAY - 1)
        expect(logs.rows.length).toBe(n - 1)
        clock.to(n * days * DAY)
        expect(logs.rows.length).toBe(n)
      }
      stop()
      expect(clock.waiting()).toBe(0)
    })
    test(`no answer after ${days} days`, async () => {
      const { answers, orders } = await program(ASKS(`${days} days`))
      const clock = moved()
      answers('@bank.charge', () => new Promise(() => {}))
      orders.add({ total: 1 })
      clock.to(days * DAY - 1)
      expect(orders.rows[0].answer).toBe('waiting')
      clock.to(days * DAY)
      expect(orders.rows[0].answer).toBe('failed')
      expect(clock.waiting()).toBe(0)
    })
  }
  test('an answer in time ends the wait', async () => {
    const { answers, orders } = await program(ASKS('30 days'))
    const clock = moved()
    let say = (_: string) => {}
    answers('@bank.charge', () => new Promise<string>((done) => { say = done }))
    orders.add({ total: 1 })
    clock.to(29 * DAY)
    await Promise.resolve()
    say('paid')
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect([orders.rows[0].answer, clock.waiting()]).toEqual(['paid', 0])
  })
})

test('what a target gives is held to when things go off, as well as to what they do', () => {
  const at = dir(), shelf = join(at, 'shelf'), file = join(shelf, 'typescript/files/given.ts')
  cpSync(TARGETS, shelf, { recursive: true })
  const good = readFileSync(file, 'utf8')
  let n = 0
  const says = (text: string, to = 'typescript') => { const app = `app${++n}`; writeFileSync(join(at, `${app}.given`), text); const r = given(['build', `${app}.given`, '--to', to, '--out', app], at, { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: shelf }); return `${r.code} ${r.out}${r.err}` }
  const put = (was: string, is: string) => { expect(good).toContain(was); writeFileSync(file, good.replace(was, is)) }
  expect(says(EVERY('30 days'))).toMatch(/^0 [^]*behaves as the sentences say/)
  // As it was: one timer for all of it.
  put('let parts = Math.ceil(ms / LONGEST)', 'let parts = 1')
  expect(says(EVERY('24 days'))).toMatch(/^0 [^]*behaves as the sentences say/)
  for (const to of ['typescript', 'svelte']) expect(says(EVERY('30 days'), to)).toMatch(/^1 [^]*what is done every 2592000 seconds was done after 0\.001 and 0\.002 seconds/)
  expect(says(ASKS('30 days'))).toMatch(/^1 [^]*@bank\.charge has 2592000 seconds to answer, and had 0\.001/)
  // And as it could be: a wait too short, one that never ends, and one that doesn't go on.
  put('ms / parts)', 'ms / parts - 1)')
  expect(says(EVERY('1 hour'))).toMatch(/^1 [^]*every 3600 seconds was done after 3599\.999/)
  put('if (++gone % parts === 0) run()', '')
  expect(says(EVERY('1 hour'))).toMatch(/^1 [^]*every 3600 seconds was done never/)
  expect(says(ASKS('1 hour'))).toMatch(/^1 [^]*has 3600 seconds to answer, and was waited for longer/)
  put('if (++gone % parts === 0) run()', 'if (++gone === parts) run()')
  expect(says(EVERY('1 hour'))).toMatch(/^1 [^]*every 3600 seconds was done after 3600 seconds/)
}, 120_000)

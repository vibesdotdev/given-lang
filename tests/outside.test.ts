// Things that something outside answers: when it is asked, what it may say, and what happens if it doesn't.
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { build, checkAll } from '../src/build'
import { apply, plan } from '../src/data'
import { read } from '../src/read'
import { typescript } from '../src/targets/typescript'
import { dir, lock } from './helpers'

const PAY = `An order has a total number and a status of open, paid or unpaid.
A charge belongs to an order and has an amount number.
Given orders from @db.orders.
Given charges from @db.charges.
Each charge is answered by @bank.charge with paid, declined or failed after 1 second.
Whenever an order is added, add a charge with order equals that order and amount equals that order's total.
Whenever a charge becomes paid, mark that charge's order as paid.
Whenever an order is removed, remove that order's charges.
Refuse anything that leaves orders with total less than 0.`
const READ = `A city has a temperature number.
A reading belongs to a city.
Each reading is answered by @weather.now with a temperature number.
Whenever a reading becomes answered, set temperature of that reading's city to that reading's temperature.
Whenever a city is removed, remove that city's readings.`
const program = async (text: string) => { const d = dir(); await build(read(text), typescript, d, lock(), 1); return import(join(d, 'index.ts')) }
const soon = (ms = 5) => new Promise((done) => setTimeout(done, ms))

describe('sentences', () => {
  test('nothing inside can say what the answer is, or change what was asked', () => {
    for (const [text, why] of [
      ['Whenever an order is added, mark charges as paid.', /can't be changed once/],
      ['Whenever an order is added, set amount of charges to 1.', /can't be changed once/],
      ['Whenever a charge is removed, add a charge with answer equals paid.', /only @bank.charge can say/],
      ['Each charge has an input for amount.', /only @bank.charge can say/],
      ['Each charge is answered by @other.bank with yes or no.', /already answered/],
      ['Each order is answered by @other.bank with waiting or no.', /already means/],
      ['Each order is answered by @other.bank with yes or no after 3 seconds.', /only "failed"/],
      ['For example, add an order and @bank.charge answers maybe for charge 1, then it is refused.', /not an answer/],
    ] as const) expect(() => read(`${PAY}\n${text}`)).toThrow(why)
  })
  test('a promise has to hold whatever the answer is, and whenever it comes', () => {
    const wrong = (text: string) => checkAll(read(text), lock(), 2).filter((c) => c.result.status === 'broken').map((c) => (c.result as { story: string[] }).story.join('\n'))
    expect(wrong(PAY)).toEqual([])
    const [story] = wrong(`${PAY}\nGet charges with answer equals paid as payments.\nThere are never more than 1 payments per order.`)
    expect(story).toMatch(/@bank.charge answers paid for charge 1[^]*@bank.charge answers paid for charge 2/)
  }, 60_000)
})

describe('a running program', () => {
  test('asks once the change is kept, and never about a change that was refused', async () => {
    const { answers, orders, charges, change } = await program(PAY)
    const asked: unknown[] = []
    answers('@bank.charge', async (charge: { id: number; amount: number }) => { asked.push(charge.amount); return charge.amount > 5 ? 'declined' : 'paid' })
    expect(change(() => { orders.add({ total: 3 }); orders.add({ total: -1 }) })).toBe(false)
    expect(change(() => orders.add({ total: 4 }))).toBe(true)
    expect(change(() => orders.add({ total: 9 }))).toBe(true)
    expect(asked).toEqual([])
    await soon()
    expect(asked).toEqual([4, 9])
    expect(charges.rows.map((c: { answer: string }) => c.answer)).toEqual(['paid', 'declined'])
    expect(orders.rows.map((o: { status: string }) => o.status)).toEqual(['paid', 'open'])
  })
  test('takes one answer, and only one it could have been given', async () => {
    const { orders, charges, answerCharge, change } = await program(PAY)
    change(() => orders.add({ total: 4 }))
    expect(() => answerCharge(1, 'maybe')).toThrow(/can't answer "maybe"/)
    expect(answerCharge(1, 'declined')).toBe(true)
    expect(answerCharge(1, 'paid')).toBe(false)
    expect(charges.rows[0].answer).toBe('declined')
  })
  test('hears "failed" when it goes wrong or takes too long, and not what comes after', async () => {
    const { answers, orders, charges } = await program(PAY)
    answers('@bank.charge', (charge: { amount: number }) => { if (charge.amount === 1) throw new Error('no line'); return soon(1100).then(() => 'paid') })
    orders.add({ total: 1 })
    orders.add({ total: 2 })
    await soon()
    expect(charges.rows.map((c: { answer: string }) => c.answer)).toEqual(['failed', 'waiting'])
    await soon(1250)
    expect(charges.rows.map((c: { answer: string }) => c.answer)).toEqual(['failed', 'failed'])
  })
  test('asks again after a restart, with the same id', async () => {
    const [one, two] = [await program(PAY), await program(PAY)]
    const file = `${dir()}.db`
    apply(new Database(file), plan(read(PAY), new Database(file), false))
    one.connect('db', one.sqlite(new Database(file)))
    one.orders.add({ total: 7 })
    two.connect('db', two.sqlite(new Database(file)))
    const asked: number[] = []
    two.answers('@bank.charge', (charge: { id: number }) => { asked.push(charge.id); return 'paid' })
    await soon()
    expect(asked).toEqual([1])
    expect(two.orders.rows[0].status).toBe('paid')
    one.orders.add({ total: 8 }) // the first program sees the answer too
    expect(one.orders.rows.map((o: { status: string }) => o.status)).toEqual(['paid', 'open'])
  })
  test('can be told something, and only what was said it would be', async () => {
    const { answers, cities, readings, answerReading } = await program(READ)
    cities.add({})
    readings.add({ city: 1 })
    expect(() => answerReading(1, { temperature: 'warm' })).toThrow(/can't answer/)
    expect(() => answerReading(1, 'answered')).toThrow(/can't answer/)
    answers('@weather.now', async () => ({ temperature: 21 }))
    await soon()
    expect(cities.rows).toEqual([{ id: 1, temperature: 21 }])
  })
})

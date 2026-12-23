// Conditions and amounts that are worked out from other things: links followed, others looked through,
// counting and arithmetic. Random sentences go through reading, saying, every target, and back again.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { build } from '../src/build'
import { checkPromise, checkSettles, implied } from '../src/check'
import { conform } from '../src/conform'
import { canonical, type Meaning } from '../src/ir'
import { liftAll } from '../src/lift'
import { read } from '../src/read'
import { sayerOf } from '../src/say'
import { sqlite } from '../src/targets/sqlite'
import { typescript } from '../src/targets/typescript'
import { dir, files, inForce, lock } from './helpers'
import { worked } from './random'

const ROOMS = `A room has a name and a size number and an open flag.
A person has a name and belongs to a room as home.
A membership belongs to a room and belongs to a person.
A booking belongs to a room and has a start date and an end date and a cost number.
Given the signed-in person as me.
Get rooms that are open as open rooms.`
const last = (text: string): Meaning => inForce(read(`${ROOMS}\n${text}`)).at(-1)! as Meaning
const said = (text: string) => { const s = read(`${ROOMS}\n${text}`); return sayerOf(s).say(inForce(s).at(-1)! as Meaning) }

describe('reading', () => {
  test('different ways to say the same', () => {
    for (const [a, b] of [
      ['Only add a booking when I have a membership in its room.', 'Only add a booking when there is a membership with person equals me and room equals its room.'],
      ['Only add a booking when its end is more than its start.', 'Only add a booking when its end is after its start.'],
      ['Whenever a booking is added, set cost of bookings to their cost plus 2.', 'Whenever a booking is added, increase cost of bookings by 2.'],
    ]) expect(canonical(last(a!))).toBe(canonical(last(b!)))
  })
  test('times comes before plus, and minus goes left to right', () => {
    expect(last("Get bookings whose cost is more than their room's size plus 2 times 3 as dear bookings.")).toMatchObject({ of: { where: [{ value: { calc: { op: 'plus', of: [{ get: 'size' }, { op: 'times' }] } } }] } })
    expect(last("Get bookings whose cost is more than their room's size minus 2 minus 3 as dear bookings.")).toMatchObject({ of: { where: [{ value: { calc: { op: 'minus', of: [{ op: 'minus' }, { lit: 3 }] } } }] } })
  })
  test('what makes no sense is refused', () => {
    for (const [text, why] of [
      ["Only add a booking when its room's name is more than 2.", /name/],
      ["Only add a booking when its cost's size is 2.", /not another thing/],
      ["Only add a booking when its room's colour is 2.", /has no "colour"/],
      ['Only add a booking when its cost is 2026-01-01.', /can't be/],
      ['Only add a booking when its start is 2026-13-45.', /can't be/],
      ['Only add a booking when its room is after its room.', /before or after/],
      ["Only add a booking when its room's name plus 2 is 3.", /number/],
      ['Only add a room when there is no booking with room equals me.', /booking|room/],
      ['There are never two rooms of the same name that overlap.', /starts and ends/],
      ['Only add a room when there is no membership with person equals me or its size is 2.', /signed in/],
    ] as const) expect(() => read(`${ROOMS}\n${text}`)).toThrow(why)
  })
  test('nobody signed in does not count as someone without', () => {
    expect(said('Only add a booking when there is no membership with person equals me.')).toBe('Only add a booking when I am signed in and there is no membership with person equals me.')
  })
})

test('a promise that needs no refusals is proved without trying what they look at', () => {
  const s = read(`${ROOMS}\nWhenever a room is removed, remove bookings with room equals that room.\nOnly add a booking when its end is after its start and its cost is less than its room's size times 3.`)
  const p = implied(s).find((x) => canonical(x).includes('bookings'))!
  const r = checkPromise(s, p, 2)
  expect(r).toMatchObject({ status: 'holds', upto: { things: { rooms: 2, bookings: 2 } } })
  expect(r.status === 'holds' && r.situations).toBeLessThan(200)
})

describe('random programs', () => {
  test('say what they mean, and TypeScript does it and comes back', async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = read(worked(seed))
      const ms = inForce(s) as Meaning[]
      expect(inForce(read(ms.map((m) => sayerOf(s).say(m)).join('\n'))).map(canonical)).toEqual(ms.map(canonical))
      const d = dir()
      const b = await build(s, typescript, d, lock(), 2)
      if (b.agrees?.wrong) throw new Error(`${worked(seed)}\n${b.agrees.wrong}`)
      const back = liftAll(Object.entries(files(d)).filter(([f]) => !/(^|\/)given\.ts$/.test(f)).map(([path, text]) => ({ path, text })))
      expect(back.unknown).toEqual([])
      expect(back.meanings.map(canonical).sort()).toEqual(ms.map(canonical).sort())
    }
  }, 60_000)
  test('SQLite does what they say', async () => {
    for (let seed = 2; seed <= 16; seed++) {
      const s = read(worked(seed))
      if (checkSettles(s, 1).status !== 'holds') continue
      const d = dir()
      for (const u of sqlite.units(s)) { mkdirSync(dirname(join(d, u.path)), { recursive: true }); writeFileSync(join(d, u.path), u.text()) }
      const r = await conform(s, sqlite, d, 2, 400)
      if (r.wrong) throw new Error(`${worked(seed)}\n${r.wrong}`)
    }
  }, 60_000)
})

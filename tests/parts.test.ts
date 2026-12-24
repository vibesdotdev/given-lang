// "Show guests around a table with name, and let me drag them to a chair." What such a sentence means, what is refused and with which hint. What is
// drawn for it is in tests/drawn.test.ts.
import { describe, expect, test } from 'bun:test'
import { DRAWN_FORMS, given, now, own, read, ReadError, readIn, says, units } from './given'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dir } from './helpers'

const THINGS = `A guest has a name, a phone and a chair number.
Refuse anything that leaves guests with chair less than 1.
Refuse anything that leaves guests with chair more than 6.
An expense has a cost number and a due date, and belongs to a guest.
A workout has a day date and a kind of run, swim or rest.
There is one trip. A trip has a budget number.
Get the total cost of expenses as money spent.
`
const last = (s: string) => says(readIn({ '/x/app.given': THINGS + s })).at(-1)
const why = (s: string, things = THINGS) => { try { readIn({ '/x/app.given': things + s }) } catch (e) { if (e instanceof ReadError) return `${e.message}. ${e.hint}`; throw e } return 'it was read' }

describe('the sentence', () => {
  for (const s of [...DRAWN_FORMS, 'Show guests around a table like ./img/table.png and sketch.svelte with name and phone, sorted by name, and let me drag them to a chair, and let me press a chair to add one.',
    'Show guests like table.png with name.', 'Show guests around a table with name and the number of expenses.', 'Show the budget of the trip as a big number.', 'Show guests around "the workouts" with name.'])
    test(s, () => { expect(last(s)).toBe(s); expect(says(read(THINGS + s)).at(-1)).toBe(s) })

  const loose: [string, string][] = [
    ['Show the guests around a table with their name and let people drag them to another chair.', 'Show guests around a table with name, and let me drag them to a chair.'],
    ['Show guests around a table, and let me move each guest to a different chair.', 'Show guests around a table with name, and let me drag them to a chair.'],
    ['Show guests around a table with name, let everyone put them on a chair.', 'Show guests around a table with name, and let me drag them to a chair.'],
    ['Show workouts on a calendar with kind, and let me tap a day to add a workout.', 'Show workouts on a calendar with kind, and let me press a day to add one.'],
    ['Show workouts as three columns by kind, and let me drag them between kinds.', 'Show workouts as three columns by kind with kind, and let me drag them to a kind.'],
    ['Show the guests drawn as a seating plan, and let us drag them to a chair.', 'Show guests drawn as a seating plan with name, and let me drag them to a chair.'],
    ['Show the money spent as a thermometer.', 'Show money spent as a thermometer.'],
  ]
  for (const [s, clear] of loose) test(s, () => expect(last(s)).toBe(clear))

  test('what is known by name in the free words is given to it too', () => {
    const m = read(`${THINGS}Show money spent as a thermometer that fills up to the budget.`).statements.at(-1)!.meanings[0] as unknown as Record<string, unknown>
    expect(m).toEqual({ kind: 'part', of: { number: 'money spent' }, also: [{ field: 'budget', set: 'trips' }], how: 'as a thermometer that fills up to the budget' })
  })
  test('what a list or a table was, it still is', () => {
    expect(last('Show guests in a list.')).toBe('Show guests as a list with name, phone and chair.')
    expect(last('Show guests in a table with name.')).toBe('Show guests as a table with name.')
  })
  test('it is there in the program as it is now, and in its place', () => {
    const text = `${THINGS}Show money spent as a thermometer.\nShow guests around a table, and let me drag them to a chair.\nPut guests below money spent.\nInstead of statement 9, show money spent around a circle.\n`
    const doc = now(read(text)).replace(/ {2}# [\w, ]+$/gm, '')
    expect(doc).toContain('Show money spent around a circle.\nShow guests around a table with name, and let me drag them to a chair.\nPut guests below money spent.')
    expect(now(read(doc)).replace(/ {2}# [\w, ]+$/gm, '')).toBe(doc)
  })
})

describe('what is wrong is said, with what to do about it', () => {
  const NO_CHAIR = 'A guest has a name.\n'
  test('a place that nobody spoke of', () => expect(why('Show guests around a table with name, and let me drag them to a chair.', NO_CHAIR)).toBe(
    'a guest has no chair yet, so nobody would know where one was put. Say what that is first, such as "A guest has a chair number." or "A guest has a chair of left, middle or right."'))
  test('places without an end', () => expect(why('Show guests around a table with name, and let me drag them to a chair.', 'A guest has a name and a chair number.\nRefuse anything that leaves guests with chair less than 1.\n')).toBe(
    'nothing says what the highest chair is. Say it, such as: Refuse anything that leaves guests with chair more than 6.'))
  const wrong: [string, string][] = [
    ['Show guests around a table wiht name.', '"wiht" looks like "with" with a letter wrong'],
    ['Show guests around a table lke table.png.', '"lke" looks like "like"'],
    ['Show guests around a table srted by name.', '"srted" looks like "sorted"'],
    ['Show guests around a table table.png.', 'I don\'t know what table.png is here for. Say "like table.png"'],
    ['Show guets around a table.', 'there is no such thing as guets. What there is: guests, expenses, workouts and trips.'],
    ['Show guests around a table with nme.', 'a guest has no nme. What it has: name, phone and chair.'],
    ['Show guests around a table with name, and let me drag them to a chiar.', 'a guest has no chiar yet'],
    ['Show guests around a table with name, and let me throw them to a chair.', "I don't know how someone would throw something here"],
    ['Show guests around a table with name, and let me drag them.', 'nothing says where they can be put'],
    ['Show guests around a table with name, and let me press a chair.', 'nothing says what pressing a chair does'],
    ['Show guests around a table, and let me drag them to a chair or a phone.', 'that would change two things at once, chair and phone'],
    ['Show guests around a table, and let me drag them to a phone.', 'a phone can be any text, so there is no end to the places'],
    ['Show guests around a table for vips only.', 'among the words about how it looks nobody would check it'],
    ['Show guests around a table without the shy ones.', 'among the words about how it looks nobody would check it'],
    ['Show guests around the workouts.', '"workouts" is something in this program, and this part gets only guests'],
    ['Show money spent as a thermometer, and let me drag it to a chair.', 'there is only one of this, so there is nothing to drag or to add'],
    ['Show guests around a table like ../secret.png.', '../secret.png is somewhere else than this app, and whoever draws this gets to see it'],
    ['Show guests around a table like /etc/x.png.', '/etc/x.png is somewhere else than this app'],
    ['Show guests on a größe with name.', 'has a letter that a name can\'t have'],
    ['Show guests around a table. Let me drag them to a chair.', "this doesn't say what it is about. Say it in the sentence that shows them"],
  ]
  for (const [s, says] of wrong) test(s, () => expect(why(s)).toContain(says))
  test('what a sentence took away since is missed', () => {
    expect(why('Show money spent as a thermometer. Forget statement 8.')).toContain('no longer means anything')
    expect(why('Show guests around a table, and let me drag them to a chair. Forget statement 3.')).toContain('nothing says what the highest chair is')
    expect(why('Show guests around a table with name and phone. Nobody may see the phone of a guest.')).not.toBe('it was read')
  })
})

describe('until somebody has drawn it', () => {
  const text = `${THINGS}Whenever a guest is removed, remove expenses with guest equals that guest.\nShow guests around a table, and let me drag them to a chair.\n`
  test('a page is not written, and the rules by themselves are', () => {
    expect(own(text, 'typescript').length).toBeGreaterThan(3)
    expect(() => units(read(text), 'svelte')).toThrow('nobody has drawn that yet')
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), text)
    const r = given(['build', 'app.given', '--to', 'svelte', '--out', 'out'], at)
    expect(r.code).not.toBe(0)
    expect(r.out + r.err).toContain('Nobody has made the part that statement ')
  })
})

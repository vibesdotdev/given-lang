// "The number of signups", said about a workshop: that workshop's own, or all there are? It is never guessed, and what is said back shows which.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { attempt, build, canonical, check, given, now, read, ReadError, readIn, type Change, type World } from './given'
import { dir } from './helpers'

const BASE = `A workshop has a title and a places number and a full flag.
A person has a name and a limit number.
A signup has a name and a paid flag and belongs to a workshop and belongs to a person.
A city has a size number.
A trip belongs to a city as start and belongs to a city as end.
Get signups with paid equals true as paid signups.
Given the signed-in person as me.
`
const last = (words: string) => read(BASE + words).statements.at(-1)!
const back = (words: string) => { const x = last(words); expect(canonical(last(x.says.join(' ')).meanings)).toBe(canonical(x.meanings)); expect(last(x.says.join(' ')).says).toEqual(x.says); return x.says.join(' ') }
const why = (words: string) => { try { read(BASE + words) } catch (e) { if (e instanceof ReadError) return `${e.message}\n${e.hint}`; throw e } throw new Error(`it was read: ${words}`) }
const choices = (words: string) => why(words).split('\n').filter((x) => x.startsWith('  ')).map((x) => x.trim())

describe('their own', () => {
  const OWN = 'There are never workshops where the number of their signups is more than their places.'
  for (const words of ['There are never workshops whose number of signups is more than their places.', 'There are never workshops where their number of signups is more than their places.',
    'There are never workshops with more signups than their places.', 'There are never workshops that have more signups than places.',
    'There are never workshops where the number of signups with workshop equals their id is more than their places.', OWN]) test(words, () => expect(back(words)).toBe(OWN))
  for (const [words, said] of [
    ['Get workshops with at least 3 signups as busy.', 'Get workshops where the number of their signups is at least 3 as busy.'],
    ['Get workshops with fewer than 3 paid signups as quiet.', 'Get workshops where the number of their paid signups is less than 3 as quiet.'],
    ['Get workshops whose number of signups with paid equals true is 0 as unpaid.', 'Get workshops where the number of their signups with paid equals true equals 0 as unpaid.'],
    ['Only change places of a workshop when it has at most 3 signups.', 'Only change places of a workshop when the number of its signups is at most 3.'],
    ["Only add a signup when the number of its workshop's signups is less than its workshop's places.", "Only add a signup when the number of signups with workshop equals its workshop is less than its workshop's places."],
    ['Only add a signup when I have fewer than 3 signups.', 'Only add a signup when the number of signups with person equals me is less than 3.'],
    ['Only add a signup when the number of my signups is less than my limit.', 'Only add a signup when the number of signups with person equals me is less than my limit.'],
    ["Whenever a signup is added, set places of that signup's workshop to the number of their signups.", "Whenever a signup is added to signups, set places of that signup's workshop to the number of their signups."],
    ["Each workshop has a \"Count\" button to set places of that workshop to the number of that workshop's signups.", 'Each workshop in workshops has a "Count" button to set places of that workshop to the number of signups with workshop equals that workshop.'],
    ['Show workshops as a list with title and the number of their signups.', 'Show workshops as a list with title and the number of signups.'],
  ] as const) test(words, () => expect(back(words)).toBe(said))
  test('"more than 3 places" is about a field, and makes up no thing called place', () => {
    expect(why('Get workshops with more than 3 places as big.')).toContain('has no "more"')
  })
})

describe('it is asked when nobody said whose', () => {
  for (const [words, own, all] of [
    ['There are never workshops where the number of signups is more than their places.', 'the number of their signups', 'the number of all signups'],
    ['Refuse anything that leaves workshops where the number of paid signups is more than 3.', 'the number of their paid signups', 'the number of all paid signups'],
    ['Get workshops where the number of signups with paid equals true is 0 as unpaid.', 'the number of their signups with paid', 'the number of all signups with paid'],
    ['Only change places of a workshop when the number of signups is less than 3.', 'the number of its signups', 'the number of all signups'],
    ["Only add a signup when the number of signups is less than its workshop's places.", 'the number of signups with workshop equals its workshop', 'the number of all signups'],
    ['Only add a signup when the number of signups is less than my limit.', 'the number of signups with person equals me', 'the number of all signups'],
    ['Whenever a workshop is added, if the number of signups is more than 3, remove that workshop.', 'the number of its signups', 'the number of all signups'],
    ["Whenever a signup is added, set places of that signup's workshop to the number of signups.", 'the number of their signups', 'the number of all signups'],
    ['Every hour, set full of workshops where the number of signups is at least their places to true.', 'the number of their signups', 'the number of all signups'],
  ] as const) test(words, () => {
    const all_ = choices(words).map((x) => x.replace(/ {2}# .*$/, ''))
    expect(all_.length).toBe(2)
    expect([all_[0]!.includes(own), all_[1]!.includes(all)]).toEqual([true, true])
    for (const x of all_) expect(back(x)).toBe(x) // each can be used as it stands
  })
  test('and with two ways to belong, which', () => {
    const asked = choices('There are never cities where the number of trips is more than their size.')
    expect(asked.map((x) => /the number of .*? is/.exec(x)![0])).toEqual(['the number of trips with start equals their id is', 'the number of trips with end equals their id is', 'the number of all trips is'])
    expect(why('There are never cities whose number of trips is more than their size.')).toBe('a trip belongs to a city in more than one way: start, end\nSay which: "the number of trips with start equals their id" or "the number of trips with end equals their id".')
  })
  test('also when what they belong to is only said later', () => {
    const text = (n: string) => `A workshop has a places number.\nThere are never workshops where the number of ${n} is more than their places.\nA signup belongs to a workshop.`
    expect(() => read(text('signups'))).toThrow('with this, statement 2 could mean two things')
    expect(read(text('all signups')).statements[1]!.says).toEqual(['There are never workshops where the number of all signups is more than their places.'])
  })
  test('one that says "all" does not answer for another', () => {
    expect(choices('Every hour, set places of workshops to the number of all signups plus the number of signups.').length).toBe(2)
  })
  test('but not when there is nothing else it could be', () => {
    for (const x of ['Only add a signup when the number of signups is less than 100.', 'There are never more than 5 signups.', 'Get the number of signups as signups so far.', 'Get cities where the number of signups is 3 as odd.']) expect(() => read(BASE + x)).not.toThrow()
    expect(back('Only add a signup when the number of signups is less than 100.')).toBe('Only add a signup when the number of signups is less than 100.')
  })
  test('fmt and now keep "all"', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'a.given'), `${BASE}There are never workshops where the number of all signups > 3.\n`.replace('> 3', 'is more than 3'))
    expect(given(['fmt', 'a.given'], at).code).toBe(0)
    expect(readFileSync(join(at, 'a.given'), 'utf8')).toContain('the number of all signups')
    expect(now(read(`${BASE}There are never workshops where the number of all signups is more than 3.`))).toContain('the number of all signups')
  })
})

describe('"there are no signups" is a number too', () => {
  for (const [words, own, anywhere] of [
    ['Only change places of a workshop when there are no signups.', 'it has no signups', 'there are no signups anywhere'],
    ['Only change places of a workshop when there is no signup with paid equals true.', 'it has no signups with paid equals true', 'there is no signup anywhere with paid equals true'],
    ['Only change places of a workshop when there are signups.', 'it has any signups', 'there is a signup anywhere'],
    ['Only change places of a workshop when there are any paid signups.', 'it has any paid signups', 'there is a paid signup anywhere'],
    ['Only change places of a workshop when I am in people or there are no signups.', 'or it has no signups', 'or there are no signups anywhere'],
    ['Get workshops where there are no signups as empty.', 'Get workshops that have no signups', 'Get workshops where there are no signups anywhere'],
    ['There are never workshops where there is a signup with paid equals true.', 'that have any signups with paid equals true', 'where there is a signup anywhere with paid equals true'],
    ['Whenever a workshop is added, if there are no signups, remove that workshop.', 'if it has no signups', 'if there are no signups anywhere'],
    ['Only change size of a city when there are no trips.', 'it has no trips', 'there are no trips anywhere'],
  ] as const) test(words, () => {
    const asked = choices(words).map((x) => x.replace(/ {2}# .*$/, ''))
    expect(asked.length).toBe(2)
    expect([asked[0]!.includes(own), asked[1]!.includes(anywhere)]).toEqual([true, true])
    for (const x of asked) expect(back(x)).toBe(x)
  })
  test('in ordinary words too', () => {
    const all = (words: string) => { try { return readIn({ 'a.given': BASE + words }).statements.at(-1)!.says } catch (e) { return (e as ReadError).hint.split('\n').slice(1).map((x) => x.trim()) } }
    expect(all('A workshop can only be removed if there are no signups.')).toEqual(["Only remove a workshop when it has no signups.  # Each workshop's own.", 'Only remove a workshop when there are no signups anywhere.  # Anywhere.'])
    expect(all('A workshop can only be removed if there are no signups anywhere.')).toEqual(['Only remove a workshop when there are no signups anywhere.'])
  })
  test('"at all" is anywhere', () => expect(back('Only change places of a workshop when there are no signups at all.')).toBe('Only change places of a workshop when there are no signups anywhere.'))
  test('and with two ways to belong, some of them says which', () => expect(choices('Only change size of a city when there are trips.').length).toBe(3))
  test('but nothing is asked when there is nothing else it could be', () => {
    for (const x of ['Only change limit of a person when I am in people or there are no cities.', 'Only add a person when there are no people.', 'Only add a workshop when there are no cities.', 'Only add a signup when there is no signup with workshop equals its workshop and person equals its person.', 'Only add a trip when there is another trip with start equals its start.'])
      expect(back(x)).toBe(x)
  })
  test('what someone is told, and what it does', () => {
    const text = (when: string) => `A workshop has a places number.\nA signup belongs to a workshop.\nOnly change places of a workshop when ${when}.`
    const world: World = { workshops: [{ id: 1, places: 0 }, { id: 2, places: 0 }], signups: [{ id: 1, workshop: 2 }] }
    const change: Change = { do: 'set', set: 'workshops', id: 1, with: { places: 5 } }
    expect(attempt(read(text('it has no signups')).program, [{ world, change }])[0]!.refused).toBeUndefined()
    expect(attempt(read(text('there are no signups anywhere')).program, [{ world, change }])[0]!.refused).toBe("A workshop's places can only be changed when there are no signups anywhere.")
  })
})

describe('a signup elsewhere never counts', () => {
  const text = (rule: string) => `A workshop has a places number.\nA signup belongs to a workshop.\nWhenever a workshop is removed, remove that workshop's signups.\n${rule}\n`
  const RULE = 'Refuse anything that leaves workshops with more signups than their places.'
  const world: World = { workshops: [{ id: 1, places: 0 }, { id: 2, places: 1 }], signups: [] }
  const add = (workshop: number): Change => ({ do: 'add', set: 'signups', row: { id: 1, workshop } })
  test('to what the program does', () => {
    const { program } = read(text(RULE))
    const [there, here] = attempt(program, [{ world, change: add(2) }, { world, change: add(1) }])
    expect(there!.refused).toBeUndefined()
    expect(here!.refused).toBe("A workshop can't have more signups than its places.")
    // Everyone's is something else, and still can be said.
    expect(attempt(read(text('Refuse anything that leaves workshops where the number of all signups is more than their places.')).program, [{ world, change: add(2) }])[0]!.refused).toBe("There can't be a workshop when the number of all signups is more than its places.")
  })
  test('to the check', () => {
    const guard = "Only add a signup when its workshop has fewer signups than its workshop's places.\nOnly change places of a workshop when it has no signups.\nRefuse anything that leaves workshops with places less than 0.\n"
    expect(check(read(text(`${guard}There are never workshops whose number of signups is more than their places.`)), 2, 'There are never').map((x) => x.status)).toEqual(['holds'])
    expect(check(read(text(`${guard}There are never workshops where the number of all signups is more than their places.`)), 2, 'There are never').map((x) => x.status)).toEqual(['broken'])
  })
  test('to a second one that knows nothing of the first', () => {
    const { program } = read(text(RULE))
    const p = Bun.spawnSync(['python3', 'tests/second.py'], { stdin: Buffer.from(JSON.stringify({ program, seed: 1, steps: 800, most: 2, strict: true })), stdout: 'pipe', stderr: 'pipe' })
    const { cases } = JSON.parse(p.stdout.toString()) as { cases: { world: World; me: number; change: Change; came: { refused?: string; world: World } }[] }
    const said = attempt(program, cases.map(({ world, me, change }) => ({ world, me, change })))
    expect(cases.map((c) => [!!c.came.refused, c.came.world])).toEqual(said.map((x) => [!!x.refused, x.world]))
    expect(cases.some((c) => c.came.refused)).toBe(true)
  })
  for (const to of ['typescript', 'svelte', 'sqlite', 'blood']) test(`to ${to}`, () => {
    const b = build(read(text(`${RULE}\nGet workshops with at least 1 signup as busy workshops.`)), to, dir())
    expect([b.wrong, b.untried]).toEqual([undefined, undefined])
    expect(b.cases).toBeGreaterThan(10)
  }, 120_000)
})

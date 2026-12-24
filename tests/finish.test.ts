// "The sentences finish, and never disagree with each other" is sometimes seen without trying anything. That may never be said of what breaks.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, given, read } from './given'
import { dir } from './helpers'
import { program, setting, worked } from './random'

const THINGS = 'A team has a name.\nA user has an active flag, a late flag and an age number and belongs to a team.\nA session belongs to a user and has an old flag.\n'
type Told = { status: string; proven?: true; story: string[]; situations: number }
const of = (text: string) => check(read(text), 2, 'The sentences finish')[0] as unknown as Told
const seen = (text: string) => { const v = of(THINGS + text); return `${v.status}${v.proven ? ', proven' : ''}` }

describe('what can be seen', () => {
  const SURE = {
    'what belongs to it goes with it': 'Whenever a team is removed, remove users with team equals that team.\nWhenever a user is removed, remove sessions with user equals that user.',
    'removing in a circle': 'Whenever a team is removed, remove users with team equals that team.\nWhenever a user is removed, remove teams with id equals that user\'s team.',
    'two that set different things': 'Whenever a user becomes active, mark sessions with user equals that user as old.\nWhenever a session is removed, mark that session\'s user as late.',
    'two that set the same thing to the same': 'Whenever a session is removed, mark that session\'s user as late.\nWhenever a session becomes old, mark that session\'s user as late.',
    'a limit that they do not touch halfway': 'Whenever a team is removed, remove users with team equals that team.\nRefuse anything that leaves more than 1 user per team.',
  }
  for (const [what, text] of Object.entries(SURE)) test(what, () => expect(seen(text)).toBe('holds, proven'))
})

// Each of these is nearly one of the above, and is tried out instead, whatever that says.
describe('what only looks harmless', () => {
  const NOT = {
    'setting in a circle': ['Whenever a user becomes active, mark that user as not active.\nWhenever a user becomes not active, mark that user as active.', 'broken'],
    'two that set the same thing to something else': ['Whenever a session is removed, mark that session\'s user as late.\nWhenever a session is removed, mark that session\'s user as not late.', 'broken'],
    'adding': ['Whenever a session is added, add a session with user equals that session\'s user.', 'broken'],
    'counting what another removes': ['Get users that have no sessions as idle users.\nWhenever a team is added, remove all sessions.\nWhenever a team is added, mark all idle users as late.', 'broken'],
    'a guard that looks at what another removes': ['Only remove a user when it has no sessions.\nWhenever a team is removed, remove users with team equals that team.\nWhenever a team is removed, remove all sessions.', undefined],
    'a guard on a field of what another removes': ['Only change late of a user when it is active.\nWhenever a team is added, remove all users.\nWhenever a team is added, mark all users as late.', undefined],
  } as const
  for (const [what, [text, says]] of Object.entries(NOT)) test(what, () => { const v = seen(text); expect(v).not.toContain('proven'); if (says) expect(v).toBe(says) })
  test('nobody can say no to midnight', () => {
    const DAYS = 'Today is the day in "Europe/Amsterdam".\nA card has a day date.\nGet cards whose day is before today as late cards.\n'
    expect(of(`${DAYS}Refuse anything that leaves more than 1 late cards.`)).toMatchObject({ status: 'broken' })
    expect(of(`${DAYS}Refuse anything that leaves more than 1 late cards.`).proven).toBeUndefined()
    expect(of(`${DAYS}Refuse anything that leaves more than 1 cards.`)).toMatchObject({ status: 'holds', proven: true })
  })
})

test('what is said to be sure never breaks', () => {
  let sure = 0
  const wrong: string[] = []
  for (const [make, many] of [[setting, 90], [program, 60], [worked, 20]] as const) for (let seed = 0; seed < many; seed++) {
    const v = of(make(seed))
    if (v?.proven) { sure++; if (v.status !== 'holds') wrong.push(`${make.name} ${seed}: ${v.story.join(' ')}`) }
  }
  expect(wrong).toEqual([])
  expect(sure).toBeGreaterThan(40)
}, 600_000)

test('it is said the way a proof is, needs no solver, and is kept', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), `${THINGS}Whenever a team is removed, remove users with team equals that team.\nWhenever a user is removed, remove sessions with user equals that user.\n`)
  const ask = () => given(['check', 'app.given'], at, { GIVEN_SOLVER: 'none' }).out
  const SAID = /^always The sentences finish, and never disagree with each other\. proved for any number of things by what they look at and change/m
  expect(ask()).toMatch(SAID)
  expect(ask()).toMatch(new RegExp(`${SAID.source}, unchanged$`, 'm'))
})

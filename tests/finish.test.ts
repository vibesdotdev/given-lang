// How "The sentences finish, and never disagree with each other" is said when it is seen without trying. When that may be said: blood/finish_tests.blood.
import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { given } from './given'
import { dir } from './helpers'

const THINGS = 'A team has a name.\nA user has an active flag, a late flag and an age number and belongs to a team.\nA session belongs to a user and has an old flag.\n'

test('it is said the way a proof is, needs no solver, and is kept', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), `${THINGS}Whenever a team is removed, remove users with team equals that team.\nWhenever a user is removed, remove sessions with user equals that user.\n`)
  const ask = () => given(['check', 'app.given'], at, { GIVEN_SOLVER: 'none' }).out
  const SAID = /^always The sentences finish, and never disagree with each other\. proved for any number of things by what they look at and change/m
  expect(ask()).toMatch(SAID)
  expect(ask()).toMatch(new RegExp(`${SAID.source}, unchanged$`, 'm'))
})

test('what was not tried about who can hand out a right is still said', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  const flags = [...'abcdefghijklmnopqrs'].map((x) => `a s${x} flag`).join(' and ')
  writeFileSync(join(at, 'app.given'), `A person has an admin flag and ${flags}.\nA task belongs to a person.\nGiven the signed-in person as me.\nOnly remove a person when I am an admin.\nWhenever a person is removed, remove tasks with person equals that person.\n`)
  const said = given(['check', 'app.given'], at, { GIVEN_SOLVER: 'none' }).out
  expect(said).toMatch(/^always The sentences finish/m)
  expect(said).toMatch(/^careful (Statement 4 trusts|There is more to try about who can hand out a right)/m)
})

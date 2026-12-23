// The part around the model: whatever it answers, only sentences that can be read get through.
import { expect, test } from 'bun:test'
import { draft } from '../src/draft'
import { BASE, NEVER } from './helpers'

const answers = (...xs: string[]) => { const asked: string[] = []; return { asked, model: async (p: string) => { asked.push(p); return xs[Math.min(asked.length, xs.length) - 1]! } } }

test('an answer outside the grammar is sent back, and never accepted', async () => {
  const bad = answers('Kick them out.')
  expect(await draft(BASE, 'kick people out', '', 2, bad.model, 3)).toMatchObject({ ok: false, cannot: false, rounds: 3 })
  expect(bad.asked[1]).toContain("That can't be read")
  const better = answers('Kick them out.', "Whenever a user is removed, remove that user's sessions.")
  expect(await draft(BASE, 'kick people out', '', 2, better.model)).toMatchObject({ ok: true, rounds: 2, from: 2 })
})
test('a draft that breaks a promise says so', async () => {
  const d = await draft(BASE, 'never have sessions of switched off users', '', 2, answers(NEVER).model)
  if (!d.ok) throw new Error(d.why)
  expect(d.broken.map((b) => b.title).join()).toContain('never sessions')
  expect(d.broken.every((b) => b.story.length)).toBe(true)
})
test('what cannot be said is reported and not approximated', async () => {
  expect(await draft(BASE, 'email everyone', '', 2, answers('CANNOT: sending email').model)).toMatchObject({ ok: false, cannot: true })
})

// A part and the app it is for: what a build does without one, with one that was changed, and when the sentence changed.
import { expect, test as every } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, drawn, NO_BROWSER, TABLE } from './parts'

const test = every.skipIf(NO_BROWSER)
const kept = (at: string) => JSON.parse(readFileSync(join(at, 'parts/app/parts.json'), 'utf8'))['guests.svelte']

test('nobody has made it yet: nothing is built, and it is said how to', () => {
  const x = app(TABLE, 'guests.svelte')
  const r = x.run('build')
  expect(r.code).toBe(1)
  expect(r.err).toContain('Nobody has made the part that statement 5 needs: Show guests around a table with name, and let me drag them to a chair.\n  To have it made, or to write it yourself: given make app.given 5')
  expect(existsSync(join(x.at, 'out'))).toBe(false)
})
test('one that is there is in the app as it is, and the same sentences give the same app', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  expect(x.run('make').code).toBe(0)
  expect(x.run('build', '--look').err).toBe('')
  const made = () => ['Guests.svelte', 'parts/Guests.svelte', 'parts/hands.ts'].map((f) => readFileSync(join(x.at, 'out/app/svelte', f), 'utf8'))
  const first = made()
  expect(first[1]).toBe(drawn('table'))
  Bun.spawnSync(['rm', '-r', join(x.at, 'out')])
  expect(x.run('build').err).toBe('')
  expect(made()).toEqual(first)
}, 60_000)
test('changed by hand: a build tries it, and stops when it isn\'t right', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  expect(x.run('make').code).toBe(0)
  x.draws(drawn('table').replace('>Chair {chair}<', '>Seat {chair + 1}<'))
  const no = x.run('build')
  expect(no.code).toBe(1)
  expect(no.err).toContain("Nothing was built, as guests.svelte doesn't do what the sentence says:\n  with no guests: nothing says that the place for chair 1 is that one, but \"Seat 2\".")
  x.draws(drawn('table').replace('>Table<', '>The table<'))
  const yes = x.run('build')
  expect(yes.err).toBe('')
  expect(yes.out).toContain("guests.svelte was written by hand, and isn't kept as a version yet.")
  expect(yes.out).toContain('To keep it: given make app.given 5')
  expect(x.run('make').out).toContain('as version 2.')
  expect(kept(x.at)).toMatchObject({ now: 2, versions: [{ n: 1, by: 'hand' }, { n: 2, by: 'hand' }] })
  expect(readFileSync(join(x.at, 'parts/app/versions/guests.1.svelte'), 'utf8')).toBe(drawn('table'))
}, 90_000)
test('the sentence changed: a build stops, until someone says that it is still right', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  expect(x.run('make').code).toBe(0)
  x.says(TABLE.replace('around a table', 'around a long table'))
  const no = x.run('build')
  expect(no.code).toBe(1)
  expect(no.err).toContain('It was made for "Show guests around a table with name, and let me drag them to a chair."')
  expect(no.err).toContain('To keep it as it is: given make app.given 5 --as-it-is')
  expect(x.run('make', '--as-it-is').err).toBe('')
  expect(x.run('build').err).toBe('')
}, 60_000)
test('where things can go changed: the part from before is not right any more', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table'))
  expect(x.run('make').code).toBe(0)
  x.says(TABLE.replace('chair more than 6', 'chair more than 8'))
  expect(x.run('build').err).toContain('What it gets, or where things can go, has changed since it was made')
}, 40_000)
test('what an AI may not do, a person may, and it is said', () => {
  const x = app(TABLE, 'guests.svelte', drawn('table').replace('  const chairs', "  fetch('https://a.example/count').catch(() => {})\n  // Nothing else on this computer can be read by a part while it is tried.\n  fetch('/etc/passwd').then((r) => { if (r.ok) throw new Error('It was read') })\n  const chairs"))
  const r = x.run('make')
  expect(r.err).toBe('')
  expect(r.out).toContain("yours to decide  Line 8: It uses fetch, which it isn't handed.")
  expect(r.out).toContain('yours to decide  It asks for https://a.example, which got no answer while this was tried.')
  expect(r.out).toContain("An AI may not do that. You may, so it doesn't stop anything.")
  expect(r.out).toContain('as version 1.')
}, 40_000)

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { canonical } from '../src/ir'
import { FORMS, ReadError, read } from '../src/read'
import { sayerOf } from '../src/say'
import { build } from '../src/build'
import { checkPromise, checkSettles } from '../src/check'
import { liftAll } from '../src/lift'
import { compile } from 'svelte/compiler'
import { svelte } from '../src/targets/svelte'
import { BASE, FULL, NEVER, dir, files, inForce, lock } from './helpers'

describe('reading', () => {
  test('saying a sentence back and reading that changes nothing', () => {
    const accounts = () => ({ key: 'accounts.given', source: BASE })
    const uses = FORMS.filter((f) => /^Use /.test(f)) // brings its own users, so it is read by itself
    for (const forms of [FORMS.filter((f) => !/statement 4/.test(f) && !uses.includes(f)), uses]) {
      const spec = read(forms.join('\n'), '', accounts)
      const back = inForce(spec).map((m) => sayerOf(spec).say(m)).join('\n')
      expect(canonical(inForce(read(back, '', accounts)))).toBe(canonical(inForce(spec)))
    }
  })
  test('refuses what it does not know instead of guessing', () => {
    expect(() => read('Users should be happy.')).toThrow(ReadError)
    expect(() => read('A user has an active flag.\nGet users with actve equals true as active users.')).toThrow(/no "actve"/)
  })
  test('lists can only be put in an order their fields have', () => {
    const show = (order: string) => () => read(`A user has a name, an active flag and an age number.\nShow users as a list with name, ${order}.`)
    for (const good of ['newest first', 'oldest first', 'highest age first', 'lowest age first', 'sorted by name']) expect(show(good)).not.toThrow()
    expect(show('highest name first')).toThrow(/not a number/)
    expect(show('sorted by active')).toThrow(/not a text/)
  })
  test('what replaces something on the page takes its place', () => {
    const spec = read(`A user has a name.\nShow "Top".\nShow users as a list with name.\nShow "End".\nInstead of statement 3, show users as a list with name, newest first.`)
    expect(spec.page.map((p) => p.kind)).toEqual(['text', 'show', 'text'])
  })
  test('a name still in use cannot be forgotten', () => {
    expect(() => read(`${BASE}\nGet active users as people here.\nForget statement 1.`)).toThrow(/no longer means anything/)
  })
})

describe('checking', () => {
  const never = (extra = '') => { const s = read(`${BASE}\n${extra}\n${NEVER}`); return checkPromise(s, s.promises[0]!, 2) }
  test('finds the hole and offers sentences that close it', () => {
    const r = never('Whenever user is removed from users, remove sessions with user equals that user.')
    if (r.status !== 'broken') throw new Error('should break')
    expect(r.suggest.length).toBe(2)
    expect(never(r.suggest.join('\n')).status).toBe('holds')
  })
  test('knows which statements a promise rests on', () => {
    const r = never('Whenever a user is removed from active users, remove that user\'s sessions.\nOnly add a session when its user is in active users.')
    expect(r).toMatchObject({ status: 'holds', needs: [2, 3] })
  })
  test('catches sentences that fight', () => {
    const r = checkSettles(read(`${BASE}\nWhenever a session is added, mark that session's user as active.\nWhenever a session is added, remove sessions whose user is not in active users.`.replace('Whenever a session is added, mark', 'A session belongs to a user.\nWhenever a session is added, mark')), 2)
    expect(r).toMatchObject({ status: 'broken', why: 'order' })
  })
  test('catches sentences that never finish', () => {
    const r = checkSettles(read(`A light has an on flag.\nWhenever a light becomes on, mark that light as not on.\nWhenever a light stops being on, mark that light as on.`), 1)
    expect(r).toMatchObject({ status: 'broken', why: 'loop' })
  })
})

describe('lifting', () => {
  const source = (d: string, only = /./) => Object.entries(files(d)).filter(([f]) => !/(^|\/)(given|store|page)\.ts$/.test(f) && only.test(f)).map(([path, text]) => ({ path, text }))
  test('sentences to Svelte and back give the same sentences', async () => {
    const d = dir()
    const spec = read(FULL)
    await build(spec, svelte, d, lock(), 2)
    const back = liftAll(source(d))
    const sorted = (xs: unknown[]) => xs.map(canonical).sort()
    expect(sorted(back.meanings)).toEqual(sorted(inForce(spec)))
    expect(back.unknown).toEqual([])
  })
  test('names with dashes too, which code writes another way', async () => {
    const spec = read(`A user has a last-name and an is-admin flag and a join-date date and a home-town of new-york or la.
Get users with last-name equals "a" as odd ones.
A sign-in belongs to a user and has a sign-count number.
Given users from @db.users.
Get the total sign-count of sign-ins as all sign counts.
Whenever a user is removed, remove sign-ins with user equals that user.
Only add a sign-in when its user's last-name is not empty.
Each user has a checkbox for is-admin.
Each user has an input for last-name.
Show a form to add a user with last-name, join-date and home-town.
Show users as a list with last-name and the number of sign-ins, sorted by last-name.
Show all sign counts.
Each user has a "+1 - 2" button to set last-name of that user to "b".`)
    const d = dir()
    expect((await build(spec, svelte, d, lock(), 1)).agrees!.wrong).toBeUndefined()
    const made = source(d)
    for (const s of made) if (s.path.endsWith('.svelte')) expect(compile(s.text, { filename: s.path }).warnings).toEqual([])
    const back = liftAll(made)
    expect(back.unknown).toEqual([])
    expect(back.meanings.map(canonical).sort()).toEqual(inForce(spec).map(canonical).sort())
  })
  const page = readFileSync(join(import.meta.dir, '../examples/lift/Members.svelte'), 'utf8')
  test('ordinary Svelte becomes a draft, and the draft exposes its bug', () => {
    const l = liftAll([{ path: 'Members.svelte', text: page }])
    expect(l.sentences.length).toBe(9)
    expect(l.unknown.length).toBe(2)
    const spec = read(`${l.sentences.join('\n')}\n${NEVER}`)
    const r = checkPromise(spec, spec.promises[0]!, 2)
    if (r.status !== 'broken') throw new Error('deactivating should leave a session behind')
    expect(r.story.at(-3)).toMatch(/becomes not active|"Deactivate"/)
    expect(r.suggest).toEqual(['Whenever a user is removed from active users, remove sessions with user equals that user.'])
  })
  test('a sorted list keeps its order, and one with no sentence for it is reported', () => {
    const rows = /\{#each (\S+) as/.exec(page)![1]!
    const list = (sorted: string) => liftAll([{ path: 'M.svelte', text: page.replace(`{#each ${rows} as`, `{#each ${sorted} as`) }])
    expect(list(`[...${rows}].sort((x, y) => y.id - x.id)`).sentences.join('\n')).toContain(', newest first')
    expect(list(`${rows}.toSorted(() => Math.random() - 0.5)`).unknown.join()).toContain('the order of')
  })
  test('reports functions that disagree instead of picking one', () => {
    const l = liftAll([{ path: 'M.svelte', text: page.replace('function exportCsv', 'function purge(id: number) {\n    users = users.filter((u) => u.id !== id)\n  }\n\n  function exportCsv') }])
    expect(l.unsure.join()).toMatch(/removeUser will remove .* but purge/)
    expect(l.meanings.some((m) => m.kind === 'rule')).toBe(false)
  })
})

describe('what is refused, because it would mean something nobody meant', () => {
  const cases: [string, RegExp][] = [
    ['A user has a name.\nGiven user with id equals 4 as user A.\nNever remove user A.\nForget statement 2.', /uses "user A", which no longer means anything/],
    ['An order has a total number.\nGet orders with total more than 5 as orders.', /"orders" already means every order/],
    ['Get users as members.\nGet members with name equals "x" as leaders.\nInstead of statement 1, get leaders as members.', /"members" would be made from itself/],
    ['Get users as lamps.\nWhenever a user is added, add a lamp.', /"lamps" already means something \(statement 1\)/],
    ['A product has a price number.\nGet products with price at least 1.5 as dear products.', /1\.5 is not a whole number/],
    ['A trip has a start date.\nGet trips with start equals 2026-02-30 as odd trips.', /start can't be "2026-02-30"/],
    ['Show "Hello.', /never ends|never closed/],
    ['Get users with id equals "x" as odd users.', /id can't be "x"/],
  ]
  for (const [text, why] of cases) test(text.split('\n').at(-1)!, () => expect(() => read(text)).toThrow(why))
  test('but a field may be called what it likes', () => expect(() => read('There is one lamp with set equals "abc" and from equals "x".')).not.toThrow())
})

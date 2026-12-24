// What ordinary code asks before it changes something. A sentence drafted from it has to stop exactly what the code stops, so the
// code is run as well: the same calls, in the same situations, have to change the same things.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { attempt, lift, read, type Change, type World } from './given'

const TYPES = `type Member = { id: number; name: string; banned: boolean; age: number }
type Task = { id: number; title: string; memberId: number; hours: number; done: boolean; status: 'open' | 'paid' | 'shipped' }
let members: Member[] = []
let tasks: Task[] = []
`
const lifted = (code: string) => { const { sentences, unknown, unsure } = lift([{ path: 'x.ts', text: TYPES + code }]); return { said: sentences.slice(2), unknown, unsure } }
const FOUND = 'const t = tasks.find((x) => x.id === id)', GONE = 'tasks = tasks.filter((x) => x.id !== id)'
const add = (before: string) => `export function addTask(title: string, memberId: number, hours: number) { ${before}tasks.push({ id: tasks.length + 1, title, memberId, hours, done: false, status: 'open' }) }`
const remove = (before: string) => `export function removeTask(id: number) { ${before}${GONE} }`

/** Each with what it is about, and what is drafted. */
const CASES: [string, string, string[]][] = [
  ['an empty text', add("if (title === '') return; "), ['Only add a task when its title is not empty.']],
  ['a text that is falsy', add('if (!title) return; '), ['Only add a task when its title is not empty.']],
  ['the length of a text', add('if (title.length === 0) { return } '), ['Only add a task when its title is not empty.']],
  ['throwing', add("if (!title.length) throw new Error('no'); "), ['Only add a task when its title is not empty.']],
  ['two reasons', add('if (!title || hours > 40) return; '), ['Only add a task when its title is not empty and its hours are at most 40.']],
  ['two that have to come together', add('if (!title && hours > 40) return; '), ['Only add a task when its title is not empty or its hours are at most 40.']],
  ['the other way around', add("if (title !== '' && 40 >= hours) "), ['Only add a task when its title is not empty and its hours are at most 40.']],
  ['what it belongs to', add('const m = members.find((x) => x.id === memberId); if (!m || m.banned || m.age < 18) return; '), ["Only add a task when its member is in members and its member's banned equals false and its member's age is at least 18."]],
  ['another with the same', add('if (tasks.some((t) => t.title === title)) return; '), ['Only add a task when there is no task with title equals its title.']],
  ['how many there are', add('if (tasks.filter((t) => t.memberId === memberId).length >= 2) return; '), ['Only add a task when the number of tasks with member equals its member is less than 2.']],
  ['one that was looked up', remove(`${FOUND}; if (!t || t.done) return; `), ['Only remove a task when its done equals false.']],
  ['all of it inside', remove(`${FOUND}; if (t && !t.done && t.hours > 0) `), ['Only remove a task when its done equals false and its hours are more than 0.']],
  ['a choice', remove(`${FOUND}; if (t?.status !== 'open') return; `), ['Only remove a task when its status equals "open".']],
  ['what rests on it', 'export function removeMember(id: number) { if (tasks.some((t) => t.memberId === id)) return; members = members.filter((m) => m.id !== id) }', ['Only remove a member when it has no tasks.']],
  ['only some of what rests on it', 'export function removeMember(id: number) { if (tasks.some((t) => t.memberId === id && !t.done)) return; members = members.filter((m) => m.id !== id) }', ['Only remove a member when it has no tasks with done equals false.']],
  ['a change of one field', `export function finish(id: number) { ${FOUND}; if (!t || t.hours === 0) return; t.done = true }`, ['Only change done of a task when its hours are not 0.']],
  ['a step', `export function pay(id: number) { ${FOUND}; if (!t) return; if (t.status !== 'open') return; t.status = 'paid' }`, ['Only change status of a task when its status equals "open".']],
  ['nothing to do', `export function finish(id: number) { ${FOUND}; if (!t || t.done) return; t.done = true }`, []],
  ['only one that is there', `export function finish(id: number) { ${FOUND}; if (t) t.done = true }`, []],
]
const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }

describe('what is asked before a change', () => {
  for (const [name, code, said] of CASES) test(name, () => {
    expect(lifted(code)).toEqual({ said, unknown: [], unsure: [] })
    // The same calls to the code and to the sentences.
    const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(TYPES + code.replace('export ', '') + '\nmain()').replace(/\nmain\(\);?\s*$/, '')
    const fn = /function (\w+)/.exec(code)![1]!
    const run = new Function('world', 'args', `${js}\nmembers = world.members; tasks = world.tasks\ntry { ${fn}(...args) } catch (e) { if (e.message !== 'no') throw e }\nreturn { members, tasks }`)
    const { program } = read(lift([{ path: 'x.ts', text: TYPES + code }]).sentences.join('\n'))
    const roll = seeded(name.length), pick = <T>(xs: T[]) => xs[Math.floor(roll() * xs.length)]!
    const cases: { world: World; change: Change; came: World }[] = []
    let stopped = 0
    for (let i = 0; i < 300; i++) {
      const members = Array.from({ length: pick([0, 1, 2]) }, (_, k) => ({ id: k + 1, name: 'm', banned: pick([true, false]), age: pick([17, 18, 19]) }))
      const tasks = Array.from({ length: members.length ? pick([0, 1, 2, 3]) : 0 }, (_, k) => ({ id: k + 1, title: pick(['', 'a', 'b']), memberId: pick(members).id, hours: pick([0, 1, 40, 41]), done: pick([true, false]), status: pick(['open', 'paid', 'shipped']) }))
      const told = (w: { members: typeof members; tasks: typeof tasks }) => ({ members: w.members, tasks: w.tasks.map(({ memberId, ...t }) => ({ ...t, member: memberId })) }) as World
      if (fn === 'addTask' && !members.length) continue // nothing for it to belong to, which is refused whatever is asked
      if (fn === 'removeMember' && tasks.length && i % 2) tasks.length = 0
      const id = pick([1, 2, 3])
      const args = fn === 'addTask' ? [pick(['', 'a', 'b']), pick(members).id, pick([0, 1, 40, 41])] : [id]
      const change: Change = fn === 'addTask' ? { do: 'add', set: 'tasks', row: { id: tasks.length + 1, title: args[0], member: args[1], hours: args[2], done: false, status: 'open' } }
        : fn === 'removeTask' ? { do: 'remove', set: 'tasks', id } : fn === 'removeMember' ? { do: 'remove', set: 'members', id } : { do: 'set', set: 'tasks', id, with: fn === 'pay' ? { status: 'paid' } : { done: true } }
      const now = told({ members, tasks })
      const came = told(run(structuredClone({ members, tasks }), args))
      if (came.tasks!.some((t) => !came.members!.some((m) => m.id === t.member))) continue // the code leaves a task that belongs to nobody, which Given never does
      if (Bun.deepEquals(came, now)) stopped++
      cases.push({ world: now, change, came })
    }
    const all = attempt(program, cases.map(({ world, change }) => ({ world, change })))
    expect(cases.flatMap((c, i) => (Bun.deepEquals(all[i]!.world, c.came) ? [] : [{ ...c, sentences: all[i] }])).slice(0, 1)).toEqual([])
    expect(stopped).toBeGreaterThan(10)
    expect(stopped).toBeLessThan(cases.length - 10)
  })
})

describe('what can not be said is told, and not guessed', () => {
  test('nothing that sentences know', () => {
    for (const line of ['if (Math.random() > 0.5) return', 'if (title.trim() === "") return', 'if (limit < 3) return', 'if (title > other(title)) return']) {
      const r = lifted(add(`${line}; `))
      expect(r.said).toEqual([])
      expect(r.unknown.join()).toContain(line)
    }
  })
  test('a link that may lead to nothing, where the code and a sentence would differ', () => {
    const r = lifted(add('const m = members.find((x) => x.id === memberId); if (m?.banned) return; '))
    expect(r.said).toEqual([])
    expect(r.unknown.join()).toContain('if (m?.banned) return')
  })
  test('after the change it is too late to ask', () => {
    const r = lifted(`export function removeTask(id: number) { ${GONE}; if (tasks.length > 3) return; members = [] }`)
    expect(r.said).toEqual([])
    expect(r.unknown.join()).toContain('if (tasks.length > 3) return')
  })
  test('and neither does it hold for what comes after it', () => {
    const r = lifted(`export function removeTask(id: number) { ${FOUND}; if (t && t.done) { ${GONE} }; members = members.filter((m) => m.id !== id) }`)
    expect(r.said).toEqual(['Only remove a task when its done equals true.'])
    expect(r.unknown.join()).toContain('members = members.filter')
  })
  test('when only some of the code asks', () => {
    const r = lifted(`${remove(`${FOUND}; if (!t || t.done) return; `)}\nexport function drop(id: number) { ${GONE} }`)
    expect(r.said).toEqual([])
    expect(r.unsure.join()).toContain('Only remove a task when its done equals false.')
  })
})

test('a type that only helps the code is not a thing', () => {
  const helper = 'type Different = { shape: Shape; id: number; row?: Row }\n'
  const { sentences, unknown } = lift([{ path: 'x.ts', text: TYPES + helper }])
  expect(sentences).toEqual(lift([{ path: 'x.ts', text: TYPES }]).sentences)
  expect(unknown).toEqual(['x.ts:5  shape: Shape;', 'x.ts:5  row?: Row'])
  // With some of them in a list it is one, whatever is left out, and so is one with nothing but an id.
  expect(lift([{ path: 'x.ts', text: `${TYPES}${helper}let all: Different[] = []` }]).meanings).toContainEqual({ kind: 'thing', name: 'different', fields: [] })
  expect(lift([{ path: 'x.ts', text: `${TYPES}type Empty = { id: number }` }]).meanings).toContainEqual({ kind: 'thing', name: 'empty', fields: [] })
  // What reaches a source has nothing that looks like one either.
  for (const f of ['store', 'source']) expect(lift([{ path: `${f}.ts`, text: readFileSync(`targets/typescript/files/${f}.ts`, 'utf8') }]).meanings).toEqual([])
})

test('that people sign in is said to be missing, and an app about cookies has none of it', () => {
  const missing = (path: string, text: string) => lift([{ path: 'x.ts', text: TYPES }, { path, text }]).unknown.filter((x) => x.includes('how people sign in'))
  expect(missing('auth.ts', `export const who = (request: { headers: { cookie?: string } }) =>\n  request.headers.cookie`)).toEqual([expect.stringMatching(/^auth\.ts:2 .*say it: "People sign in with their email\."$/)])
  expect(missing('Top.svelte', '<input type="password" />').length).toBe(1)
  expect(missing('bakery.ts', `type Cookie = { id: number; name: string; session: string }\nlet cookies: Cookie[] = []\nexport function addCookie(name: string) { cookies.push({ id: cookies.length + 1, name, session: '' }) }`)).toEqual([])
  expect(missing('Members.svelte', readFileSync('examples/lift/Members.svelte', 'utf8'))).toEqual([]) // it only says who is asking, and so does the draft
})

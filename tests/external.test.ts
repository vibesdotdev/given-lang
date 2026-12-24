// Targets that are programs of their own, and are given nothing but the published form.
import { describe, expect, test } from 'bun:test'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { worked } from './random'
import { build, given, read } from './given'
import { dir } from './helpers'

const python = resolve('examples/targets/python')
const code = join(python, 'python.py')
const sample = (name: string) => read(readFileSync(`samples/${name}.given`, 'utf8'))
/** The Python target, with something changed about it. */
const like = (from: string, to: string) => {
  const was = readFileSync(code, 'utf8')
  expect(was).toContain(from)
  const d = dir()
  mkdirSync(d, { recursive: true })
  const path = join(d, 'target')
  writeFileSync(path, was.replace(from, to))
  chmodSync(path, 0o755)
  return path
}

describe('a target in Python', () => {
  for (const name of ['todo', 'chat', 'weather', 'payment', 'stock', 'team', 'booking', 'timer'])
    test(`agrees on ${name}`, async () => {
      const { cases, wrong } = build(sample(name), python, dir())
      expect(wrong).toBeUndefined()
      expect(cases).toBeGreaterThan(200)
    }, 60_000)
  test('agrees on programs made at random', async () => {
    for (let i = 100; i < 108; i++) expect(build(read(worked(i)), python, dir()).wrong).toBeUndefined()
  }, 60_000)
})

describe('a target is not trusted', () => {
  const spec = sample('team')
  const wrong = (t: string) => build(spec, t, dir()).wrong
  test('what does something else is found out', async () => {
    expect(wrong(like('if a == act and s == set', 'if a == act and s == set and a != "remove"'))).toMatch(/expected it to be refused/)
    expect(wrong(like('out["refused"] = str(e)', 'out["refused"] = "no"'))).toMatch(/refused, but by no sentence/)
    expect(wrong(like('return results', 'return results[1:]'))).toMatch(/asked to try/)
  }, 60_000)
  test('it can say what it has no way to do, and can only write in its folder', async () => {
    expect(() => wrong(like('return [{"path": "given.py"', 'print(json.dumps({"cannot": [{"n": "3", "why": "no"}]})); sys.exit()\n    return [{"path": "given.py"'))).toThrow(/Statement 3: no/)
    expect(() => wrong(like('{"path": "given.py"', '{"path": "../given.py"'))).toThrow(/outside its folder/)
    expect(() => wrong(like('message = json', 'raise Exception("dear me")\nmessage = json'))).toThrow(/dear me/)
  })
  test('only a path names one', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'app.given'), 'Show "Hello".')
    const to = (name: string) => given(['build', 'app.given', '--to', name], at).err
    for (const name of ['python', 'toString']) expect(to(name)).toContain(`There is no target called ${name}. Given has mysql, postgres, sqlite, svelte and typescript`)
    expect(to('./nowhere')).toBe('There is no target ./nowhere.\n')
  })
})

test('the published form says everything one way', () => {
  const core = read('A user has an admin flag.\nA note belongs to a user.\nGiven the signed-in user as me.\nOnly remove a note when its user is me or I am an admin.\nThere are never more than 2 notes per user.').program
  expect(core.given).toBe(3)
  expect(core.guards[0]!.when.op).toBe('or')
  expect(core.promises[0]!.wrong).toEqual({ set: 'notes', where: { op: 'gt', a: { op: 'count', set: 'notes', as: 'x0', where: { op: 'eq', a: { op: 'get', field: 'user', of: { op: 'var', name: 'x0' } }, b: { op: 'get', field: 'user', of: { op: 'var', name: 'row' } } } }, b: { op: 'number', value: 2 } } })
})

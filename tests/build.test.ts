import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { build, given, hold, read } from './given'
import { FULL, NEVER, dir, files, growing, lock } from './helpers'
import { program } from './random'

describe('building', () => {
  for (const target of ['typescript', 'svelte'])
    test(`${target}: building step by step gives the same files as building once`, () => growing(target), 30_000)

  /** The program in a folder of its own, where it keeps its record of what was checked. */
  const kept = () => { const at = dir(); mkdirSync(at, { recursive: true }); return (text: string, ...words: string[]) => { writeFileSync(join(at, 'app.given'), text); return given([words[0] ?? 'check', 'app.given', ...words.slice(1)], at, { GIVEN_SOLVER: 'none' }) } }
  const checked = (out: string) => out.split('\n').filter((l) => /^(holds|BREAKS|GAVE UP)/.test(l))
  test('a rewording with the same meaning rebuilds and rechecks nothing', () => {
    const run = kept()
    expect(run(FULL, 'build', '--to', 'typescript').code).toBe(0)
    const { code, out } = run(FULL.replace("remove that user's sessions", 'delete sessions with user equals that user').replace('Only add', 'Only create'), 'build', '--to', 'typescript')
    expect(code).toBe(0)
    expect(checked(out).length).toBeGreaterThan(0)
    expect(checked(out).every((l) => l.endsWith('unchanged'))).toBe(true)
    expect(out).toMatch(/typescript: 0 written, \d+ unchanged  /)
    expect(out).toContain('changes tried (unchanged)')
  })
  test('a check is redone only when something it depends on changes', () => {
    const run = kept()
    run(`${FULL}\n${NEVER}`)
    const more = checked(run(`${FULL}\n${NEVER}\nAn order has a total number.\nWhenever an order is added, remove orders with total less than 0.`).out)
    const about = more.filter((l) => /sessions|session belongs/.test(l.split('. ')[0]!))
    expect(about.length).toBeGreaterThan(1)
    expect(about.every((l) => l.endsWith('unchanged'))).toBe(true)
    expect(more.some((l) => !l.endsWith('unchanged'))).toBe(true)
  })
  test('accepted statements cannot change meaning or disappear', () => {
    const run = kept()
    expect(run(FULL).code).toBe(0)
    for (const [text, says] of [[FULL.replace('id equals 4', 'id equals 5'), 'Statement 4 no longer means what it did.'], [FULL.split('\n').slice(0, -1).join('\n'), 'Statement 11 is gone.']] as const) {
      const r = run(text)
      expect([r.code, r.err.split('\n')[1]]).toEqual([1, expect.stringContaining(says)])
    }
  })
  test('never writes over a file that was edited by hand', async () => {
    const [d, l] = [dir(), lock()]
    build(read(FULL), 'typescript', d, l, 2)
    const path = join(d, 'rules/s007.ts')
    writeFileSync(path, readFileSync(path, 'utf8') + '// mine\n')
    const b = build(read(FULL + '\nInstead of statement 7, only add a session when its user is not user A.'), 'typescript', d, l, 2)
    expect(b.edited).toContain('rules/s007.ts')
    expect(readFileSync(path, 'utf8')).toContain('// mine')
  })
  test('the Svelte components compile', async () => {
    const d = dir()
    build(read(FULL), 'svelte', d, lock(), 2)
    const pages = Object.entries(files(d)).filter(([f]) => f.endsWith('.svelte'))
    expect(pages.length).toBe(2)
    for (const [f, text] of pages) for (const generate of ['client', 'server'] as const) expect(compile(text, { filename: f, generate }).warnings).toEqual([])
  })
})

describe('generated TypeScript is really compared', () => {
  test('a broken TypeScript rule is caught', async () => {
    const d = dir()
    build(read(FULL), 'typescript', d, lock(), 2)
    const path = join(d, 'rules/s006.ts')
    writeFileSync(path, readFileSync(path, 'utf8').replace('session.user === user.id', 'session.id === user.id'))
    expect(hold(read(FULL), 'typescript', d).wrong).toBeDefined()
  })
  test('TypeScript agrees with the checker on 60 programs', async () => {
    let cases = 0
    for (let seed = 1; seed <= 60; seed++) {
      const b = build(read(program(seed)), 'typescript', dir(), lock(), 1)
      if (b.wrong) throw new Error(`${program(seed)}\n${b.wrong}`)
      cases += b.cases
    }
    expect(cases).toBeGreaterThan(2000)
  }, 60_000)
})

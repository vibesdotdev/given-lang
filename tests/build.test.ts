import { describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { read } from '../src/read'
import { accept, build, changedHistory, checkAll } from '../src/build'
import { conformTypescript } from '../src/conform'
import { typescript } from '../src/targets/typescript'
import { svelte } from '../src/targets/svelte'
import { FULL, NEVER, dir, files, growing, lock } from './helpers'
import { program } from './random'

describe('building', () => {
  for (const target of [typescript, svelte])
    test(`${target.name}: building step by step gives the same files as building once`, () => growing(target))

  test('a rewording with the same meaning rebuilds and rechecks nothing', async () => {
    const [d, l] = [dir(), lock()]
    const before = read(FULL)
    checkAll(before, l, 2)
    accept(before, l)
    await build(before, typescript, d, l, 2)
    const after = read(FULL.replace("remove that user's sessions", 'delete sessions with user equals that user').replace('Only add', 'Only create'))
    expect(changedHistory(after, l)).toEqual([])
    expect(checkAll(after, l, 2).every((c) => c.kept)).toBe(true)
    expect(await build(after, typescript, d, l, 2)).toMatchObject({ written: [], removed: [], agrees: { kept: true } })
  })
  test('a check is redone only when something it depends on changes', () => {
    const l = lock()
    checkAll(read(`${FULL}\n${NEVER}`), l, 2)
    const more = checkAll(read(`${FULL}\n${NEVER}\nAn order has a total number.\nWhenever an order is added, remove orders with total less than 0.`), l, 2)
    expect(more.filter((c) => /sessions|session belongs/.test(c.title)).every((c) => c.kept)).toBe(true)
    expect(more.some((c) => !c.kept)).toBe(true)
  })
  test('accepted statements cannot change meaning or disappear', () => {
    const l = lock()
    accept(read(FULL), l)
    expect(changedHistory(read(FULL.replace('id equals 4', 'id equals 5')), l)[0]?.n).toBe(4)
    expect(changedHistory(read(FULL.split('\n').slice(0, -1).join('\n')), l)[0]?.n).toBe(11)
  })
  test('never writes over a file that was edited by hand', async () => {
    const [d, l] = [dir(), lock()]
    await build(read(FULL), typescript, d, l, 2)
    const path = join(d, 'rules/s007.ts')
    writeFileSync(path, readFileSync(path, 'utf8') + '// mine\n')
    const b = await build(read(FULL + '\nInstead of statement 7, only add a session when its user is not user A.'), typescript, d, l, 2)
    expect(b.edited).toContain('rules/s007.ts')
    expect(readFileSync(path, 'utf8')).toContain('// mine')
  })
  test('the Svelte components compile', async () => {
    const d = dir()
    await build(read(FULL), svelte, d, lock(), 2)
    const pages = Object.entries(files(d)).filter(([f]) => f.endsWith('.svelte'))
    expect(pages.length).toBe(2)
    for (const [f, text] of pages) for (const generate of ['client', 'server'] as const) expect(compile(text, { filename: f, generate }).warnings).toEqual([])
  })
})

describe('generated TypeScript is really compared', () => {
  test('a broken TypeScript rule is caught', async () => {
    const d = dir()
    await build(read(FULL), typescript, d, lock(), 2)
    const path = join(d, 'rules/s006.ts')
    writeFileSync(path, readFileSync(path, 'utf8').replace('session.user === user.id', 'session.id === user.id'))
    expect((await conformTypescript(read(FULL), d, 2)).wrong).toBeDefined()
  })
  test('TypeScript agrees with the checker on 60 programs', async () => {
    let cases = 0
    for (let seed = 1; seed <= 60; seed++) {
      const b = await build(read(program(seed)), typescript, dir(), lock(), 1)
      if (b.agrees?.wrong) throw new Error(`${program(seed)}\n${b.agrees.wrong}`)
      cases += b.agrees!.cases
    }
    expect(cases).toBeGreaterThan(2000)
  }, 60_000)
})

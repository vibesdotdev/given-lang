// Every sample, through every target that needs no compiler of its own. `waiting` is the scoreboard: a
// sample leaves it when its sentences can all be read, and must then work everywhere.
import { describe, expect, test } from 'bun:test'
import { readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Glob } from 'bun'
import { compile } from 'svelte/compiler'
import { build, canonical, check, given, inForce, lift, read, write, type Meaning, type Spec } from './given'
import { dir, files, lock } from './helpers'

const waiting = ['fizzbuzz', 'tictactoe']
const root = resolve(import.meta.dir, '../samples')
const all = [...new Glob('**/*.given').scanSync(root)].map((f) => f.replace('.given', '')).sort()
const load = (name: string) => [readFileSync(`${root}/${name}.given`, 'utf8'), `${root}/${name}.given`] as const

test('the samples still waiting for a kind of sentence', () => {
  expect(all.filter((n) => given(['read', `${root}/${n}.given`], '.').code !== 0)).toEqual(waiting)
})

describe('samples', () => {
  for (const name of all.filter((n) => !waiting.includes(n))) {
    test(`${name} holds, and every target does what it says`, () => {
      const spec = read(...load(name))
      expect(check(spec).filter((c) => c.status !== 'holds').map((c) => c.title)).toEqual([])
      for (const target of ['typescript', 'svelte', 'sqlite']) {
        const d = dir()
        if (target === 'sqlite' && spec.program.sees) { expect(() => build(spec, target, d, lock())).toThrow('sqlite can\'t keep anything from anyone yet'); continue }
        expect(build(spec, target, d, lock()).wrong).toBeUndefined()
        const made = files(d)
        for (const [f, text] of Object.entries(made)) if (f.endsWith('.svelte')) expect(compile(text, { filename: f }).warnings).toEqual([])
        if (target !== 'sqlite' && Object.keys(spec.files).length === 1) comesBack(spec, made, target === 'svelte')
      }
    }, 120_000)
  }
})

/** What the types of everything here are checked with, in .github/workflows/ci.yml too. */
const TYPESCRIPT = 'typescript@6.0.3'
test('the generated TypeScript has no type errors', () => {
  const d = dir()
  const ready = all.filter((n) => !waiting.includes(n))
  for (const name of ready) write(read(...load(name)), 'typescript', join(d, name))
  symlinkSync(resolve(import.meta.dir, '../node_modules'), join(d, 'node_modules'))
  const options = { strict: true, erasableSyntaxOnly: true, noEmit: true, skipLibCheck: true, target: 'ESNext', module: 'ESNext', moduleResolution: 'bundler', types: ['bun'] }
  writeFileSync(join(d, 'tsconfig.json'), JSON.stringify({ compilerOptions: options, files: ready.map((n) => `${n}/index.ts`) }))
  const run = () => { const p = Bun.spawnSync([process.execPath, 'x', '--package', TYPESCRIPT, 'tsc', '-p', d]); return { code: p.exitCode, said: p.stdout.toString() } } // Bun says what it downloads on the other one
  expect(run()).toEqual({ code: 0, said: '' })
  writeFileSync(join(d, ready[0]!, 'index.ts'), 'export const wrong: number = "a"\n') // and it does look
  expect(run().said).toContain('TS2322')
}, 60_000)

/** Generated code, lifted, says the same as the sentences it came from. */
function comesBack(spec: Spec, made: Record<string, string>, withPage: boolean) {
  const back = lift(Object.entries(made).filter(([f]) => !/(^|\/)(given|day|seen|shown|store|sources?|page)\.ts$/.test(f)).map(([path, text]) => ({ path, text })))
  const gone = ['never', 'atmost', 'example', ...(withPage ? [] : ['head', 'header', 'show', 'tell', 'value', 'form', 'input', 'link', 'links', 'put'])] // checked, but not in the code
  const want = inForce(spec).filter((m) => !gone.includes(m.kind)) as Meaning[]
  const sorted = (ms: Meaning[]) => ms.map((m) => canonical(m.kind === 'told' ? { ...m, of: '' } : m)).sort() // statements have other numbers in a draft
  expect(sorted(back.meanings)).toEqual(sorted(want))
  expect(back.unknown).toEqual([])
}

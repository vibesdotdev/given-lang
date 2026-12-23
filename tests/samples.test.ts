// Every sample, through every target that needs no compiler of its own. `waiting` is the scoreboard: a
// sample leaves it when its sentences can all be read, and must then work everywhere.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import ts from 'typescript'
import { Glob } from 'bun'
import { compile } from 'svelte/compiler'
import { canonical, type Meaning, type Spec } from '../src/ir'
import { read, readLoosely } from '../src/read'
import { build, checkAll } from '../src/build'
import { liftAll } from '../src/lift'
import { sqlite } from '../src/targets/sqlite'
import { svelte } from '../src/targets/svelte'
import { typescript } from '../src/targets/typescript'
import { dir, files, inForce, lock } from './helpers'

const waiting = ['fizzbuzz', 'login', 'tictactoe']
const root = resolve(import.meta.dir, '../samples')
const all = [...new Glob('**/*.given').scanSync(root)].map((f) => f.replace('.given', '')).sort()
const load = (name: string) => [readFileSync(`${root}/${name}.given`, 'utf8'), `${root}/${name}.given`] as const

test('the samples still waiting for a kind of sentence', () => {
  expect(all.filter((n) => readLoosely(...load(n)).errors.length)).toEqual(waiting)
})

describe('samples', () => {
  for (const name of all.filter((n) => !waiting.includes(n))) {
    test(`${name} holds, and every target does what it says`, async () => {
      const spec = read(...load(name))
      expect(checkAll(spec, lock(), 2).filter((c) => c.result.status !== 'holds').map((c) => c.title)).toEqual([])
      for (const target of [typescript, svelte, sqlite]) {
        const d = dir()
        expect((await build(spec, target, d, lock(), 2)).agrees?.wrong).toBeUndefined()
        const made = files(d)
        for (const [f, text] of Object.entries(made)) if (f.endsWith('.svelte')) expect(compile(text, { filename: f }).warnings).toEqual([])
        if (target !== sqlite && !spec.modules.length) comesBack(spec, made, target === svelte)
      }
    }, 60_000)
  }
})

test('the generated TypeScript has no type errors', () => {
  const d = dir()
  const roots = all.filter((n) => !waiting.includes(n)).map((name) => {
    for (const u of typescript.units(read(...load(name)))) { mkdirSync(dirname(join(d, name, u.path)), { recursive: true }); writeFileSync(join(d, name, u.path), u.text()) }
    return join(d, name, 'index.ts')
  })
  const options = { strict: true, erasableSyntaxOnly: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: ['bun'], typeRoots: [resolve(import.meta.dir, '../node_modules/@types')] }
  expect(ts.getPreEmitDiagnostics(ts.createProgram(roots, options)).map((x) => `${x.file?.fileName.replace(d, '')}: ${ts.flattenDiagnosticMessageText(x.messageText, ' ')}`)).toEqual([])
}, 60_000)

/** Generated code, lifted, says the same as the sentences it came from. */
function comesBack(spec: Spec, made: Record<string, string>, withPage: boolean) {
  const back = liftAll(Object.entries(made).filter(([f]) => !/(^|\/)(given|store|page)\.ts$/.test(f)).map(([path, text]) => ({ path, text })))
  const gone = ['never', 'atmost', 'example', ...(withPage ? [] : ['head', 'show', 'tell', 'value', 'form', 'input'])] // checked, but not in the code
  const want = inForce(spec).filter((m) => !gone.includes(m.kind)) as Meaning[]
  const sorted = (ms: Meaning[]) => ms.map(canonical).sort()
  expect(sorted(back.meanings)).toEqual(sorted(want))
  expect(back.unknown).toEqual([])
}

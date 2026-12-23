// Remembers what has been accepted, proved and generated, so only what a change affects is redone.
//
// The record sits beside the source as `name.given.lock`:
//   statements  the meaning of each accepted statement; these can be reworded but not changed
//   checks      results, by everything that could affect them
//   built       for each target, what each file was generated from and what was written

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { canonical, hash, type N, type Spec } from './ir'
import { checkExample, checkPromise, checkSettles, describe, everything, implied, promiseSlice, sliceKey, statementsIn, type Result } from './check'
import { conformBlood, conformSqlite, conformTypescript, type Conformance } from './conform'
import type { Target } from './targets/target'

type Known = Result & { idle?: N[]; careful?: string[] }
export type Lock = {
  statements: string[]
  checks: Record<string, Known>
  built: Record<string, { files: Record<string, { from: string; text: string }>; agrees?: { key: string; cases: number } }>
}

export const lockPath = (file: string) => `${file}.lock`

export function loadLock(file: string): Lock {
  const path = lockPath(file)
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { statements: [], checks: {}, built: {} }
}

export const saveLock = (file: string, lock: Lock) => writeFileSync(lockPath(file), JSON.stringify(lock, null, 1) + '\n')

const meaningOf = (s: Spec['statements'][number]) => hash(s.meanings)

/** Accepted statements may be reworded, never changed or taken away: later ones refer to them. */
export function changedHistory(spec: Spec, lock: Lock): { n: number; problem: string }[] {
  return lock.statements.flatMap((was, i) => {
    const s = spec.statements[i]
    if (!s) return [{ n: i + 1, problem: `Statement ${i + 1} is gone. To drop it, put it back and append "Forget statement ${i + 1}."` }]
    if (meaningOf(s) !== was) return [{ n: i + 1, problem: `Statement ${i + 1} no longer means what it did. Put it back and append "Instead of statement ${i + 1}, …"` }]
    return []
  })
}

export const accept = (spec: Spec, lock: Lock) => void (lock.statements = spec.statements.map(meaningOf))

export type Checked = { title: string; result: Known; kept: boolean; from?: string }

/** Statement numbers as the file they are all from would write them, or nothing if they are from several. */
function athome(ns: N[]): { module: string; ns: number[] } | undefined {
  const names = new Set(ns.map((n) => (typeof n === 'number' ? '' : n.slice(0, n.lastIndexOf(' ')))))
  const [module] = names
  return names.size === 1 && module ? { module, ns: ns.map((n) => Number(String(n).slice(module.length + 1))) } : undefined
}

/**
 * `locks` holds what the files this one uses already know about themselves. A promise that nothing here
 * can affect was settled there, and is not worked out again.
 */
export function checkAll(spec: Spec, lock: Lock, scope: number, locks: Record<string, Lock> = {}): Checked[] {
  const used: Lock['checks'] = {}
  const run = (title: string, key: string, go: () => Known): Checked => {
    const kept = key in lock.checks
    const result = kept ? lock.checks[key]! : go()
    used[key] = result
    return { title, result, kept }
  }
  const out = [...spec.promises, ...implied(spec)].map((p): Checked => {
    const { n, ...bare } = p
    // A stored story names statements by number, and the numbers of accepted statements never change.
    const slice = promiseSlice(spec, p)
    const numbers = statementsIn(spec, slice)
    const home = athome([n, ...numbers])
    const there = home && locks[home.module]?.checks[sliceKey(spec, slice, [bare, home.ns.slice(1)], scope)]
    if (there?.status === 'holds') return { title: describe(spec, p), result: { ...there, needs: there.needs.map((x) => `${home!.module} ${x}`) }, kept: true, from: home!.module }
    return run(describe(spec, p), sliceKey(spec, slice, [bare, numbers], scope), () => checkPromise(spec, p, scope))
  })
  const slice = everything(spec)
  if (spec.rules.length || spec.guards.length || spec.refuses.length || spec.everys.length)
    out.push(run('The sentences finish, and never disagree with each other', sliceKey(spec, slice, ['settles', statementsIn(spec, slice)], scope), () => checkSettles(spec, scope)))
  for (const x of spec.examples) {
    const { n, ...bare } = x
    out.push(run(`Example ${n}`, sliceKey(spec, slice, [bare, [...spec.things.values()].map((t) => t.fields), statementsIn(spec, slice)], 0), () => checkExample(spec, x)))
  }
  lock.checks = used
  return out
}

export type Built = { written: string[]; kept: number; removed: string[]; edited: string[]; agrees?: Conformance & { kept: boolean } }

export async function build(spec: Spec, target: Target, dir: string, lock: Lock, scope: number): Promise<Built> {
  const was = lock.built[target.name] ?? { files: {} }
  const now: Lock['built'][string] = { files: {} }
  const out: Built = { written: [], kept: 0, removed: [], edited: [] }
  const units = target.units(spec)
  for (const u of units) {
    const path = join(dir, u.path)
    const from = hash([target.name, target.version, u.from])
    const old = was.files[u.path]
    const disk = existsSync(path) ? hash(readFileSync(path, 'utf8')) : undefined
    if (old && disk && disk !== old.text) {
      out.edited.push(u.path) // someone changed this by hand: never write over it
      now.files[u.path] = old
      continue
    }
    if (old && disk && old.from === from) {
      out.kept++
      now.files[u.path] = old
      continue
    }
    const text = u.text()
    now.files[u.path] = { from, text: hash(text) }
    if (disk === hash(text)) { out.kept++; continue }
    await mkdir(dirname(path), { recursive: true })
    writeFileSync(path, text)
    out.written.push(u.path)
  }
  for (const [path, old] of Object.entries(was.files)) {
    if (path in now.files) continue
    const full = join(dir, path)
    if (!existsSync(full)) continue
    if (hash(readFileSync(full, 'utf8')) !== old.text) { out.edited.push(path); continue }
    rmSync(full)
    out.removed.push(path)
  }
  const key = hash([scope, canonical(now.files), out.edited])
  if (was.agrees?.key === key && !out.written.length) out.agrees = { cases: was.agrees.cases, kept: true }
  else {
    const result = target.name === 'blood' ? await conformBlood(spec, dir, scope) : target.name === 'sqlite' ? await conformSqlite(spec, dir, scope) : await conformTypescript(spec, target.name === 'svelte' ? join(dir, 'logic') : dir, scope)
    out.agrees = { ...result, kept: false }
  }
  if (!out.agrees.wrong) now.agrees = { key, cases: out.agrees.cases }
  lock.built[target.name] = now
  return out
}

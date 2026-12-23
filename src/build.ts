// Remembers what has been accepted, proved and generated, so only what a change affects is redone.
//
// The record sits beside the source as `name.given.lock`:
//   statements  the meaning of each accepted statement; these can be reworded but not changed
//   checks      results, by everything that could affect them
//   built       for each target, what was written in each file, and whether it was held to the checker
//
// blood/keep.blood writes the same record, byte for byte, so either program can go on from the other's.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { lower } from './core'
import { hash, saidOf, type N, type Spec } from './ir'
import { checkExample, checkPromise, checkSettles, describe, everything, implied, promiseSlice, sliceKey, statementsIn, whole, type Promise_, type Result } from './check'
import { conform, type Conformance } from './conform'
import { Untried, type Target } from './targets/target'

type Known = Result & { idle?: N[]; careful?: string[] }
export type Lock = {
  statements: string[]
  checks: Record<string, Known>
  built: Record<string, { files: Record<string, { text: string }>; agrees?: { key: string; cases: number } }>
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

/** The file these statements are all from, if that is another one. */
function homeOf(ns: N[]): string | undefined {
  const names = new Set(ns.map((n) => (typeof n === 'number' ? '' : n.slice(0, n.lastIndexOf(' ')))))
  return names.size === 1 ? [...names][0] || undefined : undefined
}

/** Every promise, and what is already known about it as things are now. Works nothing out, so it is quick. */
export function remembered(spec: Spec, lock: Lock, scope: number, locks: Record<string, Lock> = {}): { p: Promise_; title: string; key: string; old?: Checked }[] {
  return [...spec.promises, ...implied(spec)].map((p, promise) => {
    const slice = promiseSlice(spec, p)
    const title = describe(spec, p)
    const home = homeOf([p.n, ...statementsIn(spec, slice)])
    const there = home === undefined ? home : locks[home]?.checks[sliceKey(spec, slice, { promise }, scope, home)]
    const key = sliceKey(spec, slice, { promise }, scope)
    if (there?.status === 'holds') return { p, title, key, old: { title, result: { ...there, needs: there.needs.map((x) => `${home} ${x}`) }, kept: true, from: home } }
    return { p, title, key, ...(key in lock.checks ? { old: { title, result: lock.checks[key]!, kept: true } } : {}) }
  })
}

/**
 * `locks` holds what the files this one uses already know about themselves. A promise that nothing here
 * can affect was settled there, and is not worked out again.
 */
export function checkAll(spec: Spec, lock: Lock, scope: number, locks: Record<string, Lock> = {}): Checked[] {
  const used: Lock['checks'] = {}
  const known = remembered(spec, lock, scope, locks)
  const run = (title: string, key: string, go: () => Known): Checked => {
    const kept = key in lock.checks
    const result = kept ? lock.checks[key]! : go()
    used[key] = result
    return { title, result, kept }
  }
  const out = known.map(({ p, title, key, old }): Checked => (old?.from ? old : run(title, key, () => checkPromise(spec, p, scope))))
  if (spec.rules.length || saidOf(spec.guards).length || spec.refuses.length || spec.everys.length)
    out.push(run('The sentences finish, and never disagree with each other', sliceKey(spec, everything(spec), 'settles', scope), () => checkSettles(spec, scope)))
  for (const example of spec.examples) out.push(run(`Example ${example.n}`, sliceKey(spec, whole(spec), { example }, 0), () => checkExample(spec, example)))
  lock.checks = used
  return out
}

export type Built = { written: string[]; kept: number; removed: string[]; edited: string[]; agrees?: Conformance & { kept: boolean }; untried?: string }

export async function build(spec: Spec, target: Target, dir: string, lock: Lock, scope: number): Promise<Built> {
  const was = lock.built[target.name] ?? { files: {} }
  const now: Lock['built'][string] = { files: {} }
  const out: Built = { written: [], kept: 0, removed: [], edited: [] }
  for (const u of target.units(spec).sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const path = join(dir, u.path)
    const old = was.files[u.path]
    const disk = existsSync(path) ? hash(readFileSync(path, 'utf8')) : undefined
    if (old && disk && disk !== old.text) {
      out.edited.push(u.path) // someone changed this by hand: never write over it
      now.files[u.path] = old
      continue
    }
    const text = u.text()
    now.files[u.path] = { text: hash(text) }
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
  // Everything a target is told, but for what it has no part in: a promise is the checker's, and a page is only looked at.
  const { promises: _p, page: _g, ...program } = lower(spec)
  const key = hash([scope, program, now.files, out.edited])
  if (was.agrees?.key === key && !out.written.length) out.agrees = { cases: was.agrees.cases, kept: true }
  else {
    try { out.agrees = { ...(await conform(spec, target, dir, scope)), kept: false } } catch (e) {
      if (!(e instanceof Untried)) throw e
      out.untried = e.message
    }
  }
  if (out.agrees && !out.agrees.wrong) now.agrees = { key, cases: out.agrees.cases }
  lock.built[target.name] = now
  return out
}

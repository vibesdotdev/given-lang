import { Database } from 'bun:sqlite'
import { afterAll, expect } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build, given, read, type Lock } from './given'
import { grow } from './texts'

export * from './texts'
export { inForce } from './given'

const root = mkdtempSync(join(tmpdir(), 'given-'))
afterAll(() => rmSync(root, { recursive: true, force: true }), 60_000) // a busy machine takes its time
let dirs = 0
export const dir = () => join(root, String(++dirs))
export const lock = (): Lock => ({ text: '' })
/** The generated files under a folder, without what running them leaves behind. */
export const files = (d: string): Record<string, string> =>
  Object.fromEntries(
    (readdirSync(d, { recursive: true }) as string[])
      .filter((f) => /\.(ts|svelte|blood)$/.test(f) && !/conform|\.blood\//.test(f) && statSync(join(d, f)).isFile())
      .sort()
      .map((f) => [f, readFileSync(join(d, f), 'utf8')]),
  )

/** Build after every added sentence, and compare with building from nothing. */
export function growing(target: string) {
  const [d, l] = [dir(), lock()]
  for (let i = 1; i <= grow.length; i++) {
    const spec = read(grow.slice(0, i).join('\n'))
    const b = build(spec, target, d, l, 1)
    expect(b.wrong ?? b.untried).toBeUndefined()
    if (i % 3 === 2 || i === grow.length) {
      const clean = dir()
      build(spec, target, clean, lock(), 1)
      expect(files(d)).toEqual(files(clean))
    }
  }
}

/** A real SQLite database made ready for a program, or changed to what it needs now. `more` can have --rules. */
export function prepared(text: string, path = join(dir(), 'app.db'), ...more: string[]): Database {
  const at = dir()
  for (const d of [at, dirname(path)]) mkdirSync(d, { recursive: true })
  const spec = read(text, join(at, 'app.given'))
  for (const [name, x] of Object.entries(spec.files)) if (name.startsWith(at)) writeFileSync(name, x)
  const r = given(['data', join(at, 'app.given'), '--db', path, '--apply', ...more], at)
  if (r.code) throw new Error(r.out + r.err)
  return new Database(path)
}

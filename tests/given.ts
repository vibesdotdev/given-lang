// Everything here asks the program people use. GIVEN_PROGRAM holds one that is already built to all of the tests, such as the
// one people download; otherwise it is built from blood/, once for as long as nothing there changes.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'

export const bloodPath = () => Bun.which('blood') ?? `${process.env.HOME}/.blood/bin/blood`
const blood = resolve(import.meta.dir, '../blood')

function built(): string {
  const hash = new Bun.CryptoHasher('sha256')
  for (const f of readdirSync(blood).filter((f) => /\w\.(blood|lock)$/.test(f)).sort()) hash.update(`${f}\n${readFileSync(join(blood, f), 'utf8')}`)
  const at = join(tmpdir(), `given-${process.getuid?.() ?? ''}-${hash.digest('hex').slice(0, 16)}`)
  if (existsSync(join(at, 'given'))) return join(at, 'given')
  mkdirSync(at, { recursive: true, mode: 0o700 })
  const p = Bun.spawnSync([bloodPath(), 'build', 'given.main', `-o=${at}/given-${process.pid}`], { cwd: blood, stderr: 'pipe', stdout: 'pipe' })
  if (p.exitCode) throw new Error(p.stdout.toString() + p.stderr.toString())
  renameSync(`${at}/given-${process.pid}`, join(at, 'given')) // another test file may be doing the same
  return join(at, 'given')
}
export const program = process.env.GIVEN_PROGRAM ? resolve(process.env.GIVEN_PROGRAM) : built()

/** Svelte is installed here, and what is written in a test's own folder has to find it. */
const about = { ...process.env, NODE_PATH: [resolve(import.meta.dir, '../node_modules'), process.env.NODE_PATH].filter((p) => p).join(delimiter) }
export type Ended = { code: number; out: string; err: string }
/** The program with these words after it, in this folder. */
export function given(words: string[], cwd: string, env: Record<string, string> = {}): Ended {
  const p = Bun.spawnSync([program, ...words], { cwd, env: { ...about, ...env }, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() }
}
/** The same, while other things go on. */
export async function givenToo(words: string[], cwd: string): Promise<Ended> {
  const p = Bun.spawn([program, ...words], { cwd, env: about, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
  return { code: await p.exited, out, err }
}
export const copied = (from: string, to: string) => { cpSync(from, to, { recursive: true }); return to }

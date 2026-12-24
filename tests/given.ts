// Everything here asks the program people use. GIVEN_PROGRAM holds one that is already built to all of the tests, such as the
// one people download; otherwise it is built from blood/, once for as long as nothing there changes.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'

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

/** Given has no TypeScript or Svelte of its own. By this they are the folders in targets/, as they are now, for everything that is run from here: "--to svelte" in
 * a test is targets/svelte, unless the test says otherwise. */
export const TARGETS = process.env.GIVEN_TARGETS = resolve(import.meta.dir, '../targets')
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


// ---- asking it: blood/asks.blood says what can be asked about sentences

export function ask<T = Record<string, unknown>>(message: { ask: string; [key: string]: unknown }): T {
  const p = Bun.spawnSync([program], { env: about, stdin: Buffer.from(JSON.stringify(message)), stdout: 'pipe', stderr: 'pipe', maxBuffer: 1 << 28 })
  if (p.exitCode !== 0) throw new Error(p.stderr.toString().trim() || `it ended with ${p.signalCode ?? p.exitCode}`)
  return JSON.parse(p.stdout.toString())
}
export class ReadError extends Error { constructor(readonly n: number, readonly line: number, message: string, readonly hint: string, readonly file: string) { super(message) } }
/** A field of a thing in the published form. */
export type Field = { name: string; type: 'flag' | 'number' | 'text' | 'date' | 'choice' | 'ref'; blank: string | number | boolean; to?: string; options?: string[] }
export type Thing = { name: string; set: string; kept: boolean; fields: Field[]; from?: string; start?: Record<string, unknown> }
export type Meaning = { kind: string; [key: string]: any }
export type Statement = { n: number; line: number; words: string; forgottenBy?: number; meanings: Meaning[]; says: string[] }
/** The published form, as DESIGN.md has it. */
export type Program = { given: number; things: Thing[]; [key: string]: any }
export type Files = Record<string, string>
/** What a program is read as. `files` has everything it is made of, and `path` says which of them is the program. */
export type Spec = { files: Files; path: string; statements: Statement[]; program: Program }

const told = (files: Files) => Object.entries(files).map(([path, text]) => ({ path, text }))
/** The files that this one uses, from disk. */
const used = (path: string, text: string, all: Files = {}): Files => {
  all[path] = text
  for (const [, name] of text.matchAll(/^Use [^"]* from (\.[^\s]*?)(?:\.given)?\.$/gm)) { const at = resolve(dirname(path), `${name}.given`); if (!(at in all) && existsSync(at)) used(at, readFileSync(at, 'utf8'), all) }
  return all
}
export const readIn = (files: Files, path = Object.keys(files)[0]!, how: { clear?: true } = {}): Spec => {
  const r = ask<{ statements: Statement[]; program: Program; trouble?: { n: number; line: number; message: string; hint: string; file: string } }>({ ask: 'read', ...how, path, files: told(files) })
  if (r.trouble) throw new ReadError(r.trouble.n, r.trouble.line, r.trouble.message, r.trouble.hint, r.trouble.file)
  return { files, path, ...r }
}
/** Reads only the clear form, so that a test never passes because something was guessed. */
export const read = (text: string, path = '/x/app.given'): Spec => readIn(used(path, text), path, { clear: true })
export const inForce = (s: Spec) => s.statements.filter((x) => !x.forgottenBy).flatMap((x) => x.meanings).filter((m) => m.kind !== 'forget')
/** How it says those back. */
export const says = (s: Spec) => s.statements.filter((x) => !x.forgottenBy).flatMap((x) => x.meanings.map((m, i) => [m.kind, x.says[i]!] as const)).filter(([kind]) => kind !== 'forget').map(([, x]) => x)

const about_ = (s: Spec) => ({ files: told(s.files), path: s.path })
export type Verdict = { title: string; status: 'holds' | 'careful' | 'broken' | 'gave up'; why: string | string[]; situations: number; changes: number; upto: { things: Record<string, number>; values: Record<string, number[]>; most?: number }; needs: string[]; idle: string[]; story: string[]; blame: string[]; suggest: string[]; careful: string[] }
/** Everything there is to check, or only what has a title that starts like this. */
export const check = (s: Spec, upto = 2, about = '') => ask<{ results: Verdict[] }>({ ask: 'check', ...about_(s), upto, about }).results

export type Lock = { text: string }
export type Held = { cases: number; wrong?: string; untried?: string }
export type Built = Held & { written: string[]; kept: number; removed: string[]; edited: string[]; unchanged: boolean }
/** Writes what a target makes, whatever the checks would say of the program, and holds it to the sentences. Remembers in `lock` what it did. */
export function build(s: Spec, to: string, out: string, lock: Lock = { text: '' }, upto = 2): Built {
  const { lock: now, ...b } = ask<Built & { lock: string }>({ ask: 'build', ...about_(s), to, out, upto, lock: lock.text })
  lock.text = now
  return b
}
export const hold = (s: Spec, to: string, out: string, upto = 2, most = 4000) => ask<Held>({ ask: 'hold', ...about_(s), to, out, upto, most })
export type Code = { path: string; text: string }
export const units = (s: Spec, to: string) => ask<{ files: Code[] }>({ ask: 'write', ...about_(s), to }).files
/** Writes what a target makes, and tries nothing. */
export function write(s: Spec, to: string, out: string) { for (const u of units(s, to)) { const at = join(out, u.path); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, u.text) } }
/** What a person would have of generated code: all of it but what is the same under every program. */
export const own = (text: string, to: string) => units(read(text), to).filter((x) => !/(^|\/)((given|day|seen|store|sources?|page|edit|find)\.ts|(page|layout|edit|find)\.css)$/.test(x.path))
export type Lifted = { text: string; sentences: string[]; meanings: Meaning[]; unsure: string[]; unknown: string[] }
export const lift = (files: Code[]) => ask<Lifted>({ ask: 'lift', files })
/** The program as it is now. */
export const now = (s: Spec) => ask<{ text: string }>({ ask: 'now', ...about_(s) }).text
/** One of each kind of sentence. */
/** Every kind of sentence, and those for an app that people sign in to, which can't be built without a server. */
export const [FORMS, SIGNING_FORMS] = given(['forms'], '.').out.trim().split('\n\n').map((x) => x.split('\n')) as [string[], string[]]

export type Lit = string | number | boolean
export type Row = { id: number; [field: string]: string | number | boolean }
export type World = Record<string, Row[]>
export type Change = { do: string; [key: string]: unknown }
/** What someone sees of how things are. What they may not see is null. */
export type Eyes = { world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number> }
/** What each of these changes comes to. One that has no world of its own goes on from what the one before came to. What sentences add is numbered from `first`. */
export const attempt = (program: Program, cases: { world?: World; me?: number; change: Change }[], first = 0) =>
  ask<{ results: { refused?: string; world: World; sets: Record<string, number[]>; numbers: Record<string, number>; seen?: Eyes }[] }>({ ask: 'try', program, cases, first }).results

/** The same text for the same meaning, whatever order it was written in. */
export const canonical = (x: unknown): string => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))
/** The sentences of a text, for tests that take them apart. */
export const sentences = (text: string): string[] => text.split('\n').filter((l) => !/^\s*(#|$)/.test(l)).map((l) => l.replace(/(?<=\.|[.!?]")\s+#(?=(?:[^"]*"[^"]*")*[^"]*$).*$/, '')).join(' ')
  .split(/(?:(?<=\.)\s+|(?<=[.!?]")\s+(?=[A-Z]))(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.trim()).filter((x) => x)

// What the program answers to a lot of programs, kept beside the tests so that nothing it says or writes changes without anyone
// seeing it: bun tests/kept.ts makes them anew, and git shows what became different. The first were kept while a second program,
// written in TypeScript, still gave the same answers to all of them.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ask, given } from './given'
import { FULL, grow, KINDS } from './texts'
import { amended, inFiles, joined, program as plain, scrambled, worked, type Files } from './random'

/** Nothing here runs what was written, so every machine gives the same answers, whatever is on it. */
const ALONE = { PATH: '/nowhere', HOME: '/nowhere', GIVEN_SOLVER: 'none', NO_COLOR: '1', PGHOST: '/nowhere', MYSQL_UNIX_PORT: '/nowhere/s' }
const TARGETS = ['typescript', 'svelte', 'blood', 'sqlite', 'postgres', 'mysql']
let made: string[] = []
const mark = (x: string) => new Bun.CryptoHasher('sha256').update(x).digest('hex').slice(0, 8)
const written = (at: string) => Object.fromEntries((readdirSync(at, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).sort()
  .filter((f) => statSync(join(at, f)).isFile()).map((f) => [f, mark(readFileSync(join(at, f), 'utf8'))]))
const put = (files: Files) => { const at = mkdtempSync(join(tmpdir(), 'given-kept-')); made.push(at); for (const [name, x] of Object.entries(files)) { mkdirSync(dirname(join(at, name)), { recursive: true }); writeFileSync(join(at, name), x) } return at }
type Answer = { of: string; words: string; code: number; says?: string; files?: Record<string, string> }
/** What it says to these words, and the mark of each file there after. */
const heard = (of: string, at: string, words: string[], look = ''): Answer => {
  const r = given(words, at, ALONE)
  const says = `${r.out}${r.err}`.replaceAll(at, 'HERE').replaceAll('/private', '').trimEnd()
  const files = look && r.code !== 1 ? written(join(at, look)) : undefined
  return { of, words: words.join(' '), code: r.code, says, ...(files && { files }) }
}
const EVERY = ['samples', 'examples'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith('.given')).map((f) => `${d}/${f.replaceAll('\\', '/')}`)).sort()
const every = Object.fromEntries(EVERY.map((f) => [f, readFileSync(f, 'utf8')]))
/** Each target's files, without the words that say nothing could try them. */
const builds = (of: string, files: Files, path: string): Answer[] => TARGETS.map((to) => { const { says, ...rest } = heard(of, put(files), ['build', path, '--to', to, '--out', 'made', '--upto', '1'], 'made'); return rest.files ? rest : { ...rest, says } })

/** Every kind of answer there is, by the file it is kept in. */
export const kinds: Record<string, () => Answer[]> = {
  // What each sample and example is read as, what holds of it, what it is now, and what is written for it.
  samples: () => EVERY.flatMap((path) => { const at = put(every); return [heard(path, at, ['read', path]), heard(path, at, ['check', path, '--upto', '1']), heard(path, at, ['now', path]), { ...heard(path, at, ['core', path]), says: undefined, files: { core: mark(given(['core', path], at, ALONE).out) } }] }),
  written: () => [...EVERY.flatMap((path) => builds(path, every, path)), ...builds('everything a page can have', { 'app.given': KINDS }, 'app.given')],
  // The same for programs made at random, where only the marks are kept of what is long.
  random: () => Array.from({ length: 40 }, (_, i) => (i % 2 ? worked(i) : plain(i))).flatMap((text, i) => { const at = put({ 'app.given': text }); return [heard(`random ${i}`, at, ['check', 'app.given', '--upto', '1']), ...builds(`random ${i}`, { 'app.given': text }, 'app.given')] }),
  // One that grows, sentence by sentence, with its record and the files from before.
  growing: () => { const at = put({}); return grow.flatMap((_, i) => { writeFileSync(join(at, 'app.given'), grow.slice(0, i + 1).join('\n')); const r = [heard(`the first ${i + 1}`, at, ['build', 'app.given', '--to', 'svelte', '--out', 'made'], 'made'), heard(`the first ${i + 1}`, at, ['why', 'app.given', '1'])]; return [{ ...r[0]!, files: { ...r[0]!.files, lock: mark(readFileSync(join(at, 'app.given.lock'), 'utf8')) } }, r[1]!] }) },
  // Texts that are nearly right: what they mean, in the clear form, or why they can't be read, word for word.
  damaged: () => {
    const says = (files: Files, path: string): Answer => { const r = ask({ ask: 'read', clear: true, path, files: Object.entries(files).map(([path, text]) => ({ path, text })) }) as { trouble?: { n: number; line: number; message: string; hint: string; file: string }; statements?: unknown; program?: unknown }
      const t = r.trouble
      return { of: '', words: files[path]!.length > 300 ? mark(files[path]!) : files[path]!, code: t ? 1 : 0, says: t ? `${t.file}:${t.line} ${t.n}: ${t.message}. ${t.hint}`.replace(/(I know sentences like|The closest I know)[^]*$/, '$1 …') : mark(JSON.stringify(r)) } }
    const forms = given(['forms'], '.').out.trim().split('\n').slice(0, -4)
    const lines = EVERY.filter((f) => !f.includes('clinic')).map((f) => every[f]!.split('\n').filter((l) => /^[^#].*\.$/.test(l))).concat([forms])
    return [...[...scrambled(lines, 7, 1200)].map((l) => says({ '/x/a.given': l.join('\n') }, '/x/a.given')),
      ...Object.keys(inFiles).flatMap((path) => [...scrambled([inFiles[path]!], 11, 100)].map((l) => says(joined({ ...inFiles, [path]: l }), '/x/main.given'))),
      ...Array.from({ length: 40 }, (_, i) => says({ '/x/a.given': amended(worked(i).split('\n'), i, 25, () => true).join('\n') }, '/x/a.given')),
      ...FULL.split('\n').map((l) => says({ '/x/a.given': l }, '/x/a.given'))]
  },
}
const at = (kind: string) => join(import.meta.dir, 'kept', `${kind}.jsonl`)
export const now = (kind: string) => { try { return kinds[kind]!().map((x) => JSON.stringify(x)) } finally { for (const d of made) rmSync(d, { recursive: true, force: true }); made = [] } }
export const kept = (kind: string) => readFileSync(at(kind), 'utf8').trimEnd().split('\n')
if (import.meta.main) for (const kind of process.argv[2] ? process.argv.slice(2) : Object.keys(kinds)) {
  const t = performance.now()
  const all = now(kind)
  rmSync(at(kind), { force: true })
  writeFileSync(at(kind), `${all.join('\n')}\n`)
  console.log(`${kind}: ${all.length} answers in ${Math.round(performance.now() - t)} ms`)
}

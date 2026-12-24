// What the program answers to a lot of programs, kept beside the tests so that nothing it says or writes changes without anyone
// seeing it: bun tests/kept.ts makes them anew, and git shows what became different. The first were kept while a second program,
// written in TypeScript, still gave the same answers to all of them.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { check, given, lift, now as inForce, own, read, ReadError, readIn, sentences, units, type Code, type Spec } from './given'
import { FULL, grow, KINDS, LAID, LETTERS, ODD, ORDINARY } from './texts'
import { amended, inFiles, joined, program as plain, reaching, scrambled, spoiled, WHOSE, worked, type Files } from './random'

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
const EVERY = ['samples', 'examples'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith('.given') && !f.endsWith('.build.given')).map((f) => `${d}/${f.replaceAll('\\', '/')}`)).sort()
const every = Object.fromEntries(EVERY.map((f) => [f, readFileSync(f, 'utf8')]))
/** Each target's files, without the words that say nothing could try them. Checked once, as the record is there after. */
const builds = (of: string, files: Files, path: string): Answer[] => { const at = put(files); return TARGETS.map((to) => { const { says, ...rest } = heard(of, at, ['build', path, '--to', to, '--out', `made/${to}`, '--upto', '1'], `made/${to}`); return rest.files ? rest : { ...rest, says } }) }
/** The same whatever holds of it, in one mark for each target. */
const marked = (of: string, spec: Spec): Answer => ({ of, words: 'write', code: 0, files: Object.fromEntries(TARGETS.map((to) => [to, mark(JSON.stringify(units(spec, to)))])) })
/** Long lists of what it does know are only kept as a mark. */
const short = (x: string) => (x.length > 400 ? `${x.slice(0, 150)}… ${mark(x)}` : x)
/** What it means, or why it can't be read, word for word. */
const meant = (files: Files, path = Object.keys(files)[0]!): Answer => {
  const words = files[path]!.length > 300 ? mark(files[path]!) : files[path]!
  try { const { statements, program } = readIn(files, path, { clear: true }); return { of: '', words, code: 0, says: mark(JSON.stringify({ statements, program })) } }
  catch (e) { if (!(e instanceof ReadError)) throw e; return { of: '', words, code: 1, says: short(`${e.file}:${e.line} ${e.n}: ${e.message}. ${e.hint}`) } }
}
const reads = (files: Files, path: string) => { try { readIn(files, path, { clear: true }); return true } catch (e) { if (e instanceof ReadError) return false; throw e } }
const tells = (of: string, spec: Spec, upto = 2): Answer[] => check(spec, upto).map(({ title, status, ...r }) => ({ of, words: title, code: status === 'holds' ? 0 : 1, says: JSON.stringify(r) }))
const drafted = (of: string, code: Code[]): Answer => { try { return { of, words: 'lift', code: 0, says: of.includes('spoiled') ? mark(lift(code).text) : lift(code).text } } catch (e) { return { of, words: 'lift', code: 1, says: (e as Error).message } } }

/** Every kind of answer there is, by the file it is kept in. */
export const kinds: Record<string, () => Answer[]> = {
  // What each sample and example is read as, what holds of it, what it is now, and what is written for it.
  samples: () => EVERY.flatMap((path) => { const at = put(every); return [heard(path, at, ['read', path]), heard(path, at, ['check', path, '--upto', '1']), heard(path, at, ['now', path]), { ...heard(path, at, ['core', path]), says: undefined, files: { core: mark(given(['core', path], at, ALONE).out) } }] }),
  written: () => [...EVERY.flatMap((path) => builds(path, every, path)), ...builds('everything a page can have', { 'app.given': KINDS }, 'app.given'), ...builds('everything in its place', { 'app.given': LAID }, 'app.given'), ...builds('letters from everywhere', { 'app.given': LETTERS }, 'app.given')],
  // The same for programs made at random, where only the marks are kept of what is long.
  random: () => Array.from({ length: 40 }, (_, i) => (i % 2 ? worked(i) : plain(i))).flatMap((text, i) => { const at = put({ 'app.given': text }); return [heard(`random ${i}`, at, ['check', 'app.given', '--upto', '1']), marked(`random ${i}`, read(text))] }),
  // One that grows, sentence by sentence, with its record and the files from before.
  growing: () => { const at = put({}); return grow.flatMap((_, i) => { writeFileSync(join(at, 'app.given'), grow.slice(0, i + 1).join('\n')); const r = [heard(`the first ${i + 1}`, at, ['build', 'app.given', '--to', 'svelte', '--out', 'made'], 'made'), heard(`the first ${i + 1}`, at, ['why', 'app.given', '1'])]; return [{ ...r[0]!, files: { ...r[0]!.files, lock: mark(readFileSync(join(at, 'app.given.lock'), 'utf8')) } }, r[1]!] }) },
  // What is found of programs that are hard to check, that lack a sentence, or that were made at random: every story, and how much was tried.
  checked: () => [
    ...ODD.flatMap((text, i) => tells(`odd ${i}`, read(text))),
    ...['library', 'notes', 'blog', 'todo', 'timer'].flatMap((name) => { const all = every[`samples/${name}.given`]!.split('\n').filter((l) => l && !/^(#|For example|Show)/.test(l)); return all.flatMap((_, i) => { const text = all.filter((_, k) => k !== i).join('\n'); return reads({ '/x/a.given': text }, '/x/a.given') ? tells(`${name} without ${i + 1}`, read(text)) : [] }) }),
    ...Array.from({ length: 15 }, (_, i) => tells(`random ${200 + i}`, read(worked(200 + i)), 1)).flat()],
  // Programs that were changed again and again, as they are now.
  now: () => [
    ...EVERY.filter((f) => reads(every, f)).map((f) => { const text = amended(sentences(every[f]!), 1, 15, (t) => reads({ ...every, [f]: t }, f)).join('\n'); return { of: f, words: 'now', code: 0, says: inForce(readIn({ ...every, [f]: text }, f, { clear: true })) } }),
    ...Array.from({ length: 20 }, (_, i) => ({ of: `random ${i}`, words: 'now', code: 0, says: inForce(read(amended(worked(i).split('\n'), i, 25, (t) => reads({ '/x/a.given': t }, '/x/a.given')).join('\n'))) }))],
  // Texts that are nearly right.
  damaged: () => {
    const forms = given(['forms'], '.').out.trim().split('\n').slice(0, -4)
    const texts = EVERY.filter((f) => f.startsWith('samples/') && !f.includes('clinic')).map((f) => sentences(every[f]!)).concat([forms])
    let k = 0
    return [...[...scrambled(texts, 7, 1500)].map((l) => meant({ '/x/a.given': l.join('\n') })),
      ...Object.keys(inFiles).flatMap((path) => [...scrambled([inFiles[path]!], 11, 300)].map((l) => meant(joined({ ...inFiles, [path]: l }), '/x/main.given'))),
      ...['', 'all '].flatMap((all) => [...reaching(all)].filter(() => !(k++ % 23)).map(({ words }) => ({ ...meant({ '/x/a.given': `${WHOSE}${words}.` }), words }))),
      ...FULL.split('\n').map((l) => meant({ '/x/a.given': l }))]
  },
  // Code that comes back as sentences: what is generated, what is not, and either of them as someone would leave it halfway.
  lifted: () => {
    const members = readFileSync('examples/lift/Members.svelte', 'utf8')
    const team = own(every['samples/team.given']!, 'typescript'), page = own(every['samples/team.given']!, 'svelte')
    const pages = page.flatMap((x, i) => (x.path.endsWith('.svelte') ? [i] : []))
    const with_ = (all: Code[], at: number, i: number) => all.map((x, k) => (k === at ? { ...x, text: spoiled(x.text, i) } : x))
    return [...EVERY.filter((f) => !f.includes('clinic') && reads(every, f)).flatMap((f) => ['typescript', 'svelte'].map((to) => drafted(`${f} in ${to}`, own(every[f]!, to)))),
      drafted('a page with everything on it', own(KINDS, 'svelte')), drafted('everything in its place', own(LAID, 'svelte')), drafted('ordinary code', [{ path: 'tasks.ts', text: ORDINARY }]), drafted('an ordinary page', [{ path: 'Members.svelte', text: members }]),
      ...Array.from({ length: 50 }, (_, i) => drafted(`random ${600 + i}`, own((i % 2 ? worked : plain)(600 + i), 'typescript'))),
      ...Array.from({ length: 300 }, (_, i) => { const at = i % (team.length + 3); return drafted(`spoiled code ${i}`, at < team.length ? with_(team, at, i) : [{ path: 'tasks.ts', text: spoiled(ORDINARY, i) }]) }),
      ...Array.from({ length: 200 }, (_, i) => { const at = pages[i % (pages.length * 2)]; return drafted(`spoiled page ${i}`, at === undefined ? [{ path: 'Members.svelte', text: spoiled(members, i) }] : with_(page, at, i)) })]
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

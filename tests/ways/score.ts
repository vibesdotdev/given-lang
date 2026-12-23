// How many of the sentences in a list are read as they should be: bun tests/ways/score.ts known|aside|clarify [before] [show]
// "before" asks src/, which knows only the clear form.
import { readFileSync } from 'node:fs'
import { read } from '../../src/read'
import { sayerOf } from '../../src/say'

export type Line = { base: string; words: string; want: string[] }
/** `=` and `?` lines are what it means or could mean, `!` that it can't be said. */
export const lines = (list: string): Line[] => readFileSync(`${import.meta.dir}/${list}.txt`, 'utf8').split(/^== .*\n/m).slice(1).flatMap((part) => {
  const [base, body] = part.split('--\n') as [string, string]
  return body.split(/^> /m).slice(1).map((x) => {
    const [words, ...rest] = x.trim().split('\n')
    return { base, words: words!.replace(/\.$/, ''), want: rest.filter((r) => /^[=?] /.test(r)).map((r) => clear(base, r.slice(2))).sort() }
  })
})
const clear = (base: string, text: string): string => {
  const spec = read(`${base}${text}`)
  return spec.statements.slice(read(base).statements.length).flatMap((s) => s.meanings.map((m) => sayerOf(spec).say(m))).join(' ')
}
export type Readings = { clear: boolean; all: { says: string[]; by: string }[]; near: string[]; trouble?: { message: string; hint: string } }
export const ask = (program: string, base: string, words: string): Readings => {
  const p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify({ ask: 'readings', path: '/x/a.given', files: [{ path: '/x/a.given', text: base }], words })), stdout: 'pipe', stderr: 'pipe', timeout: 5000 })
  if (p.exitCode !== 0) throw new Error(`${p.stderr} for ${words}`)
  return JSON.parse(p.stdout.toString())
}
/** The same question, asked of a reader that knows only the clear form. */
export const askBefore = (base: string, words: string): Readings => {
  try { return { clear: true, all: [{ says: [clear(base, `${words}.`)], by: '' }], near: [] } } catch (e) { return { clear: false, all: [], near: [], trouble: { message: (e as Error).message, hint: '' } } }
}
/** right: read as it should be. asked: it had to ask, and asked the right thing. refused: not read, though it could be. fairly: not read, and it can't be said yet. */
export type How = 'right' | 'asked' | 'refused' | 'fairly' | 'WRONG'
export const how = (x: Line, r: Readings): How => {
  const got = r.all.map((a) => a.says.join(' ')).sort()
  if (!got.length) return x.want.length ? 'refused' : 'fairly'
  return got.join('\n') !== x.want.join('\n') ? 'WRONG' : got.length > 1 ? 'asked' : 'right'
}
if (import.meta.main) {
  const [list = 'known', ...how_] = process.argv.slice(2)
  const tally: Record<How, number> = { right: 0, asked: 0, refused: 0, fairly: 0, WRONG: 0 }
  const all = lines(list)
  for (const x of all) {
    const r = how_.includes('before') ? askBefore(x.base, x.words) : ask('./given', x.base, x.words)
    const h = how(x, r)
    tally[h]++
    if (how_.includes('show') && (h === 'refused' || h === 'WRONG' || how_.includes('all')))
      console.log([`${h.padEnd(8)} ${x.words}.`, ...x.want.map((w) => `    want ${w}`), ...r.all.map((a) => `    got  ${a.says.join(' ')}  ${a.by && `(${a.by})`}`), ...(r.trouble ? [`    says ${r.trouble.message}`] : []), ...r.near.map((n) => `    near ${n}`)].join('\n'))
  }
  console.log(list, all.length, tally)
}

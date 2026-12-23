// Writes programs with one sentence taken out, and programs made at random, with what the checker finds in each: bun design/proofs/attack.ts DIR
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { checkPromise, implied } from '../../src/check'
import { lower } from '../../src/core'
import { read } from '../../src/read'
import { program, worked } from '../../tests/random'
const [out, part, parts] = [process.argv[2]!, Number(process.argv[3] ?? 0), Number(process.argv[4] ?? 1)]
let n = 0
const put = (name: string, text: string, key: string) => {
  if (n++ % parts !== part) return
  let spec; try { spec = read(text, key) } catch { return }
  const ps = [...spec.promises, ...implied(spec), ...spec.refuses.map((r) => ({ ...r.what, n: r.n }))] // as the published form has them
  if (!ps.length) return
  const core = lower(spec)
  const found = ps.map((p) => checkPromise(spec, p as never, name[0] === "w" ? 1 : 2).status)
  writeFileSync(`${out}/${name}.json`, JSON.stringify({ ...core, found }))
}
for (const [dir, skip] of [['samples', /fizz|login|tictac|bank|chat|stock|payment|booking/], ['examples', /^$/]] as const)
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.given') && !skip.test(x))) {
    const key = `${dir}/${f}`, text = readFileSync(key, 'utf8')
    put(`${f}-0`, text, key)
    for (let i = 1; i <= 40; i++) put(`${f}-${i}`, `${text}\nForget statement ${i}.`, key)
  }
for (let i = 1000; i < 1120; i++) { put(`w${i}`, worked(i), ''); put(`p${i}`, program(i), '') }

import { bloodConformance } from './blood'
import { Untried, type Target } from './target'

export const bloodPath = () => Bun.which('blood') ?? `${process.env.HOME}/.blood/bin/blood`

/** Compiled once with every change in it, and left there: `blood test` keeps holding the code to them. */
export const tryBlood: Target['tries'] = async (spec, dir, tries, { cases, fields }) => {
  await Bun.write(`${dir}/conform_tests.blood`, bloodConformance(spec, fields, cases))
  const run = (...args: string[]) => {
    let p
    try { p = Bun.spawnSync([bloodPath(), ...args], { cwd: dir, stdout: 'pipe', stderr: 'pipe' }) } catch { throw new Untried('Trying what was generated needs Blood, and it is not here: https://blood-lang.org') }
    return { ok: p.exitCode === 0, said: p.stdout.toString(), all: (p.stdout.toString() + p.stderr.toString()).trim() }
  }
  const test = run('test')
  if (!test.ok) return { wrong: test.all.slice(0, 4000) }
  if (spec.page.some((p) => p.kind === 'text')) {
    const main = run('run', 'main.blood')
    const want = spec.page.flatMap((p) => (p.kind === 'text' ? [`${p.text}\n`] : [])).join('')
    if (!main.ok || main.said !== want) return { wrong: `running it says ${JSON.stringify(main.all.slice(0, 1000))}, not ${JSON.stringify(want)}` }
  }
  return {}
}

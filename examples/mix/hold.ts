// Holds a whole app to its sentences, through the page's side of the seam: bun examples/mix/hold.ts [--in-browser] samples/repairs.given
// The server is the one that the app gets, except that everything may be asked for, as the checker does more than the page has buttons for.
// With --in-browser it is the logic itself, in Blood, that runs in Chromium and is held.

import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { program } from '../../tests/given'
import { buildWasm, run } from './start'
import { partsInBlood, programOf, put, serverIn } from './write'
import { seamOfAll } from './seam'

const made = { page: '', server: 'Blood', sections: [], buttons: [], keeping: 'SQLite' }

export async function hold(app: string, how: 'over HTTP' | 'in a browser' = 'over HTTP', spoil?: (dir: string) => void): Promise<string> {
  const out = join(import.meta.dir, 'built/held', basename(app, '.given'), how.replaceAll(' ', '-'))
  const spec = programOf(app)
  const seam = seamOfAll(spec.program)
  mkdirSync(out, { recursive: true })
  if (how === 'in a browser') {
    put(join(out, 'part'), partsInBlood(spec, seam, made, [], true))
    spoil?.(join(out, 'part'))
    await buildWasm(join(out, 'part'), join(out, 'part.wasm'))
  } else {
    put(join(out, 'server'), serverIn(spec, seam, made))
    spoil?.(join(out, 'server'))
    await run("Blood's own packages", ['blood', 'pkg', 'lock'], join(out, 'server'))
    await run('The server in Blood', ['blood', 'build', 'app.main', '--dev', '-o', join(out, 'desk')], join(out, 'server'))
  }
  const files = mkdtempSync(join(tmpdir(), 'given-held-'))
  try {
    copyFileSync(app, join(files, basename(app))) // building leaves a note beside the sentences
    const p = Bun.spawn([program, 'build', basename(app), '--to', join(import.meta.dir, 'over-the-seam'), '--out', join(files, 'x')], { cwd: files, env: { ...process.env, GIVEN_MIX_OUT: out, GIVEN_MIX_HOW: how }, stdout: 'pipe', stderr: 'pipe' })
    const said = (await new Response(p.stdout).text()) + (await new Response(p.stderr).text())
    if (await p.exited) throw new Error(said)
    return said
  } finally { rmSync(files, { recursive: true }) }
}
if (import.meta.main) {
  const words = process.argv.slice(2)
  for (const app of words.filter((w) => !w.startsWith('--'))) console.log(`${app}\n${await hold(app, words.includes('--in-browser') ? 'in a browser' : 'over HTTP')}`)
}

// Holds a whole app to its sentences, through the page's side of the seam: bun examples/mix/hold.ts samples/repairs.given
// The server is the one that the app gets, except that everything may be asked for, as the checker does more than the page has buttons for.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { program } from '../../tests/given'
import { run } from './start'
import { programOf, put, serverIn } from './write'
import { seamOfAll } from './seam'

export async function hold(app: string, port = 4319): Promise<string> {
  const out = join(import.meta.dir, 'built/held', basename(app, '.given'))
  const spec = programOf(app)
  mkdirSync(out, { recursive: true })
  put(join(out, 'server'), serverIn(spec, seamOfAll(spec.program), { page: '', server: 'Blood', sections: [], buttons: [], keeping: 'SQLite' }))
  await run("Blood's own packages", ['blood', 'pkg', 'lock'], join(out, 'server'))
  await run('The server in Blood', ['blood', 'build', 'app.main', '--dev', '-o', join(out, 'desk')], join(out, 'server'))
  const files = mkdtempSync(join(tmpdir(), 'given-held-'))
  try {
    const p = Bun.spawn([program, 'build', resolve(app), '--to', join(import.meta.dir, 'over-the-seam'), '--out', join(files, 'x')], { cwd: files, env: { ...process.env, GIVEN_MIX_OUT: out, GIVEN_MIX_PORT: String(port) }, stdout: 'pipe', stderr: 'pipe' })
    const said = (await new Response(p.stdout).text()) + (await new Response(p.stderr).text())
    if (await p.exited) throw new Error(said)
    return said
  } finally { rmSync(files, { recursive: true }) }
}
if (import.meta.main) for (const app of process.argv.slice(2)) console.log(`${app}\n${await hold(app)}`)

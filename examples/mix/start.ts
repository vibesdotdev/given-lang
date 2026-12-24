// Builds the repair shop from its sentences and starts it: bun examples/mix/start.ts [--port=4173] [--only-build] [--pretend]
// It needs Blood, and for the part of the page in Blood a Clang that knows WebAssembly well enough: 19 or later.

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pageOf } from '../../tests/page'
import { write } from './write'

const here = import.meta.dir
const env = { ...process.env, PATH: `${process.env.HOME}/.blood/bin:${process.env.PATH}` }

/** Runs something to its end, and says how long it took. It takes nothing for granted: what fails here stops everything. */
export async function run(what: string, command: string[], cwd: string, more: Record<string, string> = {}): Promise<number> {
  const began = performance.now()
  const p = Bun.spawn(command, { cwd, env: { ...env, ...more }, stdout: 'pipe', stderr: 'pipe' })
  const [said, wrong] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
  if (await p.exited) throw new Error(`${what} didn't work:\n${said}${wrong}`)
  const seconds = (performance.now() - began) / 1000
  console.log(`  ${what}, ${seconds.toFixed(1)} s`)
  return seconds
}
const versionOf = (clang: string) => { try { return Number(/version (\d+)/.exec(Bun.spawnSync([clang, '--version']).stdout.toString())?.[1] ?? 0) } catch { return 0 } }
/** Blood 0.0.19 writes what Clang 18 can't read, and gives a program 64 KB for all its calls, which is little for a list on a page. */
function forWasm(dir: string): Record<string, string> {
  const clang = [process.env.BLOOD_CC, 'clang', 'clang-22', 'clang-21', 'clang-20', 'clang-19'].find((c) => c && versionOf(c) >= 19)
  if (!clang) throw new Error('A part of the page in Blood needs Clang 19 or later and its wasm-ld. Say where they are in BLOOD_CC and BLOOD_WASM_LD.')
  const link = process.env.BLOOD_WASM_LD ?? clang.replace(/clang(?=(-\d+)?$)/, 'wasm-ld')
  const script = join(dir, 'link.sh')
  const text = `#!/bin/sh\nexec ${link} "$@" -z stack-size=1048576\n`
  if (!existsSync(script) || readFileSync(script, 'utf8') !== text) writeFileSync(script, text)
  chmodSync(script, 0o755)
  return { BLOOD_CC: clang, BLOOD_WASM_LD: script }
}

/** A page as files, since the server lets it run nothing that isn't in one. */
export async function buildPage(dir: string, to: string) {
  const html = await pageOf(dir)
  const [, css] = /<style>([^]*?)<\/style>/.exec(html)!
  const [, js] = /<script type="module">([^]*)<\/script><\/body>/.exec(html)!
  mkdirSync(to, { recursive: true })
  await Bun.write(join(to, 'page.css'), css!)
  await Bun.write(join(to, 'page.js'), js!)
  await Bun.write(join(to, 'index.html'), html.replace(/<style>[^]*?<\/style>/, '<link rel="stylesheet" href="/page.css">').replace(/<script type="module">[^]*<\/script><\/body>/, '<script type="module" src="/page.js"></script></body>'))
}
/** The part of a page that is in Blood. */
export const buildWasm = (dir: string, to: string) => run('The part of the page in Blood', ['blood', 'build', 'app', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '-o', to], dir, forWasm(join(dir, '..')))
export async function build(app: string, out: string, fast = false) {
  const { made, parts } = write(app, resolve(app, '../app.build.given'), out)
  const site = join(out, 'site')
  await buildPage(join(out, 'page'), site)
  if (parts.length) await buildWasm(join(out, 'part'), join(site, 'part.wasm'))
  if (!existsSync(join(out, 'server/package.lock'))) await run("Blood's own packages", ['blood', 'pkg', 'lock'], join(out, 'server'))
  await run('The server in Blood', ['blood', 'build', 'app.main', ...(fast ? ['--dev'] : []), '-o', join(out, 'desk')], join(out, 'server'))
  return made
}

const ready = async (p: { stdout?: unknown; stderr?: unknown }, from: 'stdout' | 'stderr') => {
  let said = ''
  for await (const piece of p[from] as ReadableStream<Uint8Array>) { said += new TextDecoder().decode(piece); const url = /Ready on (\S+)/.exec(said); if (url) return url[1]! }
  throw new Error(said.trim() || 'It stopped without a word.')
}
/** Starts what was built: the server, and beside it what does its buttons in TypeScript. `stop` stops both. */
export async function start(out: string, port: number, more: string[] = []) {
  const running: Bun.Subprocess[] = []
  const stop = async () => { for (const p of running) p.kill(); await Promise.all(running.map((p) => p.exited)) }
  try {
    const args = [`--port=${port}`, `--page=${join(out, 'site')}`]
    if (existsSync(join(out, 'errands/serve.ts'))) {
      const p = Bun.spawn(['bun', join(out, 'errands/serve.ts'), `http://127.0.0.1:${port}`], { stdout: 'pipe', stderr: 'inherit' })
      running.push(p)
      args.push(`--errands=${await ready(p, 'stdout')}`)
    }
    const server = Bun.spawn([join(out, 'desk'), ...args, ...more], { stdout: 'ignore', stderr: 'pipe' })
    running.push(server)
    return { url: await ready(server, 'stderr'), stop, server }
  } catch (e) { await stop(); throw e }
}

if (import.meta.main) {
  const out = join(here, 'built')
  console.log('Building. The first time takes some minutes, nearly all of it for the server.')
  await build(join(here, 'desk.given'), out, true)
  if (!process.argv.includes('--only-build')) {
    const port = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) ?? 4173)
    const { url, stop, server } = await start(out, port, [`--db=${join(out, 'desk.db')}`])
    console.log(`The repair shop is open: ${url}\nWhat it knows is in ${join(out, 'desk.db')}. Press Ctrl+C to close it.`)
    for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => void stop().then(() => process.exit(0)))
    await server.exited
    await stop()
  }
}

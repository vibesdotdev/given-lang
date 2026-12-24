// Builds how.html and inside.html: way.blood becomes WebAssembly, and Film.svelte and Explorer.svelte become pages that can be read before any script has run, and the scripts that move them.
// Svelte's code comes from Blood Runes, which is Svelte's compiler written in Blood.
import { compile, compileModule } from 'blood-runes'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BunPlugin } from 'bun'
import { dinner } from './dinner'
import { shop } from './shop'

const here = import.meta.dir
const svelte = (generate: 'client' | 'server'): BunPlugin => ({
  name: 'svelte',
  setup(b) {
    const js = new Bun.Transpiler({ loader: 'ts' })
    b.onLoad({ filter: /\.svelte$/ }, async (a) => ({ loader: 'js', contents: compile(await Bun.file(a.path).text(), { filename: a.path, generate, css: 'external' }).js.code }))
    b.onLoad({ filter: /\.svelte\.ts$/ }, async (a) => ({ loader: 'js', contents: compileModule(js.transformSync(await Bun.file(a.path).text()), { filename: a.path, generate }).js.code }))
  },
})
async function bundle(entry: string, generate: 'client' | 'server') {
  const r = await Bun.build({
    entrypoints: [join(here, 'entry.ts')], target: generate === 'client' ? 'browser' : 'bun', conditions: generate === 'client' ? ['browser', 'svelte'] : ['svelte'], minify: generate === 'client', define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [svelte(generate), { name: 'entry', setup(b) { b.onResolve({ filter: /entry\.ts$/ }, (a) => ({ path: join(here, 'entry.ts'), namespace: 'entry' })); b.onLoad({ filter: /.*/, namespace: 'entry' }, () => ({ loader: 'ts', contents: entry, resolveDir: here })) } }],
  })
  return r.outputs[0]!.text()
}

/** The Blood program, as it goes to the browser. */
export function wasm(): Uint8Array<ArrayBuffer> {
  const at = mkdtempSync(join(tmpdir(), 'given-way-')), out = join(at, 'way.wasm')
  const blood = Bun.which('blood') ?? join(homedir(), '.blood/bin/blood')
  try {
    for (const words of [['pkg', 'fetch'], ['build', '.', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--release', '--opt', 'z', '-o', out]]) {
      const r = Bun.spawnSync([blood, ...words], { cwd: here, stdout: 'pipe', stderr: 'pipe' })
      if (r.exitCode) throw new Error(`blood ${words[0]} for site/way: ${r.stdout}${r.stderr}`)
    }
    return new Uint8Array(readFileSync(out))
  } finally { rmSync(at, { recursive: true, force: true }) }
}

/** The walk through the bike shop, the files in it, and its two apps. */
export async function way(at: string) {
  const [{ shows, apps }, told] = await Promise.all([shop(at), dinner(at)]), says = { lines: shows.lines, paths: Object.keys(shows.files).filter((x) => x.startsWith('out/')), count: shows.count }
  const inside = await page(at, 'Explorer', 'way', says), film = { ...await page(at, 'Film', 'film', { told }), told }
  return { inside, film, files: JSON.stringify({ files: shows.files, runs: shows.runs }), shows, apps }
}
/** A component as it is before any script has run, the script that goes on from there, and what both are given. */
async function page(at: string, name: string, id: string, props: Record<string, unknown>) {
  const path = JSON.stringify(join(here, `${name}.svelte`)), file = join(at, `${name}.js`)
  await Bun.write(file, await bundle(`import { render } from 'svelte/server'\nimport It from ${path}\nexport default (props) => render(It, { props })`, 'server'))
  const body = ((await import(file)).default(props) as { body: string }).body
  const js = await bundle(`import { hydrate } from 'svelte'\nimport It from ${path}\nhydrate(It, { target: document.getElementById('${id}'), props: JSON.parse(document.getElementById('${id}-says').textContent) })`, 'client')
  return { body, js, says: JSON.stringify(props).replaceAll('<', '\\u003c') }
}

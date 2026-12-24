// Builds how.html and inside.html: way.blood becomes WebAssembly, and Film.svelte and Explorer.svelte become pages that can be read before any script has run, and the scripts that move them.
// Svelte's code comes from Blood Runes, which is Svelte's compiler written in Blood.
import { compile, compileModule } from 'blood-runes'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BunPlugin } from 'bun'
import { shop, type Shows } from './shop'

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
  const { shows, apps } = await shop(at), says = { lines: shows.lines, paths: Object.keys(shows.files).filter((x) => x.startsWith('out/')), count: shows.count }
  const inside = await page(at, 'Explorer', 'way', says), film = await page(at, 'Film', 'film', { told: told(shows) })
  return { inside, film, files: JSON.stringify({ files: shows.files, runs: shows.runs }), shows, apps }
}
/** What the film shows of the bike shop: three of its sentences with their code, and one piece that somebody changed. */
function told(shows: Shows) {
  const line = (file: string, start: string) => { const l = shows.lines[file]!.find((x) => x.html.replace(/<[^>]*>/g, '').startsWith(start)); if (!l) throw new Error(`the film has no sentence that starts with ${start}`); return l.html }
  const code = (file: string) => { const text = shows.files[`out/desk/typescript/${file}`]; if (!text) throw new Error(`the film has no ${file}`); return text.slice(text.indexOf('\n\n') + 2).trim() } // without what it brings in
  const mine = /<del>[^]*?<\/ins>/.exec(shows.runs.edited!.files['out/desk/svelte/RepairsToCollect.svelte']!)![0]
  const refusal = /&quot;(There can.*?)&quot;|"(There can.*?)"/.exec(shows.files['out/desk/typescript/rules/shop-s007.ts']!.replace(/<[^>]*>/g, ''))!
  return {
    thing: { html: line('shop.given', 'A repair has'), code: code('things/repair.ts').split('\n')[0]! }, start: { html: line('desk.given', 'Each repair in waiting'), code: code('buttons/start-repair.ts') }, limit: { html: line('shop.given', 'Never allow'), code: code('rules/shop-s007.ts').split('\n').slice(1).join('\n') },
    belongs: line('shop.given', 'A repair has'), follows: line('shop.given', 'Whenever a customer'), all: [...shows.lines['shop.given']!, ...shows.lines['desk.given']!].filter((x) => x.statement).length, tried: Number(/in all (\d+) changes/.exec(shows.runs.first!.out)![1]),
    mine, count: shows.count, refusal: (refusal[1] ?? refusal[2])!.replace('&#39;', "'").replace("'", '’'), board: shows.runs.ai!.lines['desk.given']!.at(-1)!.html, green: shows.runs.asked!.lines['desk.given']!.at(-1)!.html,
  }
}
/** A component as it is before any script has run, the script that goes on from there, and what both are given. */
async function page(at: string, name: string, id: string, props: Record<string, unknown>) {
  const path = JSON.stringify(join(here, `${name}.svelte`)), file = join(at, `${name}.js`)
  await Bun.write(file, await bundle(`import { render } from 'svelte/server'\nimport It from ${path}\nexport default (props) => render(It, { props })`, 'server'))
  const body = ((await import(file)).default(props) as { body: string }).body
  const js = await bundle(`import { hydrate } from 'svelte'\nimport It from ${path}\nhydrate(It, { target: document.getElementById('${id}'), props: JSON.parse(document.getElementById('${id}-says').textContent) })`, 'client')
  return { body, js, says: JSON.stringify(props).replaceAll('<', '\\u003c') }
}

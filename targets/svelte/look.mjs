// Starts a page in generated Svelte so that it can be looked at, by the same contract as anybody's page: design/targets/looking.md. It
// makes each file into what a browser can run when it is asked for, so nothing has to be bundled first.

import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import * as module from 'node:module'
import { delimiter, dirname, join } from 'node:path'

// ---- finding what is installed

const read = (path) => readFileSync(path, 'utf8')
/** Where a package is, for a file in this folder. */
function installed(name, from) {
  for (let at = from; ; at = dirname(at)) {
    if (existsSync(join(at, 'node_modules', name, 'package.json'))) return join(at, 'node_modules', name)
    if (at === dirname(at)) return undefined
  }
}
/** A package beside the page or wherever this was started, or else among those installed for everyone. */
function anywhere(name, dir, from) {
  const shared = [...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p), join(dirname(process.execPath), '../lib/node_modules')]
  return installed(name, dir) ?? installed(name, from) ?? shared.map((p) => join(p, name)).find((p) => existsSync(join(p, 'package.json')))
}
/** What a package says to use for this name, in a browser. */
function chosen(from) {
  if (typeof from !== 'object' || !from) return from
  for (const [when, then] of Object.entries(from)) if (['browser', 'svelte', 'import', 'production', 'default'].includes(when)) { const at = chosen(then); if (at) return at }
}
function named(all, name) {
  if (all?.[name]) return chosen(all[name])
  for (const [key, to] of Object.entries(all ?? {})) {
    const [before, after] = key.split('*')
    if (after !== undefined && name.startsWith(before) && name.endsWith(after)) return chosen(to)?.replaceAll('*', name.slice(before.length, name.length - after.length))
  }
}
/** The file that `import … from 'name'` means in the file at `path`. */
function found(name, path, svelte) {
  if (name.startsWith('#')) {
    let at = dirname(path)
    while (!existsSync(join(at, 'package.json'))) at = dirname(at)
    return join(at, named(JSON.parse(read(join(at, 'package.json'))).imports, name))
  }
  const parts = name.split('/')
  const of = parts.splice(0, name.startsWith('@') ? 2 : 1).join('/')
  const at = of === 'svelte' ? svelte : installed(of, dirname(path))
  if (!at) return undefined // only named in a comment, or the browser will say what is missing
  const says = JSON.parse(read(join(at, 'package.json')))
  const file = named(says.exports, ['.', ...parts].join('/')) ?? (parts.length ? parts.join('/') : says.module ?? says.main ?? 'index.js')
  return join(at, file)
}

// ---- the page

const strip = (text) => (globalThis.Bun ? new Bun.Transpiler({ loader: 'ts', target: 'browser' }).transformSync(text) : module.stripTypeScriptTypes(text))

/** Runs in the browser. `window.given`, on top of the generated code. `names` is what the code calls everything: see try.mjs. */
function given(logic, names, again) {
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: logic[t.as], back: Object.fromEntries(Object.entries(t.fields).map(([f, c]) => [c, f])) }))
  const renamed = (row, to) => Object.fromEntries(Object.entries(row).map(([k, v]) => [to[k] ?? k, v]))
  const thing = (set) => things.find((t) => t.set === set)
  logic.ids.next = (rows) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
  return {
    be(world, me) {
      for (const t of things) t.table.rows = world[t.set].map((r) => renamed(r, t.fields))
      logic.me?.signIn(me)
      logic.change(() => {}) // and says so to whoever follows it
    },
    now: () => ({ world: Object.fromEntries(things.map((t) => [t.set, t.table.rows.map((r) => renamed(r, t.back))])) }),
    change(a) {
      const t = thing(a.set)
      const one = (r) => r.id === a.id
      if (a.do === 'add') logic.change(() => t.table.add(renamed(a.row, t.fields)))
      else if (a.do === 'remove') logic.change(() => t.table.remove(one))
      else if (a.do === 'set') logic.change(() => t.table.set(one, renamed(a.with, t.fields)))
      else if (a.do === 'answer') logic[t.answer](a.id, renamed(a.with, t.fields))
      else if (a.do === 'press') logic[names.buttons[a.button]](a.id)
      else if (window.clocks[a.every]) window.clocks[a.every]() // what the page itself started, so one that forgot to is noticed
      else throw new Error('Nothing on this page follows the time.')
    },
    ...(again ? { again } : {}),
  }
}

/** Everything the browser asks for, made into what it can run, one file at a time. */
function served(dir, names, svelte, compile) {
  const inside = (code, path) => code.replace(/(\bfrom\s*|\bimport\s*)(['"])([^'"./][^'"]*)\2/g, (all, before, q, name) => { const at = found(name, path, svelte); return at ? `${before}${q}${pathOf(at)}${q}` : all })
  const pathOf = (file) => `/${encodeURI(file.replaceAll('\\', '/').replace(/^\//, ''))}`
  const fileOf = (path) => (process.platform === 'win32' ? decodeURI(path).slice(1) : decodeURI(path))
  // What someone typed outlives its page there, so only opening the app again lets go of it.
  const start = `
import { mount, unmount } from 'svelte'
import App from '${pathOf(join(dir, 'App.svelte'))}'
import * as logic from '${pathOf(join(dir, 'logic/index'))}'
const show = () => mount(App, { target: document.body })
let app = show()
window.given = (${given})(logic, ${JSON.stringify(names)}, ${existsSync(join(dir, 'kept.ts')) ? 'undefined' : '() => { unmount(app); clocks.length = 0; app = show() }'})`
  // Time goes by when it is told to.
  const page = () => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>page</title><script>const clocks = []; window.clocks = clocks; window.setInterval = (run) => clocks.push(run)</script><body><script type="module">${inside(start, join(dir, 'App.svelte'))}</script></body>`
  const made = new Map() // nothing changes while it is looked at, so each file is made once, and the browser keeps it too
  const once = (pathname) => { if (!made.has(pathname)) made.set(pathname, make(pathname)); return made.get(pathname) }
  return (pathname, whole) => (pathname === '/' || whole ? ['text/html', page()] : once(pathname))
  function make(pathname) {
    const asked = fileOf(pathname)
    const path = [asked, `${asked}.ts`, `${asked}.js`].find((p) => /\.\w+$/.test(p) && existsSync(p))
    if (!path) return undefined
    const text = read(path)
    if (path.endsWith('.css')) return ['text/javascript', `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(text)} }))`]
    return ['text/javascript', inside(path.endsWith('.svelte') ? compile(text, { filename: path, generate: 'client', css: 'injected' }).js.code : path.endsWith('.ts') ? strip(text) : text, path)]
  }
}

/** On this port, the page in the folder this was started in. `told`: a file with what the code calls everything. `from`: where someone asked for it, as
 * Svelte may be there. */
function main(port, told, from) {
  const names = JSON.parse(read(told))
  const dir = process.cwd()
  process.stdin.on('end', () => process.exit()).resume() // whoever started this is gone
  const svelte = anywhere('svelte', dir, from)
  if (!svelte) throw new Error('Looking at a page in Svelte needs Svelte: npm install svelte')
  if (!globalThis.Bun && !module.stripTypeScriptTypes) throw new Error(`Node ${process.versions.node} is too old to run TypeScript: it has to be 22.18 or later.`)
  const give = served(dir, names, svelte, module.createRequire(join(dir, 'page.js'))(join(svelte, 'compiler/index.js')).compile)
  createServer((asked, answer) => {
    const say = (code, type, text) => { answer.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': type === 'text/javascript' ? 'max-age=86400, immutable' : 'no-store' }); answer.end(text) }
    // Every address of the app is the app.
    try { const given = give(new URL(asked.url, 'http://x').pathname, asked.headers['sec-fetch-dest'] === 'document'); if (given) say(200, ...given); else say(404, 'text/plain', '') } catch (e) { say(500, 'text/plain', e.message) }
  }).listen(port, '127.0.0.1')
}

main(...process.argv.slice(2))

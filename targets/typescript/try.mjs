// Runs generated TypeScript on each change that was tried. It is plain JavaScript for whatever is there to run it: Bun, Node or
// Deno. It answers "try", as build.blood says it.

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * `names` is what the code calls everything: { things: { users: { as, fields: { "last-name": "lastName" }, answer? } },
 * sets: { "active users": "activeUsers" }, numbers: {…}, buttons: […] }, which the pattern try-names writes. Cases and results are as in build.blood.
 */
export async function tryAll(dir, { names, me, cases }) {
  const code = await import(pathToFileURL(join(dir, 'index.ts')).href)
  code.ids.next = (rows) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: code[t.as], back: Object.fromEntries(Object.entries(t.fields).map(([f, c]) => [c, f])) }))
  const renamed = (row, to) => Object.fromEntries(Object.entries(row).map(([k, v]) => [to[k] ?? k, v]))
  const mine = () => { const { world, sets, numbers } = code.shown(); return { world: Object.fromEntries(things.map((x) => [x.set, world[x.set].map((r) => renamed(r, x.back))])), sets, numbers } }
  const results = cases.map(({ world, me: who, change: a }) => {
    for (const t of things) t.table.rows = world[t.set].map((r) => renamed(r, t.fields))
    if (me) code.me.signIn(who)
    const t = things.find((x) => x.set === a.set)
    const one = (r) => r.id === a.id
    const ok =
      a.do === 'add' ? code.change(() => t.table.add(renamed(a.row, t.fields)))
      : a.do === 'remove' ? code.change(() => t.table.remove(one))
      : a.do === 'set' ? code.change(() => t.table.set(one, renamed(a.with, t.fields)))
      : a.do === 'answer' ? code[t.answer](a.id, renamed(a.with, t.fields))
      : a.do === 'tick' ? code.clock[a.every].run()
      : code[names.buttons[a.button]](a.id)
    return {
      ...(ok ? {} : { refused: code.refusal.value }),
      world: Object.fromEntries(things.map((x) => [x.set, x.table.rows.map((r) => renamed(r, x.back))])),
      sets: Object.fromEntries(Object.entries(names.sets).map(([s, c]) => [s, code[c].rows.map((r) => r.id)])),
      numbers: Object.fromEntries(Object.entries(names.numbers).map(([n, c]) => [n, code[c].value])),
      ...(code.shown && { seen: mine() }),
    }
  })
  const main = join(dir, 'main.ts')
  if (!existsSync(main)) return { results }
  return { results, says: spawnSync(process.execPath, [...(globalThis.Deno ? ['run'] : []), main], { encoding: 'utf8' }).stdout }
}

/** One message in, one answer out. */
export async function main() {
  if (!globalThis.Bun && !globalThis.Deno) { // Node wants to be told which file './given' is
    const { registerHooks } = await import('node:module')
    if (!registerHooks || !process.features.typescript) throw new Error(`Node ${process.versions.node} is too old to run TypeScript: it has to be 22.18 or later.`)
    registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(`${path}.ts`, from) } } })
  }
  let text = ''
  for await (const part of process.stdin.setEncoding('utf8')) text += part
  const { dir, told, program, ...message } = JSON.parse(text)
  process.stdout.write(JSON.stringify(await tryAll(dir, told ? { ...message, names: JSON.parse(told), me: 'me' in program } : message)))
}
if (process.argv[2] === 'now') await main()

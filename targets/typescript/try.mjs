// Runs generated TypeScript on each change that was tried. It is plain JavaScript for whatever is there to run it: Bun, Node or
// Deno. It answers "try", as build.blood says it.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import * as module from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Does this to the code itself. Says whether it was done. */
function done(code, names, things, a) {
  const t = things.find((x) => x.set === a.set)
  const one = (r) => r.id === a.id
  return a.do === 'add' ? code.change(() => t.table.add(renamed(a.row, t.fields)))
    : a.do === 'remove' ? code.change(() => t.table.remove(one))
    : a.do === 'set' ? code.change(() => t.table.set(one, renamed(a.with, t.fields)))
    : a.do === 'answer' ? code[t.answer](a.id, renamed(a.with, t.fields))
    : a.do === 'tick' ? code.clock[a.every].run()
    : code[names.buttons[a.button]](a.id)
}
const renamed = (row, to) => Object.fromEntries(Object.entries(row).map(([k, v]) => [to[k] ?? k, v]))
const back = (names) => Object.fromEntries(Object.entries(names).map(([k, v]) => [v, k]))

/**
 * `names` is what the code calls everything: { things: { users: { as, fields: { "last-name": "lastName" }, answer? } },
 * sets: { "active users": "activeUsers" }, numbers: {…}, buttons: […] }, which the pattern try-names writes. Cases and results are as in build.blood.
 */
export async function tryAll(dir, { names, me, cases }) {
  const code = await import(pathToFileURL(join(dir, 'index.ts')).href)
  code.ids.next = (rows) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: code[t.as], back: back(t.fields) }))
  const results = cases.map(({ world, me: who, change: a }) => {
    for (const t of things) t.table.rows = world[t.set].map((r) => renamed(r, t.fields))
    if (me) code.me.signIn(who)
    const ok = done(code, names, things, a)
    return {
      ...(ok ? {} : { refused: code.refusal.value }),
      world: Object.fromEntries(things.map((x) => [x.set, x.table.rows.map((r) => renamed(r, x.back))])),
      sets: Object.fromEntries(Object.entries(names.sets).map(([s, c]) => [s, code[c].rows.map((r) => r.id)])),
      numbers: Object.fromEntries(Object.entries(names.numbers).map(([n, c]) => [n, code[c].value])),
    }
  })
  const main = join(dir, 'main.ts')
  if (!existsSync(main)) return { results }
  return { results, says: spawnSync(process.execPath, [...(globalThis.Deno ? ['run'] : []), main], { encoding: 'utf8' }).stdout }
}

// ---- a page and a server, held to the sentences together. How they talk is in design/targets/server.md.

/** Starts the server that was written in `dir` to be tried: a situation can be put in it, and it says all there is, as SQLite has it. */
async function serveAll(dir, port, told) {
  hooked()
  const names = JSON.parse(readFileSync(told, 'utf8'))
  const code = await import(pathToFileURL(join(dir, 'index.ts')).href)
  const { serve, body } = await import(pathToFileURL(join(dir, 'serve.ts')).href)
  let first // the id that a case gives to what it adds, which nobody can say to a server that people use
  code.ids.next = (rows) => { if (first) { const id = first; first = undefined; return id } for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: code[t.as], back: back(t.fields) }))
  const kept = (t) => started.store.load(t.set, t.table.blank).rows
  const answers = {
    '/given/situation': ({ world, next }) => {
      first = next
      started.store.save(things.flatMap((t) => { const now = world[t.set].map((r) => renamed(r, t.fields)); return [...kept(t).filter((r) => !now.some((x) => x.id === r.id)).map((was) => ({ table: t.set, drop: was.id, was })), ...now.map((put) => ({ table: t.set, put }))] }))
      for (const t of things) t.table.rows = kept(t)
      return {}
    },
    '/given/do': ({ change: a, me: who }) => {
      if (code.me) code.me.signIn(who)
      const ok = done(code, names, things, a)
      if (code.me) code.me.signIn(0)
      return ok ? {} : { refused: code.refusal.value }
    },
    '/given/all': () => ({
      world: Object.fromEntries(things.map((t) => [t.set, kept(t).sort((a, b) => a.id - b.id).map((r) => renamed(r, t.back))])),
      sets: Object.fromEntries(Object.entries(names.sets).map(([s, c]) => [s, code[c].rows.map((r) => r.id)])),
      numbers: Object.fromEntries(Object.entries(names.numbers).map(([n, c]) => [n, code[c].value])),
    }),
  }
  const more = async (request, to, path) => { const say = answers[path]; if (!say || request.method !== 'POST') return false; to.end(JSON.stringify(say(await body(request)))); return true }
  const started = await serve({ port: Number(port), file: ':memory:', pretend: true, more }, false)
  process.stdin.on('end', () => process.exit()).resume()
}

/** Tries each change with the page's own code, where it has a form, a box or a button for it, and otherwise at the server. The page has to show what comes of it either way. */
async function tryWith(server, dir, { names, cases }) {
  const page = await import(pathToFileURL(join(dir, 'index.ts')).href)
  await page.start({ away: 'The server did not answer.', late: 'The server did not answer.' }, server)
  const { there } = names
  // Of a list that is shown some at a time the page has only what is on the screen, so here that is all of it, and the page is that of the one that is about to change.
  const parts = there.parts.map((p) => ({ ...p, on: page.partOf(p.name, page[p.as]) }))
  const ones = Object.entries(there.ones).map(([set, by]) => ({ set, by, on: page.pageOf(page[there.things[set].as]) }))
  /** Looks at everything a page can have on its screen: of each part, and for one that is about something else, what is about the one that is changed. */
  const opens = (world, a) => {
    for (const p of parts) p.on.look({ search: '', by: {}, sort: '', shown: 1e6, ...(p.of && { of: world[p.all].find((r) => r.id === a.id)?.[p.of] ?? a.row?.[p.of] ?? world[p.all][0]?.[p.of] ?? 0 }) })
    for (const o of ones) o.on.look(String(world[o.set].find((r) => r.id === a.id)?.[o.by] ?? ''))
  }
  const ask = async (what, message = {}) => { const r = await fetch(`${server}/given/${what}`, { method: 'POST', body: JSON.stringify(message) }); if (!r.ok) throw new Error(`${what}: ${await r.text()}`); return r.json() }
  const in_ = (set, id) => !set || page[set].rows.some((r) => r.id === id)
  /** The page's own way to do this, if it has one. What it can't say has to be what it is until somebody does. */
  const byPage = (a) => {
    const t = there.things[a.set], one = (r) => r.id === a.id
    if (a.do === 'press') { const as = names.buttons[a.button]; return as in there.presses && in_(there.presses[as], a.id) && (() => page[as](a.id)) }
    if (a.do === 'add') { const form = t?.adds.find((f) => f && Object.entries(a.row).every(([k, v]) => k === 'id' || f.includes(k) || v === names.things[a.set].blank[k])); return form && (() => page[t.as].add(renamed(Object.fromEntries(form.map((k) => [k, a.row[k]])), t.fields))) }
    if (a.do === 'set') return t && in_(t.as, a.id) && Object.keys(a.with).every((k) => t.changes[k]?.some((only) => only === true || (only && in_(only, a.id)))) && (() => page[t.as].set(one, renamed(a.with, t.fields)))
  }
  const results = []
  let asked = 0
  for (const { world, me, change } of cases) {
    await ask('situation', { world, next: change.do === 'add' ? change.row.id : undefined })
    page.me?.signIn(me)
    opens(world, change)
    await page.look()
    if (page.refusal.value === 'The server did not answer.') throw new Error(page.refusal.value)
    const its = byPage(change)
    let refused
    if (its) { asked++; if (!(await page.change(its))) refused = page.refusal.value } else { refused = (await ask('do', { change, me })).refused; await page.look() }
    const all = await ask('all')
    // Of what is on the screen whole nothing may be missing.
    // What the page shows has to be so as well, so it takes the place of what the server says about that.
    for (const [set, t] of Object.entries(there.things)) { const now = new Map(page[t.as].rows.map((r) => [r.id, renamed(r, back(t.fields))])); all.world[set] = [...all.world[set].filter((r) => now.has(r.id) || !there.whole.includes(set)).map((r) => ({ ...r, ...now.get(r.id) })), ...[...now.values()].filter((r) => !all.world[set].some((x) => x.id === r.id))] }
    for (const [set, as] of Object.entries(there.sets)) {
      const has = page[as].rows.map((r) => r.id), its = page[there.things[there.of[set]].as]
      all.sets[set] = [...all.sets[set].filter((id) => has.includes(id) || !(its.get(id) || there.whole.includes(set))), ...has.filter((id) => !all.sets[set].includes(id))]
    }
    // Everything there is of a part is on the screen, so that is what the server has to have counted.
    for (const p of parts) p.on.subscribe(({ rows, found }) => {
      const of = p.on.asked.of, those = (p.name === p.all ? all.world[p.all] : all.world[p.all].filter((r) => all.sets[p.name].includes(r.id))).filter((r) => !p.of || r[p.of] === of)
      if (found !== those.length || rows.length !== found) throw new Error(`the server found ${found} ${p.name} and sent ${rows.length}, and there are ${those.length}`)
    })()
    for (const [n, as] of Object.entries(there.numbers)) all.numbers[n] = page[as].value
    results.push({ ...(refused === undefined ? {} : { refused }), ...all })
  }
  return { results, asked }
}

/** Node wants to be told which file './given' is. */
function hooked() {
  if (globalThis.Bun || globalThis.Deno) return
  if (!module.registerHooks || !process.features.typescript) throw new Error(`Node ${process.versions.node} is too old to run TypeScript: it has to be 22.18 or later.`)
  module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(`${path}.ts`, from) } } })
}
/** One message in, one answer out. */
export async function main() {
  hooked()
  let text = ''
  for await (const part of process.stdin.setEncoding('utf8')) text += part
  const { dir, told, program, server, ...message } = JSON.parse(text)
  if (server) return void process.stdout.write(JSON.stringify(await tryWith(server, dir, { ...message, names: JSON.parse(told) })))
  process.stdout.write(JSON.stringify(await tryAll(dir, told ? { ...message, names: JSON.parse(told), me: 'me' in program } : message)))
}
if (process.argv[2] === 'now') await main()
if (process.argv[2] === 'serve') await serveAll(...process.argv.slice(3))

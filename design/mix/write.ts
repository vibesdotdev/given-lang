// Writes an app from its sentences and app.build.given: bun write.ts APP.given OUT
// Everything is written from the seam (seam.ts), by patterns in targets/. The logic itself is what `given build` writes today.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { ask, readIn, units, type Code, type Program, type Spec } from '../../tests/given'
import { madeOf, type Made } from './made_of'
import { does, readsOf, seamOfPage, table, things, type Seam } from './seam'

const here = import.meta.dir
const said = (target: string, name: string) => readFileSync(join(here, 'targets', target, name), 'utf8')
const fill = (target: string, name: string, facts: object) => ask<{ text: string }>({ ask: 'pattern', files: [{ path: name, text: said(target, name) }], small: said(target, 'small.patterns'), name, facts }).text
const put = (dir: string, files: Code[]) => { for (const f of files) { const at = join(dir, f.path); mkdirSync(dirname(at), { recursive: true }); if (!existsSync(at) || readFileSync(at, 'utf8') !== f.text) writeFileSync(at, f.text) } }
/** Changes a text that has to be there, so that a prototype that leans on what Given writes today says so when that changes. */
const swap = (text: string, from: string | RegExp, to: string) => { if (!(typeof from === 'string' ? text.includes(from) : from.test(text))) throw new Error(`Given no longer writes ${from}`); return text.replaceAll(from as any, to) }

export function programOf(path: string): Spec {
  const spec = readIn({ [resolve(path)]: readFileSync(path, 'utf8') }, resolve(path))
  // A program that says who may see what, or that asks others outside, is not one that this server can keep its word for yet.
  if (spec.program.given !== 3 || spec.program.outsides?.length) throw new Error(`This server knows version 3 of the published form, and nothing outside. ${basename(path)} needs more.`)
  // The published form leaves out the boxes on a page, so they are taken from what was read.
  const gone = new Set(spec.statements.filter((s) => s.forgottenBy).map((s) => s.n))
  for (const s of spec.statements) if (!gone.has(s.n)) for (const m of s.meanings) if (m.kind === 'input') spec.program.page.push({ kind: 'input', set: m.set, field: m.field })
  return spec
}

/** What Given knows, as the patterns ask for it. */
export function factsOf(p: Program, seam: Seam, made: Made, logic: Code[]) {
  const code = logic.map((f) => f.text).join('\n')
  const presses = [...logic.find((f) => f.path === 'changes.blood')!.text.matchAll(/pub fn World\.(press_\w+)/g)].map((m) => m[1]!)
  const ticks = [...code.matchAll(/pub fn World\.(every_\w+)/g)].map((m) => m[1]!)
  const buttons = p.buttons.map((b: any, at: number) => ({ at, label: b.label, set: b.set ?? '', called: presses[at]! }))
  return {
    me: seam.me, things: things(p), reads: seam.reads, sets: seam.sets, numbers: seam.numbers, buttons,
    everys: p.everys.map((e: any, at: number) => ({ at, seconds: e.seconds, called: ticks[at]! })),
    page: { asks: seam.asks },
    views: [{ name: 'page', reads: seam.reads }, ...made.buttons.filter((b) => b.by !== 'Blood').map((b) => ({ name: `errand ${b.at}`, reads: readsOf(p, b.at) }))],
    errands: made.buttons.filter((b) => b.by !== 'Blood').map((b) => ({ at: b.at, asks: does(p, b.at) })),
  }
}

/** Ids are never used twice, not even by what a sentence adds. Generated Blood takes the lowest that is free, which is only right for trying it. */
function remembersIds(p: Program, logic: Code[]): Code[] {
  const snake = (s: string) => s.toLowerCase().replace(/[ -]+/g, '_')
  return logic.filter((f) => !/conform|package/.test(f.path)).map((f) => {
    if (f.path === 'world.blood') return { ...f, text: swap(f.text, /(pub struct World \{\n)/g, '$1    pub ids: Vec<u64> = [], // the highest that was ever used, for each kind of thing, or nothing while this is only tried\n') }
    const at = p.things.findIndex((t) => f.path === `things/${snake(t.name)}.blood`)
    if (at < 0) return f
    const one = snake(p.things[at]!.name)
    let text = swap(f.text, `pub fn next_${one}(w: World) -> u64 {\n`, `pub fn next_${one}(w: World) -> u64 {\n    if !w.ids.is_empty() { return w.ids[${at}] + 1 }\n`)
    text = swap(text, `may_add_${one}(w, x)?\n`, `may_add_${one}(w, x)?\n    if !w.ids.is_empty() && x.id > w.ids[${at}] { w.ids[${at}] = x.id }\n`)
    return { ...f, text }
  })
}

const PACKAGE = {
  server: 'Package {\n    name: "app"\n    version: "0.1.0"\n    entry: "app.main"\n    deps: [\n        Dep { name: "http", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }\n        Dep { name: "bsqlite", source: .Blood, caps: [.Clock, .Fs, .Stdio] }\n    ]\n    grants: [\n        Grant { via: ["http", "schedule"], caps: [.Clock] }\n        Grant { via: ["http", "tls"], caps: [.Fs] }\n        Grant { via: ["http", "tls.io"], caps: [.Fs, .Net] }\n    ]\n}\n',
  part: 'Package {\n    name: "app"\n    version: "0.1.0"\n    ffi: Ffi {\n        symbols: [SYMBOLS]\n        common: Link { ld_flags: ["--allow-undefined"] }\n    }\n}\n',
}

/** The server in Blood. */
export function serverIn(spec: Spec, seam: Seam, made: Made): Code[] {
  const logic = units(spec, 'blood')
  const facts = factsOf(spec.program, seam, made, logic)
  return [...remembersIds(spec.program, logic), { path: 'seam.blood', text: said('blood', 'seam.blood') }, { path: 'package.blood', text: PACKAGE.server }, ...['asks', 'keep', 'server'].map((n) => ({ path: `${n}.blood`, text: fill('blood', `${n}.blood`, facts) }))]
}

type Part = { kind: 'list' | 'form'; file: string; at: number; [fact: string]: unknown }
const kebab = (s: string) => s.replace(/ /g, '-')
/** Which files of the page are in this section, and what is known about each. */
function partsIn(spec: Spec, section: string, seam: Seam, from: number): Part[] {
  const p = spec.program
  const pascal = (s: string) => s.split(/[ -]/).map((w) => w[0]!.toUpperCase() + w.slice(1)).join('')
  const called = (set: string) => p.things.find((t) => t.set === set)!.fields.find((f) => f.type === 'text')?.name ?? 'id'
  const what = p.page.find((x: any) => x.section === section).what as any[]
  return what.map((w, i) => {
    const at = from + i
    if (w.form) {
      const t = p.things.find((x) => x.name === w.form)!
      const fields = p.page.find((x: any) => x.kind === 'form' && x.thing === w.form).fields.map((n: string) => { const f = things(p).find((x) => x.set === t.set)!.fields.find((x) => x.name === n)!; return { ...f, called: f.to ? called(f.to) : '' } })
      return { kind: 'form', file: `Add${pascal(w.form)}.svelte`, at, thing: w.form, table: t.set, says: `Show a form to add a ${w.form}.`, fields, uses: [...new Set(fields.map((f: any) => f.to).filter((x: string) => x))] }
    }
    if (!w.list) throw new Error(`The section "${section}" has something in it that Blood can't show here: ${JSON.stringify(w)}`)
    const show = p.page.filter((x: any) => x.kind === 'show' && x.set === w.list).at(-1)
    const set = table(p, w.list)
    const t = things(p).find((x) => x.set === set)!
    const cells = show.fields.map((n: any) => { if (typeof n !== 'string') return { kind: 'count', of: n.count, by: n.by, heading: n.count, to: '' }; const f = t.fields.find((x) => x.name === n)!; return { ...f, heading: n, called: f.to ? called(f.to) : '' } })
    const order = show.order && { by: show.order.by, text: t.fields.find((f) => f.name === show.order.by)?.kind === 'text', first: show.order.down ? 'b' : 'a', second: show.order.down ? 'a' : 'b' }
    return {
      kind: 'list', file: `${pascal(w.list)}.svelte`, at, thing: t.name, table: set, set: w.list, named: set !== w.list, id: kebab(w.list), level: 3, order: order ?? false, says: `Show ${w.list} as a list.`,
      firsts: cells.slice(0, 1), rest: cells.slice(1), uses: [...new Set(cells.map((c: any) => (c.kind === 'count' ? c.of : c.to)).filter((x: string) => x && x !== set))],
      boxes: p.page.filter((x: any) => x.kind === 'input' && x.set === w.list).map((x: any) => ({ name: x.field })),
      buttons: seam.asks.filter((a) => a.kind === 'press' && a.set && table(p, a.set) === set).map((a) => ({ at: a.at, label: a.label, set: a.set, named: a.set !== set })),
    }
  })
}

/** Parts of a page in Blood, which becomes WebAssembly. `trying`: also decide changes there, to hold what runs in a browser to the checker. */
export function partsInBlood(spec: Spec, seam: Seam, made: Made, parts: Part[], trying = false): Code[] {
  const logic = units(spec, 'blood')
  const facts = { ...factsOf(spec.program, seam, made, logic), parts }
  const files = [...remembersIds(spec.program, logic), { path: 'seam.blood', text: said('blood', 'seam.blood') }, { path: 'package.blood', text: PACKAGE.part.replace('SYMBOLS', trying ? '"part"' : '"part", "given_compare"') }, { path: 'asks.blood', text: fill('blood', 'asks.blood', facts) }]
  return [...files, trying ? { path: 'attempt.blood', text: fill('blood', 'attempt.blood', facts) } : { path: 'part.blood', text: fill('blood', 'part.blood', facts) }]
}

/** The page in Svelte, with its logic at the server's side of the seam. */
export function pageIn(spec: Spec, seam: Seam, parts: Part[]): Code[] {
  const all = units(spec, 'svelte')
  const page = all.filter((f) => !f.path.startsWith('logic/')).map((f) => {
    const part = parts.find((x) => x.file === f.path)
    if (part) return { path: f.path, text: fill('svelte', 'Part.svelte', part) }
    // What was typed has to stay until the server says that it is done, so a form has to wait for that.
    if (/^Add/.test(f.path)) return { ...f, text: swap(swap(f.text, 'function add(', 'async function add('), 'if (change(', 'if (await change(') }
    return f.path === 'App.svelte' ? { ...f, text: swap(f.text, /\/\/ On a page, things are kept[^\n]*\n  connect\('\w+', browser\('\w+'\)\)/g, '// Things are kept by the server.\n  connect()').replace(/  import \{ browser \}[^\n]*\n/, '') } : f
  })
  const p = spec.program
  const out = [...page, { path: 'logic/given.ts', text: said('svelte', 'given.ts') }, { path: 'logic/index.ts', text: '' }, { path: 'part.ts', text: said('svelte', 'part.ts') }]
  const written = (dir: string) => all.filter((f) => f.path.startsWith(`logic/${dir}/`))
  for (const t of seam.reads) out.push({ path: `logic/things/${kebab(t.name)}.ts`, text: fill('svelte', 'thing.ts', { t }) })
  for (const s of seam.sets) out.push({ path: `logic/sets/${kebab(s.name)}.ts`, text: fill('svelte', 'set.ts', { s, t: { name: p.things.find((t) => t.set === s.set)!.name } }) })
  for (const n of seam.numbers) out.push({ path: `logic/numbers/${kebab(n)}.ts`, text: fill('svelte', 'number.ts', { n }) })
  for (const [at, b] of buttonsIn(written('buttons')).entries()) out.push({ path: b.path, text: fill('svelte', 'button.ts', { b: { at, export: b.export } }) })
  return out
}
const buttonsIn = (files: Code[]) => files.map((f) => ({ path: f.path, export: /export const (\w+)/.exec(f.text)![1]!, statement: f.text })) // in the order of the program

/** Buttons of the server that are done in TypeScript: the code Given writes for them, on something that asks and doesn't decide. */
export function errandsIn(spec: Spec, made: Made): Code[] {
  const all = units(spec, 'typescript')
  const buttons = buttonsIn(all.filter((f) => f.path.startsWith('buttons/')))
  const errands = made.buttons.filter((b) => b.by === 'TypeScript').map((b) => ({ at: b.at, export: buttons[b.at]!.export, file: basename(buttons[b.at]!.path, '.ts') }))
  return [...all.filter((f) => /^(things|sets)\//.test(f.path) || errands.some((e) => f.path === `buttons/${e.file}.ts`)), { path: 'given.ts', text: said('typescript', 'given.ts') }, { path: 'serve.ts', text: fill('typescript', 'serve.ts', { errands }) }]
}

export function write(app: string, build: string, out: string) {
  const spec = programOf(app)
  const made = madeOf(existsSync(build) ? readFileSync(build, 'utf8') : '', spec.program)
  const seam = seamOfPage(spec.program)
  const parts = made.sections.filter((s) => s.by === 'Blood').reduce<Part[]>((all, s) => [...all, ...partsIn(spec, s.name, seam, all.length)], [])
  put(join(out, 'server'), serverIn(spec, seam, made))
  put(join(out, 'page'), pageIn(spec, seam, parts))
  if (parts.length) put(join(out, 'part'), partsInBlood(spec, seam, made, parts))
  if (made.buttons.some((b) => b.by === 'TypeScript')) put(join(out, 'errands'), errandsIn(spec, made))
  put(out, [{ path: 'seam.json', text: `${JSON.stringify(seam, null, 1)}\n` }])
  return { spec, made, seam, parts }
}
export { put }

if (import.meta.main) {
  const [app, out] = process.argv.slice(2)
  if (!app || !out) throw new Error('bun write.ts APP.given OUT')
  write(app, join(dirname(app), 'app.build.given'), out)
}

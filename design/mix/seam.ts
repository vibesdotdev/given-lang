// The seam, worked out from the sentences: what one part of an app may read and ask for from another. It is in Given's own words, and says
// nothing of any language, so whoever is on one side needs to know nothing of the other. This belongs in Given itself: see design/mix.

import type { Program, Thing } from '../../tests/given'

type Field = { name: string; kind: string; owner: string; blank: unknown; options: string[]; to: string; limited: boolean; settled: { words: string; statement: string }[]; place: number }
export type Seen = { name: string; set: string; fields: Field[] }
/** Something that may be asked for. `at` is which button, and `fields` what may be said with it. `refusals`: all it can be refused for. */
export type Ask = { kind: 'add' | 'remove' | 'set' | 'press'; set: string; at: number; label: string; fields: string[]; refusals: { statement: string; words: string }[] }
export type Seam = {
  me: string
  /** What is read: of which things, with which fields, and which sets and numbers are worked out for the reader. */
  reads: Seen[]
  sets: { name: string; set: string }[]
  numbers: string[]
  asks: Ask[]
}

const never = (g: any) => g.when.op === 'flag' && g.when.value === false
const fieldsOf = (p: Program, t: Thing): Field[] =>
  t.fields.map((f, i) => ({
    name: f.name, kind: f.type, owner: t.name, blank: f.blank, options: f.options ?? [], to: f.to ?? '', place: i + 1,
    limited: p.guards.some((g: any) => !never(g) && g.act === 'change' && g.set === t.set && (!g.field || g.field === f.name)),
    settled: p.guards.filter((g: any) => never(g) && g.act === 'change' && g.set === t.set && g.field === f.name).map((g: any) => ({ words: g.tells, statement: g.n })), // what something belongs to is said when it is made
  }))
export const things = (p: Program) => p.things.map((t, at) => ({ name: t.name, set: t.set, at, fields: fieldsOf(p, t) }))
export const table = (p: Program, set: string): string => { const s = p.sets.find((x: any) => x.name === set); return s ? table(p, s.of) : set }
const thingOf = (p: Program, set: string) => p.things.find((t) => t.set === table(p, set))!

/** Everything that something in the published form is about. */
const about = (x: any): string[] => (x && typeof x === 'object' ? [...(typeof x.set === 'string' ? [x.set] : []), ...Object.values(x).flatMap(about)] : [])
const tables = (p: Program, x: any): string[] => {
  const all = new Set<string>()
  const add = (set: string) => { const s = p.sets.find((y: any) => y.name === set); if (!all.has(set)) { all.add(set); if (s) { add(s.of); about(s.where).forEach(add) } } }
  about(x).forEach(add)
  return [...all].filter((s) => p.things.some((t) => t.set === s))
}
/** All that can refuse a change which does this: whoever guards it or something that follows from it, and what may never be. */
function refusals(p: Program, first: Act[]) {
  const key = (a: Act) => `${a.act} ${a.set} ${a.field ?? ''}`
  const acts = new Map(first.map((a) => [key(a), a]))
  for (let size = 0; size !== acts.size; ) {
    size = acts.size
    const touched = new Set([...acts.values()].map((a) => a.set))
    for (const r of p.rules) if (tables(p, r.which ?? r).some((s) => touched.has(s))) for (const e of r.do) { const a = effect(p, e); acts.set(key(a), a) }
  }
  const touched = new Set([...acts.values()].map((a) => a.set))
  const all = [
    ...p.guards.filter((g: any) => [...acts.values()].some((a) => a.act === g.act && a.set === g.set && (!g.field || !a.field || a.field === g.field))),
    ...[...p.refuses, ...p.promises.filter((x: any) => x.implied)].filter((r: any) => tables(p, r.wrong).some((s) => touched.has(s))),
  ]
  return all.map((r: any) => ({ statement: r.n as string, words: r.tells as string }))
}
type Act = { act: string; set: string; field?: string }
const effect = (p: Program, e: any): Act => ({ act: e.do === 'set' ? 'change' : e.do, set: table(p, e.do === 'add' ? e.set : e.which.set), ...(e.do === 'set' ? { field: e.field } : {}) })

const ask = (p: Program, kind: Ask['kind'], set: string, fields: string[]): Ask => ({ kind, set, at: -1, label: '', fields, refusals: refusals(p, fields.length && kind === 'set' ? fields.map((field) => ({ act: 'change', set, field })) : [{ act: kind, set }]) })
const press = (p: Program, at: number): Ask => { const b = p.buttons[at]; return { kind: 'press', set: b.set ?? '', at, label: b.label, fields: [], refusals: refusals(p, b.do.map((e: any) => effect(p, e))) } }
/** What a button does, as what may be asked for by whoever does it in another language. */
export const does = (p: Program, at: number) => p.buttons[at].do.map((e: any) => ({ kind: e.do, set: table(p, e.do === 'add' ? e.set : e.which.set), fields: e.do === 'set' ? [e.field] : e.do === 'add' ? e.with.map((w: any) => w.field) : [] }))

/** What such a part has to know for that: the things its sentence speaks of, with only the fields it speaks of. */
export function readsOf(p: Program, at: number): Seen[] {
  const b = p.buttons[at]
  const fields = new Set<string>()
  const look = (x: any) => { if (!x || typeof x !== 'object') return; if (typeof x.field === 'string') fields.add(x.field); Object.values(x).forEach(look) }
  const sets = new Set(tables(p, b))
  const all = [b, ...p.sets.filter((s: any) => within(p, b).has(s.name)), ...p.numbers.filter((n: any) => JSON.stringify(b).includes(JSON.stringify(n.name)))]
  all.forEach(look)
  for (const n of all) tables(p, n).forEach((t) => sets.add(t))
  return things(p).filter((t) => sets.has(t.set)).map((t) => ({ name: t.name, set: t.set, fields: t.fields.filter((f) => fields.has(f.name)) }))
}
const within = (p: Program, x: any): Set<string> => {
  const all = new Set<string>()
  const add = (name: string) => { const s = p.sets.find((y: any) => y.name === name); if (s && !all.has(name)) { all.add(name); add(s.of); about(s.where).forEach(add) } }
  about(x).forEach(add)
  return all
}

/** What a page needs: only what is on it, so what isn't shown never leaves the server and what has no button can't be asked for. */
export function seamOfPage(p: Program): Seam {
  const reads = new Map<string, Set<string>>()
  const sets = new Set<string>()
  const read = (set: string, fields: string[] = []) => {
    if (table(p, set) !== set) sets.add(set)
    const t = thingOf(p, set)
    const has = reads.get(t.set) ?? new Set<string>()
    reads.set(t.set, has)
    for (const f of fields) {
      if (f === 'id' || has.has(f)) continue
      has.add(f)
      const field = t.fields.find((x) => x.name === f)!
      if (field.type === 'ref') read(field.to!, called(field.to!)) // something that is belonged to is shown by what it is called
    }
  }
  const called = (set: string) => thingOf(p, set).fields.filter((f) => f.type === 'text').slice(0, 1).map((f) => f.name)
  const asks: Ask[] = []
  const numbers: string[] = []
  for (const x of p.page) {
    if (x.kind === 'show') {
      read(x.set, x.fields.filter((f: any) => typeof f === 'string'))
      read(x.set, called(x.set)) // what a button beside it is said to be about
      for (const f of x.fields) if (typeof f !== 'string') read(f.count, [f.by])
      if (x.order) read(x.set, [x.order.by])
      p.buttons.forEach((b: any, at: number) => { if (b.set && table(p, b.set) === table(p, x.set) && !asks.some((a) => a.at === at)) { read(b.set); asks.push(press(p, at)) } })
    } else if (x.kind === 'form') {
      const t = p.things.find((y) => y.name === x.thing)!
      asks.push(ask(p, 'add', t.set, x.fields))
      for (const f of t.fields) if (f.type === 'ref' && x.fields.includes(f.name)) read(f.to!, called(f.to!))
    } else if (x.kind === 'tell') numbers.push(x.number)
    else if (x.kind === 'value') read(x.set, [x.field])
    else if (x.kind === 'button') asks.push(press(p, x.button))
    else if (x.kind === 'control' || x.kind === 'input' || x.kind === 'box') { read(x.set, [x.field]); asks.push(ask(p, 'set', table(p, x.set), [x.field])) }
  }
  return {
    me: p.me ?? '',
    reads: things(p).filter((t) => reads.has(t.set)).map((t) => ({ name: t.name, set: t.set, fields: t.fields.filter((f) => reads.get(t.set)!.has(f.name)) })),
    sets: [...sets].map((name) => ({ name, set: table(p, name) })), numbers, asks,
  }
}
/** Everything there is, and every change that anything could ask for: what a program without a page has, and what is tried against the checker. */
export function seamOfAll(p: Program): Seam {
  return {
    me: p.me ?? '', reads: things(p), sets: p.sets.map((s: any) => ({ name: s.name, set: table(p, s.name) })), numbers: p.numbers.map((n: any) => n.name),
    asks: [...p.things.flatMap((t) => { const names = t.fields.map((f) => f.name); return [ask(p, 'add', t.set, names), ask(p, 'set', t.set, names), ask(p, 'remove', t.set, [])] }), ...p.buttons.map((_: any, at: number) => press(p, at))],
  }
}

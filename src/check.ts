// Tries every situation the sentences allow, up to a small number of each thing, and says in English
// what goes wrong. A check looks only at the statements that can affect it, so it is smaller to
// explore and its result can be kept until one of those statements changes.

import { answerFields, byN, canonical, hash, kept, looks, plural, saidOf, singular, thingOf, type Effect, type Expr, type Field, type Limit, type Lit, type Meaning, type N, type Pred, type Some, type Spec, type Value } from './ir'
import { atMost, compared, lower, numbersFor, type CoreSome } from './core'
import { lasting, sayTime, sayerOf } from './say'
import { Machine, ROUNDS, clone, encode, type Action, type Outcome, type Room, type Row, type World } from './world'

export const CHECKER = 10 // raise when the checker's meaning changes, so old results are not reused
const MAX_SITUATIONS = 60_000
const MAX_CHANGES = 3_000_000
const MAX_KINDS = 100_000 // of one thing: with more ways to make it than this, only every two fields of it are tried together
const VAST = { situations: 5_000, changes: 300_000 } // and then a longer look says little more

export type Promise_ = Limit & { n: N; implied?: boolean }

const PARTS = ['rules', 'guards', 'refuses', 'everys', 'buttons'] as const
type Part = (typeof PARTS)[number]
/** The part of a spec that one check depends on: some fields, and some statements by their place in the spec. */
export type Slice = { fields: Record<string, Set<string>>; me: boolean } & Record<Part, Set<number>>

/**
 * What was tried, as "up to 2 books, with a price of 0, 100 or 101". A thing with 0 was tried one at a time, because
 * nothing here looks at more than one of them. `most`: some counting would have gone further than this, and was not followed.
 */
export type Upto = { things: Record<string, number>; values: Record<string, number[]>; most?: number }
type Tried = { situations: number; changes: number; upto?: Upto } // without upto it is an example, which goes one way only

/** Holds is about everything in `upto`, and is not a proof for more. Giving up says nothing either way. */
export type Result =
  | ({ status: 'holds'; needs: N[]; careful?: string[] } & Tried)
  | ({ status: 'gave up'; why: string[] } & Tried)
  | { status: 'broken'; why: 'promise' | 'loop' | 'order' | 'example'; story: string[]; blame: N[]; suggest: string[] }

// ---- what a check depends on

function sliceFrom(spec: Spec, seed: (s: Reach) => void): Slice {
  const r = new Reach(spec)
  seed(r)
  r.close()
  // In the order written, so that what is tried first doesn't depend on how it was found to matter.
  const { fields } = r
  r.fields = Object.fromEntries([...spec.things.values()].filter((t) => t.plural in fields).map((t) => [t.plural, fields[t.plural]!]))
  for (const p of PARTS) r[p] = new Set([...r[p]].sort((a, b) => a - b))
  return r
}

class Reach implements Slice {
  fields: Record<string, Set<string>> = {}
  rules = new Set<number>()
  guards = new Set<number>()
  buttons = new Set<number>()
  refuses = new Set<number>()
  everys = new Set<number>()
  me = false
  constructor(private spec: Spec) {}

  set(name: string) {
    const view = this.spec.views.get(name)
    if (view) return this.some(view.of)
    this.fields[thingOf(this.spec, name).plural] ??= new Set()
  }
  field(set: string, field: string) {
    const t = thingOf(this.spec, set)
    this.set(t.plural)
    if (field === 'id' || this.fields[t.plural]!.has(field)) return
    this.fields[t.plural]!.add(field)
    const f = t.fields.find((x) => x.name === field)
    if (f?.type === 'ref') this.set(plural(f.to))
  }
  expr(e: Expr, row?: string, it = row) {
    const of = (set?: string) => (set ? thingOf(this.spec, set) : undefined)
    looks(this.spec, e, { row: of(row), it: of(it) }, (set, field) => (field ? this.field(set, field) : this.set(set)))
    if (canonical(e).includes('{"var":"me"}')) this.asking()
  }
  value(v: Value, who?: string, row = who) {
    if ('calc' in v) this.expr(v.calc, row, who)
    if ('its' in v && who) this.field(who, v.its)
    if ('named' in v && v.named === 'me') this.asking()
  }
  /** Who is signed in matters, so there have to be some who could be. */
  private asking(): string {
    this.me = true
    const set = plural(this.spec.me!.thing)
    this.set(set)
    return set
  }
  preds(set: string, ps: Pred[], who?: string) {
    for (const p of ps) {
      if (p.op === 'me') { const users = this.asking(); if (p.is) this.preds(users, [p.is]); continue }
      if (p.op === 'any') { this.preds(set, p.of, who); continue }
      if (p.op === 'none') { this.set(p.set); continue }
      if (p.op === 'is') { this.expr(p.test, set, who ?? set); continue }
      this.field(set, p.field)
      if (p.op === 'in' || p.op === 'notin') { this.set(p.set); if (p.by) this.field(p.set, p.by) }
      else this.value(p.value, who ?? set)
    }
  }
  limit(l: Limit) {
    if (l.kind === 'never') return this.some(l.which)
    this.some(l.of)
    if (l.per) this.field(l.of.from, l.per)
  }
  some(s: Some, who?: string) { this.set(s.from); this.preds(s.from, s.where, who) }

  private matters(e: Effect): boolean {
    if (e.do === 'add') return plural(e.thing) in this.fields
    const set = thingOf(this.spec, e.which.from).plural
    return e.do === 'remove' ? set in this.fields : !!this.fields[set]?.has(e.field)
  }
  effect(e: Effect, who?: string) {
    if (e.do === 'add') {
      this.set(plural(e.thing))
      if (e.each) this.set(e.each)
      for (const [f, v] of Object.entries(e.with)) if (this.fields[plural(e.thing)]!.has(f)) this.value(v, who, e.each)
    } else {
      this.some(e.which, who)
      if (e.do === 'set') { this.field(e.which.from, e.field); this.value(e.value, who, e.which.from) }
    }
  }
  close() {
    for (let size = -1; size !== this.size(); ) {
      size = this.size()
      this.spec.rules.forEach((r, i) => {
        const due = r.do.filter((e) => this.matters(e))
        if (!due.length) return
        this.rules.add(i)
        this.some(r.set)
        this.preds(r.set.from, r.if, r.set.from)
        due.forEach((e) => this.effect(e, r.set.from))
      })
      this.spec.guards.forEach((g, i) => {
        if (!(plural(g.thing) in this.fields) || (g.field && !this.fields[plural(g.thing)]!.has(g.field))) return
        this.guards.add(i)
        this.preds(plural(g.thing), g.when)
      })
      this.spec.buttons.forEach((b, i) => {
        const due = b.do.filter((e) => this.matters(e))
        if (!due.length) return
        this.buttons.add(i)
        if (b.set) this.set(b.set)
        due.forEach((e) => this.effect(e, b.set))
      })
      this.spec.everys.forEach((t, i) => {
        const due = t.do.filter((e) => this.matters(e))
        if (due.length) this.everys.add(i)
        due.forEach((e) => this.effect(e))
      })
      this.spec.refuses.forEach((r, i) => {
        if (!(thingOf(this.spec, base(r.what)).plural in this.fields)) return
        this.refuses.add(i)
        this.limit(r.what)
      })
    }
  }
  private size() { return Number(this.me) + PARTS.reduce((n, p) => n + this[p].size, 0) + Object.values(this.fields).reduce((n, f) => n + 1 + f.size, 0) }
}

/** `written`: also what is only ever written down and never looked at, as when comparing with generated code. */
export const everything = (spec: Spec, written = false): Slice =>
  sliceFrom(spec, (r) => {
    if (written) for (const m of [...spec.rules, ...spec.everys, ...spec.buttons]) for (const e of m.do) if (e.do === 'add') for (const f of Object.keys(e.with)) r.field(plural(e.thing), f)
    for (const x of spec.outsides) for (const f of answerFields(x)) r.field(plural(x.thing), f.name)
    for (const x of spec.rules) { r.some(x.set); r.preds(x.set.from, x.if, x.set.from); x.do.forEach((e) => r.effect(e, x.set.from)) }
    for (const x of spec.buttons) { if (x.set) r.set(x.set); x.do.forEach((e) => r.effect(e, x.set)) }
    for (const x of spec.everys) x.do.forEach((e) => r.effect(e))
    for (const x of spec.refuses) r.limit(x.what)
    for (const x of spec.numbers.values()) { r.some(x.of); x.sum?.forEach((f) => r.field(x.of.from, f)) }
    for (const x of spec.guards) {
      if (x.settled) { if (written) r.field(plural(x.thing), x.field!); continue }
      r.preds(plural(x.thing), x.when)
      if (x.act !== 'change') continue
      const t = spec.things.get(x.thing)!
      const changes = t.fields.filter((f) => !isSettled(spec, x.thing, f.name))
      if (x.field) r.field(t.plural, x.field)
      else if (changes[0] && !changes.some((f) => r.fields[t.plural]?.has(f.name))) r.field(t.plural, changes[0].name) // something to change
    }
    for (const x of spec.views.values()) r.some(x.of)
    for (const p of spec.promises) r.limit(p)
    // No sentence looks at anything. Then there is still making, changing and removing things.
    if (written && !Object.keys(r.fields).length) for (const t of spec.things.values()) { r.set(t.plural); for (const f of t.fields) r.field(t.plural, f.name) }
  })

const isSettled = (spec: Spec, thing: string, field: string) => spec.guards.some((g) => g.settled && g.thing === thing && g.field === field)
const base = (l: Limit) => (l.kind === 'never' ? l.which.from : l.of.from)

/** The names given by "some" and "count" are numbered through a whole program. Here, only through the part that matters. */
function renamed(x: unknown, names = new Map<unknown, string>()): unknown {
  if (Array.isArray(x)) return x.map((y) => renamed(y, names))
  if (!x || typeof x !== 'object') return x
  const o = x as Record<string, unknown>
  return Object.fromEntries(Object.keys(o).sort().map((k) => {
    if (k === 'as') { names.set(o.as, String(names.size)); return [k, names.get(o.as)] }
    return [k, k === 'name' && o.op === 'var' ? names.get(o.name) ?? o.name : renamed(o[k], names)]
  }))
}

/**
 * The part of the published form a check covers, and what is asked about it. Two programs with the same one share
 * the result, and so do a file and one that uses it: `home` is what statements from there are called here.
 */
export function sliceKey(spec: Spec, s: Slice, what: 'settles' | { promise: number } | { example: unknown }, scope: number, home = ''): string {
  const core = lower(spec)
  const own = <T extends { n: string; says?: string }>({ says: _s, ...x }: T) => ({ ...x, n: home && x.n.startsWith(`${home} `) ? x.n.slice(home.length + 1) : x.n })
  const looked = ({ set, start, fields, name, kept }: (typeof core)['things'][number]) => ({
    set, name, kept, fields: fields.filter((f) => s.fields[set]!.has(f.name)),
    ...(start ? { start: Object.fromEntries(Object.entries(start).filter(([f]) => s.fields[set]!.has(f))) } : {}),
  })
  return hash(renamed([
    CHECKER, scope, typeof what === 'object' && 'promise' in what ? own(core.promises[what.promise]!) : what,
    core.things.filter((t) => t.set in s.fields).map(looked),
    PARTS.map((p) => core[p].filter((_, i) => s[p].has(i)).map(own)),
    core.sets.filter((v) => thingOf(spec, v.name).plural in s.fields), core.ones.filter((o) => o.set in s.fields), core.outsides.filter((o) => o.set in s.fields).map(own),
    s.me ? core.me : 0,
  ]))
}

/** All of it, for an example, which goes wherever it says. */
export const whole = (spec: Spec): Slice => ({
  fields: Object.fromEntries([...spec.things.values()].map((t) => [t.plural, new Set(t.fields.map((f) => f.name))])), me: !!spec.me,
  ...(Object.fromEntries(PARTS.map((p) => [p, new Set(spec[p].keys())])) as Record<Part, Set<number>>),
})

/** The statements a slice covers. */
export const statementsIn = (spec: Spec, s: Slice): N[] => PARTS.flatMap((p) => [...s[p]].map((i) => (spec[p] as { n: N }[])[i]!.n))

// ---- the situations to try

const days = (date: string, more: number): string => new Date(Date.parse(date) + more * 86_400_000).toISOString().slice(0, 10)

/** Every answer there could be. What comes with one only comes when there is an answer. */
function answersTo(o: Spec['outsides'][number], fields: Set<string>, domain: (field: string) => Lit[]): Record<string, Lit>[] {
  const has = fields.has('answer')
  const gives = o.gives.filter((f) => fields.has(f.name))
  return o.answers.flatMap((answer) => {
    let all: Record<string, Lit>[] = [{}]
    if (answer === 'answered') for (const f of gives) all = all.flatMap((x) => domain(f.name).map((v) => ({ ...x, [f.name]: v })))
    else if (!has) return []
    return all.map((x) => ({ ...x, ...(has ? { answer } : {}) }))
  })
}

type Tries = {
  about?: CoreSome[] // what is looked for, which says what is worth trying as much as any sentence does
  all?: boolean // for comparing with something else that should do the same: never one at a time, and also what is always refused
  one?: boolean // but only what changes one field at a time, and nothing that is settled
  exact?: boolean // every id by itself: for telling a story, in which nobody changes names on the way
  room?: Room // more than usual, because the usual was not enough for something to happen at all
}
export function machineFor(spec: Spec, s: Slice, scope: number, { about = [], all = false, one = false, exact = false, room }: Tries = {}): Machine {
  const core = lower(spec)
  const pick = <T>(of: T[], p: Part) => of.filter((_, i) => s[p].has(i))
  const known = compared(core, {
    guards: pick(core.guards, 'guards'), refuses: pick(core.refuses, 'refuses'), rules: pick(core.rules, 'rules'), everys: pick(core.everys, 'everys'), buttons: pick(core.buttons, 'buttons'),
    limits: about, sets: all ? core.sets.map((x) => x.name) : [],
  })
  const numbers = numbersFor(known, scope)
  const sets = Object.keys(s.fields)
  const links = new Set(sets.flatMap((set) => thingOf(spec, set).fields.flatMap((f) => (f.type === 'ref' && s.fields[set]!.has(f.name) ? [plural(f.to)] : []))))
  const quiet = !s.rules.size && !s.buttons.size && !s.everys.size && !all
  const ids: Record<string, number[]> = {}
  const lone = new Set<string>()
  for (const set of sets) {
    const t = thingOf(spec, set)
    const named = spec.ones.filter((o) => plural(o.thing) === set).map((o) => o.id)
    // With nothing looking at the others, or making anything happen, what is so for one of them is so for any number.
    if (quiet && !t.single && !named.length && !known.groups.has(set) && !links.has(set) && !(s.me && set === core.me)) lone.add(set)
    // Finding "more than 2" takes three of them.
    const over = [...pick(core.refuses, 'refuses').map((x) => x.wrong), ...about].map((wrong) => (thingOf(spec, wrong.set) === t ? (atMost(wrong) ?? -1) + 1 : 0))
    const many = t.single || lone.has(set) ? 1 : Math.max(scope, room?.things[set] ?? 0, ...over)
    for (let i = 1; named.length < many; i++) if (!named.includes(i)) named.push(i)
    ids[set] = named.sort((a, b) => a - b)
  }
  const types = Object.fromEntries(sets.map((set) => [set, thingOf(spec, set).fields.filter((f) => s.fields[set]!.has(f.name))]))
  const domains = (ns: Map<string, number[]>) => (f: Field): Lit[] => {
    const lits = [...(known.with.get(f.name) ?? [])].filter((x) => typeof x === 'string' && x !== '').sort() as string[]
    return f.type === 'flag' ? [false, true]
      : f.type === 'choice' ? f.options
      : f.type === 'number' ? ns.get(f.name) ?? [0, 1]
      : f.type === 'date' ? ['', ...(lits.length ? new Set(lits.flatMap((d) => [-1, 0, 1].map((k) => days(d, k)))) : ['2026-01-01', '2026-01-02', '2026-01-03'])]
      : f.type === 'ref' ? ids[plural(f.to)]!
      : ['', ...(lits.length ? lits : ['x'])]
  }
  /** Roughly how many situations there are, to see whether there is time for more numbers. */
  const size = (domain: (f: Field) => Lit[]) => sets.reduce((n, set) => {
    const one = types[set]!.reduce((k, f) => Math.min(k * Math.max(1, domain(f).length), 1e9), 1)
    return ids[set]!.reduce((k, _, i) => Math.min(Math.floor((k * (one + i + 1)) / (i + 1)), 1e9), n)
  }, 1)
  const values = domains(size(domains(numbers.far)) <= FEW ? numbers.far : [numbers.near, numbers.must].find((x) => size(domains(x)) <= MANY) ?? numbers.least)
  const domain = new Map(sets.map((set) => [set, new Map(types[set]!.map((f) => [f.name, values(f)]))]))
  let most = known.by
  for (const set of sets) for (const f of types[set]!) if (f.type === 'number') for (const n of [...domain.get(set)!.get(f.name)!, thingOf(spec, set).single?.[f.name] ?? 0]) most = Math.max(most, Math.abs(Number(n)))
  // Code that belongs to nobody here can ask to belong to something that isn't there, and has to be refused.
  const there = all ? mustExist(spec).filter((r) => s.fields[r.what.which.from]?.has((r.what.which.where[0] as { field: string }).field)) : []
  const parts = { rules: pick(spec.rules, 'rules'), guards: pick(spec.guards, 'guards'), refuses: [...pick(spec.refuses, 'refuses'), ...there] }
  const m = new Machine(spec, ids, s.fields, parts, Math.max(most, room?.most ?? 0) + scope + 1, s.me)
  const upto: Upto = { things: Object.fromEntries(sets.filter((set) => !thingOf(spec, set).single).map((set) => [set, lone.has(set) ? 0 : ids[set]!.length])), values: {} }
  for (const set of sets) for (const f of types[set]!) if (f.type === 'number') upto.values[f.name] = (domain.get(set)!.get(f.name) as number[]).slice().sort((a, b) => a - b)
  coverOf.set(m, upto)
  // Which user is 1 and which is 2 makes no difference, unless a sentence says so.
  const alike = new Set(all || exact || known.ids ? [] : sets.filter((set) => !thingOf(spec, set).single && !spec.ones.some((o) => plural(o.thing) === set)))
  const linked = sets.map((set) => ({
    set, alike: alike.has(set), ids: ids[set]!, own: types[set]!.filter((f) => f.type !== 'ref').map((f) => f.name),
    links: types[set]!.flatMap((f) => (f.type === 'ref' ? [{ name: f.name, to: plural(f.to) }] : [])),
  }))
  if (alike.size) alikeOf.set(m, renaming(linked, plural(spec.me?.thing ?? '')))
  const things = sets.map((set) => thingOf(spec, set))
  const forgets = things.some((t) => kept(spec, t.name)) && things.some((t) => !kept(spec, t.name))
  const plans = sets.map((set) => {
    const t = thingOf(spec, set)
    const outside = spec.outsides.find((o) => o.thing === t.name)
    const fromOutside = outside ? answerFields(outside).map((f) => f.name) : []
    const own = types[set]!.filter((f) => !fromOutside.includes(f.name))
    const free = own.filter((f) => !isSettled(spec, t.name, f.name))
    return {
      set, t, own, free, fixed: own.filter((f) => !free.includes(f)),
      waiting: Object.fromEntries(fromOutside.filter((f) => s.fields[set]!.has(f)).map((f) => [f, m.blank(set, f)])),
      answers: outside ? answersTo(outside, s.fields[set]!, (f) => domain.get(set)!.get(f)!) : [],
      // Changing two fields at once is only something else than one after the other when a sentence can come in between.
      together: free.length > 1 && !!(parts.rules.length || parts.refuses.length || parts.guards.some((g) => !g.settled && g.act === 'change' && g.thing === t.name)),
    }
  })
  const vast = new Set(sets.filter((set) => types[set]!.reduce((k, f) => k * Math.max(1, values(f).length), 1) > MAX_KINDS))
  if (vast.size) vastOf.add(m)
  actionsOf.set(m, (w) => {
    const out: Action[] = []
    const any = alike.size > 0 && !astray(w, linked) // the next one can have any id, so one will do
    for (const { set, t, own, free, fixed, waiting, answers, together } of plans) {
      const options = (f: Field): Lit[] => (f.type === 'ref' ? w[plural(f.to)]!.map((r) => r.id) : domain.get(set)!.get(f.name)!)
      const every = (fs: Field[], of: (f: Field) => Lit[]): Record<string, Lit>[] => {
        if (!vast.has(set)) return fs.reduce<Record<string, Lit>[]>((rows, f) => rows.flatMap((r) => of(f).map((v) => ({ ...r, [f.name]: v }))), [{}])
        if (fs.some((f) => !of(f).length)) return []
        const usual = Object.fromEntries(fs.map((f) => [f.name, of(f)[0]!]))
        const other = fs.map((f) => of(f).slice(1).map((v) => ({ [f.name]: v })))
        return [usual, ...other.flatMap((xs, i) => xs.flatMap((x) => [{ ...usual, ...x }, ...other.slice(i + 1).flatMap((ys) => ys.map((y) => ({ ...usual, ...x, ...y })))]))]
      }
      const at = new Map(w[set]!.map((r) => [r.id, r]))
      const rooms = together && !vast.has(set) && w[set]!.length ? every(free, options) : []
      let rows: Record<string, Lit>[] | undefined
      const gone = (f: Field, id: number) => { if (f.type !== 'ref') return 0; let k = 1; while (w[plural(f.to)]!.some((r) => r.id === k) || (plural(f.to) === set && k === id)) k++; return k }
      let news = 0
      for (const id of ids[set]!) {
        const row = at.get(id)
        if (!row) {
          if (t.single || (news++ && any && alike.has(set))) continue
          rows ??= every(own, (f) => (f.type === 'ref' && plural(f.to) === set ? [...options(f), SELF] : options(f)))
          for (const r of rows) {
            const like: Row = { id, ...r, ...waiting }
            for (const f of own) if (like[f.name] === SELF && f.type === 'ref') like[f.name] = id // the first of these can only belong to itself
            out.push({ do: 'add', set, row: like })
          }
          if (all && news === 1) for (const f of own) {
            const others = Object.fromEntries(own.map((g) => [g.name, g === f ? gone(f, id) : options(g)[0]]))
            if (f.type === 'ref' && Object.values(others).every((v) => v !== undefined)) out.push({ do: 'add', set, row: { id, ...others, ...waiting } as Row })
          }
          continue
        }
        if (!t.single) out.push({ do: 'remove', set, id })
        for (const a of answers) out.push({ do: 'answer', set, id, with: a })
        for (const f of free) for (const v of options(f)) if (v !== row[f.name]) out.push({ do: 'change', set, id, with: { [f.name]: v } })
        if (!all) {
          for (const r of rooms) {
            const changed = Object.entries(r).filter(([f, v]) => row[f] !== v)
            if (changed.length > 1) out.push({ do: 'change', set, id, with: Object.fromEntries(changed) })
          }
          continue
        }
        for (const f of free) if (f.type === 'ref') out.push({ do: 'change', set, id, with: { [f.name]: gone(f, 0) } })
        if (one) continue
        const next = (f: Field): Record<string, Lit> => { const v = options(f); const k = v.indexOf(row[f.name]!); return v.length > 1 ? { [f.name]: v[(k + 1) % v.length]! } : {} }
        free.forEach((f, i) => free.slice(i + 1).forEach((g) => { const both = { ...next(f), ...next(g) }; if (Object.keys(both).length > 1) out.push({ do: 'change', set, id, with: both }) }))
        for (const f of fixed) { const other = next(f); out.push({ do: 'change', set, id, with: Object.keys(other).length ? other : { [f.name]: 0 } }) } // all refused, and so is belonging to nobody
      }
    }
    for (const b of s.buttons) {
      const { set } = spec.buttons[b]!
      if (!set) out.push({ do: 'press', button: b })
      else for (const r of m.members(w, { from: set, where: [] })) out.push({ do: 'press', button: b, id: r.id })
    }
    for (const e of s.everys) out.push({ do: 'tick', every: e })
    if (s.me) {
      const now = w.me![0]?.id ?? 0
      for (const id of [0, ...w[plural(spec.me!.thing)]!.map((r) => r.id)]) if (id !== now) out.push({ do: 'sign', id })
    }
    if (forgets) out.push({ do: 'restart' })
    return out
  })
  return m
}
/** Up to about this many situations, there is time to try more numbers. */
const FEW = 5_000
const MANY = 20_000
const SELF = -1
const actionsOf = new WeakMap<Machine, (w: World) => Action[]>()
const coverOf = new WeakMap<Machine, Upto>()
const vastOf = new WeakSet<Machine>()

type Linked = { set: string; alike: boolean; ids: number[]; own: string[]; links: { name: string; to: string }[] }
/** Does anything belong to something that is gone? Then it matters who gets that id next. */
const astray = (w: World, sets: Linked[]) => sets.some((s) => s.links.some((f) => w[s.set]!.some((r) => r[f.name] !== 0 && !w[f.to]!.some((x) => x.id === r[f.name]))))
/**
 * Situations that are the same but for who is called 1 and who 2 need trying only once. This puts everything in an
 * order by what is so for it, and hands out the ids again. Two that it can't tell apart may still end up as two
 * situations, which costs time and nothing else.
 */
function renaming(sets: Linked[], users: string): (w: World) => World {
  return (w) => {
    if (astray(w, sets)) return w
    const me = w.me?.[0]?.id
    const says = new Map(sets.map((s) => [s.set, new Map(w[s.set]!.map((r) => [r.id, [...s.own.map((f) => r[f]!), me === r.id && s.set === users]]))]))
    const ids = new Map<string, Map<number, number>>()
    for (const s of sets) {
      if (!s.alike) continue
      const full = w[s.set]!.map((r) => ({ id: r.id, key: [...says.get(s.set)!.get(r.id)!, ...s.links.flatMap((f) => { const to = says.get(f.to)!.get(Number(r[f.name])); return to ? [true, ...to] : [false] })] }))
      full.sort((a, b) => { const i = a.key.findIndex((x, k) => x !== b.key[k]); return i < 0 ? a.id - b.id : a.key[i]! < b.key[i]! ? -1 : 1 })
      ids.set(s.set, new Map(full.map((x, i) => [x.id, s.ids[i]!])))
    }
    const now = (set: string, id: Lit) => ids.get(set)?.get(Number(id)) ?? id
    const out = { ...w }
    for (const s of sets) {
      const rows = w[s.set]!.map((r) => {
        const like: Row = { ...r, id: Number(now(s.set, r.id)) }
        for (const f of s.links) like[f.name] = now(f.to, r[f.name]!)
        return like
      })
      out[s.set] = rows.sort((a, b) => a.id - b.id)
    }
    if (me) out.me = [{ id: Number(now(users, me)) }]
    return out
  }
}
const alikeOf = new WeakMap<Machine, (w: World) => World>()

export type Visit = { world: World; from?: Visit; by?: Action }

type Stats = {
  situations: number
  changes: number
  out: boolean // there was more to try than there is time for
  full?: number // something needed more than there was room for; this is how far counting could go
  never: { action: Action; needs?: Room }[] // what could be asked for, and came to an end not even once
  missing: string[] // things that nothing can ever be the first of
}
type See = (v: Visit) => boolean | void
type Change = (v: Visit, a: Action, o: Outcome) => boolean | void
const sort = (a: Action) => `${a.do} ${'set' in a ? a.set : a.do === 'press' ? a.button : a.do === 'tick' ? a.every : ''}`

/** Breadth first, so the first failure found is also the shortest one. */
export function explore(m: Machine, see: See, change: Change = () => {}): Stats {
  const start: Visit = { world: m.empty() }
  const seen = new Set([encode(start.world)])
  const queue = [start]
  const rename = alikeOf.get(m)
  const never = new Map<string, Stats['never'][number]>()
  const done = new Set<string>()
  const made = new Set<string>()
  const vast = vastOf.has(m)
  let changes = 0
  let full = false
  let stopped = false
  const limit = vast ? VAST : { situations: MAX_SITUATIONS, changes: MAX_CHANGES }
  const stats = (): Stats => {
    const out = !stopped && (vast || seen.size > limit.situations || changes > limit.changes)
    return {
      situations: seen.size, changes, out, ...(full ? { full: m.most } : {}),
      never: stopped || out ? [] : [...never].filter(([k]) => !done.has(k)).map(([, x]) => x),
      missing: stopped || out ? [] : Object.keys(m.fields).filter((set) => !made.has(set) && !done.has(`add ${set}`) && !never.has(`add ${set}`)),
    }
  }
  const stop = () => { stopped = true; return stats() }
  const look = (v: Visit) => { for (const set of Object.keys(m.fields)) if (v.world[set]!.length) made.add(set); return see(v) }
  if (look(start)) return stop()
  for (let i = 0; i < queue.length && seen.size <= limit.situations && changes <= limit.changes; i++) {
    const v = queue[i]!
    for (const a of actionsOf.get(m)!(v.world)) {
      const o = m.step(v.world, a)
      changes++
      const kind = sort(a)
      if (o.end === 'ok' || o.end === 'refused') done.add(kind)
      else if (!never.has(kind)) never.set(kind, { action: a, ...(o.end === 'full' ? { needs: o.needs } : {}) })
      if (o.end === 'full') full = true
      if (o.end === 'loop' && o.grows) m.rounds = ROUNDS / 5
      if (change(v, a, o)) return stop()
      if (o.end !== 'ok') continue
      const world = rename ? rename(o.world) : o.world
      const key = encode(world)
      if (seen.has(key)) continue
      seen.add(key)
      const next = { world, from: v, by: a }
      if (look(next)) return stop()
      queue.push(next)
    }
  }
  return stats()
}

/** Explores, and does it again with more room when some change never had enough of it to happen even once. */
function search(spec: Spec, slice: Slice, scope: number, tries: Tries, watch: (m: Machine) => { see?: See; change?: Change }): { m: Machine; stats: Stats } {
  const room: Room = { things: {}, most: 0 }
  for (let round = 1; ; round++) {
    const m = machineFor(spec, slice, scope, { ...tries, room })
    const { see = () => {}, change } = watch(m)
    const stats = explore(m, see, change)
    const short = stats.never.flatMap((x) => (x.needs ? [x.needs] : []))
    if (!short.length || round > 3) return { m, stats }
    for (const x of short) {
      room.most = Math.max(room.most, x.most)
      for (const [set, n] of Object.entries(x.things)) room.things[set] = Math.max(room.things[set] ?? 0, n)
    }
  }
}

/** What was covered, and why that is not everything it should have been, if it is not. */
function tried(spec: Spec, m: Machine, { situations, changes, full, out, never, missing }: Stats): { all: Tried; short: string[] } {
  const tell = new Teller(spec)
  const upto = coverOf.get(m)!
  const names = missing.map((set) => thingOf(spec, set).name)
  return {
    all: { situations, changes, upto: { ...upto, ...(full !== undefined ? { most: full } : {}) } },
    short: [
      ...(out ? [`There is more to try than I have room for. I stopped after ${situations} situations and ${changes} changes.`] : []),
      ...never.map((x) => `This ${x.needs ? 'needs more room than I have, so it was never tried' : 'never finishes, so what comes after it was never tried'}: ${tell.action(x.action)}.`),
      ...(names.length ? [`There can never be a first ${names.join(' or a first ')}, because it has to belong to something that can't be there before it.`] : []),
    ],
  }
}

/** "up to 2 books, loans one at a time, price 0, 100 or 101" */
export function covered({ things, values, most }: Upto): string {
  const some = (xs: string[], last: string) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs.at(-1)}`)
  const many = Object.entries(things).filter(([, n]) => n)
  const lone = Object.entries(things).filter(([, n]) => !n).map(([set]) => set)
  return [
    ...(many.length ? [`up to ${some(many.map(([set, n]) => `${n} ${n === 1 ? singular(set) : set}`), 'and')}`] : []),
    ...(lone.length ? [`${some(lone, 'and')} one at a time`] : []),
    ...Object.entries(values).map(([f, ns]) => `${f} ${some(ns.map(String), 'or')}`),
    ...(most !== undefined ? [`counting no further than ${most}`] : []),
  ].join(', ')
}

// ---- telling the story

export class Teller {
  constructor(private spec: Spec) {}

  one(set: string, id: number): string {
    const t = thingOf(this.spec, set)
    return this.spec.ones.find((o) => o.thing === t.name && o.id === id)?.name ?? `${t.name} ${id}`
  }
  private with(set: string, row: Row): string {
    const parts = thingOf(this.spec, set).fields.filter((f) => f.name in row).map((f) =>
      f.type === 'flag' ? (row[f.name] ? f.name : `not ${f.name}`)
      : f.type === 'ref' ? `belongs to ${this.one(plural(f.to), Number(row[f.name]))}`
      : `${f.name} ${f.type === 'date' ? row[f.name] || 'empty' : JSON.stringify(row[f.name])}`)
    return parts.length ? ` (${parts.join(', ')})` : ''
  }
  action(a: Action): string {
    if (a.do === 'add') return `${this.one(a.set, a.row.id)} is added${this.with(a.set, a.row)}`
    if (a.do === 'remove') return `${this.one(a.set, a.id)} is removed`
    if (a.do === 'answer') {
      const { answer, ...given } = a.with
      const o = this.spec.outsides.find((x) => plural(x.thing) === a.set)!
      return `${o.by} answers ${[...(answer !== undefined && answer !== 'answered' ? [answer] : []), ...Object.entries(given).map(([f, v]) => `${f} ${JSON.stringify(v)}`)].join(' and ')} for ${this.one(a.set, a.id)}`
    }
    if (a.do === 'press') {
      const { label, set } = this.spec.buttons[a.button]!
      return `someone presses "${label}"${set ? ` for ${this.one(set, a.id!)}` : ''}`
    }
    if (a.do === 'tick') return `${sayTime(this.spec.everys[a.every]!.seconds, '1 ')} goes by`
    if (a.do === 'sign') return a.id ? `${this.one(plural(this.spec.me!.thing), a.id)} signs in` : 'they sign out'
    if (a.do === 'restart') return 'the program restarts, and forgets everything that is not kept anywhere'
    if (a.do === 'effect') return sayerOf(this.spec).effect(a.effect)
    const it = this.one(a.set, a.id)
    const types = thingOf(this.spec, a.set).fields
    return Object.entries(a.with).map(([f, v]) => {
      const t = types.find((x) => x.name === f)
      return typeof v === 'boolean' ? `${it} becomes ${v ? '' : 'not '}${f}` : `${it}'s ${f} becomes ${t?.type === 'ref' ? this.one(plural(t.to), Number(v)) : JSON.stringify(v)}`
    }).join(' and ') + (Object.keys(a.with).length > 1 ? ', at once' : '')
  }
  path(v: Visit): string[] { return v.from ? [...this.path(v.from), this.action(v.by!)] : [] }
  rows(set: string, rows: Row[]): string { return rows.map((r) => this.one(set, r.id) + this.with(set, r)).join(' and ') }
  world(w: World): string { return Object.entries(w).flatMap(([k, rows]) => (k !== 'me' ? [rows.length ? this.rows(k, rows) : `no ${k}`] : rows.map((r) => `${this.one(plural(this.spec.me!.thing), r.id)} is signed in`))).join('; ') }
}

// ---- the checks

export function implied(spec: Spec): Promise_[] {
  const out: Promise_[] = []
  for (const t of spec.things.values())
    for (const f of t.fields)
      if (f.type === 'ref') {
        out.push({ kind: 'never', which: { from: t.plural, where: [{ field: f.name, op: 'notin', set: plural(f.to) }] }, n: t.at[f.name] ?? 0, implied: true })
      }
  return out
}

/** What refuses to let something belong to what isn't there. */
export const mustExist = (spec: Spec) => implied(spec).flatMap(({ n, implied: _, ...what }) => (what.kind === 'never' ? [{ kind: 'refuse' as const, what, n, link: true as const }] : []))

export const promiseSlice = (spec: Spec, p: Promise_) => sliceFrom(spec, (r) => r.limit(p))

/** `told`: the way there will be told, so everything in it has to keep its name. */
function firstBreak(spec: Spec, p: Promise_, scope: number, told = false) {
  let bad: Visit | undefined
  const about = [lower({ ...spec, promises: [p] }).promises[0]!.wrong]
  const go = (exact: boolean) => search(spec, promiseSlice(spec, p), scope, { about, exact }, (m) => ({ see: (v) => (m.offenders(v.world, p).length ? ((bad = v), true) : false) }))
  let { m, stats } = go(false)
  if (bad && told) ({ m, stats } = go(true))
  const { all, short } = tried(spec, m, stats)
  return { m, bad, all, short, holds: !bad && !short.length }
}

const without = (spec: Spec, n: N): Spec => ({ ...spec, rules: spec.rules.filter((r) => r.n !== n), guards: spec.guards.filter((g) => g.settled || g.n !== n), refuses: spec.refuses.filter((r) => r.n !== n) })

export function checkPromise(spec: Spec, p: Promise_, scope: number): Result {
  // Saying no only ever rules situations out. So if this holds with every change allowed, it holds, and
  // whatever those sentences look at need not be tried out.
  if (saidOf(spec.guards).length || spec.refuses.length) {
    const loose = { ...spec, guards: spec.guards.filter((g) => g.settled), refuses: [] }
    if (firstBreak(loose, p, scope).holds) return checkPromise(loose, p, scope)
  }
  const { m, bad, all, short } = firstBreak(spec, p, scope, true)
  if (!bad) {
    if (short.length) return { status: 'gave up', ...all, why: short }
    const used = [...new Set([...m.parts.rules, ...saidOf(m.parts.guards), ...m.parts.refuses].map((x) => x.n))]
    return { status: 'holds', ...all, needs: used.filter((n) => firstBreak(without(spec, n), p, scope).bad) }
  }
  const tell = new Teller(spec)
  const set = thingOf(spec, base(p)).plural
  const story = tell.path(bad)
  if (!bad.from) return { status: 'broken', why: 'promise', story: [`This is so from the start: ${tell.rows(set, m.offenders(bad.world, p))}.`], blame: [], suggest: [] }
  const o = m.step(bad.from!.world, bad.by!)
  const fired = o.end === 'ok' ? [...o.fired] : []
  story.push(`Now there is ${tell.rows(set, m.offenders(bad.world, p))}, which must never happen.`)
  story.push(fired.length ? `Statement ${fired.join(' and ')} reacted, but that was not enough.` : 'No statement says what to do about that last change.')
  if (bad.by!.do === 'restart') {
    story.pop()
    const lost = [...spec.things.values()].filter((t) => t.plural in m.fields && !kept(spec, t.name) && !t.single)
    const at = spec.sources[0]!.from.replace(/[^.]*$/, '')
    return { status: 'broken', why: 'promise', story, blame: [], suggest: lost.map((t) => sayerOf(spec).say({ kind: 'source', thing: t.name, name: t.plural, from: at + t.plural })) }
  }
  return { status: 'broken', why: 'promise', story, blame: fired, suggest: suggest(spec, p, scope) }
}

/** Sentences that would make a broken promise hold. Each one offered has been checked. */
function suggest(spec: Spec, p: Promise_, scope: number): string[] {
  const { n: _n, implied: _i, ...what } = p
  const refuse = (): string[] => {
    const fixed = { ...spec, refuses: [...spec.refuses, { kind: 'refuse' as const, what, n: -3 }] }
    return firstBreak(fixed, p, scope).holds ? [sayerOf(spec).say({ kind: 'refuse', what })] : []
  }
  if (p.kind !== 'never' || p.which.where.length !== 1) return refuse()
  const [q] = p.which.where
  if (q!.op !== 'notin' || q!.by) return refuse()
  const t = thingOf(spec, p.which.from)
  const react = { kind: 'rule', on: 'removed', set: { from: q!.set, where: [] }, if: [], do: [{ do: 'remove', which: { from: p.which.from, where: [{ field: q!.field, op: 'eq', value: { its: 'id' } }] } }], n: -1 } as Spec['rules'][number]
  const only = { kind: 'guard', act: 'add', thing: t.name, when: [{ field: q!.field, op: 'in', set: q!.set }], n: -2 } as Spec['guards'][number]
  for (const [rules, guards] of [[[react], []], [[], [only]], [[react], [only]]] as const) {
    const fixed = { ...spec, rules: [...spec.rules, ...rules], guards: [...spec.guards, ...guards] }
    if (firstBreak(fixed, p, scope).holds && checkSettles(fixed, scope).status === 'holds')
      return [...rules, ...guards].map((m) => sayerOf(spec).say(m))
  }
  return refuse()
}

function orders(xs: number[]): number[][] {
  if (xs.length > 4) return [xs, [...xs].reverse()]
  return xs.length < 2 ? [xs] : xs.flatMap((x) => orders(xs.filter((y) => y !== x)).map((r) => [x, ...r]))
}

/** Do the "whenever" sentences always finish, and agree with each other whichever goes first? */
export function checkSettles(spec: Spec, scope: number): Result & { idle?: N[] } {
  const tell = new Teller(spec)
  let used = new Set<N>()
  let bad: Result | undefined
  let rights!: Rights
  const go = (exact: boolean) => search(spec, everything(spec), scope, { exact }, (m) => {
    used = new Set()
    rights = new Rights(spec, m, tell)
    return { change: (v, a, o) => settles(m, v, a, o) }
  })
  let { m, stats } = go(false)
  if (bad || rights.leaks()) ({ m, stats } = go(true))
  function settles(m: Machine, v: Visit, a: Action, o: Outcome): boolean | void {
    rights.watch(v, a, o)
    if (o.end === 'ok') o.fired.forEach((n) => used.add(n))
    if (o.end === 'refused') used.add(o.by)
    if (o.end === 'loop') {
      const who = [...new Set(o.rules)]
      const each = who.length > 1 ? `Statements ${who.join(' and ')} set each other off` : `Statement ${who[0]} sets itself off`
      bad = { status: 'broken', why: 'loop', story: [...tell.path(v), tell.action(a), `${each} again and again, and never finish${o.grows ? `: there is more every time` : ''}.`], blame: who, suggest: [] }
      return true
    }
    const fired = o.end === 'ok' ? m.parts.rules.map((r, i) => (o.fired.has(r.n) ? i : -1)).filter((i) => i >= 0) : []
    if (o.end !== 'ok' || !fired.length) return
    const rest = m.parts.rules.map((_, i) => i).filter((i) => !fired.includes(i))
    for (const order of orders(fired))
      for (const backwards of [false, true]) {
        const other = m.step(v.world, a, [...order, ...rest], backwards)
        if (other.end === 'full' && !other.world) continue // too big to say
        const all = other.end === 'ok' || other.end === 'full'
        if (all && encode(other.world!) === encode(o.world)) continue
        const ns = order.map((i) => m.parts.rules[i]!.n)
        bad = {
          status: 'broken', why: 'order', blame: ns, suggest: [],
          story: [
            ...tell.path(v), tell.action(a),
            `Statements ${[...ns].sort(byN).join(' and ')} disagree about what happens next.`,
            `In the order written: ${tell.world(o.world)}.`,
            `The other way round: ${all ? tell.world(other.world!) : other.end === 'loop' ? 'they never finish' : 'the change is refused'}.`,
          ],
        }
        return true
      }
  }
  if (bad) return bad
  const { all, short } = tried(spec, m, stats)
  // Without a single "whenever" every change is over at once, however much there is to try.
  if (short.length && m.parts.rules.length) return { status: 'gave up', ...all, why: short }
  const some = short.length > 0 || stats.full !== undefined // what never happened here may still happen with more room
  const idle = some ? [] : [...spec.rules, ...saidOf(spec.guards), ...spec.refuses].map((x) => x.n).filter((n) => !used.has(n))
  const careful = rights.careful(some)
  return { status: 'holds', ...all, needs: [], idle, ...(careful.length ? { careful } : {}) }
}

/**
 * "Only remove a user when I am an admin" is worth nothing if anyone can make themselves an admin. This
 * watches for someone handing out a right they don't have. Sometimes that is meant, so it is pointed
 * out and does not count as broken. The first one ever has to come from somewhere, so that is let be.
 */
class Rights {
  private all: { is: Pred; n: N; had: boolean; leaks: Map<string, string> }[] = []
  constructor(private spec: Spec, private m: Machine, private tell: Teller) {
    const find = (p: Pred, n: N): void => {
      if (p.op === 'any') p.of.forEach((x) => find(x, n))
      if (p.op === 'me' && p.is && !this.all.some((r) => hash(r.is) === hash(p.is))) this.all.push({ is: p.is, n, had: false, leaks: new Map() })
    }
    for (const g of spec.guards) g.when.forEach((p) => find(p, g.n))
  }
  private who(w: World, is: Pred): number[] { return w[plural(this.spec.me!.thing)]!.filter((r) => this.m.test(w, is, r)).map((r) => r.id) }

  watch(v: Visit, a: Action, o: Outcome) {
    if (o.end !== 'ok' || a.do === 'restart') return
    for (const r of this.all) {
      const [before, after] = [this.who(v.world, r.is), this.who(o.world, r.is)]
      if (after.length) r.had = true
      if (a.do === 'sign' || r.leaks.has(a.do) || !before.length) continue
      const me = this.m.me(v.world)
      if (me && before.includes(me.id)) continue
      const users = plural(this.spec.me!.thing)
      const blank: Row = { id: 0, ...Object.fromEntries([...this.m.fields[users]!].map((f) => [f, this.m.blank(users, f)])) }
      if (!after.some((id) => !before.includes(id)) || this.m.test(v.world, r.is, blank)) continue // what everyone starts with is no right
      const steps = [...this.tell.path(v), this.tell.action(a)].map((l, i) => `  ${i + 1}. ${l}`).join('\n')
      r.leaks.set(a.do, `Statement ${r.n} trusts whoever can say "${this.say(r.is)}", and someone who can't is able to hand that out:\n${steps}${this.fix(r.is, a)}`)
    }
  }
  private say(is: Pred): string { return sayerOf(this.spec).condition({ op: 'me', is }) }
  private fix(is: Pred, a: Action): string {
    const thing = this.spec.me!.thing
    if (is.op !== 'eq' || is.field === 'id' || !('lit' in is.value)) return ''
    const guard = { kind: 'guard' as const, thing }
    const mine: Pred = { op: 'me', is }
    if (a.do === 'change') return `\nThis would stop it:\n  ${sayerOf(this.spec).say({ ...guard, act: 'change', field: is.field, when: [mine] })}`
    if (a.do === 'add') return `\nThis would stop it:\n  ${sayerOf(this.spec).say({ ...guard, act: 'add', when: [{ op: 'any', of: [is.value.lit === true ? { ...is, value: { lit: false } } : { ...is, op: 'ne' }, mine] }] })}`
    return ''
  }
  leaks(): boolean { return this.all.some((r) => r.leaks.size > 0) }
  careful(partial: boolean): string[] {
    return this.all.flatMap((r) => [...r.leaks.values(), ...(r.had || partial ? [] : [`Nobody can ever say "${this.say(r.is)}", so statement ${r.n} never lets anyone through on that.`])])
  }
}

export type Case = { world: World; action: Action; result: World | null; link?: true; numbers: Record<string, number>; sets: Record<string, number[]> }

/** Every change the checker knows about, for holding generated code to the same behaviour. */
export function transitions(spec: Spec, scope: number, limit = 4000, one = false): { fields: Slice['fields']; cases: Case[] } {
  const slice = everything(spec, true)
  const m = machineFor(spec, slice, scope, { all: true, one })
  const cases: Case[] = []
  let last: Visit | undefined
  let nth = 0
  let tried = 0
  explore(m, () => {}, (v, a, o) => {
    if (v !== last) { last = v; nth++ }
    // The first half are the smallest situations, and the rest are spread over the larger ones after them.
    if (++tried > limit * 10) return true
    if (cases.length >= limit / 2 && nth % 8) return
    if (a.do !== 'restart' && a.do !== 'sign' && (o.end === 'ok' || o.end === 'refused')) {
      const after = o.end === 'ok' ? o.world : v.world
      cases.push({ world: clone(v.world), action: a, result: o.end === 'ok' ? o.world : null, ...(o.end === 'refused' && o.link ? { link: true } : {}), numbers: Object.fromEntries([...spec.numbers.keys()].map((n) => [n, m.number(after, n)])), sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, m.members(after, { from: s, where: [] }).map((r) => r.id)])) })
    }
    return cases.length >= limit
  })
  return { fields: slice.fields, cases }
}

/** Changes of one kind differ only in which row they are about, and what is put there. */
export const kindOfAction = (a: Action): string =>
  JSON.stringify([a.do, 'set' in a && a.set, a.do === 'change' && Object.keys(a.with).sort(), a.do === 'press' && a.button, a.do === 'tick' && a.every])

/**
 * Changes from situations further in than `transitions` gets to in a large program, where there are thousands of ways to
 * add the first of everything. This goes on from one change to the next at random, always the same way, and tries one of
 * every kind of change at each step.
 */
export function wander(spec: Spec, scope: number, walks = 40, steps = 12): Pick<Case, 'world' | 'action' | 'result'>[] {
  const m = machineFor(spec, everything(spec, true), scope)
  let seed = 1
  const any = <T>(xs: T[]): T => xs[(seed = (seed * 48271) % 2147483647) % xs.length]!
  const out: Pick<Case, 'world' | 'action' | 'result'>[] = []
  for (let walk = 0; walk < walks; walk++) {
    let world = m.empty()
    for (let step = 0; step < steps; step++) {
      const kinds = new Map<string, Action[]>()
      for (const a of actionsOf.get(m)!(world)) {
        const key = kindOfAction(a)
        kinds.set(key, [...(kinds.get(key) ?? []), a])
      }
      const next: World[] = []
      for (const all of kinds.values()) {
        const action = any(all)
        const o = m.step(world, action)
        if (o.end !== 'ok' && o.end !== 'refused') continue
        if (action.do !== 'restart' && action.do !== 'sign') out.push({ world, action, result: o.end === 'ok' ? o.world : null })
        if (o.end === 'ok' && action.do !== 'restart') next.push(o.world, ...(action.do === 'add' ? [o.world, o.world] : [])) // more often than not, there is more
      }
      if (!next.length) break
      world = any(next)
    }
  }
  return out
}

/** Follow a "For example" sentence and see whether it ends the way it says. */
export function checkExample(spec: Spec, x: Extract<Meaning, { kind: 'example' }>): Result {
  const all = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, new Set(t.fields.map((f) => f.name))]))
  const m = new Machine(spec, Object.fromEntries(Object.keys(all).map((k) => [k, Array.from({ length: 50 }, (_, i) => i + 1)])), all, { ...spec, refuses: [...spec.refuses, ...mustExist(spec)] }, Infinity, !!spec.me)
  const tell = new Teller(spec)
  const story: string[] = []
  const broken = (...lines: string[]): Result => ({ status: 'broken', why: 'example', story: [...story, ...lines], blame: [], suggest: [] })
  let w = m.empty()
  for (const [i, s] of x.do.entries()) {
    const last = i === x.do.length - 1
    let actions: Action[]
    if (s.do === 'press') {
      const button = spec.buttons.findIndex((b) => b.label === s.label && !b.set === (s.id === undefined) && (!b.set || m.members(w, { from: b.set, where: [] }).some((r) => r.id === s.id)))
      if (button < 0) return broken(`There is no "${s.label}" button to press for ${s.id} then.`)
      actions = [{ do: 'press', button, id: s.id }]
    } else if (s.do === 'pass') {
      const due = spec.everys.flatMap((e, every) => Array.from({ length: Math.floor(s.seconds / e.seconds) }, (_, k) => ({ at: (k + 1) * e.seconds, every })))
      if (due.length > 10_000) return broken('That is too long to follow.')
      actions = due.sort((a, b) => a.at - b.at || a.every - b.every).map(({ every }) => ({ do: 'tick', every }))
    } else if (s.do === 'sign') {
      if (s.id && !w[plural(spec.me!.thing)]!.some((r) => r.id === s.id)) return broken(`There is no ${spec.me!.thing} ${s.id} to sign in then.`)
      actions = [s]
    } else if (s.do === 'answer') {
      const set = plural(s.thing)
      if (!w[set]!.some((r) => r.id === s.id)) return broken(`There is no ${s.thing} ${s.id} to answer then.`)
      actions = [{ do: 'answer', set, id: s.id, with: s.with }]
    } else actions = [{ do: 'effect', effect: s }]
    for (const a of actions) {
      const o = m.step(w, a)
      if (a.do !== 'tick') story.push(tell.action(a))
      if (o.end === 'refused') return last && x.then === 'refused' ? { status: 'holds', situations: story.length, changes: story.length, needs: [o.by] } : broken(`Statement ${o.by} refuses that.`)
      if (o.end !== 'ok') return broken('That never finishes.')
      w = o.world
    }
  }
  if (x.then === 'refused') return broken('Nothing refuses that.')
  const got = m.members(w, x.then.of)
  if (got.length !== x.then.count) return broken(`Now there ${got.length === 1 ? 'is' : 'are'} ${got.length || 'no'} ${sayerOf(spec).some(x.then.of)}, not ${x.then.count}. In all: ${tell.world(w)}.`)
  return { status: 'holds', situations: story.length, changes: story.length, needs: [] }
}

export function describe(spec: Spec, p: Promise_): string {
  if (p.implied && p.kind === 'never') return lasting(thingOf(spec, p.which.from), { name: (p.which.where[0] as { field: string }).field }).replace(/\.$/, '')
  return sayerOf(spec).say({ ...p }).replace(/\.$/, '')
}

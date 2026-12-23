// Tries every situation the sentences allow, up to a small number of each thing, and says in English
// what goes wrong. A check looks only at the statements that can affect it, so it is smaller to
// explore and its result can be kept until one of those statements changes.

import { answerFields, byN, canonical, hash, kept, looks, plural, thingOf, type Effect, type Expr, type Limit, type Lit, type Meaning, type N, type Pred, type Some, type Spec, type Value } from './ir'
import { atMost, compared, lower } from './core'
import { an, sayTime, sayerOf } from './say'
import { Machine, clone, encode, type Action, type Outcome, type Row, type World } from './world'

export const CHECKER = 8 // raise when the checker's meaning changes, so old results are not reused
const MAX_SITUATIONS = 60_000

export type Promise_ = Limit & { n: N; implied?: boolean }

const PARTS = ['rules', 'guards', 'refuses', 'everys', 'buttons'] as const
type Part = (typeof PARTS)[number]
/** The part of a spec that one check depends on: some fields, and some statements by their place in the spec. */
export type Slice = { fields: Record<string, Set<string>>; me: boolean } & Record<Part, Set<number>>

export type Result =
  | { status: 'holds'; situations: number; changes: number; needs: N[]; partial: boolean; careful?: string[] }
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
      r.preds(plural(x.thing), x.when)
      if (x.act !== 'change') continue
      const t = spec.things.get(x.thing)!
      const changes = t.fields.filter((f) => f.type !== 'ref')
      if (x.field) r.field(t.plural, x.field)
      else if (changes[0] && !changes.some((f) => r.fields[t.plural]?.has(f.name))) r.field(t.plural, changes[0].name) // something to change
    }
    for (const x of spec.views.values()) r.some(x.of)
    for (const p of spec.promises) r.limit(p)
  })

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

export function machineFor(spec: Spec, s: Slice, scope: number): Machine {
  const core = lower(spec)
  const known = compared(core)
  const used = (field: string) => known.with.get(field) ?? new Set<Lit>()
  const ids: Record<string, number[]> = {}
  let far = 0
  for (const [set, fields] of Object.entries(s.fields)) {
    const t = thingOf(spec, set)
    const named = spec.ones.filter((o) => plural(o.thing) === set).map((o) => o.id)
    // Finding "more than 2" takes three of them.
    const over = [...core.refuses.filter((_, i) => s.refuses.has(i)), ...core.promises].map(({ wrong }) => (thingOf(spec, wrong.set) === t ? (atMost(wrong) ?? -1) + 1 : 0))
    for (let i = 1; named.length < (t.single ? 1 : Math.max(scope, ...over)); i++) if (!named.includes(i)) named.push(i)
    ids[set] = named.sort((a, b) => a - b)
    for (const f of t.fields) if (f.type === 'number' && fields.has(f.name)) for (const n of [...used(f.name), t.single?.[f.name] ?? 0]) far = Math.max(far, Math.abs(Number(n)))
  }
  const pick = <K extends 'rules' | 'guards' | 'refuses'>(p: K) => (spec[p] as Spec[K][number][]).filter((_, i) => s[p].has(i)) as Spec[K]
  const m = new Machine(spec, ids, s.fields, { rules: pick('rules'), guards: pick('guards'), refuses: pick('refuses') }, far + scope + 1, s.me)
  const values = new Map<string, Lit[]>()
  const domain = (set: string, field: string): Lit[] => {
    const key = `${set}.${field}`
    if (!values.has(key)) {
      const f = thingOf(spec, set).fields.find((x) => x.name === field)!
      const lits = [...used(field)].sort((a, b) => (a < b ? -1 : 1))
      values.set(key,
        f.type === 'flag' ? [false, true]
        : f.type === 'choice' ? f.options
        : f.type === 'number' ? [...new Set([0, 1, ...(known.worked.has(field) ? [2] : []), ...lits.flatMap((n) => [Number(n) - 1, Number(n), Number(n) + 1])])]
        : f.type === 'date' ? ['', ...(lits.some((x) => x !== '') ? new Set(lits.filter((x) => x !== '').flatMap((d) => [-1, 0, 1].map((k) => days(String(d), k)))) : ['2026-01-01', '2026-01-02', '2026-01-03'])]
        : ['', ...(lits.some((x) => x !== '') ? lits.filter((x) => x !== '') : ['x'])])
    }
    return values.get(key)!
  }
  const things = Object.keys(s.fields).map((set) => thingOf(spec, set))
  const forgets = things.some((t) => kept(spec, t.name)) && things.some((t) => !kept(spec, t.name))
  actionsOf.set(m, (w) => {
    const out: Action[] = []
    for (const [set, fields] of Object.entries(s.fields)) {
      let rows: Record<string, Lit>[] = [{}]
      const t = thingOf(spec, set)
      const outside = spec.outsides.find((o) => o.thing === t.name)
      const fromOutside = outside ? answerFields(outside).map((f) => f.name) : []
      const types = t.fields.filter((f) => fields.has(f.name) && !fromOutside.includes(f.name))
      const answers = outside ? answersTo(outside, fields, (f) => domain(set, f)) : []
      for (const f of types) {
        const vs = f.type === 'ref' ? w[plural(f.to)]!.map((r) => r.id) : domain(set, f.name)
        rows = rows.flatMap((r) => vs.map((v) => ({ ...r, [f.name]: v })))
      }
      for (const id of ids[set]!) {
        const row = w[set]!.find((r) => r.id === id)
        if (!row) { if (!t.single) for (const r of rows) out.push({ do: 'add', set, row: { id, ...r, ...Object.fromEntries(fromOutside.filter((f) => fields.has(f)).map((f) => [f, m.blank(set, f)])) } }) }
        else {
          if (!t.single) out.push({ do: 'remove', set, id })
          for (const w of answers) out.push({ do: 'answer', set, id, with: w })
          // Who something belongs to is fixed when it is made; everything else can change.
          for (const f of types)
            if (f.type !== 'ref' && !outside) for (const v of domain(set, f.name)) if (v !== row[f.name]) out.push({ do: 'change', set, id, field: f.name, value: v })
        }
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
const actionsOf = new WeakMap<Machine, (w: World) => Action[]>()

export type Visit = { world: World; from?: Visit; by?: Action }

/** Breadth first, so the first failure found is also the shortest one. */
export function explore(
  m: Machine,
  see: (v: Visit) => boolean | void,
  change: (v: Visit, a: Action, o: Outcome) => boolean | void = () => {},
): { situations: number; changes: number; partial: boolean } {
  const start: Visit = { world: m.empty() }
  const seen = new Set([encode(start.world)])
  const queue = [start]
  let changes = 0
  let full = false
  const stats = () => ({ situations: seen.size, changes, partial: seen.size > MAX_SITUATIONS || full })
  if (see(start)) return stats()
  for (let i = 0; i < queue.length && seen.size <= MAX_SITUATIONS; i++) {
    const v = queue[i]!
    for (const a of actionsOf.get(m)!(v.world)) {
      const o = m.step(v.world, a)
      changes++
      if (o.end === 'full') full = true
      if (change(v, a, o)) return stats()
      if (o.end !== 'ok') continue
      const key = encode(o.world)
      if (seen.has(key)) continue
      seen.add(key)
      const next = { world: o.world, from: v, by: a }
      if (see(next)) return stats()
      queue.push(next)
    }
  }
  return stats()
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
    if (typeof a.value === 'boolean') return `${this.one(a.set, a.id)} becomes ${a.value ? '' : 'not '}${a.field}`
    return `${this.one(a.set, a.id)}'s ${a.field} becomes ${JSON.stringify(a.value)}`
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

export const promiseSlice = (spec: Spec, p: Promise_) => sliceFrom(spec, (r) => r.limit(p))

function firstBreak(spec: Spec, p: Promise_, scope: number) {
  const m = machineFor(spec, promiseSlice(spec, p), scope)
  let bad: Visit | undefined
  const stats = explore(m, (v) => (m.offenders(v.world, p).length ? ((bad = v), true) : false))
  return { m, bad, stats }
}

const without = (spec: Spec, n: N): Spec => ({ ...spec, rules: spec.rules.filter((r) => r.n !== n), guards: spec.guards.filter((g) => g.n !== n), refuses: spec.refuses.filter((r) => r.n !== n) })

export function checkPromise(spec: Spec, p: Promise_, scope: number): Result {
  // Saying no only ever rules situations out. So if this holds with every change allowed, it holds, and
  // whatever those sentences look at need not be tried out.
  if (spec.guards.length || spec.refuses.length) {
    const loose = { ...spec, guards: [], refuses: [] }
    const { bad, stats } = firstBreak(loose, p, scope)
    if (!bad && !stats.partial) return checkPromise(loose, p, scope)
  }
  const { m, bad, stats } = firstBreak(spec, p, scope)
  if (!bad) {
    const used = [...new Set([...m.parts.rules, ...m.parts.guards, ...m.parts.refuses].map((x) => x.n))]
    return { status: 'holds', ...stats, needs: used.filter((n) => firstBreak(without(spec, n), p, scope).bad) }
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
    return firstBreak(fixed, p, scope).bad ? [] : [sayerOf(spec).say({ kind: 'refuse', what })]
  }
  if (p.kind !== 'never' || p.which.where.length !== 1) return refuse()
  const [q] = p.which.where
  if (q!.op !== 'notin' || q!.by) return refuse()
  const t = thingOf(spec, p.which.from)
  const react = { kind: 'rule', on: 'removed', set: { from: q!.set, where: [] }, if: [], do: [{ do: 'remove', which: { from: p.which.from, where: [{ field: q!.field, op: 'eq', value: { its: 'id' } }] } }], n: -1 } as Spec['rules'][number]
  const only = { kind: 'guard', act: 'add', thing: t.name, when: [{ field: q!.field, op: 'in', set: q!.set }], n: -2 } as Spec['guards'][number]
  for (const [rules, guards] of [[[react], []], [[], [only]], [[react], [only]]] as const) {
    const fixed = { ...spec, rules: [...spec.rules, ...rules], guards: [...spec.guards, ...guards] }
    if (!firstBreak(fixed, p, scope).bad && checkSettles(fixed, scope).status === 'holds')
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
  const slice = everything(spec)
  const m = machineFor(spec, slice, scope)
  const tell = new Teller(spec)
  const used = new Set<N>()
  let bad: Result | undefined
  const rights = new Rights(spec, m, tell)
  const stats = explore(m, () => {}, (v, a, o) => {
    rights.watch(v, a, o)
    if (o.end === 'ok') o.fired.forEach((n) => used.add(n))
    if (o.end === 'refused') used.add(o.by)
    if (o.end === 'loop') {
      const who = [...new Set(o.rules)]
      const each = who.length > 1 ? `Statements ${who.join(' and ')} set each other off` : `Statement ${who[0]} sets itself off`
      bad = { status: 'broken', why: 'loop', story: [...tell.path(v), tell.action(a), `${each} again and again, and never finish.`], blame: who, suggest: [] }
      return true
    }
    const fired = o.end === 'ok' ? m.parts.rules.map((r, i) => (o.fired.has(r.n) ? i : -1)).filter((i) => i >= 0) : []
    if (o.end !== 'ok' || !fired.length) return
    const rest = m.parts.rules.map((_, i) => i).filter((i) => !fired.includes(i))
    for (const order of orders(fired))
      for (const backwards of [false, true]) {
        const other = m.step(v.world, a, [...order, ...rest], backwards)
        const same = other.end === 'ok' && encode(other.world) === encode(o.world)
        if (same || other.end === 'full') continue
        const ns = order.map((i) => m.parts.rules[i]!.n)
        bad = {
          status: 'broken', why: 'order', blame: ns, suggest: [],
          story: [
            ...tell.path(v), tell.action(a),
            `Statements ${[...ns].sort(byN).join(' and ')} disagree about what happens next.`,
            `In the order written: ${tell.world(o.world)}.`,
            `The other way round: ${other.end === 'ok' ? tell.world(other.world) : 'the change is refused'}.`,
          ],
        }
        return true
      }
  })
  if (bad) return bad
  const idle = stats.partial ? [] : [...spec.rules, ...spec.guards, ...spec.refuses].map((x) => x.n).filter((n) => !used.has(n))
  const careful = rights.careful(stats.partial)
  return { status: 'holds', ...stats, needs: [], idle, ...(careful.length ? { careful } : {}) }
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
  careful(partial: boolean): string[] {
    return this.all.flatMap((r) => [...r.leaks.values(), ...(r.had || partial ? [] : [`Nobody can ever say "${this.say(r.is)}", so statement ${r.n} never lets anyone through on that.`])])
  }
}

export type Case = { world: World; action: Action; result: World | null; numbers: Record<string, number>; sets: Record<string, number[]> }

/** Every change the checker knows about, for holding generated code to the same behaviour. */
export function transitions(spec: Spec, scope: number, limit = 4000): { fields: Slice['fields']; cases: Case[] } {
  const slice = everything(spec, true)
  const m = machineFor(spec, slice, scope)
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
      cases.push({ world: clone(v.world), action: a, result: o.end === 'ok' ? o.world : null, numbers: Object.fromEntries([...spec.numbers.keys()].map((n) => [n, m.number(after, n)])), sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, m.members(after, { from: s, where: [] }).map((r) => r.id)])) })
    }
    return cases.length >= limit
  })
  return { fields: slice.fields, cases }
}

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
        const { do: what, set, field, button, every } = a as Record<string, unknown>
        const key = JSON.stringify([what, set, field, button, every])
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
  const m = new Machine(spec, Object.fromEntries(Object.keys(all).map((k) => [k, Array.from({ length: 50 }, (_, i) => i + 1)])), all, spec, Infinity, !!spec.me)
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
      if (o.end === 'refused') return last && x.then === 'refused' ? { status: 'holds', situations: story.length, changes: story.length, needs: [o.by], partial: false } : broken(`Statement ${o.by} refuses that.`)
      if (o.end !== 'ok') return broken('That never finishes.')
      w = o.world
    }
  }
  if (x.then === 'refused') return broken('Nothing refuses that.')
  const got = m.members(w, x.then.of)
  if (got.length !== x.then.count) return broken(`Now there ${got.length === 1 ? 'is' : 'are'} ${got.length || 'no'} ${sayerOf(spec).some(x.then.of)}, not ${x.then.count}. In all: ${tell.world(w)}.`)
  return { status: 'holds', situations: story.length, changes: story.length, needs: [], partial: false }
}

export function describe(spec: Spec, p: Promise_): string {
  if (p.implied && p.kind === 'never') return `Every ${thingOf(spec, p.which.from).name} belongs to ${an((p.which.where[0] as { field: string }).field)} that still exists`
  return sayerOf(spec).say({ ...p }).replace(/\.$/, '')
}

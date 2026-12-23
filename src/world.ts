// What the sentences mean, as a plain interpreter. This is the reference: the checker explores it,
// and every generated target has to agree with it on every change.

import { blankOf, isMe, kept, plural, thingOf, type Compare, type Effect, type Expr, type Limit, type Lit, type N, type Pred, type Some, type Spec, type Value } from './ir'

export type Row = { id: number; [field: string]: Lit }
/** By plural name, rows sorted by id. "me" holds the id of whoever is signed in, when a check looks at that. */
export type World = Record<string, Row[]>

export type Action =
  | { do: 'add'; set: string; row: Row }
  | { do: 'remove'; set: string; id: number }
  | { do: 'change'; set: string; id: number; field: string; value: Lit }
  | { do: 'answer'; set: string; id: number; with: Record<string, Lit> } // from outside; the answer itself is put in last
  | { do: 'press'; button: number; id?: number } // index into spec.buttons
  | { do: 'tick'; every: number } // index into spec.everys
  | { do: 'effect'; effect: Effect } // only in examples
  | { do: 'restart' }
  | { do: 'sign'; id: number } // from now on, this one is asking; 0 is nobody

export type Outcome =
  | { end: 'ok'; world: World; fired: Set<N> }
  | { end: 'refused'; by: N }
  | { end: 'loop'; rules: N[] }
  | { end: 'full' } // needed more things, or bigger numbers, than this check allows for

export const clone = (w: World): World => Object.fromEntries(Object.entries(w).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]))
export const encode = (w: World): string => JSON.stringify(w)

export function compare(op: Compare, a: Lit, b: Lit): boolean {
  switch (op) {
    case 'eq': return a === b
    case 'ne': return a !== b
    case 'gt': return a > b
    case 'lt': return a < b
    case 'ge': return a >= b
    case 'le': return a <= b
  }
}

class Refused { constructor(public by: N) {} }
class Full {}

/** What a machine takes into account. A check looks only at what can affect it. */
export type Parts = Pick<Spec, 'rules' | 'guards' | 'refuses'>

export class Machine {
  constructor(
    public spec: Spec,
    public ids: Record<string, number[]>,
    public fields: Record<string, Set<string>>, // by plural name
    public parts: Parts = spec,
    public most = Infinity, // the furthest a number may go from zero by counting
    public asks = false, // whether who is signed in matters
  ) {}

  empty(): World {
    return { ...Object.fromEntries(Object.keys(this.fields).sort().map((k) => [k, this.initial(k)])), ...(this.asks ? { me: [] } : {}) }
  }

  /** Whoever is asking. Someone who no longer exists is nobody. */
  me(w: World): Row | undefined {
    const id = w.me?.[0]?.id
    return id && this.spec.me ? w[plural(this.spec.me.thing)]?.find((r) => r.id === id) : undefined
  }
  private initial(set: string): Row[] {
    const t = thingOf(this.spec, set)
    if (!t.single) return []
    const row: Row = { id: 1 }
    for (const f of this.fields[set]!) row[f] = t.single[f] ?? this.blank(set, f)
    return [row]
  }

  /** Works out an expression. Nothing at all is undefined, and spreads through whatever is made from it. */
  work(w: World, e: Expr, env: Record<string, Row | undefined>): Lit | Row | undefined {
    if ('lit' in e) return e.lit
    if ('var' in e) return e.var === 'me' ? this.me(w) : env[e.var]
    if ('get' in e) return (this.work(w, e.of, env) as Row | undefined)?.[e.get]
    if ('find' in e) { const id = this.work(w, e.id, env); return w[e.find]?.find((r) => r.id === id) }
    if ('some' in e || 'count' in e) {
      const rows = this.members(w, { from: 'some' in e ? e.some : e.count, where: [] }).filter((r) => this.work(w, e.where, { ...env, [e.as]: r }) === true)
      return 'some' in e ? rows.length > 0 : rows.length
    }
    if (e.op === 'and') return e.of.every((x) => this.work(w, x, env) === true)
    if (e.op === 'not') return this.work(w, e.of[0], env) !== true
    const [a, b] = e.of.map((x) => this.work(w, x, env)) as [Lit | undefined, Lit | undefined]
    if (e.op === 'divides') return a !== undefined && Number(a) % e.by === 0
    if (a === undefined || b === undefined) return ['plus', 'minus', 'times'].includes(e.op) ? undefined : false
    switch (e.op) {
      case 'plus': return Number(a) + Number(b)
      case 'minus': return Number(a) - Number(b)
      case 'times': return Number(a) * Number(b)
      default: return compare(e.op, a, b)
    }
  }

  private value(w: World, v: Value, it?: Row, row = it): Lit | undefined {
    if ('calc' in v) return this.work(w, v.calc, { it, row }) as Lit | undefined
    if ('lit' in v) return v.lit
    if ('its' in v) return it![v.its]!
    if (v.named === 'me') return this.me(w)?.id ?? 0
    return this.spec.ones.find((o) => o.name === v.named)!.id
  }

  /** With nothing else for the sentence to be about, "its" is the row itself. */
  test(w: World, p: Pred, row: Row, it: Row = row): boolean {
    if (p.op === 'is') return this.work(w, p.test, { row, it }) === true
    if (p.op === 'me') { const me = this.me(w); return !!me && (!p.is || this.test(w, p.is, me)) }
    if (p.op === 'any') return p.of.some((x) => this.test(w, x, row, it))
    if (p.op === 'none') return !this.members(w, { from: p.set, where: [] }).length
    if (p.op === 'in' || p.op === 'notin') return this.members(w, { from: p.set, where: [] }).some((r) => r[p.by ?? 'id'] === row[p.field]) === (p.op === 'in')
    if (isMe(p.value) && !this.me(w)) return false // nobody is not anyone, and not someone else either
    const a = row[p.field]!
    const b = this.value(w, p.value, it, row)
    return b !== undefined && compare(p.op, a, b)
  }

  members(w: World, s: Some, it?: Row): Row[] {
    const view = this.spec.views.get(s.from)
    const base = view ? this.members(w, view.of) : (w[s.from] ?? [])
    return base.filter((r) => s.where.every((p) => this.test(w, p, r, it)))
  }

  /** What a named number comes to. */
  number(w: World, name: string): number {
    const n = this.spec.numbers.get(name)!
    const rows = this.members(w, n.of)
    return n.sum ? rows.reduce((sum, r) => sum + n.sum!.reduce((x, f) => x * Number(r[f]), 1), 0) : rows.length
  }

  /** The things that break a promise. */
  offenders(w: World, p: Limit): Row[] {
    if (p.kind === 'never') return this.members(w, p.which)
    const rows = this.members(w, p.of)
    const { per, max } = p
    return per ? rows.filter((r) => rows.filter((x) => x[per] === r[per]).length > max) : rows.length > max ? rows : []
  }

  /** A change is judged by how things are just before it. */
  private guard(w: World, act: 'add' | 'remove' | 'change', set: string, row: Row, field?: string) {
    for (const g of this.parts.guards)
      if (g.act === act && plural(g.thing) === set && (!g.field || g.field === field) && !g.when.every((p) => this.test(w, p, row))) throw new Refused(g.n)
  }

  private add(w: World, set: string, row: Row) {
    // The fields always in the same order, so that the same situation is never taken for two.
    const like: Row = { id: row.id }
    for (const f of this.fields[set]!) if (f in row) like[f] = row[f]!
    this.guard(w, 'add', set, like)
    w[set]!.push(like)
    w[set]!.sort((a, b) => a.id - b.id)
  }

  private change(w: World, set: string, row: Row, field: string, value: Lit) {
    if (row[field] === value) return // setting something to what it is already changes nothing
    this.guard(w, 'change', set, row, field)
    row[field] = value
  }

  private remove(w: World, set: string, id: number) {
    const row = w[set]!.find((r) => r.id === id)
    if (!row) return
    this.guard(w, 'remove', set, row)
    w[set] = w[set]!.filter((r) => r.id !== id)
  }

  private effect(w: World, e: Effect, it?: Row) {
    const set = e.do === 'add' ? plural(e.thing) : thingOf(this.spec, e.which.from).plural
    if (!this.fields[set]) return // outside what this check looks at
    if (e.do === 'remove') for (const r of this.members(w, e.which, it)) this.remove(w, set, r.id)
    else if (e.do === 'set') {
      if (!this.fields[set]!.has(e.field)) return
      // Every amount is worked out before anything changes, so the order they are changed in makes no difference.
      const next = this.members(w, e.which, it).map((r) => [r.id, this.value(w, e.value, it, r)] as const)
      for (const [id, v] of next) {
        const row = w[set]!.find((x) => x.id === id)!
        if (v === undefined) continue // it could not be worked out, so there is nothing to change it to
        const to = e.how ? Number(row[e.field]) + (e.how === 'up' ? Number(v) : -Number(v)) : v
        if (Math.abs(Number(to)) > this.most) throw new Full()
        this.change(w, set, row, e.field, to)
      }
    } else {
      const all = (e.each ? this.members(w, { from: e.each, where: [] }) : [undefined]).map((x) =>
        Object.fromEntries([...this.fields[set]!].map((f) => [f, (e.with[f] && this.value(w, e.with[f]!, it, x)) ?? this.blank(set, f)])))
      for (const row of all) {
        const id = this.ids[set]!.find((i) => !w[set]!.some((r) => r.id === i))
        if (id === undefined || Object.values(row).some((v) => Math.abs(Number(v)) > this.most)) throw new Full()
        this.add(w, set, { id, ...row })
      }
    }
  }

  blank(set: string, field: string): Lit { return blankOf(thingOf(this.spec, set).fields.find((x) => x.name === field)!) }

  /** One change from outside, then every "whenever" it sets off, until nothing more happens. */
  step(before: World, a: Action, order = this.parts.rules.map((_, i) => i), backwards = false): Outcome {
    if (a.do === 'sign') return { end: 'ok', fired: new Set(), world: { ...before, me: a.id ? [{ id: a.id }] : [] } }
    // Nobody removed what a restart forgets, so nothing reacts to it.
    if (a.do === 'restart') return { end: 'ok', fired: new Set(), world: Object.fromEntries(Object.entries(clone(before)).map(([set, rows]) => [set, set === 'me' ? [] : kept(this.spec, thingOf(this.spec, set).name) ? rows : this.initial(set)])) }
    let now = clone(before)
    let prev = before
    const fired = new Set<N>()
    try {
      if (a.do === 'add') this.add(now, a.set, { ...a.row })
      else if (a.do === 'remove') this.remove(now, a.set, a.id)
      else if (a.do === 'answer') for (const [f, v] of Object.entries(a.with)) this.change(now, a.set, now[a.set]!.find((r) => r.id === a.id)!, f, v)
      else if (a.do === 'change') this.change(now, a.set, now[a.set]!.find((r) => r.id === a.id)!, a.field, a.value)
      else if (a.do === 'effect') this.effect(now, a.effect)
      else if (a.do === 'tick') for (const e of this.spec.everys[a.every]!.do) this.effect(now, e)
      else {
        const b = this.spec.buttons[a.button]!
        const it = b.set ? this.members(before, { from: b.set, where: [] }).find((r) => r.id === a.id) : undefined
        if (it || !b.set) for (const e of b.do) this.effect(now, e, it)
      }
      const seen = new Set<string>()
      for (;;) {
        const key = encode(prev) + encode(now)
        if (seen.has(key)) return { end: 'loop', rules: [...fired] }
        seen.add(key)
        const base = now
        const due: { rule: Spec['rules'][number]; it: Row }[] = []
        for (const i of order) {
          const rule = this.parts.rules[i]!
          const was = this.members(prev, rule.set)
          const is = this.members(base, rule.set)
          const [from, to] = rule.on === 'added' ? [is, was] : [was, is]
          const rows = from.filter((r) => !to.some((x) => x.id === r.id))
          for (const it of backwards ? rows.reverse() : rows) due.push({ rule, it })
        }
        if (!due.length) break
        now = clone(base)
        for (const { rule, it } of due)
          if (rule.if.every((p) => this.test(now, p, it, it))) {
            fired.add(rule.n)
            for (const e of rule.do) this.effect(now, e, it)
          }
        prev = base
      }
      // Something already wrong does not block a change that leaves it no worse, or it could never be put right.
      for (const r of this.parts.refuses) {
        const old = this.offenders(before, r.what)
        if (this.offenders(now, r.what).some((x) => !old.some((y) => y.id === x.id))) throw new Refused(r.n)
      }
      if (now.me && !this.me(now)) now.me = [] // whoever it was is gone
      return { end: 'ok', world: now, fired }
    } catch (e) {
      if (e instanceof Refused) return { end: 'refused', by: e.by }
      if (e instanceof Full) return { end: 'full' }
      throw e
    }
  }
}

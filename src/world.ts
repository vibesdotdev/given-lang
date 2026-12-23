// What the sentences mean, as a plain interpreter. This is the reference: the checker explores it,
// and every generated target has to agree with it on every change.

import { blankOf, kept, plural, thingOf, type Effect, type Limit, type Lit, type N, type Pred, type Some, type Spec, type Value } from './ir'

export type Row = { id: number; [field: string]: Lit }
export type World = Record<string, Row[]> // by plural name, rows sorted by id

export type Action =
  | { do: 'add'; set: string; row: Row }
  | { do: 'remove'; set: string; id: number }
  | { do: 'change'; set: string; id: number; field: string; value: Lit }
  | { do: 'press'; button: number; id?: number } // index into spec.buttons
  | { do: 'tick'; every: number } // index into spec.everys
  | { do: 'effect'; effect: Effect } // only in examples
  | { do: 'restart' }

export type Outcome =
  | { end: 'ok'; world: World; fired: Set<N> }
  | { end: 'refused'; by: N }
  | { end: 'loop'; rules: N[] }
  | { end: 'full' } // needed more things, or bigger numbers, than this check allows for

export const clone = (w: World): World => Object.fromEntries(Object.entries(w).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]))
export const encode = (w: World): string => JSON.stringify(w)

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
  ) {}

  empty(): World {
    return Object.fromEntries(Object.keys(this.fields).sort().map((k) => [k, this.initial(k)]))
  }
  private initial(set: string): Row[] {
    const t = thingOf(this.spec, set)
    if (!t.single) return []
    const row: Row = { id: 1 }
    for (const f of this.fields[set]!) row[f] = t.single[f] ?? this.blank(set, f)
    return [row]
  }

  private value(v: Value, it?: Row): Lit {
    if ('lit' in v) return v.lit
    if ('its' in v) return it![v.its]!
    return this.spec.ones.find((o) => o.name === v.named)!.id
  }

  test(w: World, p: Pred, row: Row, it?: Row): boolean {
    if (p.op === 'in' || p.op === 'notin') return this.members(w, { from: p.set, where: [] }).some((r) => r[p.by ?? 'id'] === row[p.field]) === (p.op === 'in')
    const a = row[p.field]!
    const b = this.value(p.value, it)
    switch (p.op) {
      case 'eq': return a === b
      case 'ne': return a !== b
      case 'gt': return a > b
      case 'lt': return a < b
      case 'ge': return a >= b
      case 'le': return a <= b
    }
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

  private guard(w: World, act: 'add' | 'remove', set: string, row: Row) {
    for (const g of this.parts.guards)
      if (g.act === act && plural(g.thing) === set && !g.when.every((p) => this.test(w, p, row))) throw new Refused(g.n)
  }

  private add(w: World, set: string, row: Row) {
    this.guard(w, 'add', set, row)
    w[set]!.push(row)
    w[set]!.sort((a, b) => a.id - b.id)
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
      for (const r of this.members(w, e.which, it)) {
        const row = w[set]!.find((x) => x.id === r.id)!
        const v = this.value(e.value, it)
        if (!e.how) { row[e.field] = v; continue }
        const sum = Number(row[e.field]) + (e.how === 'up' ? Number(v) : -Number(v))
        if (Math.abs(sum) > this.most) throw new Full()
        row[e.field] = sum
      }
    } else {
      const id = this.ids[set]!.find((i) => !w[set]!.some((r) => r.id === i))
      if (id === undefined) throw new Full()
      const row: Row = { id }
      for (const f of this.fields[set]!) row[f] = e.with[f] ? this.value(e.with[f]!, it) : this.blank(set, f)
      this.add(w, set, row)
    }
  }

  blank(set: string, field: string): Lit { return blankOf(thingOf(this.spec, set).fields.find((x) => x.name === field)!) }

  /** One change from outside, then every "whenever" it sets off, until nothing more happens. */
  step(before: World, a: Action, order = this.parts.rules.map((_, i) => i), backwards = false): Outcome {
    // Nobody removed what a restart forgets, so nothing reacts to it.
    if (a.do === 'restart') return { end: 'ok', fired: new Set(), world: Object.fromEntries(Object.entries(clone(before)).map(([set, rows]) => [set, kept(this.spec, thingOf(this.spec, set).name) ? rows : this.initial(set)])) }
    let now = clone(before)
    let prev = before
    const fired = new Set<N>()
    try {
      if (a.do === 'add') this.add(now, a.set, { ...a.row })
      else if (a.do === 'remove') this.remove(now, a.set, a.id)
      else if (a.do === 'change') now[a.set]!.find((r) => r.id === a.id)![a.field] = a.value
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
      return { end: 'ok', world: now, fired }
    } catch (e) {
      if (e instanceof Refused) return { end: 'refused', by: e.by }
      if (e instanceof Full) return { end: 'full' }
      throw e
    }
  }
}

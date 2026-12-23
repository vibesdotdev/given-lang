// The published form of a program: what anything outside this repository is given, whatever language it is
// written in. The middle form in ir.ts has a short way to say each common thing, so that sentences and code
// stay readable. This has one way to say everything, so that little has to be understood to use all of it.
//
// It is plain JSON. DESIGN.md says what it means under "The published form". Change CORE when something in
// it changes meaning or goes away; adding a key that can be ignored is not a change.

import { blankOf, kept, plural, type Compare, type Effect, type Expr, type Field, type Limit, type Lit, type Meaning, type N, type Pred, type Some, type Spec, type Value } from './ir'
import { an, sayerOf } from './say'

export const CORE = 1

/** Anything that is worked out. "Nothing" is what a link to something gone gives, and it spreads. */
export type CoreExpr =
  | { op: 'flag'; value: boolean } | { op: 'number'; value: number } | { op: 'text'; value: string }
  | { op: 'var'; name: string } // it, row, me, or a name given by some and count
  | { op: 'get'; field: string; of: CoreExpr } // "id" is a field of everything
  | { op: 'find'; set: string; id: CoreExpr }
  | { op: Compare | 'plus' | 'minus' | 'times'; a: CoreExpr; b: CoreExpr }
  | { op: 'divides'; by: number; of: CoreExpr }
  | { op: 'and' | 'or'; of: CoreExpr[] }
  | { op: 'not'; of: CoreExpr }
  | { op: 'some' | 'count'; set: string; as: string; where: CoreExpr }
  | { op: 'else'; a: CoreExpr; b: CoreExpr } // a, or b when a is nothing

export type CoreSome = { set: string; where: CoreExpr } // where is about "row"
export type CoreEffect =
  | { do: 'add'; set: string; each?: string; with: { field: string; value: CoreExpr }[] }
  | { do: 'remove'; which: CoreSome }
  | { do: 'set'; which: CoreSome; field: string; value: CoreExpr }

export type CoreField = { name: string; type: Field['type']; blank: Lit; options?: string[]; to?: string } // to: a set
export type Core = {
  given: number
  things: { name: string; set: string; fields: CoreField[]; kept: boolean; from?: string; start?: Record<string, Lit> }[] // start: there is exactly one
  me?: string // whoever is asking is in this set
  ones: { name: string; set: string; id: number }[] // the ones that have a name of their own
  sets: { name: string; of: string; where: CoreExpr }[] // each after the ones it is made from
  numbers: { name: string; set: string; where: CoreExpr; sum?: CoreExpr }[] // how many, or the total of this for each
  guards: { n: string; says: string; act: 'add' | 'remove' | 'change'; set: string; field?: string; when: CoreExpr }[]
  refuses: { n: string; says: string; wrong: CoreSome }[]
  rules: { n: string; says: string; on: 'added' | 'removed'; which: CoreSome; if: CoreExpr; do: CoreEffect[] }[]
  everys: { n: string; says: string; seconds: number; do: CoreEffect[] }[]
  buttons: { n: string; label: string; set?: string; do: CoreEffect[] }[]
  outsides: { n: string; says: string; set: string; by: string; answers: string[]; gives: string[]; after?: number }[]
  promises: { n: string; says: string; wrong: CoreSome; implied?: true }[] // implied: nobody said it, but a link to nothing is always wrong
  page: Record<string, unknown>[]
}

/** One change, as a target is asked to try it. Rows have every field. */
export type CoreChange =
  | { do: 'add'; set: string; row: Record<string, Lit> }
  | { do: 'remove'; set: string; id: number }
  | { do: 'set'; set: string; id: number; field: string; value: Lit }
  | { do: 'answer'; set: string; id: number; with: Record<string, Lit> }
  | { do: 'press'; button: number; id?: number } // which of the program's buttons
  | { do: 'tick'; every: number }

const lit = (v: Lit): CoreExpr => (typeof v === 'boolean' ? { op: 'flag', value: v } : typeof v === 'number' ? { op: 'number', value: v } : { op: 'text', value: v })
const v = (name: string): CoreExpr => ({ op: 'var', name })
const get = (field: string, of: CoreExpr): CoreExpr => ({ op: 'get', field, of })
/** All of these: with none of them, always. */
const all = (each: CoreExpr[]): CoreExpr => {
  const of = each.flatMap((x) => (x.op === 'and' ? x.of : [x]))
  return of.length === 1 ? of[0]! : { op: 'and', of }
}
const [ROW, IT, ME] = [v('row'), v('it'), v('me')]

class Lowering {
  private names = 0
  constructor(private spec: Spec) {}
  private fresh() { return `x${this.names++}` }

  expr(e: Expr, env: Record<string, CoreExpr>): CoreExpr {
    if ('lit' in e) return lit(e.lit)
    if ('var' in e) return env[e.var] ?? v(e.var)
    if ('get' in e) return get(e.get, this.expr(e.of, env))
    if ('find' in e) return { op: 'find', set: e.find, id: this.expr(e.id, env) }
    if ('some' in e || 'count' in e) { // renamed, so that no name ever hides another
      const as = this.fresh()
      return { op: 'some' in e ? 'some' : 'count', set: 'some' in e ? e.some : e.count, as, where: this.expr(e.where, { ...env, [e.as]: v(as) }) }
    }
    if (e.op === 'and') return { op: 'and', of: e.of.map((x) => this.expr(x, env)) }
    if (e.op === 'not') return { op: 'not', of: this.expr(e.of[0], env) }
    if (e.op === 'divides') return { op: 'divides', by: e.by, of: this.expr(e.of[0], env) }
    return { op: e.op, a: this.expr(e.of[0], env), b: this.expr(e.of[1], env) }
  }
  value(x: Value, it: CoreExpr, row: CoreExpr): CoreExpr {
    if ('calc' in x) return this.expr(x.calc, { it, row })
    if ('lit' in x) return lit(x.lit)
    if ('its' in x) return get(x.its, it)
    return x.named === 'me' ? get('id', ME) : lit(this.spec.ones.find((o) => o.name === x.named)!.id)
  }
  pred(p: Pred, row: CoreExpr, it: CoreExpr): CoreExpr {
    if (p.op === 'is') return this.expr(p.test, { row, it })
    if (p.op === 'me') {
      const someone: CoreExpr = { op: 'eq', a: get('id', ME), b: get('id', ME) } // nothing is not even itself
      const is = p.is && this.pred(p.is, ME, ME)
      return !is ? someone : p.is!.op === 'notin' ? all([someone, is]) : is // nobody has nothing, which must not let them in
    }
    if (p.op === 'any') return { op: 'or', of: p.of.map((x) => this.pred(x, row, it)) }
    if (p.op === 'none') return { op: 'not', of: { op: 'some', set: p.set, as: this.fresh(), where: all([]) } }
    if (p.op === 'in' || p.op === 'notin') {
      const as = this.fresh()
      const some: CoreExpr = { op: 'some', set: p.set, as, where: { op: 'eq', a: get(p.by ?? 'id', v(as)), b: get(p.field, row) } }
      return p.op === 'in' ? some : { op: 'not', of: some }
    }
    return { op: p.op, a: get(p.field, row), b: this.value(p.value, it, row) }
  }
  all(ps: Pred[], row: CoreExpr, it = row): CoreExpr { return all(ps.map((p) => this.pred(p, row, it))) }
  some(s: Some, it?: CoreExpr): CoreSome { return { set: s.from, where: this.all(s.where, ROW, it) } }

  /** The ones that break a limit. */
  wrong(l: Limit): CoreSome {
    if (l.kind === 'never') return this.some(l.which)
    const as = this.fresh()
    const like = [this.all(l.of.where, v(as)), ...(l.per ? [{ op: 'eq', a: get(l.per, v(as)), b: get(l.per, ROW) } as CoreExpr] : [])]
    return { set: l.of.from, where: all([this.all(l.of.where, ROW), { op: 'gt', a: { op: 'count', set: l.of.from, as, where: all(like) }, b: lit(l.max) }]) }
  }
  effect(e: Effect, it?: CoreExpr): CoreEffect {
    if (e.do === 'remove') return { do: 'remove', which: this.some(e.which, it) }
    // Nobody being signed in is written down as nobody, and is not a reason to leave something as it was.
    const put = (x: Value) => { const e = this.value(x, it ?? IT, ROW); return 'named' in x && x.named === 'me' ? { op: 'else', a: e, b: lit(0) } as CoreExpr : e }
    if (e.do === 'add') return { do: 'add', set: plural(e.thing), ...(e.each ? { each: e.each } : {}), with: Object.entries(e.with).map(([field, x]) => ({ field, value: put(x) })) }
    const value = put(e.value)
    return { do: 'set', which: this.some(e.which, it), field: e.field, value: e.how ? { op: e.how === 'up' ? 'plus' : 'minus', a: get(e.field, ROW), b: value } : value }
  }
}

export function lower(spec: Spec): Core {
  const l = new Lowering(spec)
  const sayer = sayerOf(spec)
  const at = <T extends Meaning & { n: N }>({ n, ...m }: T) => ({ n: String(n), says: sayer.say(m as unknown as Meaning) })
  const sets: Core['sets'] = []
  const put = (name: string) => {
    const view = spec.views.get(name)
    if (!view || sets.some((s) => s.name === name)) return
    put(view.of.from)
    sets.push({ name, of: view.of.from, where: l.all(view.of.where, ROW) })
  }
  for (const name of spec.views.keys()) put(name)
  return {
    given: CORE,
    things: [...spec.things.values()].map((t) => ({
      name: t.name, set: t.plural, kept: kept(spec, t.name),
      fields: t.fields.map((f) => ({ name: f.name, type: f.type, blank: blankOf(f), ...(f.type === 'choice' ? { options: f.options } : {}), ...(f.type === 'ref' ? { to: plural(f.to) } : {}) })),
      ...(spec.sources.find((s) => s.thing === t.name) ? { from: spec.sources.find((s) => s.thing === t.name)!.from } : {}),
      ...(t.single ? { start: { ...Object.fromEntries(t.fields.map((f) => [f.name, blankOf(f)])), ...t.single } } : {}),
    })),
    ...(spec.me ? { me: plural(spec.me.thing) } : {}),
    ones: spec.ones.map((o) => ({ name: o.name, set: plural(o.thing), id: o.id })),
    sets,
    numbers: [...spec.numbers.values()].map((n) => ({ name: n.name, set: n.of.from, where: l.all(n.of.where, ROW), ...(n.sum ? { sum: n.sum.map((f) => get(f, ROW)).reduce((a, b) => ({ op: 'times', a, b })) } : {}) })),
    guards: spec.guards.map((g) => ({ ...at(g), act: g.act, set: plural(g.thing), ...(g.field ? { field: g.field } : {}), when: l.all(g.when, ROW) })),
    refuses: spec.refuses.map((r) => ({ ...at(r), wrong: l.wrong(r.what) })),
    rules: spec.rules.map((r) => ({ ...at(r), on: r.on, which: l.some(r.set), if: l.all(r.if, IT), do: r.do.map((x) => l.effect(x, IT)) })),
    everys: spec.everys.map((e) => ({ ...at(e), seconds: e.seconds, do: e.do.map((x) => l.effect(x)) })),
    buttons: spec.buttons.map((b) => ({ n: String(b.n), label: b.label, ...(b.set ? { set: b.set } : {}), do: b.do.map((x) => l.effect(x, b.set ? IT : undefined)) })),
    outsides: spec.outsides.map((o) => ({ ...at(o), set: plural(o.thing), by: o.by, answers: o.answers, gives: o.gives.map((f) => f.name), ...(o.after ? { after: o.after } : {}) })),
    promises: [
      ...spec.promises.map((p) => ({ ...at(p), wrong: l.wrong(p) })),
      ...[...spec.things.values()].flatMap((t) => t.fields.flatMap((f) => (f.type !== 'ref' ? [] : [{
        n: String(t.at[f.name] ?? 0), says: `Every ${t.name} belongs to ${an(f.name)} that still exists.`, implied: true as const,
        wrong: l.wrong({ kind: 'never', which: { from: t.plural, where: [{ field: f.name, op: 'notin', set: plural(f.to) }] } }),
      }]))),
    ],
    page: spec.page.map(({ n, ...m }) => (m.kind === 'button' ? { kind: 'button', button: spec.buttons.findIndex((b) => b.n === n && b.label === m.label && b.set === m.set) } : m)),
  }
}

/** "Never more than 3 of these" ends in "how many of the same set there are is more than 3", however it was said. */
export function atMost({ set, where }: CoreSome): number | undefined {
  const last = where.op === 'and' ? where.of.at(-1) : where
  return last?.op === 'gt' && last.a.op === 'count' && last.a.set === set && last.b.op === 'number' ? last.b.value : undefined
}

/**
 * What a program compares each field with, which says what values are worth trying, and which fields it works
 * something out from, for which 0 and 1 are not enough. Fields go by name alone.
 */
export function compared(core: Core): { with: Map<string, Set<Lit>>; worked: Set<string> } {
  const out = { with: new Map<string, Set<Lit>>(), worked: new Set<string>() }
  const add = (field: string, e: CoreExpr) => {
    if (e.op !== 'flag' && e.op !== 'number' && e.op !== 'text') return false
    if (!out.with.has(field)) out.with.set(field, new Set())
    out.with.get(field)!.add(e.value)
    return true
  }
  const see = (e: CoreExpr): void => {
    if (e.op === 'get') { out.worked.add(e.field); return see(e.of) }
    if ('a' in e) {
      if (e.a.op === 'get' && add(e.a.field, e.b)) return see(e.a.of)
      see(e.a)
      return see(e.b)
    }
    if (e.op === 'and' || e.op === 'or') return e.of.forEach(see)
    if (e.op === 'not' || e.op === 'divides') return see(e.of)
    if (e.op === 'some' || e.op === 'count') return see(e.where)
    if (e.op === 'find') return see(e.id)
  }
  const deeds = (es: CoreEffect[]) => es.forEach((e) => {
    if (e.do !== 'add') see(e.which.where)
    if (e.do === 'add') for (const w of e.with) if (!add(w.field, w.value)) see(w.value)
    if (e.do !== 'set') return
    const v = e.value
    const by = (v.op === 'plus' || v.op === 'minus') && v.a.op === 'get' && v.a.field === e.field && v.a.of.op === 'var' && v.a.of.name === 'row' ? v.b : v // "add 2 to its count"
    if (!add(e.field, by)) see(by)
  })
  core.sets.forEach((s) => see(s.where))
  core.guards.forEach((g) => see(g.when))
  ;[...core.refuses, ...core.promises].forEach((l) => see(l.wrong.where))
  core.rules.forEach((r) => { see(r.which.where); see(r.if); deeds(r.do) })
  core.everys.forEach((e) => deeds(e.do))
  core.buttons.forEach((b) => deeds(b.do))
  return out
}

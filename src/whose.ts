// "When a member is removed, delete the unpaid bookings": that member's, or everyone's? What a sentence like that does to the
// others can't be undone, so unless it is in the clear form or says "all", it is asked. This looks at what was understood and
// not at the words, so it holds for every way of saying it. blood/whose.blood is the same in Blood.

import { canonical, thingOf, type Effect, type Expr, type Meaning, type Pred, type Some, type Spec, type Thing } from './ir'
import { sayerOf } from './say'

/** One thing it could mean: the clear sentence, and what tells it from the others. */
export type Reading = { says: string; by: string }
type Path = { names: string[]; end: Thing; e: Expr }

/** Everything that can be reached from one of these by following what it belongs to, up to three steps. */
function paths(spec: Spec, t: Thing, root: string): Path[] {
  const out: Path[] = [{ names: [], end: t, e: { get: 'id', of: { var: root } } }]
  for (let k = 0; k < out.length; k++) {
    const { names, end, e } = out[k]!
    if (names.length < 3) for (const f of end.fields) if (f.type === 'ref' && spec.things.has(f.to))
      out.push({ names: [...names, f.name], end: spec.things.get(f.to)!, e: { get: f.name, of: names.length ? { find: end.plural, id: e } : { var: root } } })
  }
  return out
}

/** How some of these can go with the one that the sentence is about: the closest ways there are. "Mark the other bookings", when
 * it is about a booking, is about others already. */
function own(spec: Spec, some: Some, t: Thing): { so: Pred; by: string }[] {
  const u = thingOf(spec, some.from)
  if (u.single || t.single) return []
  const all = paths(spec, u, 'row').flatMap((a) => paths(spec, t, 'it').flatMap((b) => {
    const far = a.names.length + b.names.length
    if (a.end !== b.end || !far || far > (a.names.length && b.names.length ? 2 : 3) || (u === t && b.names.length)) return []
    const value = b.names.length < 2 ? { its: b.names[0] ?? 'id' } : { calc: b.e }
    const so: Pred = a.names.length < 2 ? { field: a.names[0] ?? 'id', op: 'eq', value } : { op: 'is', test: { op: 'eq', of: [a.e, b.e] } }
    const that = [`that ${t.name}`, ...b.names].join("'s ")
    return [{ far, so, by: a.names.length ? `Only ${u.plural} whose ${a.names.join("'s ")} is ${that}` : `Only ${that}` }]
  }))
  return all.filter((x) => x.far === Math.min(...all.map((y) => y.far)))
}

/** Does it say which one, or go by the one that the sentence is about? */
const settled = (some: Some) => /"its":|"var":"it"/.test(canonical(some.where)) || some.where.some((p) => p.op === 'eq' && p.field === 'id')

/** Everything this could mean, or nothing if there is only one. `wide`: what was said to be all of them. */
export function readings(spec: Spec, m: Meaning, wide: Some[]): Reading[] | { no: readonly [string, string] } {
  if (m.kind !== 'rule' && !(m.kind === 'button' && m.set)) return []
  const t = thingOf(spec, m.kind === 'rule' ? m.set.from : m.set!)
  const reached = m.do.flatMap((e) => e.do === 'add' ? [] : [canonical(e.which)])
  let out: { does: Effect[]; by: string[] }[] = [{ does: [], by: [] }]
  for (const e of m.do) {
    let ways: { e: Effect; by?: string }[] = [{ e }]
    if (e.do !== 'add' && !settled(e.which)) {
      const same = canonical(e.which)
      const all = wide.filter((x) => canonical(x) === same).length === reached.filter((x) => x === same).length
      const mine = all ? [] : own(spec, e.which, t)
      if (mine.length && e.which.where.some((p) => p.op === 'any')) return { no: MIXED }
      if (mine.length) ways = [...mine.map((x) => ({ e: { ...e, which: { from: e.which.from, where: [...e.which.where, x.so] } }, by: x.by })), { e, by: 'All of them' }]
    }
    out = out.flatMap((x) => ways.map((w) => ({ does: [...x.does, w.e], by: w.by ? [...x.by, w.by] : x.by })))
  }
  if (out.length < 2) return []
  // Whichever was meant would be refused, so there is nothing to ask.
  for (const e of m.do) if (e.do === 'set') {
    const { name } = thingOf(spec, e.which.from)
    if (spec.outsides.some((o) => o.thing === name)) return { no: askedOnce(name) }
  }
  return out.map((x) => ({ says: sayerOf(spec).say({ ...m, do: x.does }), by: x.by.join('. ') }))
}

export const askedOnce = (thing: string) => [`a ${thing} can't be changed once it has been asked`, `To ask again, add another ${thing}.`] as const
const MIXED = ['this could be about all of them, or only about those that go with it', 'Say "all" if it is all of them, or name them first with "Get … as …".'] as const
/** The question, as a refusal says it. */
export const which = (all: Reading[]): [string, string] => [`this could mean ${all.length === 2 ? 'two' : all.length} things`, `Say which:\n${all.map((x) => `  ${x.says}${x.by && `  # ${x.by}.`}`).join('\n')}`]

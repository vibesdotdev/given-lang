// Who is asking, and what they are sent. Nothing else in the server decides either, so whoever adds signing in, or a limit to who sees
// what, does it here.

import type { IncomingMessage } from 'node:http'
import { found, type Question } from './match'
import type { Rows } from './given'
import { as, asking, counts, lists, numbers, seen, seenNumber, sets, theNear, theOnes, theParts, type List } from './seam'

/** `parts` is only there when some lists are shown some at a time: what is on the screen of each, in order, and how many match. */
export type View = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number>; counts?: Record<string, Record<string, Record<number, number>>>; parts?: Record<string, { ids: number[]; found: number }> }
/** What a page has on the screen: which part of each long list, whose page is open, and in which language texts are ordered there. */
export type Look = { parts: Record<string, Question>; ones: Record<string, string>; in: string }
export const NOTHING: Look = { parts: {}, ones: {}, in: '' }

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
/** What was said about the screen, or nothing when that can't be so. Only what the sentences have can be looked for. */
export function looks(said: unknown): Look | undefined {
  if (said === undefined || said === null) return NOTHING
  if (!isObject(said)) return undefined
  const { parts: some = {}, ones: open = {}, in: language = '' } = said
  if (!isObject(some) || !isObject(open) || typeof language !== 'string' || language.length > 100) return undefined
  const out: Look = { parts: {}, ones: {}, in: language }
  for (const [name, q] of Object.entries(some)) {
    const p = theParts.find((x) => x.name === name)
    if (!p || !isObject(q)) return undefined
    const { search = '', by = {}, sort = '', shown, of } = q
    if (typeof search !== 'string' || (search && !p.search.length) || !isObject(by) || (sort !== '' && !p.sorts.some((s) => s.at === sort))) return undefined
    if (!Number.isSafeInteger(shown) || (shown as number) < 1 || (of !== undefined && (!p.of || !Number.isSafeInteger(of)))) return undefined
    for (const [name, x] of Object.entries(by)) {
      const f = p.filters.find((y) => y.name === name)
      if (!f || typeof x !== 'string' || (x && !(f.options ? f.options.includes(x) : f.type === 'flag' ? x === 'yes' || x === 'no' : /^[1-9]\d{0,15}$/.test(x)))) return undefined
    }
    out.parts[name] = { search, by: by as Record<string, string>, sort: sort as string, shown: shown as number, ...(of !== undefined && { of: of as number }) }
  }
  for (const [name, which] of Object.entries(open)) { if (typeof which !== 'string' || !theOnes.some((o) => o.list === name)) return undefined; out.ones[name] = which }
  return out
}

let pretending = false
/** Lets whoever asks say who they are: "?as=4". Only for trying things on your own computer. */
export const pretend = () => { pretending = true }

/** The id of who is asking, or 0 for nobody. It never goes by an id that a browser sent, except while pretending. */
export function who(request: IncomingMessage): number {
  if (!pretending) return 0
  const id = Number(new URL(request.url ?? '/', 'http://x').searchParams.get('as'))
  return Number.isSafeInteger(id) && id > 0 ? id : 0
}

type Any = Record<string, any> & { id: number }
const idsOf = (rows: Any[]) => new Set(rows.map((r) => r.id))
/** What this person may see of a set. A field that is hidden from them isn't in a row at all, and a link to what is hidden leads nowhere. */
const members = (set: Rows<any>): Any[] => seen(set).rows
/** What this person may see of a list, in all. Whatever is sent, looked for, put in order or counted below comes from here, so what is hidden is in none of it. */
const rows = (l: List): Any[] => { if (l.shown.includes(l.table)) return members(l.table); const all = l.shown.map((s) => idsOf(members(s))); return members(l.table).filter((r) => all.some((s) => s.has(r.id))) }
/** How many there are for each of these, and of nothing else, so that no count says that something hidden is there. */
const counted = (some: (list: string) => Any[]) => { const out: NonNullable<View['counts']> = {}; for (const { name, set, by } of counts) { const each = new Map<number, number>(); for (const r of set.rows) each.set(r[by.as], (each.get(r[by.as]) ?? 0) + 1); (out[name] ??= {})[by.name] = Object.fromEntries(some(by.to!).map((x) => [x.id, each.get(x.id) ?? 0])) } return out }

/** All that this person is ever sent: what is on the screen, and nothing else that there is. */
export const there = (id: number, look: Look = NOTHING): View => as(id, () => {
  const all = new Map<string, Any[]>() // each is worked out once, and only when something asks
  const may = (name: string) => { let x = all.get(name); if (!x) { const l = lists.find((y) => y.name === name); all.set(name, (x = l ? rows(l) : [])) } return x }
  const within = (name: string, set: Rows<any>) => { if (set === lists.find((l) => l.name === name)?.table) return may(name); const those = idsOf(members(set)); return may(name).filter((r) => those.has(r.id)) }
  const names = new Map<string, Map<number, string>>()
  const sent = new Map<string, Set<number>>(lists.map((l) => [l.name, new Set<number>()]))
  const send = (name: string, some: { id: number }[]) => { const to = sent.get(name)!; for (const r of some) to.add(r.id) }

  for (const l of lists) for (const s of l.whole) send(l.name, within(l.name, s))
  const screen: Record<string, { ids: number[]; found: number }> = {}
  for (const p of theParts) {
    const q = Object.hasOwn(look.parts, p.name) ? look.parts[p.name] : undefined
    if (!q || (p.of && q.of === undefined)) continue
    const called = (to: string, id: number) => { let x = names.get(to); if (!x) names.set(to, (x = new Map(may(to).map((r) => [r.id, r[p.names[to]!]])))); return x.get(id) }
    screen[p.name] = found(within(p.list, p.set), p, q, called, look.in)
    const to = sent.get(p.list)!
    for (const id of screen[p.name]!.ids) to.add(id)
  }
  const open = new Map(theOnes.filter((o) => Object.hasOwn(look.ones, o.list)).map((o) => [o.list, may(o.list).filter((r) => r[o.by] !== undefined && String(r[o.by]) === look.ones[o.list])]))
  for (const [name, some] of open) send(name, some)
  for (const n of theNear) { const to = n.own ? idsOf(open.get(n.to) ?? []) : sent.get(n.to)!; if (to.size) send(n.list, within(n.list, n.set).filter((r) => to.has(r[n.by]))) }
  // What each of these belongs to is shown by what it is called, so that goes with it.
  const led = lists.flatMap((l) => { const those = sent.get(l.name)!, refs = l.reads.filter((f) => f.to); return refs.length && those.size ? refs.map((f) => ({ to: f.to!, ids: new Set(may(l.name).filter((r) => those.has(r.id)).map((r) => r[f.as])) })) : [] })
  for (const { to, ids } of led) if (sent.has(to) && [...ids].some((x) => !sent.get(to)!.has(x))) send(to, may(to).filter((r) => ids.has(r.id)))
  const these = (name: string) => { const its = sent.get(name)!; return its.size ? may(name).filter((r) => its.has(r.id)) : [] }
  return {
    me: asking(),
    world: Object.fromEntries(lists.map((l) => [l.name, these(l.name).map((r) => Object.fromEntries([['id', r.id], ...l.reads.map((f) => [f.name, r[f.as]])]))])),
    sets: Object.fromEntries(sets.map(([name, set]) => { const of = sent.get(lists.find((l) => l.shown.includes(set))!.name)!; return [name, of.size ? members(set).filter((r) => of.has(r.id)).map((r) => r.id) : []] })),
    numbers: Object.fromEntries(numbers.map(([name, n]) => [name, seenNumber(n).value])),
    ...(counts.length && { counts: counted(these) }),
    ...(theParts.length && { parts: screen }),
  }
})
/** The ids of all that this person may see, whether it is on their screen or not. */
export const sees = (id: number): { list: List; ids: number[] }[] => as(id, () => lists.map((list) => ({ list, ids: rows(list).map((r) => r.id) })))
/** Is this one there, for this person? One that is hidden from them has to be answered as one that was removed. */
export const reaches = (id: number, list: string, one: number): boolean => as(id, () => lists.some((l) => l.name === list && rows(l).some((r) => r.id === one)))
/** Is it in this list, for this person? The rules go by all there is, so it has to be in that as well. */
export const among = (id: number, set: Rows<any>, one: number): boolean => as(id, () => seen(set).has(one) && set.has(one)) // some lists are about whoever asks

// Who is asking, and what they are sent. Nothing else in the server decides either, so whoever adds signing in, or a limit to who sees
// what, does it here.

import type { IncomingMessage } from 'node:http'
import type { Rows } from './given'
import { as, asking, counts, lists, numbers, seen, seenNumber, sets, type List } from './seam'

export type View = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number>; counts?: Record<string, Record<string, Record<number, number>>> }

let pretending = false
/** Lets whoever asks say who they are: "?as=4". Only for trying things on your own computer. */
export const pretend = () => { pretending = true }

/** The id of who is asking, or 0 for nobody. It never goes by an id that a browser sent, except while pretending. */
export function who(request: IncomingMessage): number {
  if (!pretending) return 0
  const id = Number(new URL(request.url ?? '/', 'http://x').searchParams.get('as'))
  return Number.isSafeInteger(id) && id > 0 ? id : 0
}

/** What the page shows of these, without what this person may not see. A field that is hidden from them isn't in it at all. */
const rows = (l: List) => { const all = l.shown.map((s) => new Set(seen(s).rows.map((r) => r.id))); return seen(l.table).rows.filter((r) => all.some((s) => s.has(r.id))) }
/** How many there are for each of what they are sent, and of nothing else, so that no count says that something hidden is there. */
const counted = () => { const out: NonNullable<View['counts']> = {}; for (const { name, set, by } of counts) { const to = lists.find((l) => l.name === by.to)!; (out[name] ??= {})[by.name] = Object.fromEntries(rows(to).map((x) => [x.id, set.rows.filter((r) => r[by.as] === x.id).length])) } return out }
/** All that this person is ever sent: what the page shows of what they may see, and nothing else that there is. */
export const there = (id: number): View => as(id, () => ({
  me: asking(),
  world: Object.fromEntries(lists.map((l) => [l.name, rows(l).map((r: any) => Object.fromEntries([['id', r.id], ...l.reads.map((f) => [f.name, r[f.as]])]))])),
  sets: Object.fromEntries(sets.map(([name, set]) => [name, seen(set).rows.map((r) => r.id)])),
  numbers: Object.fromEntries(numbers.map(([name, n]) => [name, seenNumber(n).value])),
  ...(counts.length && { counts: counted() }),
}))
/** The ids of all that this person is sent something of. */
export const sees = (id: number): { list: List; ids: number[] }[] => as(id, () => lists.map((list) => ({ list, ids: rows(list).map((r) => r.id) })))
/** Is this one there, for this person? One that is hidden from them has to be answered as one that was removed. */
export const reaches = (id: number, list: string, one: number): boolean => as(id, () => lists.some((l) => l.name === list && rows(l).some((r) => r.id === one)))
/** Is it in this list, for this person? The rules go by all there is, so it has to be in that as well. */
export const among = (id: number, set: Rows<any>, one: number): boolean => as(id, () => seen(set).has(one) && set.has(one)) // some lists are about whoever asks

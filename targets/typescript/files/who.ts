// Who is asking, and what they are sent. Nothing else in the server decides either, so whoever adds signing in, or a limit to who sees
// what, does it here.

import type { IncomingMessage } from 'node:http'
import { as, asking, lists, numbers, sets, type List } from './seam'

export type View = { me: number; world: Record<string, Record<string, unknown>[]>; sets: Record<string, number[]>; numbers: Record<string, number> }

let pretending = false
/** Lets whoever asks say who they are: "?as=4". Only for trying things on your own computer. */
export const pretend = () => { pretending = true }

/** The id of who is asking, or 0 for nobody. It never goes by an id that a browser sent, except while pretending. */
export function who(request: IncomingMessage): number {
  if (!pretending) return 0
  const id = Number(new URL(request.url ?? '/', 'http://x').searchParams.get('as'))
  return Number.isSafeInteger(id) && id > 0 ? id : 0
}

const rows = (l: List) => { const all = l.shown.map((s) => new Set(s.rows.map((r) => r.id))); return l.table.rows.filter((r) => all.some((s) => s.has(r.id))) }
/** All that this person is ever sent: what the page shows, and nothing else that there is. */
export const there = (id: number): View => as(id, () => ({
  me: asking(),
  world: Object.fromEntries(lists.map((l) => [l.name, rows(l).map((r: any) => Object.fromEntries([['id', r.id], ...l.reads.map((f) => [f.name, r[f.as]])]))])),
  sets: Object.fromEntries(sets.map(([name, set]) => [name, set.rows.map((r) => r.id)])),
  numbers: Object.fromEntries(numbers.map(([name, n]) => [name, n.value])),
}))
/** The ids of all that this person is sent something of. */
export const sees = (id: number): { list: List; ids: number[] }[] => as(id, () => lists.map((list) => ({ list, ids: rows(list).map((r) => r.id) })))
/** Is this one there, for this person? One that is hidden from them has to be answered as one that was removed. */
export const reaches = (id: number, list: string, one: number): boolean => as(id, () => lists.some((l) => l.name === list && rows(l).some((r) => r.id === one)))

// Asks before a button removes something, whichever way it goes: what it would remove is tried first, with every rule, and undone.
«brought»
import './logic/index' // every rule comes before the one below

export type Question = { text: string; run: () => void }
let hear: (q: Question) => void = (q) => q.run()
export const listens = (run: typeof hear) => { hear = run }

type Asked = { list: «bring "Table" from "given"»<any>; «if logic.sees»seen: «bring "Rows" from "given"»<any>; «end»one: string; many: string; called?: string }
const ASKED: Asked[] = [
  «each a in page.confirms»
  { list: «show a.list as whole», «if logic.sees»seen: «show a.list as list», «end»one: «quoted a.thing», many: «quoted a.list.name»«if a.named», called: «quoted camel a.named»«end» },
  «end»
]

/** What this would do is asked last of all, when every rule has had its say. */
let trying: (() => void) | undefined
class Last extends «bring "Rows" from "given"»<«need "type Row" from "given"»Row> { get rows() { trying?.(); return [] } }
«bring "never" from "given"»(new Last(), '', '')
const DONE = {}
/** Those of each list that would be gone, or nothing when a rule says no, which the page then says. */
function gone(run: () => unknown): Row[][] | undefined {
  const was = ASKED.map(({ list }) => ({ rows: list.rows as Row[], last: list.last }))
  «if logic.sees»
  const seen = ASKED.map((a) => new Map<number, Row>(a.seen.rows.map((x: Row) => [x.id, x]))) // the question names nothing, and counts nothing, that whoever is asked may not see
  «end»
  let out: Row[][] | undefined
  let times = 0
  // It is asked twice: how things were, and how they would be.
  trying = () => {
    if (++times < 2) return
    out = ASKED.map(({ list }, i) => { const left = new Set(list.rows.map((x: Row) => x.id)); return was[i]!.rows.filter((x) => !left.has(x.id))«if logic.sees».flatMap((x) => seen[i]!.get(x.id) ?? [])«end» })
    throw DONE
  }
  try { «bring "change" from "given"»(() => void run()) } catch (e) { if (e !== DONE) throw e } finally { trying = undefined; ASKED.forEach(({ list }, i) => { list.last = was[i]!.last }) }
  return out
}
const said = (a: Asked, all: Row[]) => (all.length > 1 ? `${all.length} ${a.many}` : `“${(a.called && (all[0] as any)[a.called]) || `${a.one} ${all[0]!.id}`}”`)

export function asks(run: () => unknown) {
  const all = gone(run)
  if (!all) return
  const parts = ASKED.flatMap((a, i) => (all[i]!.length ? [said(a, all[i]!)] : []))
  if (!parts.length) return void run()
  hear({ text: `Remove ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}?`, run: () => void run() })
}

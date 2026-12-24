// Asks before a button removes something, whichever way it goes: what it would remove is tried first, with every rule, and undone.
«brought»

export type Question = { text: string; run: () => void }
let hear: (q: Question) => void = (q) => q.run()
export const listens = (run: typeof hear) => { hear = run }

type Row = { id: number }
type Asked = { list: { rows: Row[] }; «if logic.sees»seen: { rows: Row[] }; «end»one: string; many: string; called?: string }
const ASKED: Asked[] = [
  «each a in page.confirms»
  { list: «show a.list as whole», «if logic.sees»seen: «show a.list as list», «end»one: «quoted a.thing», many: «quoted a.list.name»«if a.named», called: «quoted camel a.named»«end» },
  «end»
]
const said = (a: Asked, all: Row[]) => (all.length > 1 ? `${all.length} ${a.many}` : `“${(a.called && (all[0] as any)[a.called]) || `${a.one} ${all[0]!.id}`}”`)

export «if seam»async «end»function asks(run: () => unknown) {
  const gone = «if seam»await «end»«bring "would" from "given"»(run)
  if (!gone) return // a rule says no, which the page then says
  const all = ASKED.map(({ list«if not seam»«if logic.sees», seen«end»«end» }) => «if seam»gone.all(list as never)«else»«if logic.sees»seen«else»list«end».rows.filter((x) => gone(list as never, x.id))«end»)«if logic.sees» // the question names nothing, and counts nothing, that whoever is asked may not see«end»
  const parts = ASKED.flatMap((a, i) => (all[i]!.length ? [said(a, all[i]!)] : []))
  if (!parts.length) return void run()
  hear({ text: `Remove ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}?`, run: () => void run() })
}

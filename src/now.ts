// A file only grows, so after a while most of it is history. This is the other way to look at it: the program as it is
// now, in the clear form, put in the order a person would read it in. Reading that back gives the same program.
// blood/now.blood is the same in Blood.

import { answerFields, byN, numbers, onPage, type Field, type Meaning, type N, type Spec, type Statement } from './ir'
import type { remembered } from './build'
import { setsIn } from './read'
import { sayerOf } from './say'

/** One thing that is so, and the statements that say it. */
export type Line = { m: Meaning; ns: N[] }
export type Part = { title: string; lines: Line[] }

/** What goes under each heading, and in what order. Everything here uses only what comes before it. */
const ORDER: [string, Meaning['kind'][]][] = [
  ['What comes from other files', ['use']],
  ['What there is', ['thing', 'single', 'me', 'one']],
  ['What is kept or answered elsewhere', ['source', 'outside']],
  ['Sets and numbers', ['view', 'number']],
  ['What happens', ['rule', 'every']],
  ['What is allowed', ['guard', 'refuse']],
  ['What is promised', ['never', 'atmost']],
  ['The page', ['head', 'show', 'text', 'tell', 'value', 'form', 'button', 'input']],
  ['Examples', ['example']],
]

/** Any meanings, as the parts of a document. Those under one heading stay in the order given, unless one is made from another. */
export function arranged(lines: Line[]): Part[] {
  return ORDER.map(([title, kinds]) => {
    const mine = lines.filter((l) => kinds.includes(l.m.kind))
    return { title, lines: title === 'The page' ? page(mine) : title === 'Sets and numbers' ? madeFirst(mine) : title === 'What there is' ? kinds.flatMap((k) => mine.filter((l) => l.m.kind === k)) : mine }
  }).filter((p) => p.lines.length)
}

/** A set after the ones it is made from, which a later statement may have replaced. */
function madeFirst(lines: Line[]): Line[] {
  const out = new Set<Line>()
  const put = (l: Line) => {
    for (const set of setsIn(l.m)) { const from = lines.find((x) => x !== l && x.m.kind === 'view' && x.m.name === set); if (from && !out.has(from)) put(from) }
    out.add(l)
  }
  lines.forEach(put)
  return [...out]
}

/** What the page says about itself comes first, and what each of a set has beside it after the first list of that set. */
function page(lines: Line[]): Line[] {
  const setOf = ({ m }: Line) => ((m.kind === 'button' || m.kind === 'input') && m.set ? m.set : undefined)
  const beside = lines.filter(setOf), rest = lines.filter((l) => !setOf(l))
  const shown = [...rest.filter((l) => l.m.kind === 'head'), ...rest.filter((l) => l.m.kind !== 'head')]
  const first = (set: string) => shown.findIndex(({ m }) => m.kind === 'show' && m.set === set)
  return [...shown.flatMap((l, i) => [l, ...beside.filter((b) => first(setOf(b)!) === i)]), ...beside.filter((b) => first(setOf(b)!) < 0)]
}

const inForce = (spec: Spec) => spec.statements.filter((s) => !s.forgottenBy)

/** The program as it is now. What a thing has is said together, whichever statements it came from. */
export function now(spec: Spec): Part[] {
  const said = inForce(spec).flatMap((s) => s.meanings.map((m): Line => ({ m, ns: [s.n] })))
  const things = [...spec.things.values()].flatMap((t): Line[] => {
    const mine = said.filter(({ m }) => m.kind === 'thing' && m.name === t.name)
    const answered = spec.outsides.filter((o) => o.thing === t.name).flatMap(answerFields).map((f) => f.name)
    // What a statement said a thing has stays when the statement is replaced, so it is still said here.
    const here = (f: Field) => (typeof t.at[f.name] === 'number' && !answered.includes(f.name)) || mine.some(({ m }) => m.kind === 'thing' && m.fields.some((x) => x.name === f.name))
    const fields = t.fields.filter(here)
    if (!fields.length && !mine.length && spec.owner.has(t.plural)) return []
    return [{ m: { kind: 'thing', name: t.name, fields }, ns: [...new Set([...fields.map((f) => t.at[f.name]!).filter((n) => typeof n === 'number'), ...mine.flatMap((l) => l.ns)])].sort(byN) }]
  })
  const rest = said.filter(({ m }) => m.kind !== 'use' && m.kind !== 'thing' && m.kind !== 'forget' && !onPage(m))
  return arranged([...uses(spec), ...things, ...rest, ...spec.page.map(({ n, ...m }) => ({ m: m as Meaning, ns: [n] }))])
}

/** What another file said holds here for good, so every name ever used from it is still used. */
function uses(spec: Spec): Line[] {
  const all = new Map<string, { names: string[]; ns: N[] }>()
  for (const s of spec.statements) for (const m of s.meanings) if (m.kind === 'use') {
    const old = all.get(m.from) ?? { names: [], ns: [] }
    all.set(m.from, { names: [...new Set([...old.names, ...m.names])], ns: [...old.ns, s.n] })
  }
  return [...all].map(([from, { names, ns }]) => ({ m: { kind: 'use', names, from }, ns }))
}

/** A document as text: a heading for each part, and after each sentence the statements it comes from. */
export function written(spec: Spec, parts: Part[], paint = { title: (s: string) => s, note: (s: string) => s }): string {
  const sayer = sayerOf(spec)
  return parts.map((p) => `${paint.title(`# ${p.title}`)}\n\n${p.lines.map((l) => sayer.say(l.m) + (l.ns.length ? paint.note(`  # ${l.ns.join(', ')}`) : '')).join('\n')}`).join('\n\n')
}

// ---- how one sentence came to be

/** The statements that replaced each other to become this one, or came after it, oldest first. */
export function history(spec: Spec, n: number): Statement[] {
  const at = (k: number | undefined) => spec.statements.find((s) => s.n === k)
  const before = (s: Statement): Statement[] => { const [m] = s.meanings; const old = m?.kind === 'forget' ? at(m.n) : undefined; return old ? [...before(old), s] : [s] }
  const after = (s: Statement): Statement[] => { const next = at(s.forgottenBy); return next ? [next, ...after(next)] : [] }
  const s = at(n)
  return s ? [...before(s), ...after(s)] : []
}

/** Everything there is to say about one statement: whether it holds, how it came to be, and which promises rest on it. */
export function why(spec: Spec, n: number, known: ReturnType<typeof remembered>, paint = { title: (s: string) => s, note: (s: string) => s }): string {
  const all = history(spec, n), last = all.at(-1)!, sayer = sayerOf(spec)
  const out: string[] = []
  const part = (title: string, lines: string[]) => { if (lines.length) out.push([paint.title(title), ...lines.map((l) => `  ${l}`)].join('\n')) }
  const says = last.meanings.filter((m) => m.kind !== 'forget').map((m) => sayer.say(m))
  if (!says.length) out.push(paint.title(`Nothing of statement ${n} is in force. Statement ${last.n} took it out, and nothing replaced it.`))
  part(last.n === n ? `Statement ${n} is in force. It says:` : `Statement ${n} is no longer in force. Statement ${last.n} is there instead, and says:`, says)
  part('How it came to be:', all.map((s) => `${String(s.n).padStart(3)}  ${s.words}.  ${paint.note(`(line ${s.line})`)}`))
  const old = new Set(all.filter((s) => s.forgottenBy).map((s) => s.n))
  part('This stays, whatever replaced it, because other sentences may need it:', [...spec.things.values()].flatMap((t) => {
    const fields = t.fields.filter((f) => old.has(t.at[f.name] as number))
    return fields.length ? [sayer.say({ kind: 'thing', name: t.name, fields })] : []
  }))
  if (says.length) {
    const own = known.filter(({ p }) => p.n === last.n && !p.implied)
    part('As a promise:', own.map(({ old }) => (!old ? 'It has not been checked as things are now.' : old.result.status === 'broken' ? 'It breaks.' : old.result.status === 'gave up' ? 'The check gave up on it, so it may break.' : old.result.needs.length ? `It holds, and rests on ${numbers(old.result.needs)}.` : 'It holds, and rests on nothing else.')))
    part('These promises rest on it:', known.filter(({ old }) => old?.result.status === 'holds' && old.result.needs.includes(last.n)).map(({ title }) => `${title}.`))
    const rest = known.filter((k) => !k.old).length
    if (rest) out.push(`${rest === 1 ? '1 promise has' : `${rest} promises have`} not been checked as things are now, so there may be more to say. "given check" finds out.`)
  }
  return out.join('\n\n')
}

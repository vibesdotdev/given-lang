// The middle form. English is read into this, every target is generated from this, and code in
// other languages is lifted back into this. Nothing here knows about Blood, TypeScript or Svelte.

export type Lit = boolean | number | string

/** A statement's number: 6 in this file, "accounts 6" for one that came from accounts.given. */
export type N = number | string

export type Value =
  | { lit: Lit }
  | { its: string } // a field of the thing the sentence is about ("that user", "its name")
  | { named: string } // something named by a "Given … as …" sentence, or "me" for whoever is asking
  | { calc: Expr } // anything that has to be worked out

/**
 * Anything that can be worked out. The short forms of Value and Pred say the common cases, and this says
 * the rest, so a new way to say something seldom needs a new kind of meaning.
 *
 * Following a link to something that isn't there gives nothing. Counting with nothing gives nothing,
 * and comparing with nothing is never true, not even "is not".
 */
export type Expr =
  | { lit: Lit }
  | { var: string } // "row": the one a condition is about; "it": the one the sentence is about; "me"; or a name given by "some" or "count"
  | { get: string; of: Expr } // a field of something
  | { find: string; id: Expr } // the one in this table with this id
  | { op: Compare | 'plus' | 'minus' | 'times'; of: [Expr, Expr] }
  | { op: 'divides'; by: number; of: [Expr] }
  | { op: 'and'; of: Expr[] }
  | { op: 'not'; of: [Expr] }
  | { some: string; as: string; where: Expr } // is there one in this set, for which this is so?
  | { count: string; as: string; where: Expr }

/** Comparing with whoever is asking is never true while that is nobody, so what they may do is never more by accident. */
export const isMe = (v: Value): boolean => 'named' in v && v.named === 'me'

export type Compare = 'eq' | 'ne' | 'gt' | 'lt' | 'ge' | 'le'
export type Pred =
  | { [Op in Compare]: { field: string; op: Op; value: Value } }[Compare]
  // With `by`, the set's own field is matched instead of its id: books that have a loan are the books
  // whose id is the "book" of something in loans.
  | { field: string; op: 'in'; set: string; by?: string }
  | { field: string; op: 'notin'; set: string; by?: string }
  | { op: 'me'; is?: Pred } // someone is signed in, and this is true of them
  | { op: 'none'; set: string } // there are none of these at all
  | { op: 'any'; of: Pred[] } // at least one of these
  | { op: 'is'; test: Expr } // anything else

/** Some of a thing: everything in a named set that matches every condition. */
export type Some = { from: string; where: Pred[] }

export type Field =
  | { name: string; type: 'flag' }
  | { name: string; type: 'text' }
  | { name: string; type: 'number' }
  | { name: string; type: 'date' } // written 2026-12-23, so that the order of the text is the order of the days
  | { name: string; type: 'choice'; options: string[] }
  | { name: string; type: 'ref'; to: string }

export type Effect =
  | { do: 'remove'; which: Some }
  | { do: 'add'; thing: string; with: Record<string, Value>; each?: string } // each: one for every one of this set, which "their" then means
  | { do: 'set'; which: Some; field: string; value: Value; how?: 'up' | 'down' } // up and down: by that much

/** Something that must never be so. */
export type Limit = { kind: 'never'; which: Some } | { kind: 'atmost'; max: number; of: Some; per?: string }

/** What "Show … as a list with …" puts on each line: a field, or how many of something it has. */
export type Column = string | { count: string; by: string }

/** Lists are oldest first unless a sentence says otherwise. Ids only ever go up, so by id is by age. */
export type Order = { by: string; down?: true }

export type Step = Effect | { do: 'press'; label: string; id?: number } | { do: 'pass'; seconds: number } | { do: 'sign'; id: number } // 0 signs out
  | { do: 'answer'; thing: string; id: number; with: Record<string, Lit> }

export type Meaning =
  | { kind: 'use'; names: string[]; from: string }
  | { kind: 'thing'; name: string; fields: Field[] }
  | { kind: 'single'; thing: string; with: Record<string, Lit> }
  | { kind: 'one'; name: string; thing: string; id: number }
  | { kind: 'me'; thing: string } // whoever is asking for a change is one of these, or nobody
  | { kind: 'source'; thing: string; name: string; from: string }
  | { kind: 'view'; name: string; of: Some }
  | { kind: 'number'; name: string; of: Some; sum?: string[] } // how many, or the total of fields multiplied together
  | { kind: 'outside'; thing: string; by: string; answers: string[]; gives: Field[]; after?: number } // something else answers these; "failed" after so many seconds
  | { kind: 'rule'; on: 'added' | 'removed'; set: Some; if: Pred[]; do: Effect[] }
  | { kind: 'every'; seconds: number; do: Effect[] }
  | { kind: 'guard'; act: 'add' | 'remove' | 'change'; thing: string; field?: string; when: Pred[]; settled?: true } // the field is for changing just that; settled: nobody said it
  | { kind: 'refuse'; what: Limit }
  | Limit
  | { kind: 'show'; set: string; fields: Column[]; order?: Order }
  | { kind: 'text'; text: string }
  | { kind: 'head'; what: Head; text: string; of?: string } // what the page says about itself; what a picture is of
  | { kind: 'tell'; number: string }
  | { kind: 'value'; field: string; set: string } // a field of something there is only one of
  | { kind: 'form'; thing: string; fields: string[] }
  | { kind: 'input'; set: string; field: string }
  | { kind: 'button'; label: string; set?: string; do: Effect[] } // no set: a button that stands alone
  | { kind: 'example'; do: Step[]; then: 'refused' | { count: number; of: Some } }
  | { kind: 'forget'; n: number }

export type Statement = {
  n: number // its place in the file, which never changes because the file only grows
  words: string
  line: number
  meanings: Meaning[]
  forgottenBy?: number
}

export type Thing = {
  name: string
  plural: string
  fields: Field[]
  inferred: boolean
  single?: Record<string, Lit> // there is exactly one, and it starts like this
  at: Record<string, N> // which statement each field came from
}

type Of<K extends Meaning['kind']> = Extract<Meaning, { kind: K }> & { n: N }
export type Numbered<K extends Meaning['kind']> = Of<K>
/** What search results and links to a page show: its title, a description, its address and a picture. */
export const HEADS = ['called', 'about', 'at', 'picture'] as const
export type Head = (typeof HEADS)[number]
/** Can this be followed by someone who has nothing else? */
export const wholeAddress = (s: string) => /^https?:\/\/[^\x00-\x20/][^\x00-\x20]*$/.test(s)
export type Page = Of<'head' | 'show' | 'text' | 'tell' | 'value' | 'form' | 'button'>
/** Has this a place of its own on the page? A button that each of a set has is wherever they are. */
export const onPage = (m: Meaning): boolean => ['head', 'show', 'text', 'tell', 'value', 'form'].includes(m.kind) || (m.kind === 'button' && !m.set)

/** Another file this one uses. Its rules and promises hold here too, whatever names are used from it. */
export type Module = { name: string; key: string; spec: Spec }

/** Everything still in force after later statements have replaced earlier ones. */
export type Spec = {
  statements: Statement[] // only this file's own
  modules: Module[] // every file used, directly or not, each once
  owner: Map<string, string> // names that came from another file, and which
  visible: Set<string> // the ones this file said it uses
  things: Map<string, Thing> // by singular name
  ones: Of<'one'>[]
  me?: Of<'me'>
  sources: Of<'source'>[]
  outsides: Of<'outside'>[]
  views: Map<string, Of<'view'>>
  numbers: Map<string, Of<'number'>>
  rules: Of<'rule'>[]
  everys: Of<'every'>[]
  guards: Of<'guard'>[]
  refuses: Of<'refuse'>[]
  promises: (Limit & { n: N })[]
  page: Page[] // what this file shows, in the order it says so
  shows: Of<'show'>[]
  inputs: Of<'input'>[]
  buttons: Of<'button'>[]
  examples: Of<'example'>[]
}

export const emptySpec = (): Spec => ({
  statements: [], modules: [], owner: new Map(), visible: new Set(), things: new Map(), ones: [], sources: [], outsides: [], views: new Map(), numbers: new Map(),
  rules: [], everys: [], guards: [], refuses: [], promises: [], page: [], shows: [], inputs: [], buttons: [], examples: [],
})

const irregular: Record<string, string> = { person: 'people', child: 'children' }

export function plural(word: string): string {
  if (irregular[word]) return irregular[word]
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies'
  if (/(s|x|z|ch|sh)$/.test(word)) return word + 'es'
  return word + 's'
}

export function singular(word: string): string {
  for (const [one, many] of Object.entries(irregular)) if (many === word) return one
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y'
  if (/(ss|x|zz|ch|sh)es$/.test(word)) return word.slice(0, -2)
  if (/[^s]s$/.test(word)) return word.slice(0, -1)
  return word
}

/** The thing a named set is made of: "active users" and "users" are both made of users. */
export function thingOf(spec: Pick<Spec, 'things' | 'views'>, set: string): Thing {
  const view = spec.views.get(set)
  if (view) return thingOf(spec, view.of.from)
  for (const t of spec.things.values()) if (t.plural === set) return t
  throw new Error(`no set called "${set}"`)
}

/** The places where a meaning names a set. */
export const SETS = ['from', 'set', 'count', 'some', 'find', 'each']

/** Visit everything an expression looks at: each set, and each field of what thing. Says what the expression is, if it is a thing. */
export function looks(spec: Pick<Spec, 'things' | 'views' | 'me'>, e: Expr, env: Record<string, Thing | undefined>, see: (set: string, field?: string) => void): Thing | undefined {
  if ('var' in e) return e.var === 'me' ? (see(plural(spec.me!.thing)), spec.things.get(spec.me!.thing)) : env[e.var]
  if ('get' in e) { const t = looks(spec, e.of, env, see); if (t) see(t.plural, e.get); return }
  if ('find' in e) { looks(spec, e.id, env, see); see(e.find); return thingOf(spec, e.find) }
  if ('some' in e || 'count' in e) {
    const set = 'some' in e ? e.some : e.count
    see(set)
    looks(spec, e.where, { ...env, [e.as]: thingOf(spec, set) }, see)
  } else if ('op' in e) e.of.forEach((x) => looks(spec, x, env, see))
}
/** What an expression comes to: a field's type, without a name. */
export type Kind = { type: Field['type']; to?: string; options?: string[] }
export function kindOf(spec: Pick<Spec, 'things' | 'views' | 'me'>, e: Expr, env: Record<string, Thing | undefined>): Kind | undefined {
  if ('lit' in e) return { type: typeof e.lit === 'boolean' ? 'flag' : typeof e.lit === 'number' ? 'number' : 'text' }
  if ('get' in e) {
    const t = looks(spec, e.of, env, () => {})
    return e.get === 'id' ? t && { type: 'ref', to: t.name } : t?.fields.find((f) => f.name === e.get)
  }
  if ('count' in e || ('op' in e && ['plus', 'minus', 'times'].includes(e.op))) return { type: 'number' }
  return 'var' in e || 'find' in e ? undefined : { type: 'flag' }
}

/** A short value written out in full. "self" is what "its" means here. */
export const exprOf = (v: Value, self: 'row' | 'it', ones: { name: string; id: number }[]): Expr =>
  'calc' in v ? v.calc : 'lit' in v ? v : 'its' in v ? { get: v.its, of: { var: self } } : v.named === 'me' ? { get: 'id', of: { var: 'me' } } : { lit: ones.find((o) => o.name === v.named)!.id }

/** Does this depend on who is asking, itself or through a named set? */
export function asks(spec: Pick<Spec, 'views'>, x: unknown): boolean {
  if (!x || typeof x !== 'object') return false
  if (Array.isArray(x)) return x.some((y) => asks(spec, y))
  const o = x as Record<string, unknown>
  if (o.op === 'me' || o.named === 'me' || o.var === 'me') return true
  return Object.entries(o).some(([k, v]) => (k === 'with' ? Object.values(v as object).some((y) => asks(spec, y)) : typeof v === 'string' ? SETS.includes(k) && asks(spec, spec.views.get(v)?.of) : asks(spec, v)))
}

/** JSON with sorted keys, so the same meaning always gives the same text. */
export function canonical(x: unknown): string {
  return JSON.stringify(x, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  )
}

export function hash(x: unknown): string {
  return new Bun.CryptoHasher('sha256').update(canonical(x)).digest('hex').slice(0, 16)
}

/** Own statements after the ones they build on, each in the order written. */
export const byN = (a: N, b: N): number => {
  const [x, y] = [a, b].map((n) => (typeof n === 'number' ? ['~', n] : [n.slice(0, n.lastIndexOf(' ')), Number(n.slice(n.lastIndexOf(' ') + 1))]) as [string, number])
  return x![0] === y![0] ? x![1] - y![1] : x![0] < y![0] ? -1 : 1
}
/** "2, 3 and accounts 6" */
export const numbers = (ns: N[]) => [...ns].sort(byN).join(', ').replace(/, ([^,]+)$/, ' and $1')
/** s006, or accounts-s006 */
export const slug = (n: N): string => {
  const [m, k] = typeof n === 'number' ? ['', n] : [n.slice(0, n.lastIndexOf(' ')) + '-', Number(n.slice(n.lastIndexOf(' ') + 1))]
  return `${m}s${String(k).padStart(3, '0')}`
}

/** What a flag, a number and the rest are before anyone says otherwise. */
export const blankOf = (f: Field): Lit => (f.type === 'flag' ? false : f.type === 'text' || f.type === 'date' ? '' : f.type === 'choice' ? f.options[0]! : 0)

type Outside = Extract<Meaning, { kind: 'outside' }>
/** What being answered from outside adds to a thing. */
export const answerFields = (o: Outside): Field[] => [{ name: 'answer', type: 'choice', options: ['waiting', ...o.answers] }, ...o.gives]
/** A question starts out waiting, and is answered once. These hold like any other sentence. */
export const answerGuards = (o: Outside): Extract<Meaning, { kind: 'guard' }>[] => {
  const waiting: Pred = { field: 'answer', op: 'eq', value: { lit: 'waiting' } }
  return [
    { kind: 'guard', act: 'add', thing: o.thing, when: [waiting, ...o.gives.map((f): Pred => ({ field: f.name, op: 'eq', value: { lit: blankOf(f) } }))] },
    { kind: 'guard', act: 'change', thing: o.thing, when: [waiting] },
  ]
}

/**
 * What something belongs to is settled when it is made, unless a sentence changes it, or says who may. So is
 * everything about a question that something outside answers, or the answer would be to another question.
 */
export function settled(spec: Spec): Numbered<'guard'>[] {
  const moves = (t: Thing, field: string) =>
    [...spec.rules, ...spec.everys, ...spec.buttons].some((m) => m.do.some((e) => e.do === 'set' && e.field === field && thingOf(spec, e.which.from) === t)) ||
    spec.guards.some((g) => g.act === 'change' && g.thing === t.name && g.field === field) || spec.inputs.some((x) => x.field === field && thingOf(spec, x.set) === t)
  return [...spec.things.values()].flatMap((t) => {
    const asked = spec.outsides.find((o) => o.thing === t.name)
    const said = asked ? answerFields(asked).map((f) => f.name) : []
    return t.fields.filter((f) => (asked ? !said.includes(f.name) : f.type === 'ref' && !moves(t, f.name)))
      .map((f) => ({ kind: 'guard' as const, act: 'change' as const, thing: t.name, field: f.name, when: [{ op: 'is' as const, test: { lit: false } }], settled: true as const, n: t.at[f.name] ?? 0 }))
  })
}
/** The ones that a sentence says, and not what goes without saying. */
export const saidOf = (gs: Spec['guards']) => gs.filter((g) => !g.settled)

/** Things kept somewhere, such as @db.users, are still there after a restart. The rest start again. */
export const kept = (spec: Pick<Spec, 'sources'>, thing: string): boolean => spec.sources.some((s) => s.thing === thing)

export const camel = (name: string) => name.replace(/[ -]+(\w)/g, (_, c: string) => c.toUpperCase())
export const pascal = (name: string) => camel(name).replace(/^./, (c) => c.toUpperCase())
export const snake = (name: string) => name.replace(/[ -]+/g, '_')

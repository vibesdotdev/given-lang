// English to middle form. A fixed grammar and no language model, so a sentence always means the same
// thing. A sentence outside the grammar is refused with a hint; it is never guessed at.

import { readFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import {
  HEADS, SETS, answerFields, answerGuards, asks, canonical, emptySpec, exprOf, kindOf, looks, onPage, plural, settled, singular, thingOf, wholeAddress,
  type Column, type Compare, type Effect, type Expr, type Field, type Kind, type Limit, type Lit, type Meaning, type Module, type N, type Order, type Pred, type Some, type Spec, type Statement, type Step, type Thing, type Value,
} from './ir'
import { sayerOf } from './say'
import { askedOnce, readings, which } from './whose'

export class ReadError extends Error {
  file = '' // set when the trouble is in a file this one uses
  constructor(public n: number, public line: number, message: string, public hint = '') {
    super(message)
  }
}

export const FORMS = [
  'A user has a name, an active flag and an age number.',
  'An order has a status of open, paid or shipped.',
  'A session belongs to a user.',
  'A charge belongs to a user and has an amount number.',
  'Each charge is answered by @bank.charge with paid, declined or failed after 30 seconds.',
  'A reading belongs to a user.',
  'Each reading is answered by @weather.now with a temperature number or failed.',
  'Every 5 minutes, add a reading for each user.',
  'Whenever a charge becomes paid, mark that charge\'s user as active.',
  'A trip belongs to a user and has a start date and an end date and a cost number.',
  'A counter has a count number.',
  'There is one counter with count equals 10.',
  'Given users from @db.users.',
  'Given user with id equals 4 as user A.',
  'Given the signed-in user as me.',
  'Get users with active equals true as active users.',
  'Get users with age at least 18 as adults.',
  'Get users that have no sessions as signed out users.',
  'Get the number of active users as people here.',
  'Get the total age of users as years lived.',
  'Whenever a user is removed from active users, remove sessions with user equals that user.',
  'Whenever a user becomes active, add a session with user equals that user.',
  'Whenever an order becomes paid, increase count of the counter by 1.',
  'Every 5 minutes, decrease count of the counter by 1.',
  'Only add a session when its user is in active users.',
  'Only remove a user when it has no sessions.',
  'Only add a session when its user is me.',
  'Only add a trip when its end is after its start.',
  'Only add a trip when its user\'s age is at least 18.',
  'Only add a trip when its user has a session.',
  'Only add a trip when there is a session with user equals its user.',
  'Only add a trip when the number of trips with user equals its user is less than 3.',
  'Get trips whose cost is more than their user\'s age times 2 plus 5 as dear trips.',
  'There are never two trips of the same user that overlap.',
  'Only change a user when it is me or I am active.',
  'Only change age of a user when I am in adults or there are no adults.',
  'There are never sessions with user not in active users.',
  'There are never more than 2 sessions per user.',
  'Refuse anything that leaves more than 1 session per user.',
  'Refuse anything that would break statement 38.',
  'Never remove user A.',
  'The page is called "Members".',
  'The page is about "Who is here today".',
  'The page is at "https://example.com/members".',
  'The page has the picture "https://example.com/members.png" of "a list of names".',
  'Show "Welcome".',
  'Show people here.',
  'Show the count of the counter.',
  'Show active users as a list with name and the number of sessions.',
  'Show users as a list with name, newest first.',
  'Show users as a list with name, highest age first.',
  'Show users as a list with name, sorted by name.',
  'Show a form to add a user with name and age.',
  'Show a "Sign everyone out" button to remove sessions.',
  'Each user has a checkbox for active.',
  'Each user has an input for name.',
  'Each user in active users has a "Sign out" button to remove that user\'s sessions.',
  'Each user in active users has a "Rest" button to mark that user as not active and set age of that user to 0.',
  'For example, add a user with active equals true and press "Sign out" for user 1, then there are no sessions.',
  'For example, add a session with user equals 1, then it is refused.',
  'For example, add a user and sign in as user 1 and add a session with user equals 1, then it is refused.',
  'Forget statement 4.',
  'Instead of statement 4, …',
  'Use users and active users from ./accounts.',
]

const DATE = /^\d{4}-\d\d-\d\d$/
/** Is this written as a day, and one that there is? */
const isDay = (x: string) => DATE.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x)

type Token = { raw: string; t: string; quoted?: boolean }

const TOKEN = /"[^"]*"|\d{4}-\d\d-\d\d|@[\w./-]*\w|\.{1,2}\/[\w./-]*\w|'s\b|’s\b|[A-Za-z][\w-]*|-?\d+(?:\.\d+)?|[,=]|\S/g

function tokenize(words: string): Token[] {
  const out: Token[] = []
  for (const [raw] of words.matchAll(TOKEN)) {
    if (raw.length > 1 && raw.startsWith('"')) out.push({ raw: raw.slice(1, -1), t: raw, quoted: true })
    else if (/^(a|an|the)$/.test(raw) || (!out.length && /^(A|An|The)$/.test(raw))) continue
    else out.push({ raw, t: raw.toLowerCase().replace('’', "'") })
  }
  const because = out.findIndex((x) => x.t === 'because') // reasons are for people
  const kept = because > 0 ? out.slice(0, because) : out
  while (kept.at(-1)?.t === ',') kept.pop()
  return kept
}

/** Cut a file into numbered sentences. Lines starting with # are headings and notes, and so is a # after the end of a sentence. */
export function sentences(source: string): { n: number; line: number; words: string }[] {
  const out: { n: number; line: number; words: string }[] = []
  let words = ''
  let line = 0
  source.split('\n').forEach((all, i) => {
    if (/^\s*(#|$)/.test(all)) return
    const text = all.replace(/(?<=\.)\s+#(?=(?:[^"]*"[^"]*")*[^"]*$).*$/, '')
    for (const part of text.split(/(?<=\.)\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
      if (!words) line = i + 1
      words = `${words} ${part}`.trim()
      if (/\.\s*$/.test(part)) {
        out.push({ n: out.length + 1, line, words: words.replace(/\.\s*$/, '') })
        words = ''
      }
    }
  })
  if (words) throw new ReadError(out.length + 1, line, 'this sentence never ends', 'End it with a full stop.')
  return out
}

type Verb = 'remove' | 'add' | 'mark' | 'set' | 'up' | 'down' | 'press' | 'wait' | 'sign'
const VERBS: Record<string, Verb> = {
  remove: 'remove', removes: 'remove', delete: 'remove', deletes: 'remove', end: 'remove', ends: 'remove',
  add: 'add', adds: 'add', create: 'add', creates: 'add',
  mark: 'mark', marks: 'mark', set: 'set', sets: 'set',
  increase: 'up', raise: 'up', decrease: 'down', reduce: 'down', lower: 'down', subtract: 'down',
  press: 'press', wait: 'wait', sign: 'sign',
}
const SECONDS: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400 }
const STARTS = new Set(['given', 'get', 'whenever', 'when', 'never', 'there', 'only', 'show', 'each', 'every', 'forget', 'instead', 'then'])

/** Ways to say a name: "active users", and "active user" when it is about one of them. */
const spellings = (name: string): string[][] => {
  const many = name.toLowerCase().split(' ')
  return [many, ...many.flatMap((w, i) => (singular(w) === w ? [] : [many.map((x, k) => (k === i ? singular(x) : x))]))]
}

class Reader {
  private i = 0
  private wide: Some[] = [] // what was said to be all of them
  constructor(private s: { n: number; line: number; words: string }, private toks: Token[], private spec: Spec, private open: (path: string) => Module) {}

  // ---- tokens

  private peek(k = 0) { return this.toks[this.i + k]?.t ?? '' }
  private done() { return this.i >= this.toks.length }
  private eat(...ts: string[]): boolean {
    if (!ts.every((t, k) => this.peek(k) === t)) return false
    this.i += ts.length
    return true
  }
  private eatAny(...ts: string[]): boolean { return ts.some((t) => this.eat(t)) }
  private fail(message: string, hint = ''): never { throw new ReadError(this.s.n, this.s.line, message, hint) }
  private expect(...options: string[]) {
    if (!this.eatAny(...options)) this.fail(`I expected "${options[0]}" ${this.where()}`)
  }
  private where() { return this.done() ? 'at the end' : `where it says "${this.toks.slice(this.i, this.i + 3).map((x) => x.raw).join(' ')}"` }
  /** Is this the start of something to do? "End" is, unless it is a field: "and end is after its start". */
  private verb(k: number): boolean { return Object.hasOwn(VERBS, this.peek(k)) && !['is', 'are', 'equals', '=', "'s", 'has'].includes(this.peek(k + 1)) }
  private word(what: string): string {
    const tok = this.toks[this.i]
    if (!tok || tok.quoted || !/^[a-z]/.test(tok.t)) this.fail(`I expected ${what} ${this.where()}`)
    this.i++
    return tok.t
  }

  /** How many, or which one: nothing if the next word is not a whole number. Takes the word either way. */
  private whole(): number | undefined {
    const t = this.toks[this.i++]?.t ?? ''
    return /^-?\d+$/.test(t) && Number.isSafeInteger(Number(t)) ? Number(t) : undefined
  }
  /** Parts of a whole are different in every database and language, so there are none here. */
  private numeral(): number {
    const t = this.peek()
    if (t.includes('.')) this.fail(`${t} is not a whole number, and I can only count in those`, 'Count in something smaller, such as cents or grams.')
    return this.whole() ?? this.fail(`${t} is too big a number`)
  }

  // ---- who is asking

  private asker(): Thing {
    if (!this.spec.me) this.fail('I don\'t know who "I" and "me" are yet', 'First append something like "Given the signed-in user as me."')
    return this.spec.things.get(this.spec.me.thing)!
  }

  /** "I am an admin", "I am in admins", "I have no debts", "my age is at least 18", "I am signed in" */
  private aboutMe(who?: Thing): Pred[] {
    const t = this.asker()
    if (this.peek() === 'my') {
      if (["'s", 'times', 'plus', 'minus'].includes(this.peek(2))) return [{ op: 'is', test: this.measure(this.sum(who), who) }]
      this.i++
      const is = this.compare(t, who)
      if (!('value' in is) || 'lit' in is.value) return [{ op: 'me', is }]
      return [{ op: 'is', test: { op: is.op, of: [{ get: is.field, of: { var: 'me' } }, exprOf(is.value, this.self(), this.spec.ones)] } }]
    }
    this.expect('i')
    if (this.eat('have')) return this.has(t, who, 'id', 'me').map((is) => (is.op === 'is' ? is : { op: 'me', is }))
    this.expect('am')
    if (this.eat('signed', 'in') || this.eat('signed-in')) return [{ op: 'me' }]
    const not = this.peek(1) === 'in' && this.eat('not')
    if (!this.eat('in')) return [{ op: 'me', is: this.state(t) }]
    const set = this.setName()
    if (thingOf(this.spec, set) !== t) this.fail(`I am a ${t.name}, so I can't be in ${set}`)
    return [{ op: 'me', is: { field: 'id', op: not ? 'notin' : 'in', set } }]
  }

  // ---- names

  private thing(name: string): Thing | undefined {
    const t = this.spec.things.get(singular(name)) ?? this.spec.things.get(name)
    if (t) this.mayUse(t.plural)
    return t
  }

  /** A name from another file can be used once this file says so, so every borrowed name has a source. */
  private mayUse(name: string) {
    const from = this.spec.owner.get(name)
    if (from && !this.spec.visible.has(name)) this.fail(`"${name}" belongs to ${from}.given, and this file doesn't say it uses it`, `Append "Use ${name} from ./${from}." before this.`)
  }

  private thingNamed(what: string): Thing {
    const w = this.word(what)
    const known = this.thing(w)
    if (known) return known
    return this.newThing(singular(w), plural(singular(w)))
  }
  private newThing(name: string, many: string): Thing {
    if (['a', 'an', 'the'].includes(name)) this.fail(`"${name}" is not a name`, 'Say what it is, such as "a user".')
    this.unsaid(many)
    const t: Thing = { name, plural: many, fields: [], inferred: true, at: {} }
    this.spec.things.set(name, t)
    return t
  }

  private named(names: Iterable<string>, exact = false): string | undefined {
    for (const v of [...names].sort((a, b) => b.length - a.length))
      for (const words of exact ? [v.toLowerCase().split(' ')] : spellings(v)) if (this.eat(...words)) return v
  }

  /** A view or a thing, by its plural or singular name. The longest name wins. */
  /** "active user", for one of active users. */
  private oneOf(): string {
    for (const [name, v] of this.spec.views) {
      const { name: one, plural: many } = thingOf(this.spec, v.of.from)
      if (this.eat(...name.replace(new RegExp(`\\b${many}\\b`), one).split(' '))) return this.mayUse(name), name
    }
    return this.setName()
  }
  private setName(): string {
    const view = this.named(this.spec.views.keys())
    if (view) return this.mayUse(view), view
    return this.thingNamed('the name of a set').plural
  }

  private freshName(): string {
    const parts: string[] = []
    while (!this.done() && ![',', 'and'].includes(this.peek())) parts.push(this.toks[this.i++]!.raw)
    if (!parts.length) this.fail('I expected a name after "as"')
    return parts.join(' ')
  }

  private field(t: Thing, name: string, guess: () => Field): Field {
    const known = t.fields.find((f) => f.name === name)
    if (known) return known
    if (!t.inferred) {
      const has = t.fields.map((f) => f.name).join(', ') || 'nothing yet'
      this.fail(`a ${t.name} has no "${name}"`, `It has: ${has}. To add one, append "A ${t.name} has a ${name}."`)
    }
    const f = guess()
    t.fields.push(f)
    t.at[f.name] = this.s.n
    return f
  }

  // ---- values and conditions

  /** "the product of that order" is another way to say "that order's product". */
  private turn() {
    if (this.peek(1) !== 'of' || this.peek(2) !== 'that' || !this.toks[this.i + 3]) return
    const [field, , that, thing] = this.toks.slice(this.i, this.i + 4)
    this.toks.splice(this.i, 4, that!, thing!, { raw: "'s", t: "'s" }, field!)
  }

  private value(who?: Thing, f?: Field): Value {
    this.turn()
    if (['my', 'their', 'number'].includes(this.peek()) && !this.done()) {
      const e = this.sum(who)
      return this.same && 'get' in e && 'var' in e.of && e.of.var === 'row' ? { its: e.get } : { calc: e }
    }
    const v = this.simple(who, f)
    if ('its' in v && this.peek() === "'s") { // "that order's product's price"
      const e = { get: v.its, of: { var: this.self() } }
      return { calc: this.sum(who, undefined, this.path(e, who)) }
    }
    return ['times', 'plus', 'minus'].includes(this.peek()) && this.counts(exprOf(v, this.self(), this.spec.ones), who) ? { calc: this.sum(who, undefined, exprOf(v, this.self(), this.spec.ones)) } : v
  }
  private simple(who?: Thing, f?: Field): Value {
    const tok = this.toks[this.i]
    if (!tok) this.fail('I expected a value at the end')
    if (tok.t === 'empty' && f?.type !== 'choice') { this.i++; return { lit: '' } }
    if (tok.quoted) { this.i++; return { lit: tok.raw } }
    if (DATE.test(tok.t)) { this.i++; return { lit: tok.t } }
    if (/^-?\d/.test(tok.t)) return { lit: this.numeral() }
    if (this.eat('true')) return { lit: true }
    if (this.eat('false')) return { lit: false }
    if (this.eat('that') || (this.peek() === 'its' && this.eat('its'))) {
      if (!who) this.fail('"that" has nothing to refer to here')
      if (this.toks[this.i - 1]!.t === 'its') return { its: this.word('a field') }
      const named = singular(this.word('what "that" refers to'))
      if (named !== who.name) this.fail(`"that ${named}" is unclear: this sentence is about a ${who.name}`)
      return this.eat("'s") ? { its: this.word('a field') } : { its: 'id' }
    }
    if (this.eat('me')) return this.asker(), { named: 'me' }
    const one = this.named(this.spec.ones.map((o) => o.name), true)
    if (one) return this.mayUse(one), { named: one }
    if (/^\d+$/.test(this.peek(1)) && this.spec.things.has(tok.t)) { this.i++; return { lit: this.numeral() } } // "user 1"
    return { lit: this.word('a value') } // one of a fixed set of choices, checked against the field
  }

  private typeOf(name: string, v: Value, who?: Thing): Field {
    if ('named' in v) return { name, type: 'ref', to: v.named === 'me' ? this.asker().name : this.spec.ones.find((o) => o.name === v.named)!.thing }
    if ('its' in v) {
      if (v.its === 'id') return { name, type: 'ref', to: who!.name }
      const f = who!.fields.find((x) => x.name === v.its)
      if (!f) this.fail(`a ${who!.name} has no "${v.its}"`)
      return { ...f, name }
    }
    if ('calc' in v) return { ...(kindOf(this.spec, v.calc, this.env(who)) ?? { type: 'number' }), name } as Field
    if (DATE.test(String(v.lit))) return { name, type: 'date' }
    return { name, type: typeof v.lit === 'boolean' ? 'flag' : typeof v.lit === 'number' ? 'number' : 'text' }
  }

  private checkValue(f: Field, v: Value, who?: Thing) {
    const its = this.same ? this.row : who
    if ('its' in v && v.its !== 'id' && its) this.field(its, v.its, () => ({ ...f, name: v.its })) // it has one too, of the same kind
    const kind: Kind | undefined = 'calc' in v ? kindOf(this.spec, v.calc, this.env(who)) : 'its' in v && v.its !== 'id' ? its?.fields.find((x) => x.name === v.its) : undefined
    if (kind && (kind.type !== f.type || (f.type === 'ref' && kind.to !== (f as Kind).to))) this.fail(`${f.name} is a ${f.type === 'ref' ? f.to : f.type}, and this is a ${kind.type === 'ref' ? kind.to : kind.type}`)
    if ('named' in v && v.named === 'me' && !(f.type === 'ref' && f.to === this.asker().name)) this.fail(`${f.name} can't be me`, `I am a ${this.asker().name}.`)
    if (!('lit' in v)) return
    const ok =
      f.type === 'flag' ? typeof v.lit === 'boolean'
      : f.type === 'number' ? typeof v.lit === 'number'
      : f.type === 'choice' ? f.options.includes(String(v.lit))
      : f.type === 'text' ? typeof v.lit === 'string'
      : f.type === 'date' ? v.lit === '' || isDay(String(v.lit))
      : typeof v.lit === 'number'
    if (!ok) this.fail(`${f.name} can't be ${JSON.stringify(v.lit)}`, f.type === 'choice' ? `It can be ${f.options.join(', ')}.` : `It is a ${f.type}.`)
  }

  /** "active", "not active", "inactive", or one of the choices: "paid" for an order whose status is paid. */
  private state(t: Thing): { field: string; op: 'eq' | 'ne'; value: { lit: Lit } } {
    const not = this.eat('not')
    const w = this.word('a flag')
    const flag = (name: string) => t.fields.some((f) => f.name === name && f.type === 'flag')
    if (!flag(w)) {
      if (w.startsWith('in') && flag(w.slice(2))) return { field: w.slice(2), op: 'eq', value: { lit: not } }
      const choices = t.fields.filter((f) => f.type === 'choice' && f.options.includes(w))
      if (choices.length > 1) this.fail(`"${w}" could be the ${choices.map((f) => f.name).join(' or the ')}`, `Say which, such as "${choices[0]!.name} equals ${w}".`)
      if (choices[0]) return { field: choices[0].name, op: not ? 'ne' : 'eq', value: { lit: w } }
    }
    if (this.field(t, w, () => ({ name: w, type: 'flag' })).type !== 'flag') this.fail(`a ${t.name}'s ${w} is not something that is on or off`)
    return { field: w, op: 'eq', value: { lit: !not } }
  }

  /** The field that says which one something belongs to: a loan's book. */
  private back(of: Thing, to: Thing): string { return this.backs(of, to, false)[0]! }

  private backs(of: Thing, to: Thing, many: boolean): string[] {
    const refs = of.fields.filter((f) => f.type === 'ref' && f.to === to.name)
    if (refs.length > 1 && !many) this.fail(`a ${of.name} belongs to a ${to.name} in more than one way: ${refs.map((f) => f.name).join(', ')}`)
    if (refs.length) return refs.map((f) => f.name)
    if (!of.inferred) this.fail(`I don't know how a ${to.name} has ${of.plural}`, `Say who they belong to: "A ${of.name} belongs to a ${to.name}."`)
    of.fields.push({ name: to.name, type: 'ref', to: to.name })
    of.at[to.name] = this.s.n
    return [to.name]
  }

  /** "it has no sessions", "its person has a membership in its room": what `field` of the row says has it. */
  private has(t: Thing, who?: Thing, field = 'id', whose: 'row' | 'me' = 'row'): Pred[] {
    const not = this.eat('no')
    this.eat('any')
    const set = this.setName()
    const u = thingOf(this.spec, set)
    const by = this.backs(u, t, not)
    const more: Expr[] = []
    if (['in', 'for', 'at', 'on'].includes(this.peek())) {
      const link = this.toks[this.i++]!.t
      const v = exprOf(this.value(who), this.self(), this.spec.ones)
      const kind = kindOf(this.spec, v, this.env(who))
      const to = this.spec.things.get(kind && 'to' in kind ? kind.to ?? '' : '')
      if (!to) this.fail(`I expected one of something after "${link}"`)
      more.push({ op: 'eq', of: [{ get: this.back(u, to), of: { var: this.nested() } }, v] })
    }
    if (this.startsPreds()) more.push(...this.inner(u, who))
    if (!more.length) return by.map((b) => ({ field, op: not ? 'notin' : 'in', set, by: b }))
    return by.map((b) => this.exists(set, [{ op: 'eq', of: [{ get: b, of: { var: this.nested() } }, { get: field, of: { var: whose } }] }, ...more], not))
  }

  // ---- anything that has to be worked out

  private row?: Thing // what the conditions being read are about
  private same = false // whether that is also what the sentence is about, so "its" and "their" are one
  private names: Record<string, Thing> = {} // the ones that "there is a …" and "the number of …" are looking at
  private self(): 'row' | 'it' { return this.same ? 'row' : 'it' }
  private env(who?: Thing) { return { ...this.names, row: this.row, it: this.same ? this.row : who } }
  private nested(): string { return 'abcdefghijklmnopqrstuvwxyz'[Object.keys(this.names).length]! }

  /** Conditions about a thing, in a sentence that is about nothing else. */
  private about(t: Thing): Pred[] {
    const was = this.same
    this.same = true
    try { return this.preds(t, t) } finally { this.same = was }
  }

  private exists(set: string, conds: Expr[], not: boolean): Pred {
    const as = this.nested()
    const [c] = conds
    if (conds.length === 1 && this.same && c && 'op' in c && c.op === 'eq') { // the short way to say it
      const [a, b] = c.of
      if ('get' in a && 'get' in b && 'var' in a.of && a.of.var === as && 'var' in b.of && b.of.var === 'row') return { field: b.get, op: not ? 'notin' : 'in', set, ...(a.get === 'id' ? {} : { by: a.get }) }
    }
    const some: Expr = { some: set, as, where: conds.length === 1 ? c! : { op: 'and', of: conds } }
    return { op: 'is', test: not ? { op: 'not', of: [some] } : some }
  }

  /** "with user equals its user and age at least 18", about the ones being looked through. "Its" is still what the sentence is about. */
  private inner(u: Thing, who?: Thing): Expr[] {
    const as = this.nested()
    const out: Expr[] = []
    this.eatAny('with', 'whose', 'where', 'that', 'which', 'who')
    this.names[as] = u
    do {
      if (['is', 'are'].includes(this.peek())) { // "that is active"
        this.i++
        const s = this.state(u)
        out.push({ op: s.op, of: [{ get: s.field, of: { var: as } }, s.value] })
      } else out.push(this.measure(this.sum(who, as), who))
    } while (this.peek() === 'and' && !['its', 'it', 'their', 'they', 'that', 'there', 'i', 'my', 'number'].includes(this.peek(1)) && !this.verb(1) && !STARTS.has(this.peek(1)) && this.eat('and'))
    delete this.names[as]
    return out
  }

  /** The rest of a comparison, after its left side. */
  private measure(left: Expr, who?: Thing): Expr {
    if (!this.eatAny('equals', '=')) this.eatAny('is', 'are')
    if (this.eat('divisible', 'by')) {
      const by = this.whole()
      if (!by || by < 1) this.fail('I expected a whole number after "divisible by"')
      return { op: 'divides', by, of: [left] }
    }
    const not = this.peek(1) === 'in' && this.eat('not')
    if (this.eat('in')) {
      const some: Expr = { some: this.setName(), as: this.nested(), where: { op: 'eq', of: [{ get: 'id', of: { var: this.nested() } }, left] } }
      return not ? { op: 'not', of: [some] } : some
    }
    const op = this.how()
    const kind = kindOf(this.spec, left, this.env(who))
    const v = this.value(who, kind && ({ ...kind, name: 'it' } as Field))
    this.ordered(op, kind)
    if (kind) this.checkValue({ ...kind, name: 'get' in left ? left.get : 'this' } as Field, v, who)
    return { op, of: [left, exprOf(v, this.self(), this.spec.ones)] }
  }

  private ordered(op: Compare, kind: Kind | undefined) {
    if (op !== 'eq' && op !== 'ne' && kind && ['flag', 'choice', 'ref'].includes(kind.type)) this.fail('only numbers, dates and text come before or after each other')
  }
  private how(): Compare {
    const not = this.eat('not')
    const op = this.eat('more', 'than') || this.eat('after') ? 'gt' : this.eat('less', 'than') || this.eat('before') ? 'lt'
      : this.eat('at', 'least') || this.eat('on', 'or', 'after') ? 'ge' : this.eat('at', 'most') || this.eat('on', 'or', 'before') ? 'le' : not ? 'ne' : 'eq'
    if (not && op !== 'ne') this.fail('"not more than" is easy to misread', 'Say "at most" or "at least".')
    return op
  }

  /** `bare` is whose field a word by itself is. */
  private sum(who?: Thing, bare?: string, first?: Expr): Expr {
    const product = (x: Expr): Expr => { while (this.counts(x, who) && this.eat('times')) x = this.numbers('times', x, this.factor(who, bare), who); return x }
    let out = product(first ?? this.factor(who, bare))
    for (;;) {
      if (!this.counts(out, who) && !this.names.a && /^(times|plus|minus)$/.test(this.peek())) this.fail(`"${this.peek()}" needs a number on both sides`)
      if (!this.counts(out, who)) return out // so "with room equals its room times 2" doubles how many there are
      const op = this.eat('plus') ? 'plus' : this.eat('minus') ? 'minus' : undefined
      if (!op) return out
      out = this.numbers(op, out, product(this.factor(who, bare)), who)
    }
  }
  private counts(e: Expr, who?: Thing): boolean { return kindOf(this.spec, e, this.env(who))?.type === 'number' }
  private numbers(op: 'plus' | 'minus' | 'times', a: Expr, b: Expr, who?: Thing): Expr {
    for (const x of [a, b]) if (kindOf(this.spec, x, this.env(who))?.type !== 'number') this.fail(`"${op}" needs a number on both sides`)
    return { op, of: [a, b] }
  }

  private factor(who?: Thing, bare?: string): Expr {
    if (this.eat('number', 'of')) {
      const set = this.setName()
      const as = this.nested()
      const conds = this.startsPreds() ? this.inner(thingOf(this.spec, set), who) : []
      return { count: set, as, where: conds.length === 1 ? conds[0]! : { op: 'and', of: conds } }
    }
    if (/^-?\d/.test(this.peek())) return { lit: this.numeral() }
    const root = this.eat('its') ? this.self() : this.eat('their') ? 'row' : this.eat('my') ? (this.asker(), 'me') : undefined
    if (root) return this.path({ get: this.word('a field'), of: { var: root } }, who)
    if (this.peek() === 'that') {
      const e = exprOf(this.simple(who), this.self(), this.spec.ones)
      return 'get' in e ? this.path(e, who) : e
    }
    if (!bare) this.fail(`I expected a number, or a field such as "its price" ${this.where()}`)
    return this.path({ get: this.word('a field'), of: { var: bare } }, who)
  }

  /** The rest of "room's size", following each link to what it points at. */
  private path(e: Extract<Expr, { get: string }>, who?: Thing): Expr {
    const env = this.env(who)
    const t = looks({ ...this.spec }, e.of, { ...env, me: this.spec.me && this.spec.things.get(this.spec.me.thing) }, () => {})
    if (!t) this.fail(`I don't know whose ${e.get} this is`)
    const next = this.eat("'s") ? this.word('a field') : undefined
    const f: Kind | undefined = e.get === 'id' ? undefined : this.field(t, e.get, () => (next ? { name: e.get, type: 'ref', to: this.linked(e.get) } : { name: e.get, type: 'number' }))
    if (!next) return e
    if (f?.type !== 'ref' || !f.to) this.fail(`a ${t.name}'s ${e.get} is not another thing, so it has no ${next}`)
    return this.path({ get: next, of: { find: this.spec.things.get(f.to)!.plural, id: e } }, who)
  }
  private linked(name: string): string { return this.spec.things.get(name)?.name ?? this.fail(`I don't know what a ${name} is`, `Say it first, such as "A ${name} has a name."`) }

  /** One condition. Having none of something can take several, one for each way of belonging. */
  private pred(t: Thing, who?: Thing): Pred[] {
    if (this.peek() === 'my' || (this.peek() === 'i' && ['am', 'have'].includes(this.peek(1)))) return this.aboutMe(who)
    if (this.peek() === 'where' && this.peek(1) === 'there') this.i++
    if (this.eat('there', 'are') || this.eat('there', 'is')) {
      const not = this.eat('no')
      const other = this.eatAny('another', 'other')
      const set = this.setName()
      const u = thingOf(this.spec, set)
      if (other && u !== t) this.fail(`a ${t.name} is not one of ${set}, so there is no "other" one`)
      const conds: Expr[] = other ? [{ op: 'ne', of: [{ get: 'id', of: { var: this.nested() } }, { get: 'id', of: { var: 'row' } }] }] : []
      if (this.startsPreds()) conds.push(...this.inner(u, who))
      if (!conds.length) return not ? [{ op: 'none', set }] : [{ op: 'is', test: { some: set, as: this.nested(), where: { op: 'and', of: [] } } }]
      return [this.exists(set, conds, not)]
    }
    if (this.eat('it', 'belongs', 'to', 'me')) return [{ field: this.back(t, this.asker()), op: 'eq', value: { named: 'me' } }]
    const not = this.eat('it', 'is', 'not', 'me')
    if (not || this.eat('it', 'is', 'me')) {
      if (this.asker() !== t) this.fail(`a ${t.name} can't be me`, `Say who it belongs to, such as "its owner is me".`)
      return [{ field: 'id', op: not ? 'ne' : 'eq', value: { named: 'me' } }]
    }
    if (this.eat('with', 'no')) { this.i--; return this.has(t, who) }
    if (['that', 'which', 'who', 'it'].includes(this.peek()) && ['has', 'have'].includes(this.peek(1))) { this.i += 2; return this.has(t, who) }
    if (['its', 'whose'].includes(this.peek()) && ['has', 'have'].includes(this.peek(2))) { // "its person has a membership in its room"
      this.i++
      const name = this.word('a field')
      this.i++
      const f = this.field(t, name, () => ({ name, type: 'ref', to: this.linked(name) }))
      if (f.type !== 'ref') this.fail(`a ${t.name}'s ${name} is not another thing, so it can't have any`)
      return this.has(this.spec.things.get(f.to)!, who, name)
    }
    return [this.compare(t, who)]
  }

  private compare(t: Thing, who?: Thing): Pred {
    if (this.eatAny('that', 'which', 'who', 'it')) {
      this.expect('is', 'are')
      const not = this.peek() === 'not' && this.peek(1) === 'in' && this.eat('not')
      if (this.eat('in')) return { field: 'id', op: not ? 'notin' : 'in', set: this.setName() }
      return this.state(t)
    }
    this.eatAny('with', 'whose', 'where')
    const at = this.i
    const lead = this.eatAny('its', 'their')
    const long = ["'s", 'times', 'plus', 'minus'].includes(this.peek(1)) || (this.peek(1) === 'is' && this.peek(2) === 'divisible')
    if (long || this.peek() === 'number' && this.peek(1) === 'of') {
      if (lead) this.i = at
      return { op: 'is', test: this.measure(this.sum(who, 'row'), who) }
    }
    const name = this.word('a field')
    if (!this.eatAny('equals', '=')) this.eatAny('is', 'are')
    const not = this.peek(1) === 'in' && this.eat('not')
    if (this.eat('in')) {
      const set = this.setName()
      if (name !== 'id') {
        const of = thingOf(this.spec, set).name
        const f = this.field(t, name, () => ({ name, type: 'ref', to: of }))
        if (f.type !== 'ref' || f.to !== of) this.fail(`a ${t.name}'s ${name} is not a ${of}, so it can't be in ${set}`)
      }
      return { field: name, op: not ? 'notin' : 'in', set }
    }
    const op = this.how()
    const value = this.value(who, t.fields.find((f) => f.name === name))
    this.ordered(op, name === 'id' ? { type: 'ref', to: t.name } : t.fields.find((f) => f.name === name))
    if (name !== 'id') this.checkValue(this.field(t, name, () => this.typeOf(name, value, who)), value, who)
    else if ('lit' in value && typeof value.lit !== 'number') this.fail(`id can't be ${JSON.stringify(value.lit)}`, 'It is a number.')
    return { field: name, op, value }
  }

  private preds(t: Thing, who?: Thing): Pred[] {
    const was = this.row
    this.row = t
    try { return this.someone(this.conditions(t, who)) } finally { this.row = was }
  }
  /** "There is no … with owner equals me" would be so for nobody, so it also asks for someone to be signed in. */
  private someone(ps: Pred[]): Pred[] {
    const lacks = (p: Pred): boolean => p.op === 'is' && 'op' in p.test && p.test.op === 'not' && asks({ views: new Map() }, p.test)
    if (ps.some((p) => p.op === 'any' && p.of.some(lacks))) this.fail('nobody has nothing, so this would let in anyone who is not signed in', 'Say this in a sentence of its own, without "or".')
    const out = ps.flatMap((p): Pred[] => (lacks(p) ? [{ op: 'me' }, p] : [p]))
    return out.filter((p, i) => p.op !== 'me' || p.is || out.findIndex((q) => q.op === 'me' && !q.is) === i)
  }
  private conditions(t: Thing, who?: Thing): Pred[] {
    const out = this.pred(t, who)
    const more = () => this.peek() === 'and' && !this.verb(1) && (!STARTS.has(this.peek(1)) || (this.peek(1) === 'there' && ['is', 'are'].includes(this.peek(2))))
    const mixed = (): never => this.fail('"and" and "or" together can be read in two ways', 'Name one part first with "Get … as …", or say it in two sentences.')
    if (this.peek() === 'or') {
      const of = [...out]
      while (this.eat('or')) of.push(...this.pred(t, who).flatMap((p, _, all) => (all.length > 1 ? mixed() : [p])))
      if (out.length > 1 || more()) mixed()
      return [{ op: 'any', of }]
    }
    while (more()) {
      this.eat('and')
      out.push(...this.pred(t, who))
    }
    if (this.peek() === 'or') mixed()
    return out
  }

  private startsPreds() {
    return ['with', 'whose', 'where'].includes(this.peek()) || (['that', 'which', 'who'].includes(this.peek()) && ['is', 'are', 'has', 'have'].includes(this.peek(1)))
  }

  private some(who?: Thing): Some {
    this.eatAny('every', 'all', 'any')
    this.turn()
    const it = (field: string): Pred[] => [{ field: 'id', op: 'eq', value: { its: field } }]
    if (who && this.eatAny('it', 'them')) return { from: who.plural, where: it('id') }
    if (this.peek() === 'that') {
      const v = this.value(who)
      if (!('its' in v)) this.fail('"that" has nothing to refer to here')
      if (v.its === 'id') return { from: who!.plural, where: it('id') }
      const f = who!.fields.find((x) => x.name === v.its)
      if (f?.type === 'ref') return { from: this.spec.things.get(f.to)!.plural, where: it(f.name) }
      let owned = this.thing(v.its) // "that user's sessions"
      if (!owned && singular(v.its) !== v.its) owned = this.newThing(singular(v.its), v.its)
      if (!owned) this.fail(`I don't know how a ${who!.name} has "${v.its}"`, `Say who they belong to: "A ${singular(v.its)} belongs to a ${who!.name}."`)
      return { from: owned.plural, where: [{ field: this.back(owned, who!), op: 'eq', value: { its: 'id' } }] }
    }
    const from = this.setName()
    if (/^\d+$/.test(this.peek())) return { from, where: [{ field: 'id', op: 'eq', value: { lit: this.numeral() } }] } // "user 1"
    return { from, where: !this.startsPreds() ? [] : who ? this.preds(thingOf(this.spec, from), who) : this.about(thingOf(this.spec, from)) }
  }

  /** What something is done to. "The member" is one of them, and never all there are: it's what this is about, or the one that belongs with it. */
  private affected(who?: Thing): Some {
    this.turn()
    const all = ['every', 'all'].includes(this.peek())
    if (all || ['any', 'it', 'them', 'that'].includes(this.peek())) {
      const x = this.some(who)
      if (all) this.wide.push(x)
      return x
    }
    const at = this.i
    const f = who?.fields.find((x) => x.name === this.peek()) // "the owner"
    const named = f && this.named(this.spec.views.keys())
    this.i = at
    if (f?.type === 'ref' && !named && !this.spec.things.has(f.name)) return this.i++, { from: this.spec.things.get(f.to)!.plural, where: [{ field: 'id', op: 'eq', value: { its: f.name } }] }
    const from = this.setName()
    const said = this.toks.slice(at, this.i).map((x) => x.t).join(' ')
    this.i = at
    const x = this.some(who)
    const t = thingOf(this.spec, from)
    // Do the conditions say which one it is, by what else is known here or by something like its name?
    const picked = x.where.some((p) => /"(its|named)":|"op":"me"|"var":"(it|me)"/.test(canonical(p)) || (p.op === 'eq' && 'lit' in p.value && typeof p.value.lit !== 'boolean' && t.fields.find((y) => y.name === p.field)?.type !== 'choice'))
    if (said === from.toLowerCase() || t.single || picked || !(this.done() || ['and', ',', 'to', 'as', 'by', 'from'].includes(this.peek()))) return x
    const only = (field: string, its: string): Some => ({ from, where: [{ field, op: 'eq', value: { its } }, ...x.where] })
    if (t === who) return only('id', 'id')
    const has = who?.fields.filter((y) => y.type === 'ref' && y.to === t.name) ?? []
    if (has.length === 1) return only('id', has[0]!.name)
    const back = t.fields.filter((y) => y.type === 'ref' && y.to === who?.name)
    const ways = (has.length ? has.map((y) => `"that ${who!.name}'s ${y.name}"`) : back.map((y) => `"${from} with ${y.name} equals that ${who!.name}"`)).join(' or ')
    this.fail(`${!who || (!has.length && back.length) ? (who ? `a ${who.name} can have many ${t.plural}` : `there can be many ${t.plural}`) : `a ${who.name} belongs to ${has.length ? 'more than one' : 'no'} ${t.name}`}, so I don't know which one "the ${said}" is`,
      has.length ? `Say ${ways}.` : ways ? `Say ${ways}, or "all ${from}".` : `To mean all of them, say "all ${from}".`)
  }

  // ---- effects

  private effect(who?: Thing): Effect {
    const word = this.word('something to do')
    const verb = Object.hasOwn(VERBS, word) ? VERBS[word] : undefined
    if (!verb || verb === 'press' || verb === 'wait' || verb === 'sign') { this.i--; this.fail(`I don't know how to do this ${this.where()}`, 'I can remove, add, mark, set, increase and decrease.') }
    if (verb === 'remove') return { do: 'remove', which: this.affected(who) }
    if (verb === 'up' || verb === 'down') { // "increase count of X by 1", "subtract 1 from count of X"
      const first = /^-?\d/.test(this.peek()) ? this.value(who) : undefined
      if (first) this.expect('from', 'to')
      const change = this.amount(verb, who)
      return { ...change, value: first ?? (this.eat('by') ? this.each(thingOf(this.spec, change.which.from), () => this.numeric(who)) : { lit: 1 }) }
    }
    if (verb === 'add' && /^\d/.test(this.peek())) { // "add 1 to count of X"
      const value = this.value(who)
      this.expect('to')
      return { ...this.amount('up', who), value }
    }
    if (verb === 'add') {
      const t = this.thingNamed('a thing to add')
      if (!this.eatAny('for')) return { do: 'add', thing: t.name, with: this.withs(t, who) }
      this.expect('each', 'every') // "add a reading for each city"
      this.eat('of')
      const each = this.oneOf()
      const u = thingOf(this.spec, each)
      const links = t.fields.filter((f) => f.type === 'ref' && f.to === u.name)
      const more = this.each(u, () => this.withs(t, who))
      return { do: 'add', thing: t.name, with: { ...(links.length === 1 || t.inferred ? { [this.back(t, u)]: { calc: { get: 'id', of: { var: 'row' } } } } : {}), ...more }, each }
    }
    if (verb === 'mark') {
      const which = this.affected(who)
      this.expect('as')
      const s = this.state(thingOf(this.spec, which.from))
      if (s.op === 'ne') this.fail(`"not ${s.value.lit}" leaves open what it should be instead`)
      return { do: 'set', which, field: s.field, value: s.value }
    }
    const field = this.word('a field')
    this.expect('of')
    const which = this.affected(who)
    this.expect('to')
    const t = thingOf(this.spec, which.from)
    return this.each(t, () => {
      const value = this.value(who, t.fields.find((f) => f.name === field))
      this.checkValue(this.field(t, field, () => this.typeOf(field, value, who)), value, who)
      if ('calc' in value && 'op' in value.calc && (value.calc.op === 'plus' || value.calc.op === 'minus')) { // "their count plus 1" is counting up
        const [a, b] = value.calc.of
        if (canonical(a) === canonical({ get: field, of: { var: 'row' } })) return { do: 'set', which, field, value: 'lit' in b ? b : 'get' in b && 'var' in b.of && b.of.var === 'it' ? { its: b.get } : { calc: b }, how: value.calc.op === 'plus' ? 'up' as const : 'down' as const }
      }
      return { do: 'set', which, field, value }
    })
  }

  /** While reading an amount for each of these, "their" is the one it is for. */
  private each<T>(t: Thing, read: () => T): T {
    const was = this.row
    this.row = t
    try { return read() } finally { this.row = was }
  }
  private numeric(who?: Thing): Value {
    const v = this.value(who)
    const type = 'calc' in v ? kindOf(this.spec, v.calc, this.env(who))?.type : 'lit' in v ? typeof v.lit : 'its' in v ? who!.fields.find((f) => f.name === v.its)?.type : 'thing'
    if (type !== 'number') this.fail('I can only count up and down by a number')
    return v
  }

  private amount(how: 'up' | 'down', who?: Thing) {
    const field = this.word('a field')
    this.expect('of')
    const which = this.affected(who)
    const f = this.field(thingOf(this.spec, which.from), field, () => ({ name: field, type: 'number' }))
    if (f.type !== 'number') this.fail(`${field} is not a number`)
    return { do: 'set' as const, which, field, how }
  }

  private withs(t: Thing, who?: Thing): Record<string, Value> {
    const out: Record<string, Value> = {}
    if (!this.eat('with')) return out
    do {
      const name = this.word('a field')
      if (!this.eatAny('equals', '=')) this.expect('is')
      const v = this.value(who, t.fields.find((f) => f.name === name))
      this.checkValue(this.field(t, name, () => this.typeOf(name, v, who)), v, who)
      out[name] = v
    } while (['and', ','].includes(this.peek()) && !this.verb(1) && !this.peek(1).startsWith('@') && !STARTS.has(this.peek(1)) && !(this.peek() === ',' && this.peek(1) === 'and' && this.verb(2)) && ++this.i)
    return out
  }

  private effects(who?: Thing): Effect[] {
    const out = [this.effect(who)]
    while (!this.done()) {
      if (!this.eat(',', 'and') && !this.eatAny('and', ',')) this.fail(`I lost the thread ${this.where()}`)
      out.push(this.effect(who))
    }
    return out
  }

  private length(): number | undefined { // "5 minutes", "minute"
    const at = this.i
    const many = /^\d+$/.test(this.peek()) ? this.whole() ?? 0 : 1
    const unit = SECONDS[singular(this.peek())]
    if (typeof unit === 'number' && many >= 1 && many <= 1e8) return this.i++, many * unit
    this.i = at
  }

  // ---- sentences

  private clauses(): Meaning[] {
    const out: Meaning[] = []
    let mode = 'given'
    do {
      if (this.eat('given')) mode = 'given'
      else if (this.eat('get')) mode = 'get'
      if (mode === 'given' && this.toks.slice(this.i).findIndex((x) => x.t === 'from') === this.nameLength()) {
        const at = this.i
        const t = this.thingNamed('a thing')
        this.i = at
        const name = this.toks.slice(at, (this.i = at + this.nameLength())).map((x) => x.raw).join(' ')
        this.expect('from')
        const src = this.toks[this.i++]
        if (!src?.t.startsWith('@')) this.fail('I expected where they come from, such as @db.users')
        out.push({ kind: 'source', thing: t.name, name, from: src.raw })
        continue
      }
      if (mode === 'get' && this.startsNumber()) {
        out.push(this.number())
        continue
      }
      const which = this.some()
      this.expect('as')
      const name = this.freshName()
      const [p] = which.where
      if (mode === 'given' && which.where.length === 1 && p!.op === 'eq' && p!.field === 'id' && 'value' in p! && 'lit' in p!.value) {
        const one = { kind: 'one' as const, name, thing: thingOf(this.spec, which.from).name, id: Number(p!.value.lit) }
        out.push(one)
        this.spec.ones.push({ ...one, n: this.s.n })
      } else {
        const view = { kind: 'view' as const, name: name.toLowerCase(), of: which }
        this.free(view.name)
        if (this.madeFrom(which).has(view.name)) this.fail(`"${view.name}" would be made from itself`, 'Choose another name here.')
        out.push(view)
        this.spec.views.set(view.name, { ...view, n: this.s.n })
      }
    } while (this.eat(',', 'and') || this.eatAny(',', 'and'))
    return out
  }

  /** Every set that has to be known before this one is, however far back. */
  private madeFrom(of: Some, out = new Set<string>()): Set<string> {
    for (const set of setsIn(of)) if (!out.has(set)) { out.add(set); const view = this.spec.views.get(set); if (view) this.madeFrom(view.of, out) }
    return out
  }

  /** Can this name be given to something? */
  private free(name: string) {
    this.unsaid(name)
    for (const t of this.spec.things.values()) if (t.plural === name) this.fail(`"${name}" already means every ${t.name}`, 'Choose another name here.')
  }
  private unsaid(name: string) {
    const old = this.spec.views.get(name) ?? this.spec.numbers.get(name)
    if (old) this.fail(`"${name}" already means something (statement ${old.n})`, typeof old.n === 'number' ? `To change it, append "Instead of statement ${old.n}, …".` : 'Choose another name here.')
  }

  private startsNumber() { return (this.peek() === 'number' && this.peek(1) === 'of') || this.peek() === 'total' }

  /** "number of left todos as items left", "total price times quantity of lines as total to pay" */
  private number(): Extract<Meaning, { kind: 'number' }> {
    const sum: string[] = []
    if (!this.eat('number')) {
      this.expect('total')
      do { sum.push(this.word('a field')) } while (this.eat('times'))
    }
    this.expect('of')
    const at = this.i
    const of = this.some()
    for (const f of sum) if (this.field(thingOf(this.spec, of.from), f, () => ({ name: f, type: 'number' })).type !== 'number') this.fail(`${f} is not a number, so it has no total`)
    const said = this.toks.slice(at, this.i).map((x) => x.t).join(' ')
    const name = this.eat('as') ? this.freshName().toLowerCase() : `${sum.length ? `total ${sum.join(' times ')}` : 'number'} of ${said}`
    this.free(name)
    const m = { kind: 'number' as const, name, of, ...(sum.length ? { sum } : {}) }
    this.spec.numbers.set(name, { ...m, n: this.s.n })
    return m
  }

  /** How many words until "from", for "user array from @db.users". */
  private nameLength(): number {
    let k = 0
    while (this.peek(k) && !['from', 'with', 'whose', 'where', 'as', ',', 'and'].includes(this.peek(k))) k++
    return k
  }

  private rule(): Meaning {
    const from = this.setName()
    const t = thingOf(this.spec, from)
    let on: 'added' | 'removed'
    let set: Some = { from, where: [] }
    if (this.eatAny('becomes', 'become')) {
      on = 'added'
      set = { from, where: [this.state(t)] }
    } else if (this.eat('stops', 'being')) {
      on = 'removed'
      set = { from, where: [this.state(t)] }
    } else {
      this.expect('is')
      if (this.eatAny('added', 'created')) on = 'added'
      else if (this.eatAny('removed', 'deleted')) on = 'removed'
      else this.fail(`I expected "added" or "removed" ${this.where()}`)
      if (this.eatAny('to', 'from', 'in')) set = this.some()
      if (thingOf(this.spec, set.from) !== t) this.fail(`a ${t.name} can't be ${on} ${on === 'added' ? 'to' : 'from'} ${set.from}`)
    }
    const iff = this.eat(',', 'if') || this.eat('if') ? this.about(t) : []
    this.expect(',')
    return { kind: 'rule', on, set, if: iff, do: this.effects(t) }
  }

  private shape(): Meaning {
    const name = singular(this.word('a thing'))
    const t = this.thing(name) ?? this.newThing(name, plural(name))
    t.inferred = false
    const fields: Field[] = []
    const put = (f: Field) => {
      if (f.name === 'id') this.fail('everything already has an id')
      const old = t.fields.find((x) => x.name === f.name)
      if (old && JSON.stringify(old) !== JSON.stringify(f)) this.fail(`a ${name}'s ${f.name} is already a ${old.type}`)
      if (!old) { t.fields.push(f); t.at[f.name] = this.s.n }
      fields.push(f)
    }
    this.eat('exists')
    while (!this.done()) {
      this.eat(',', 'and') || this.eatAny('and', ',')
      this.eat('also')
      if (this.eat('belongs', 'to')) {
        const to = this.thingNamed('who it belongs to').name
        put({ name: this.eat('as') ? this.word('a name') : to, type: 'ref', to })
      } else if (this.eat('is')) {
        const f = this.word('a flag')
        this.expect('or')
        this.expect('not')
        put({ name: f, type: 'flag' })
      } else {
        this.eat('has')
        const f = this.word('a field')
        if (f === 'secret') this.fail('I can\'t keep secrets, so passwords have to stay with whatever signs people in', 'Say who is asking with "Given the signed-in user as me.", and leave out how they prove it.')
        if (this.eat('flag')) put({ name: f, type: 'flag' })
        else if (this.eat('number')) put({ name: f, type: 'number' })
        else if (this.eat('date') || f === 'date') put({ name: f, type: 'date' })
        else if (this.eat('of')) {
          const options = [this.word('a choice')]
          while (this.eat(',', 'or') || (this.peek(1) !== 'and' && this.eat(',')) || this.eat('or')) options.push(this.word('a choice'))
          put({ name: f, type: 'choice', options })
        } else {
          if (!this.done() && !['and', ',', 'belongs', 'also'].includes(this.peek())) this.fail(`I read "${f}" as one thing a ${name} has, and then got lost ${this.where()}`, 'Name one thing at a time: "has a title and a body and belongs to a user as author and belongs to a user as editor".')
          put({ name: f, type: 'text' })
        }
      }
    }
    return { kind: 'thing', name, fields }
  }

  private never(): Meaning {
    if (this.eat('remove') || this.eat('delete')) {
      const v = this.value()
      if (!('named' in v)) this.fail('I can only protect something that has a name', 'First say "Given user with id equals 4 as user A."')
      const one = this.spec.ones.find((o) => o.name === v.named)!
      return { kind: 'guard', act: 'remove', thing: one.thing, when: [{ field: 'id', op: 'ne', value: v }] }
    }
    return this.limit()
  }

  private limit(): Limit {
    if (this.eat('two')) return this.twice()
    if (!this.eat('more', 'than')) return { kind: 'never', which: this.some() }
    const max = this.whole() ?? this.fail('I expected a whole number after "more than"')
    const of = this.some()
    if (!this.eat('per')) return { kind: 'atmost', max, of }
    const per = this.word('who each one belongs to')
    this.field(thingOf(this.spec, of.from), per, () => ({ name: per, type: 'ref', to: per }))
    return { kind: 'atmost', max, of, per }
  }

  /** "two bookings of the same room that overlap" */
  private twice(): Limit {
    const from = this.setName()
    const t = thingOf(this.spec, from)
    this.expect('of', 'with')
    const [mine, other] = [(get: string): Expr => ({ get, of: { var: 'row' } }), (get: string): Expr => ({ get, of: { var: 'a' } })]
    const conds: Expr[] = [{ op: 'ne', of: [other('id'), mine('id')] }]
    do {
      this.expect('same')
      const f = this.word('a field')
      this.field(t, f, () => ({ name: f, type: 'text' }))
      conds.push({ op: 'eq', of: [other(f), mine(f)] })
    } while (this.eat('and'))
    if (this.eat('that', 'overlap')) {
      const ends = ['start', 'end'].map((name) => t.fields.find((f) => f.name === name && (f.type === 'date' || f.type === 'number')))
      if (!ends[0] || !ends[1] || ends[0].type !== ends[1].type) this.fail(`I don't know when a ${t.name} starts and ends`, `Say so first: "A ${t.name} has a start date and an end date."`)
      conds.push({ op: 'lt', of: [other('start'), mine('end')] }, { op: 'gt', of: [other('end'), mine('start')] })
    }
    return { kind: 'never', which: { from, where: [{ op: 'is', test: { some: from, as: 'a', where: { op: 'and', of: conds } } }] } }
  }

  /** "charge is answered by @bank.charge with paid, declined or failed after 30 seconds" */
  private outside(): Meaning {
    const t = this.thingNamed('a thing')
    this.expect('is')
    this.expect('answered')
    this.expect('by')
    const by = this.toks[this.i++]
    if (!by?.t.startsWith('@')) this.fail('I expected what answers, such as @bank.charge')
    if (t.single) this.fail(`there is only one ${t.name}, and each question needs one of its own`)
    this.expect('with')
    const options: string[] = []
    const gives: Field[] = []
    do {
      const what = this.word('an answer')
      const type = (['number', 'flag', 'date'] as const).find((x) => this.eat(x))
      if (this.articled(what) || type) gives.push({ name: what, type: type ?? 'text' })
      else options.push(what)
    } while (this.eat(',', 'and') || this.eat(',', 'or') || this.eatAny(',', 'and', 'or'))
    const after = this.eat('after') ? this.length() ?? this.fail('I expected how long, such as "30 seconds"') : undefined
    if (after && options.at(-1) !== 'failed') this.fail('only "failed" can come after some time', 'Say "or failed after 30 seconds".')
    for (const x of options) if (x === 'waiting' || x === 'answered') this.fail(`"${x}" already means something here`, 'Choose another word for this answer.')
    const m = { kind: 'outside' as const, thing: t.name, by: by.raw, answers: gives.length ? ['answered', ...options] : options, gives, ...(after ? { after } : {}) }
    if (this.spec.outsides.some((o) => o.thing === t.name)) this.fail(`a ${t.name} is already answered (statement ${this.spec.outsides.find((o) => o.thing === t.name)!.n})`)
    for (const f of answerFields(m)) {
      const old = t.fields.find((x) => x.name === f.name)
      if (old && canonical(old) !== canonical(f)) this.fail(`a ${t.name} already has ${f.name}, and it is something else`)
      if (!old) { t.fields.push(f); t.at[f.name] = this.s.n }
    }
    return m
  }
  /** Was there "a" or "an" before the word just read? */
  private articled(word: string): boolean { return new RegExp(`\\ban? ${word}\\b`, 'i').test(this.s.words) }

  private refuse(): Meaning {
    this.eat('anything')
    this.expect('that')
    if (this.eat('would', 'break', 'statement')) {
      const k = this.whole() ?? NaN
      const n: N = this.eat('of') ? `${this.word('the name of a file')} ${k}` : k
      const p = this.spec.promises.find((x) => x.n === n)
      if (!p) this.fail(`statement ${n} is not a promise`, 'A promise says what there must never be, such as "There are never more than 2 sessions per user."')
      const { n: _n, ...what } = p
      return { kind: 'refuse', what }
    }
    this.expect('leaves')
    return { kind: 'refuse', what: this.limit() }
  }

  private example(): Meaning {
    const step = (): Step => {
      if (this.eat('press')) {
        const label = this.toks[this.i++]
        if (!label?.quoted) this.fail('I expected the button\'s label in quotes')
        if (!this.eat('for')) return { do: 'press', label: label.raw }
        const v = this.value()
        const id = 'named' in v ? this.spec.ones.find((o) => o.name === v.named)!.id : typeof (v as { lit?: Lit }).lit === 'number' ? Number((v as { lit: Lit }).lit) : NaN
        if (!Number.isInteger(id)) this.fail('I expected which one, such as "user 1"')
        return { do: 'press', label: label.raw, id }
      }
      if (this.eat('sign', 'out')) return this.asker(), { do: 'sign', id: 0 }
      if (this.eat('sign', 'in')) {
        const t = this.asker()
        this.expect('as')
        this.eat(t.name)
        const v = this.value()
        const id = 'named' in v ? this.spec.ones.find((o) => o.name === v.named)?.id : typeof (v as { lit?: Lit }).lit === 'number' ? Number((v as { lit: Lit }).lit) : NaN
        if (!Number.isInteger(id)) this.fail(`I expected who, such as "${t.name} 1"`)
        return { do: 'sign', id: id! }
      }
      if (this.peek().startsWith('@') && this.peek(1) === 'answers') { // "@bank.charge answers paid for charge 1"
        const o = this.spec.outsides.find((x) => x.by.toLowerCase() === this.peek()) ?? this.fail(`nothing is answered by ${this.peek()}`)
        this.i += 2
        const t = this.spec.things.get(o.thing)!
        const given = this.peek() === 'with' ? this.withs(t) : {}
        const answer = Object.keys(given).length ? 'answered' : this.word('an answer')
        if (!o.answers.includes(answer) || Object.keys(given).some((f) => !o.gives.some((g) => g.name === f))) this.fail(`that is not an answer ${o.by} can give`)
        this.expect('for')
        this.eat(t.name)
        const id = this.whole() ?? this.fail(`I expected which one, such as "${t.name} 1"`)
        return { do: 'answer', thing: t.name, id, with: { ...Object.fromEntries(Object.entries(given).map(([f, v]) => [f, 'lit' in v ? v.lit : this.fail('an answer in an example has to be a plain value')])), answer } }
      }
      if (this.eat('wait')) return { do: 'pass', seconds: this.length() ?? this.fail('I expected how long, such as "5 minutes"') }
      return this.effect()
    }
    const steps = [step()]
    while (!this.eat(',', 'then') && !this.eat('then')) {
      if (!this.eat(',', 'and') && !this.eatAny('and', ',')) this.fail(`I expected "then" and what should be so ${this.where()}`)
      steps.push(step())
    }
    if (this.eat('it', 'is', 'refused')) return { kind: 'example', do: steps, then: 'refused' }
    this.expect('there')
    this.expect('are', 'is')
    const count = this.eat('no') ? 0 : this.whole() ?? this.fail('I expected how many there should be')
    return { kind: 'example', do: steps, then: { count, of: this.some() } }
  }

  /** 'page is called "Members"', 'page has the picture "https://…" of "a list of names"' */
  private head(): Meaning {
    const words = ['page is called', 'page is about', 'page is at', 'page has picture']
    const what = HEADS[words.findIndex((w) => this.eat(...w.split(' ')))] ?? this.fail(`I can't say that about a page ${this.where()}`, 'A page is called, is about and is at something, and has a picture.')
    const old = this.spec.page.find((p) => p.kind === 'head' && p.what === what)
    if (old) this.fail(`statement ${old.n} already says that about the page`, `To change it, append "Instead of statement ${old.n}, …".`)
    const text = this.toks[this.i++]!.raw
    if (!text) this.fail('there is nothing between the quotes')
    if ((what === 'at' || what === 'picture') && !wholeAddress(text)) this.fail(`"${text}" is not a whole address`, 'Whoever is sent a link has only the link, so say all of it, such as "https://example.com/members".')
    if (what !== 'picture' || !this.eat('of')) return { kind: 'head', what, text }
    const of = this.toks[this.i++]
    if (!of?.quoted || !of.raw) this.fail('I expected what the picture is of, in quotes')
    return { kind: 'head', what, text, of: of.raw }
  }

  private show(): Meaning[] {
    const quoted = this.toks[this.i]
    if (quoted?.quoted) {
      this.i++
      if (!this.eat('button')) return [{ kind: 'text', text: quoted.raw }]
      this.expect('to', 'that')
      return [{ kind: 'button', label: quoted.raw, do: this.effects() }]
    }
    if (this.eat('form')) {
      this.expect('to')
      this.expect('add')
      const t = this.thingNamed('a thing')
      const fields: string[] = []
      if (this.eat('with'))
        do {
          const f = this.word('a field')
          fields.push(this.field(t, f, () => ({ name: f, type: 'text' })).name)
        } while (this.eat(',', 'and') || this.eatAny(',', 'and'))
      return [{ kind: 'form', thing: t.name, fields }]
    }
    const number = this.named(this.spec.numbers.keys(), true)
    if (number) return this.mayUse(number), [{ kind: 'tell', number }]
    if (this.startsNumber()) {
      const m = this.number()
      return [m, { kind: 'tell', number: m.name }]
    }
    if (this.peek(1) === 'of') {
      const field = this.word('a field')
      this.eat('of')
      const t = this.thingNamed('something there is one of')
      if (!t.single) this.fail(`there can be many ${t.plural}, so I don't know whose ${field} to show`, `Say "There is one ${t.name}." first, or show them as a list.`)
      return [{ kind: 'value', field: this.field(t, field, () => ({ name: field, type: 'text' })).name, set: t.plural }]
    }
    const set = this.setName()
    this.expect('as')
    this.expect('list')
    const t = thingOf(this.spec, set)
    const fields: Column[] = []
    if (this.eat('with'))
      do {
        this.eatAny('their', 'its')
        if (this.eat('number', 'of')) {
          const count = this.setName()
          const of = thingOf(this.spec, count)
          const as = this.eat('as') && this.word('a field') // "the number of loans as guarantor", when a loan belongs to two people
          fields.push({ count, by: as ? this.backs(of, t, true).find((x) => x === as) ?? this.fail(`a ${of.name} does not belong to a ${t.name} as ${as}`) : this.back(of, t) })
          continue
        }
        const f = this.word('a field')
        if (f !== 'id') this.field(t, f, () => ({ name: f, type: 'text' }))
        fields.push(f)
      } while (!this.startsOrder() && (this.eat(',', 'and') || this.eatAny(',', 'and')))
    const order = this.startsOrder() ? this.order(t) : undefined
    return [{ kind: 'show', set, fields, ...(order ? { order } : {}) }]
  }

  private startsOrder(): boolean {
    const k = this.peek() === ',' ? 1 : 0
    const [a, b, c] = [this.peek(k), this.peek(k + 1), this.peek(k + 2)]
    return (['newest', 'oldest'].includes(a) && b === 'first') || (['highest', 'lowest'].includes(a) && c === 'first') || (a === 'sorted' && b === 'by')
  }

  /** ", newest first", ", highest price first" or ", sorted by title" */
  private order(t: Thing): Order {
    this.eat(',')
    const way = this.word('an order')
    if (way === 'newest' || way === 'oldest') return this.expect('first'), way === 'newest' ? { by: 'id', down: true } : { by: 'id' }
    if (way === 'sorted') this.expect('by')
    const by = this.word('a field')
    const type = way === 'sorted' ? 'text' : 'number'
    const f = this.field(t, by, () => ({ name: by, type }))
    if (f.type !== type) this.fail(`${by} is not a ${type}, so it can't be put in order this way`, f.type === 'number' ? `Say "highest ${by} first" or "lowest ${by} first".` : f.type === 'text' ? `Say "sorted by ${by}".` : 'Only text and numbers have an order.')
    if (way !== 'sorted') this.expect('first')
    return way === 'highest' ? { by, down: true } : { by }
  }

  private use(): Meaning {
    const path = this.toks.at(-1)!
    if (!/^\.{1,2}\//.test(path.raw)) this.fail('I expected which file, such as "from ./accounts"')
    const m = this.open(path.raw)
    this.bring(m)
    const all = [...m.spec.things.values()].map((t) => t.plural).concat([...m.spec.views.keys()], [...m.spec.numbers.keys()], m.spec.ones.map((o) => o.name))
    const names: string[] = []
    if (this.eat('everything')) names.push(...all)
    else
      do {
        const name = this.named(all)
        if (!name) this.fail(`${m.name}.given has nothing called this, ${this.where()}`, `It has: ${all.join(', ')}.`)
        names.push(name)
      } while (this.eat(',', 'and') || this.eatAny(',', 'and'))
    this.expect('from')
    this.i++
    for (const x of names) this.spec.visible.add(x)
    return { kind: 'use', names, from: path.raw.replace(/\.given$/, '') }
  }

  /** Everything the other file says comes along, so its promises hold here too. Its screens do not. */
  private bring(m: Module) {
    const spec = this.spec
    if (spec.modules.some((x) => x.key === m.key)) return
    const same = spec.modules.find((x) => x.name === m.name)
    if (same) this.fail(`two files are called ${m.name}.given`, 'Rename one, so sentences can say which they mean.')
    const have = new Set(spec.modules.map((x) => x.name))
    const label = (n: N): N => (typeof n === 'number' ? `${m.name} ${n}` : n)
    const isNew = (x: { n: N }) => typeof x.n === 'number' || !have.has(x.n.slice(0, x.n.lastIndexOf(' ')))
    const owns = (name: string, taken: boolean) => {
      const from = m.spec.owner.get(name) ?? m.name
      if (taken && spec.owner.get(name) !== from)
        this.fail(`${spec.owner.get(name) ? `${spec.owner.get(name)}.given` : 'this file'} and ${from}.given both say what "${name}" are`, 'One of them has to use the other\'s, or choose another word.')
      spec.owner.set(name, from)
    }
    for (const t of m.spec.things.values()) {
      const mine = spec.things.get(t.name)
      owns(t.plural, !!mine || spec.views.has(t.plural) || spec.numbers.has(t.plural))
      const at = Object.fromEntries(Object.entries(t.at).map(([k, n]) => [k, label(n)]))
      if (!mine) spec.things.set(t.name, { ...t, fields: [...t.fields], inferred: false, at })
      else
        for (const f of t.fields) {
          const old = mine.fields.find((x) => x.name === f.name)
          if (old && canonical(old) !== canonical(f)) this.fail(`a ${t.name}'s ${f.name} is a ${old.type} in one file and a ${f.type} in another`)
          if (!old) { mine.fields.push(f); mine.at[f.name] = at[f.name]! }
        }
    }
    for (const key of ['views', 'numbers'] as const)
      for (const [name, v] of m.spec[key]) {
        owns(name, spec[key].has(name) || [...spec.things.values()].some((t) => t.plural === name))
        ;(spec[key] as Map<string, unknown>).set(name, { ...v, n: label(v.n) })
      }
    if (m.spec.me) {
      if (spec.me && spec.me.thing !== m.spec.me.thing) this.fail(`whoever is signed in is a ${m.spec.me.thing} in ${m.name}.given, and a ${spec.me.thing} here`)
      spec.me ??= { ...m.spec.me, n: label(m.spec.me.n) }
    }
    for (const o of m.spec.ones) owns(o.name, spec.ones.some((x) => x.name === o.name))
    for (const key of ['ones', 'sources', 'outsides', 'rules', 'everys', 'guards', 'refuses', 'promises'] as const)
    { // before anything said here, so it makes no difference where in the file "Use" is
      const mine = (spec[key] as { n: N }[]).findIndex((x) => typeof x.n === 'number')
      ;(spec[key] as { n: N }[]).splice(mine < 0 ? spec[key].length : mine, 0, ...m.spec[key].filter((x) => isNew(x) && !('settled' in x)).map((x) => ({ ...x, n: label(x.n) })))
    }
    for (const x of [...m.spec.modules, m]) if (!have.has(x.name)) spec.modules.push(x)
  }

  /** Whatever isn't in the clear form has to say whose they are, if it does something to more than the one it is about. */
  private sure(out: Meaning[]) {
    const said = out.at(-1)!
    if (said.kind !== 'rule' && said.kind !== 'button') return
    const words = this.s.words.replace(/^Instead of statement \d+, /i, '').replace(/\s+/g, ' ')
    if (`${words}.`.toLowerCase() === sayerOf(this.spec).say(said).toLowerCase()) return
    const all = readings(this.spec, said, this.wide)
    if ('no' in all) this.fail(...all.no)
    if (all.length) this.fail(...which(all.map((x) => ({ ...x, says: this.words(out, x.says) }))))
  }
  private words(out: Meaning[], says: string): string { return out[0]?.kind === 'forget' ? `Instead of statement ${out[0].n}, ${says.replace(/^./, (c) => c.toLowerCase())}` : says }

  read(): Meaning[] {
    if (this.toks.some((x) => x.t === '"')) this.fail('a quote mark is open and never closed', 'Put one on each side of the words: "Remove".')
    const out = this.sentence()
    if (!this.done()) this.fail(`I understood the start, but not ${this.where().replace('where it says ', '')}`)
    this.sure(out)
    return out
  }

  private sentence(): Meaning[] {
    // "A show has a title" says what a show is, though "show" starts sentences of its own.
    if (['has', 'belongs', 'also', 'exists'].includes(this.peek(1)) && !['page', 'each', 'every'].includes(this.peek())) return [this.shape()]
    if (this.eat('forget', 'statement') || this.eat('instead', 'of', 'statement')) {
      const more = this.toks[this.i - 2]!.t === 'of'
      const n = this.whole() ?? NaN
      const target = this.spec.statements.find((s) => s.n === n)
      if (!target) this.fail(`there is no earlier statement ${n}`)
      if (target.forgottenBy) this.fail(`statement ${n} was already replaced by statement ${target.forgottenBy}`)
      target.forgottenBy = this.s.n
      drop(this.spec, n)
      if (!more) return [{ kind: 'forget', n }]
      this.expect(',')
      return [{ kind: 'forget', n }, ...this.sentence()]
    }
    if (this.eat('given', 'signed-in') || this.eat('given', 'signed', 'in')) {
      const { name: thing } = this.thingNamed('who can sign in')
      this.expect('as')
      this.expect('me')
      if (this.spec.me && this.spec.me.thing !== thing) this.fail(`I am already a ${this.spec.me.thing} (statement ${this.spec.me.n})`)
      this.spec.me = { kind: 'me', thing, n: this.s.n }
      return [{ kind: 'me', thing }]
    }
    if (['given', 'get'].includes(this.peek())) return this.clauses()
    if (this.eatAny('whenever', 'when')) return [this.rule()]
    if (this.peek() === 'use') return this.i++, [this.use()]
    if (this.eat('there', 'are', 'never') || this.eat('there', 'is', 'never') || this.eat('never')) return [this.never()]
    if (this.eat('there', 'is', 'one')) {
      const t = this.thingNamed('a thing')
      const start = this.withs(t)
      if (Object.values(start).some((v) => !('lit' in v))) this.fail('it can only start with plain values')
      t.single = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, (v as { lit: Lit }).lit]))
      t.at['one of these'] = this.s.n
      return [{ kind: 'single', thing: t.name, with: t.single }]
    }
    if (this.eat('there', 'is')) return this.show() // "There is a "Clear" button to …"
    if (this.eat('refuse')) return [this.refuse()]
    if (this.eat('for', 'example')) return this.eat(','), [this.example()]
    if (this.peek() === 'every') {
      this.i++
      const seconds = this.length()
      if (seconds) return this.expect(','), [{ kind: 'every', seconds, do: this.effects() }]
      this.i--
    }
    if (this.eat('only', 'change')) {
      const first = this.peek(1) === 'of' ? this.word('a field') : undefined
      if (first) this.eat('of')
      const t = this.thingNamed('a thing')
      const field = first ?? (this.eat("'s") ? this.word('a field') : undefined)
      if (field) this.field(t, field, () => ({ name: field, type: 'flag' }))
      this.expect('when', 'if')
      return [{ kind: 'guard', act: 'change', thing: t.name, ...(field ? { field } : {}), when: this.about(t) }]
    }
    if (this.eat('only')) {
      const verb = VERBS[this.word('"add", "change" or "remove"')]
      if (verb !== 'add' && verb !== 'remove') this.fail('I can only limit adding, changing and removing')
      const t = this.thingNamed('a thing')
      this.expect('when', 'if')
      return [{ kind: 'guard', act: verb, thing: t.name, when: this.about(t) }]
    }
    if (this.eat('show')) return this.show()
    if (this.peek() === 'page' && this.toks[this.i + 3]?.quoted) return [this.head()]
    const input = this.toks.findIndex((x, k) => ['checkbox', 'input'].includes(x.t) && this.toks[k + 1]?.t === 'for')
    if (['each', 'every'].includes(this.peek()) && (input > 0 || this.toks.some((x) => x.quoted))) {
      this.i++
      let set = this.setName()
      if (this.eat('in')) set = this.setName()
      this.expect('has')
      const t = thingOf(this.spec, set)
      if (input > 0) {
        const box = this.eat('checkbox') || (this.eat('input'), false)
        this.expect('for')
        const name = this.word('a field')
        const f = this.field(t, name, () => ({ name, type: box ? 'flag' : 'text' }))
        if (box !== (f.type === 'flag')) this.fail(box ? `${name} is not on or off, so it can't be a checkbox` : `${name} is on or off, so it needs a checkbox`)
        return [{ kind: 'input', set, field: name }]
      }
      const label = this.toks[this.i++]!
      if (!label.quoted) this.fail('I expected the button\'s label in quotes, such as "Remove"')
      this.expect('button')
      this.expect('to', 'that')
      return [{ kind: 'button', label: label.raw, set, do: this.effects(t) }]
    }
    this.eatAny('each', 'every')
    if (this.peek(1) === 'is' && this.peek(2) === 'answered') return [this.outside()]
    if (['has', 'is', 'belongs', 'also', 'exists'].includes(this.peek(1))) return [this.shape()]
    this.fail(`I don't know this kind of sentence: "${this.s.words}"`, `I know sentences like:\n${FORMS.map((f) => `  ${f}`).join('\n')}`)
  }
}

/** Take a statement out of force. Shapes stay: other sentences may rely on them. */
function drop(spec: Spec, n: number) {
  for (const key of ['ones', 'sources', 'outsides', 'rules', 'everys', 'guards', 'refuses', 'promises', 'page', 'shows', 'inputs', 'buttons', 'examples'] as const)
    (spec[key] as { n: N }[]) = (spec[key] as { n: N }[]).filter((x) => x.n !== n)
  const said = spec.statements.filter((s) => !s.forgottenBy).flatMap((s) => s.meanings.map((m) => ({ ...m, n: s.n }))).reverse() // an earlier one that says the same is in force again
  if (spec.me?.n === n) spec.me = said.find((m) => m.kind === 'me')
  for (const map of [spec.views, spec.numbers]) for (const [name, v] of map) if (v.n === n) map.delete(name)
  for (const t of spec.things.values()) if (t.at['one of these'] === n) {
    const one = said.find((m) => m.kind === 'single' && m.thing === t.name)
    delete t.single
    delete t.at['one of these']
    if (one?.kind === 'single') { t.single = one.with; t.at['one of these'] = one.n }
  }
}

/** Every set name a meaning mentions, so forgetting a set that is still used is caught. */
export function setsIn(x: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((y) => setsIn(y, out))
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      if (k === 'with') Object.values(v as object).forEach((y) => setsIn(y, out)) // its keys are fields, whatever they are called
      else if (SETS.includes(k) && typeof v === 'string' && !/^[@.]/.test(v)) out.add(v)
      else setsIn(v, out)
    }
  return out
}

/** Every one with a name of its own that a meaning mentions, such as user A. */
function onesIn(x: unknown): string[] {
  if (!x || typeof x !== 'object') return []
  return Object.entries(x).flatMap(([k, v]) => (k === 'named' && typeof v === 'string' ? (v === 'me' ? [] : [v]) : onesIn(k === 'with' ? Object.values(v as object) : v)))
}

/** What a statement does to things, wherever in it that is said. */
export function effectsIn(m: Meaning): Effect[] {
  return m.kind === 'rule' || m.kind === 'every' || m.kind === 'button' ? m.do : m.kind === 'example' ? m.do.filter((s): s is Effect => s.do !== 'press' && s.do !== 'pass' && s.do !== 'sign' && s.do !== 'answer') : []
}

/** Finds the text of another file, given the path a sentence says and the file it says it in. */
export type Open = (path: string, from: string) => { key: string; source: string }

export const fromDisk: Open = (path, from) => {
  const key = resolve(dirname(from), path.endsWith('.given') ? path : `${path}.given`)
  return { key, source: readFileSync(key, 'utf8') }
}

/** Put one more sentence into force. */
function take(spec: Spec, s: { n: number; line: number; words: string }, open: (s: { n: number; line: number }, path: string) => Module) {
  const statement: Statement = { ...s, meanings: [] }
  const page = spec.page
  statement.meanings = new Reader(s, tokenize(s.words), spec, (path) => open(s, path)).read()
  spec.statements.push(statement)
  for (const m of statement.meanings) {
    const withN = { ...m, n: s.n } as never
    if (m.kind === 'rule') spec.rules.push(withN)
    else if (m.kind === 'every') spec.everys.push(withN)
    else if (m.kind === 'guard') spec.guards.push(withN)
    else if (m.kind === 'refuse') spec.refuses.push(withN)
    else if (m.kind === 'never' || m.kind === 'atmost') spec.promises.push(withN)
    else if (m.kind === 'show') spec.shows.push(withN)
    else if (m.kind === 'input') spec.inputs.push(withN)
    else if (m.kind === 'button') spec.buttons.push(withN)
    else if (m.kind === 'source') spec.sources.push(withN)
    else if (m.kind === 'outside') { spec.outsides.push(withN); for (const g of answerGuards(m)) spec.guards.push({ ...g, n: s.n }) }
    else if (m.kind === 'example') spec.examples.push(withN)
    if (onPage(m)) spec.page.push(withN)
  }
  // What replaces something on the page takes its place there.
  const [first] = statement.meanings
  const at = first?.kind === 'forget' ? page.findIndex((x) => x.n === first.n) : -1
  if (at >= 0) {
    const mine = spec.page.filter((x) => x.n === s.n)
    spec.page = spec.page.filter((x) => x.n !== s.n)
    spec.page.splice(at, 0, ...mine)
  }
}

/** Things only the whole file can show to be wrong. */
function whole(spec: Spec) {
  for (const s of spec.statements) {
    if (s.forgottenBy) continue
    const fail = (message: string, hint: string): never => { throw new ReadError(s.n, s.line, message, hint) }
    for (const set of setsIn(s.meanings))
      try {
        thingOf(spec, set)
      } catch {
        fail(`this uses "${set}", which no longer means anything`, 'Replace this statement too, or give that name a new meaning.')
      }
    for (const name of onesIn(s.meanings)) if (!spec.ones.some((o) => o.name === name)) fail(`this uses "${name}", which no longer means anything`, 'Replace this statement too, or give that name a new meaning.')
    for (const m of s.meanings) {
      if (asks(spec, m)) {
        if (!spec.me) fail('this uses "me", which no longer means anyone', 'Replace this statement too, or say again who "me" is.')
        if (m.kind === 'every') fail('nobody is asking when time goes by', 'Leave "me" out of this one.')
        if (['never', 'atmost', 'refuse'].includes(m.kind) || (m.kind === 'rule' && asks(spec, m.set))) fail('what is so can\'t depend on who is asking', 'What someone may do can: "Only add … when …", "Only change … when …" or "Only remove … when …".')
      }
      if (m.kind === 'tell' && !spec.numbers.has(m.number)) fail(`this uses "${m.number}", which no longer means anything`, 'Replace this statement too, or give that name a new meaning.')
      if (m.kind === 'value' && !thingOf(spec, m.set).single) fail(`there can be many ${m.set} now, so I don't know whose ${m.field} to show`, 'Replace this statement too, or say again that there is one.')
      if (m.kind === 'example') for (const x of m.do) if (x.do === 'answer' && !spec.outsides.some((o) => o.thing === x.thing && o.answers.includes(String(x.with.answer)))) fail(`nothing gives a ${x.thing} this answer now`, 'Replace this statement too, or say again what answers.')
      const changed = effectsIn(m).flatMap((e) => (e.do === 'add' ? [spec.things.get(e.thing)!] : e.do === 'remove' ? [thingOf(spec, e.which.from)] : []))
      if (m.kind === 'form') changed.push(spec.things.get(m.thing)!)
      const asked = (name: string, field: string) => { const o = spec.outsides.find((x) => x.thing === name); return o && answerFields(o).some((f) => f.name === field) ? o : undefined }
      for (const e of effectsIn(m)) {
        const said = e.do === 'add' ? Object.keys(e.with).map((f) => asked(e.thing, f)).find((o) => o) : e.do === 'set' ? spec.outsides.find((o) => o.thing === thingOf(spec, e.which.from).name) : undefined
        if (said && e.do === 'set') fail(...askedOnce(said.thing))
        if (said) fail(`only ${said.by} can say what the answer is`, `To ask again, add another ${said.thing}.`)
      }
      const shown = m.kind === 'input' ? spec.outsides.find((o) => o.thing === thingOf(spec, m.set).name) : m.kind === 'form' ? m.fields.map((f) => asked(m.thing, f)).find((o) => o) : undefined
      if (shown) fail(`only ${shown.by} can say what the answer is, and what was asked can't be changed`, 'Show it in a list instead.')
      const one = changed.find((t) => t.single)
      if (one) fail(`there is always exactly one ${one.name}, so none can be added or removed`, `It can be changed: "set … of the ${one.name} to …".`)
      if (m.kind === 'example')
        for (const x of m.do) if (x.do === 'press' && !spec.buttons.some((b) => b.label === x.label && !b.set === (x.id === undefined))) fail(`there is no "${x.label}" button${x.id === undefined ? ' on its own' : ' like that'}`, x.id === undefined ? 'If each thing has one, say which: press "…" for user 1.' : '')
    }
  }
}

export function read(source: string, key = '', open: Open = fromDisk, above: string[] = []): Spec {
  const spec = emptySpec()
  for (const s of sentences(source)) take(spec, s, opener(key, open, above))
  whole(spec)
  spec.guards.push(...settled(spec))
  return spec
}

const opener = (key: string, open: Open, above: string[]) => (s: { n: number; line: number }, path: string): Module => {
  let found: ReturnType<Open>
  try {
    found = open(path, key)
  } catch {
    throw new ReadError(s.n, s.line, `there is no file ${path}`, 'Paths start from the folder this file is in.')
  }
  if (found.key === key || above.includes(found.key)) throw new ReadError(s.n, s.line, `${basename(found.key)} uses this file too, directly or not`, 'Move what they share into a third file that both can use.')
  try {
    return { name: basename(found.key, '.given').toLowerCase(), key: found.key, spec: read(found.source, found.key, open, [...above, key]) }
  } catch (e) {
    if (e instanceof ReadError) e.file ||= found.key
    throw e
  }
}

/** Reads what it can and reports the rest. For scoring and drafting, never for building. */
export function readLoosely(source: string, key = '', open: Open = fromDisk): { total: number; errors: ReadError[] } {
  let kept: { n: number; line: number; words: string }[] = []
  const all = sentences(source)
  const errors: ReadError[] = []
  for (const s of all) {
    const spec = emptySpec() // from the start each time, because a sentence that fails can leave half a meaning behind
    try {
      for (const x of [...kept, s]) take(spec, x, opener(key, open, []))
      kept.push(s)
    } catch (e) {
      if (!(e instanceof ReadError)) throw e
      errors.push(e)
    }
  }
  return { total: all.length, errors }
}

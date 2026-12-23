// Middle form to English. This is the read-back: how the machine says what it understood, in the
// same language it reads. tests/given.test.ts checks that reading a read-back changes nothing.

import { canonical, plural, singular, thingOf, type Column, type Effect, type Expr, type Field, type Limit, type Meaning, type Order, type Pred, type Some, type Spec, type Step, type Value } from './ir'

/** What saying a sentence needs to know about the names in it. */
export type Voice = { thing(set: string): string; single(set: string): boolean; me?(): string | undefined; by?(thing: string): string | undefined }
export const plain: Voice = { thing: (s) => singular(s.split(' ').at(-1)!), single: () => false }
export const voiceOf = (spec: Pick<Spec, 'things' | 'views'>): Voice => ({
  thing: (s) => { try { return thingOf(spec, s).name } catch { return plain.thing(s) } },
  single: (s) => [...spec.things.values()].some((t) => t.plural === s && !!t.single),
})

type Who = { thing: string } | undefined // what "that …" refers to

export const an = (word: string) => (/^([aeio]|u(?!s|ni|r))/.test(word) ? `an ${word}` : `a ${word}`)
/** Everything is told apart by its id, so changing one would make one thing into another. */
export const sameId = (thing: string) => `The id of ${an(thing)} never changes.`
/** What is promised of every link without anyone saying so. */
export const lasting = (t: { name: string }, f: { name: string }) => `Every ${t.name} belongs to ${an(f.name)} that still exists.`
const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

function list(xs: string[], last = 'and'): string {
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs.at(-1)}`
}

const UNITS = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const
export function sayTime(seconds: number, one = '1 '): string {
  const [unit, size] = UNITS.find(([, n]) => seconds % n === 0)!
  return seconds === size ? `${one}${unit}` : `${seconds / size} ${unit}s`
}

const HOW = { ne: 'not', gt: 'more than', lt: 'less than', ge: 'at least', le: 'at most' }

export class Sayer {
  constructor(private voice: Voice = plain) {}

  value(v: Value, who?: Who): string {
    if ('lit' in v) return v.lit === '' ? 'empty' : typeof v.lit === 'string' && !/^\d{4}-\d\d-\d\d$/.test(v.lit) ? `"${v.lit}"` : String(v.lit)
    if ('named' in v) return v.named
    if ('calc' in v) return this.expr(v.calc, who, this.self)
    if (v.its !== 'id' && (this.self === 'its' || !who)) return `${this.self} ${v.its}`
    if (!who) return 'their id'
    const { thing } = who
    return v.its === 'id' ? `that ${thing}` : `that ${thing}'s ${v.its}`
  }

  /** `self` is how to say whose field it is, when it is the one the conditions are about; '' for a list of what to look for. */
  expr(e: Expr, who: Who, self: 'its' | 'their', bare = ''): string {
    const say = (x: Expr) => this.expr(x, who, self, bare)
    if ('lit' in e) return this.value(e)
    if ('var' in e) return e.var === 'me' ? 'me' : `that ${who?.thing ?? 'thing'}`
    if ('find' in e) return say(e.id)
    if ('get' in e) {
      if ('find' in e.of) return `${say(e.of)}'s ${e.get}`
      const root = 'var' in e.of ? e.of.var : ''
      if (e.get === 'id' && (root === 'me' || root === 'it')) return say(e.of)
      return root === 'me' ? `my ${e.get}` : root === 'it' ? `that ${who?.thing ?? 'thing'}'s ${e.get}` : root === 'row' ? `${self} ${e.get}` : e.get
    }
    if ('some' in e || 'count' in e) {
      const set = 'some' in e ? e.some : e.count
      const conds = 'op' in e.where && e.where.op === 'and' ? e.where.of : [e.where]
      const [c] = conds
      if ('some' in e && conds.length === 1 && c && 'op' in c && c.op === 'eq' && canonical(c.of[0]) === canonical({ get: 'id', of: { var: e.as } })) return `${say(c.of[1])} is in ${set}`
      const other = !!c && 'op' in c && c.op === 'ne' && canonical(c.of) === canonical([{ get: 'id', of: { var: e.as } }, { get: 'id', of: { var: 'row' } }])
      const rest = other ? conds.slice(1) : conds
      const withs = rest.length ? ` with ${rest.map((x) => this.expr(x, who, self, e.as)).join(' and ')}` : ''
      return 'some' in e ? `there ${other ? 'is another' : 'is a'} ${this.one(set)}${withs}` : `the number of ${set}${withs}`
    }
    if (e.op === 'not') {
      const [x] = e.of
      if (!('some' in x)) throw new Error('there is no way to say the opposite of this')
      return say(x).replace(/ is in (?=[^"]*$)/, (m, at: number, all: string) => (all.startsWith('there ') ? m : ' is not in ')).replace(/^there is (a|another) /, (_, a: string) => `there is no ${a === 'a' ? '' : 'other '}`)
    }
    if (e.op === 'and') return e.of.map(say).join(' and ')
    if (e.op === 'divides') return `${say(e.of[0])} is divisible by ${e.by}`
    const [a, b] = e.of.map(say) as [string, string]
    if (e.op === 'plus' || e.op === 'minus' || e.op === 'times') return `${a} ${e.op} ${b}`
    return `${a} ${e.op === 'eq' ? 'equals' : `is ${this.how(e.op, 'get' in e.of[0] ? e.of[0].get : '')}`} ${b}`
  }
  /** Days come before and after each other. */
  private how(op: keyof typeof HOW, field: string): string { return this.isDate(field) && op !== 'ne' ? { gt: 'after', lt: 'before', ge: 'on or after', le: 'on or before' }[op] : HOW[op] }
  isDate: (field: string) => boolean = () => false
  /** One of a set: "active user" for "active users". */
  private one(set: string): string { const thing = this.voice.thing(set); return set.replace(new RegExp(`\\b${plural(thing)}\\b`), thing) }

  /** Every way that these belong to the same thing as they do by `by`. With more than one, "it has no loans" is not enough. */
  ways: (set: string, by: string) => string[] = (_, by) => [by]
  /** "it has no loans", in full: "there is no loan with guarantor equals its id". */
  private having(p: { op: 'in' | 'notin'; set: string; by?: string }, whose: string): string { return `there is ${p.op === 'in' ? 'a' : 'no'} ${this.one(p.set)} with ${p.by} equals ${whose}` }

  /** One condition by itself, such as "I am admin". */
  condition(p: Pred): string { return this.preds([p], { thing: 'thing' }, 'it') }

  private pred(p: Pred, who?: Who): string {
    if (p.op === 'none') return `there are no ${p.set}`
    if (p.op === 'any') return p.of.map((x) => this.pred(x, who)).join(' or ')
    if (p.op === 'is') return this.expr(p.test, who, 'its')
    if (p.op === 'me') {
      const is = p.is
      if (!is) return 'I am signed in'
      if (is.op === 'in' || is.op === 'notin') return is.by ? `I have ${is.op === 'in' ? 'any' : 'no'} ${is.set}` : is.field === 'id' ? `I am ${is.op === 'in' ? '' : 'not '}in ${is.set}` : `my ${this.pred(is)}`
      if (is.op === 'eq' && 'lit' in is.value && typeof is.value.lit === 'boolean') return `I am ${is.value.lit ? '' : 'not '}${is.field}`
      return `my ${this.pred(is)}`
    }
    if (p.op === 'in' || p.op === 'notin') return `${p.field} is ${p.op === 'in' ? '' : 'not '}in ${p.set}`
    const value = this.value(p.value, who)
    if (p.op === 'eq') return `${p.field} equals ${value}`
    return `${p.field} is ${this.how(p.op, p.field)} ${value}`
  }

  /** `about` is how the sentence points at what the conditions are about: "users that have no sessions", "when it has no sessions". */
  private preds(ps: Pred[], who: Who, about: 'them' | 'it'): string {
    const was = this.self
    this.self = about === 'it' ? 'its' : 'their'
    try { return this.conditions(ps, who, about) } finally { this.self = was }
  }
  private self: 'its' | 'their' = 'their' // how to say whose, for the one the conditions are about
  private conditions(ps: Pred[], who: Who, about: 'them' | 'it'): string {
    const [either] = ps
    if (ps.length === 1 && either!.op === 'any') return either.of.map((p) => this.preds([p], who, about)).join(' or ')
    // Having none is said once for every way of belonging, and having some only when there is one way.
    const enough = (p: Pred & { op: 'in' | 'notin' }, as: (p: Pred) => Pred) => this.ways(p.set, p.by!).every((by, _, all) => all.length === 1 || (p.op === 'notin' && ps.some((q) => canonical(q) === canonical(as({ ...p, by })))))
    return ps
      .flatMap((p, i): string | string[] => {
        if (p.op === 'me' && p.is && 'by' in p.is && p.is.by && !enough(p.is, (is) => ({ ...p, is }))) return [...(p.is.op === 'in' ? [] : ['I am signed in']), this.having(p.is, 'me')]
        if (p.op === 'me' || p.op === 'none') return this.pred(p, who)
        if (p.op === 'any') return this.pred(p, who)
        if (p.op === 'is') return about === 'it' ? this.expr(p.test, who, 'its') : `${i ? '' : 'where '}${this.expr(p.test, who, 'their')}`
        if (about === 'it' && p.field === 'id' && (p.op === 'eq' || p.op === 'ne') && 'named' in p.value && p.value.named === 'me') return `it is ${p.op === 'eq' ? '' : 'not '}me`
        if ('by' in p && p.by && !enough(p, (x) => x)) return `${i || about === 'it' ? '' : 'where '}${this.having(p, `${this.self} ${p.field}`)}`
        if ('by' in p && p.by) return `${p.field !== 'id' ? `${about === 'it' ? 'its' : 'whose'} ${p.field} has` : about === 'it' ? 'it has' : 'that have'} ${p.op === 'in' ? 'any' : 'no'} ${p.set}`
        return `${i ? (about === 'it' ? 'its ' : ps.some((x) => x.op === 'is') ? 'their ' : '') : about === 'it' ? 'its ' : p.op === 'eq' ? 'with ' : 'whose '}${this.pred(p, who)}`
      })
      .filter((x, i, all) => all.indexOf(x) === i)
      .join(' and ')
  }

  some(s: Some, who?: Who): string {
    if (this.voice.single(s.from) && !s.where.length) return `the ${this.voice.thing(s.from)}`
    return s.where.length ? `${s.from} ${this.preds(s.where, who, 'them')}` : s.from
  }

  /** "that user" when the target is exactly the thing being talked about. */
  private target(s: Some, who: Who): string {
    const [p] = s.where
    if (s.where.length === 1 && s.from === plural(this.voice.thing(s.from)) && p!.op === 'eq' && p!.field === 'id' && 'its' in p!.value) return this.value(p!.value, who)
    return this.some(s, who)
  }

  effect(e: Effect, who?: Who): string {
    if (e.do === 'remove') return `remove ${this.target(e.which, who)}`
    if (e.do === 'set')
      return e.how
        ? `${e.how === 'up' ? 'increase' : 'decrease'} ${e.field} of ${this.target(e.which, who)} by ${this.value(e.value, who)}`
        : `set ${e.field} of ${this.target(e.which, who)} to ${this.value(e.value, who)}`
    return `add ${an(e.thing)}${e.each ? ` for each ${this.one(e.each)}` : ''}${this.withs(e.with, who)}`
  }
  private withs(w: Record<string, Value>, who?: Who): string {
    const all = Object.entries(w).map(([f, v]) => `${f} equals ${this.value(v, who)}`)
    return all.length ? ` with ${list(all)}` : ''
  }
  private effects(es: Effect[], who?: Who) { return es.map((e) => this.effect(e, who)).join(' and ') }

  /** "1 order with total equals 5", "3 orders" */
  private count(n: number, s: Some): string {
    const thing = this.voice.thing(s.from)
    const these = this.some(s)
    return `${n} ${n === 1 ? these.replace(new RegExp(`\\b${plural(thing)}\\b`), thing) : these}`
  }
  limit(l: Limit): string {
    if (l.kind === 'never') return this.some(l.which)
    return `more than ${this.count(l.max, l.of)}${l.per ? ` per ${l.per}` : ''}`
  }

  private fields(name: string, fields: Field[]): string {
    const parts: string[] = []
    for (let i = 0; i < fields.length; ) {
      const f = fields[i]!
      if (f.type === 'ref') {
        parts.push(`belongs to ${an(f.to)}${f.name === f.to ? '' : ` as ${f.name}`}`)
        i++
        continue
      }
      const owned: string[] = [] // fields next to each other are said together, in the order given
      for (let x = fields[i]; x && x.type !== 'ref'; x = fields[++i]) {
        owned.push(x.type === 'flag' ? an(`${x.name} flag`) : x.type === 'number' ? an(`${x.name} number`) : x.type === 'date' ? (x.name === 'date' ? 'a date' : an(`${x.name} date`)) : x.type === 'choice' ? `${an(x.name)} of ${list(x.options, 'or')}` : an(x.name))
        if (x.type === 'choice' && fields[i + 1] && fields[i + 1]!.type !== 'ref' && fields[i + 2] && fields[i + 2]!.type !== 'ref') { i++; break } // a comma here would go on with the choices
      }
      parts.push(`has ${list(owned)}`)
    }
    return `${an(name)} ${parts.length ? parts.join(' and ') : 'exists'}`
  }

  private column(c: Column): string { return typeof c === 'string' ? c : `the number of ${c.count}${this.ways(c.count, c.by).length > 1 ? ` as ${c.by}` : ''}` }

  private step(s: Step): string {
    if (s.do === 'press') return `press "${s.label}"${s.id === undefined ? '' : ` for ${this.pressed(s.label)} ${s.id}`}`
    if (s.do === 'sign') return s.id ? `sign in as ${this.voice.me?.() ?? 'user'} ${s.id}` : 'sign out'
    if (s.do === 'answer') {
      const { answer, ...given } = s.with
      return `${this.voice.by?.(s.thing) ?? '@outside'} answers ${answer === 'answered' ? this.withs(Object.fromEntries(Object.entries(given).map(([f, lit]) => [f, { lit }]))).trim() : answer} for ${s.thing} ${s.id}`
    }
    if (s.do === 'pass') return `wait ${sayTime(s.seconds)}`
    return this.effect(s)
  }
  /** Filled in by the spec's own voice, because only the button knows what it is for. */
  pressed: (label: string) => string = () => 'thing'

  sentence(m: Meaning): string {
    switch (m.kind) {
      case 'use':
        return `use ${list(m.names)} from ${m.from}`
      case 'thing':
        return this.fields(m.name, m.fields)
      case 'single':
        return `there is one ${m.thing}${this.withs(Object.fromEntries(Object.entries(m.with).map(([k, lit]) => [k, { lit }])))}`
      case 'one':
        return `given ${m.thing} with id equals ${m.id} as ${m.name}`
      case 'me':
        return `given the signed-in ${m.thing} as me`
      case 'source':
        return `given ${m.name} from ${m.from}`
      case 'view':
        return `get ${this.some(m.of)} as ${m.name}`
      case 'number':
        return `get the ${m.sum ? `total ${m.sum.join(' times ')}` : 'number'} of ${this.some(m.of)} as ${m.name}`
      case 'outside': {
        const options = m.gives.length ? m.answers.slice(1) : m.answers
        const all = [...(m.gives.length ? [m.gives.map((f) => an(f.type === 'text' ? f.name : `${f.name} ${f.type}`)).join(' and ')] : []), ...options]
        return `each ${m.thing} is answered by ${m.by} with ${all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0]}${m.after ? ` after ${sayTime(m.after)}` : ''}`
      }
      case 'rule': {
        const who = { thing: this.voice.thing(m.set.from) }
        const iff = m.if.length ? ` if ${this.preds(m.if, who, 'it')}` : ''
        return `whenever ${an(who.thing)} is ${m.on} ${m.on === 'added' ? 'to' : 'from'} ${this.some(m.set)}${iff}, ${this.effects(m.do, who)}`
      }
      case 'every':
        return `every ${sayTime(m.seconds, '')}, ${this.effects(m.do)}`
      case 'guard':
        if (m.settled) return `${an(m.thing)}'s ${m.field} is settled when it is made`
        return `only ${m.act} ${m.field ? `${m.field} of ` : ''}${an(m.thing)} when ${this.preds(m.when, m, 'it')}`
      case 'refuse':
        return `refuse anything that leaves ${this.limit(m.what)}`
      case 'never':
      case 'atmost':
        return `there ${m.kind === 'atmost' && m.max === 1 ? 'is' : 'are'} never ${this.limit(m)}`
      case 'show':
        return `show ${m.set} as a list${m.fields.length ? ` with ${list(m.fields.map((c) => this.column(c)))}` : ''}${m.order ? `, ${this.order(m.set, m.order)}` : ''}`
      case 'text':
        return `show "${m.text}"`
      case 'head':
        return m.what === 'picture' ? `the page has the picture "${m.text}"${m.of ? ` of "${m.of}"` : ''}` : `the page is ${m.what} "${m.text}"`
      case 'tell':
        return `show ${m.number}`
      case 'value':
        return `show the ${m.field} of the ${this.voice.thing(m.set)}`
      case 'form':
        return `show a form to add ${an(m.thing)}${m.fields.length ? ` with ${list(m.fields)}` : ''}`
      case 'input': {
        const f = this.box(m.set, m.field)
        return `each ${this.voice.thing(m.set)} in ${m.set} has ${f} for ${m.field}`
      }
      case 'button': {
        if (!m.set) return `show a "${m.label}" button to ${this.effects(m.do)}`
        const who = { thing: this.voice.thing(m.set) }
        return `each ${who.thing} in ${m.set} has a "${m.label}" button to ${this.effects(m.do, who)}`
      }
      case 'example':
        return `for example, ${m.do.map((s) => this.step(s)).join(' and ')}, then ${m.then === 'refused' ? 'it is refused' : m.then.count === 0 ? `there are no ${this.some(m.then.of)}` : `there ${m.then.count === 1 ? 'is' : 'are'} ${this.count(m.then.count, m.then.of)}`}`
      case 'forget':
        return `forget statement ${m.n}`
    }
  }
  private order(set: string, o: Order): string {
    if (o.by === 'id') return o.down ? 'newest first' : 'oldest first'
    return this.isText(set, o.by) ? `sorted by ${o.by}` : `${o.down ? 'highest' : 'lowest'} ${o.by} first`
  }

  isText: (set: string, field: string) => boolean = () => false
  box: (set: string, field: string) => string = () => 'an input'

  say(m: Meaning): string { return capital(this.sentence(m)) + '.' }
}

export function sayerOf(spec: Pick<Spec, 'things' | 'views' | 'buttons'> & { me?: { thing: string }; outsides?: Spec['outsides'] }): Sayer {
  const s = new Sayer({ ...voiceOf(spec), me: () => spec.me?.thing, by: (thing) => spec.outsides?.find((o) => o.thing === thing)?.by })
  s.pressed = (label) => { const b = spec.buttons.find((x) => x.label === label && x.set); return b ? voiceOf(spec).thing(b.set!) : 'thing' }
  s.isText = (set, field) => thingOf(spec, set).fields.find((f) => f.name === field)?.type === 'text'
  const types = [...(spec.things?.values() ?? [])].flatMap((t) => t.fields)
  s.isDate = (field) => types.some((f) => f.name === field && f.type === 'date') && !types.some((f) => f.name === field && f.type !== 'date')
  s.ways = (set, by) => { const of = thingOf(spec, set).fields, to = of.find((f) => f.name === by); return of.filter((f) => f.type === 'ref' && to?.type === 'ref' && f.to === to.to).map((f) => f.name) }
  s.box = (set, field) => (thingOf(spec, set).fields.find((f) => f.name === field)?.type === 'flag' ? 'a checkbox' : 'an input')
  return s
}

export const say = (m: Meaning, sayer = new Sayer()): string => sayer.say(m)

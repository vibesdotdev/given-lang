// Middle form to English. This is the read-back: how the machine says what it understood, in the
// same language it reads. tests/given.test.ts checks that reading a read-back changes nothing.

import { plural, singular, thingOf, type Column, type Effect, type Field, type Limit, type Meaning, type Order, type Pred, type Some, type Spec, type Step, type Value } from './ir'

/** What saying a sentence needs to know about the names in it. */
export type Voice = { thing(set: string): string; single(set: string): boolean; me?(): string | undefined }
export const plain: Voice = { thing: (s) => singular(s.split(' ').at(-1)!), single: () => false }
export const voiceOf = (spec: Pick<Spec, 'things' | 'views'>): Voice => ({
  thing: (s) => { try { return thingOf(spec, s).name } catch { return plain.thing(s) } },
  single: (s) => [...spec.things.values()].some((t) => t.plural === s && !!t.single),
})

type Who = { thing: string } | undefined // what "that …" refers to

export const an = (word: string) => (/^([aeio]|u(?!s|ni|r))/.test(word) ? `an ${word}` : `a ${word}`)
const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

function list(xs: string[], last = 'and'): string {
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs.at(-1)}`
}

const UNITS = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const
export function sayTime(seconds: number, one = '1 '): string {
  const [unit, size] = UNITS.find(([, n]) => seconds % n === 0)!
  return seconds === size ? `${one}${unit}` : `${seconds / size} ${unit}s`
}

export class Sayer {
  constructor(private voice: Voice = plain) {}

  value(v: Value, who?: Who): string {
    if ('lit' in v) return v.lit === '' ? 'empty' : typeof v.lit === 'string' ? `"${v.lit}"` : String(v.lit)
    if ('named' in v) return v.named
    const thing = who?.thing ?? 'thing'
    return v.its === 'id' ? `that ${thing}` : `that ${thing}'s ${v.its}`
  }

  /** One condition by itself, such as "I am admin". */
  condition(p: Pred): string { return this.preds([p], { thing: 'thing' }, 'it') }

  private pred(p: Pred, who?: Who): string {
    if (p.op === 'none') return `there are no ${p.set}`
    if (p.op === 'any') return p.of.map((x) => this.pred(x, who)).join(' or ')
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
    return `${p.field} is ${{ ne: 'not', gt: 'more than', lt: 'less than', ge: 'at least', le: 'at most' }[p.op]} ${value}`
  }

  /** `about` is how the sentence points at what the conditions are about: "users that have no sessions", "when it has no sessions". */
  private preds(ps: Pred[], who: Who, about: 'them' | 'it'): string {
    const [either] = ps
    if (ps.length === 1 && either!.op === 'any') return either.of.map((p) => this.preds([p], who, about)).join(' or ')
    return ps
      .map((p, i) => {
        if (p.op === 'me' || p.op === 'none') return this.pred(p, who)
        if (p.op === 'any') return this.pred(p, who)
        if (about === 'it' && p.field === 'id' && (p.op === 'eq' || p.op === 'ne') && 'named' in p.value && p.value.named === 'me') return `it is ${p.op === 'eq' ? '' : 'not '}me`
        if ('by' in p && p.by) return `${about === 'it' ? 'it has' : 'that have'} ${p.op === 'in' ? 'any' : 'no'} ${p.set}`
        return `${i ? '' : about === 'it' ? 'its ' : p.op === 'eq' ? 'with ' : 'whose '}${this.pred(p, who)}`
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
    if (s.where.length === 1 && p!.op === 'eq' && p!.field === 'id' && 'its' in p!.value) return this.value(p!.value, who)
    return this.some(s, who)
  }

  effect(e: Effect, who?: Who): string {
    if (e.do === 'remove') return `remove ${this.target(e.which, who)}`
    if (e.do === 'set')
      return e.how
        ? `${e.how === 'up' ? 'increase' : 'decrease'} ${e.field} of ${this.target(e.which, who)} by ${this.value(e.value, who)}`
        : `set ${e.field} of ${this.target(e.which, who)} to ${this.value(e.value, who)}`
    return `add ${an(e.thing)}${this.withs(e.with, who)}`
  }
  private withs(w: Record<string, Value>, who?: Who): string {
    const all = Object.entries(w).map(([f, v]) => `${f} equals ${this.value(v, who)}`)
    return all.length ? ` with ${list(all)}` : ''
  }
  private effects(es: Effect[], who?: Who) { return es.map((e) => this.effect(e, who)).join(' and ') }

  limit(l: Limit): string {
    if (l.kind === 'never') return this.some(l.which)
    const thing = this.voice.thing(l.of.from)
    const of = this.some(l.of)
    return `more than ${l.max} ${l.max === 1 ? of.replace(new RegExp(`\\b${plural(thing)}\\b`), thing) : of}${l.per ? ` per ${l.per}` : ''}`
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
      for (let x = fields[i]; x && x.type !== 'ref'; x = fields[++i])
        owned.push(x.type === 'flag' ? an(`${x.name} flag`) : x.type === 'number' ? an(`${x.name} number`) : x.type === 'choice' ? `${an(x.name)} of ${list(x.options, 'or')}` : an(x.name))
      parts.push(`has ${list(owned)}`)
    }
    return `${an(name)} ${parts.length ? parts.join(' and ') : 'exists'}`
  }

  private column(c: Column): string { return typeof c === 'string' ? c : `the number of ${c.count}` }

  private step(s: Step): string {
    if (s.do === 'press') return `press "${s.label}"${s.id === undefined ? '' : ` for ${this.pressed(s.label)} ${s.id}`}`
    if (s.do === 'sign') return s.id ? `sign in as ${this.voice.me?.() ?? 'user'} ${s.id}` : 'sign out'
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
      case 'rule': {
        const who = { thing: this.voice.thing(m.set.from) }
        const iff = m.if.length ? ` if ${this.preds(m.if, who, 'it')}` : ''
        return `whenever ${an(who.thing)} is ${m.on} ${m.on === 'added' ? 'to' : 'from'} ${this.some(m.set)}${iff}, ${this.effects(m.do, who)}`
      }
      case 'every':
        return `every ${sayTime(m.seconds, '')}, ${this.effects(m.do)}`
      case 'guard':
        return `only ${m.act} ${m.field ? `${m.field} of ` : ''}${an(m.thing)} when ${this.preds(m.when, m, 'it')}`
      case 'refuse':
        return `refuse anything that leaves ${this.limit(m.what)}`
      case 'never':
      case 'atmost':
        return `there are never ${this.limit(m)}`
      case 'show':
        return `show ${m.set} as a list${m.fields.length ? ` with ${list(m.fields.map((c) => this.column(c)))}` : ''}${m.order ? `, ${this.order(m.set, m.order)}` : ''}`
      case 'text':
        return `show "${m.text}"`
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
        return `for example, ${m.do.map((s) => this.step(s)).join(' and ')}, then ${m.then === 'refused' ? 'it is refused' : m.then.count === 0 ? `there are no ${this.some(m.then.of)}` : `there ${m.then.count === 1 ? 'is' : 'are'} ${m.then.count} ${this.some(m.then.of)}`}`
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

export function sayerOf(spec: Pick<Spec, 'things' | 'views' | 'buttons'> & { me?: { thing: string } }): Sayer {
  const s = new Sayer({ ...voiceOf(spec), me: () => spec.me?.thing })
  s.pressed = (label) => { const b = spec.buttons.find((x) => x.label === label && x.set); return b ? voiceOf(spec).thing(b.set!) : 'thing' }
  s.isText = (set, field) => thingOf(spec, set).fields.find((f) => f.name === field)?.type === 'text'
  s.box = (set, field) => (thingOf(spec, set).fields.find((f) => f.name === field)?.type === 'flag' ? 'a checkbox' : 'an input')
  return s
}

export const say = (m: Meaning, sayer = new Sayer()): string => sayer.say(m)

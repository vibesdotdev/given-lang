import { answerFields, canonical, isMe, kindOf, pascal, plural, slug, snake, thingOf, type Effect, type Expr, type Field, type Kind, type Limit, type Lit, type Meaning, type N, type Numbered, type Pred, type Some, type Spec, type Thing, type Value } from '../ir'
import { sayerOf } from '../say'
import type { Case, Slice } from '../check'
import type { Action, Row, World } from '../world'
import { buttonName, statementFiles } from './typescript'
import type { Target, Unit } from './target'

const name = (s: string) => snake(s.toLowerCase())
/** Blood fills in `$name` inside a string, so a plain dollar sign is written twice. */
const quoted = (s: string) => JSON.stringify(s).replaceAll('$', '$$$$')
const enumOf = (t: Thing, f: Field) => pascal(t.name) + pascal(f.name)
const type = (t: Thing, f: Field) => (f.type === 'flag' ? 'bool' : f.type === 'text' || f.type === 'date' ? 'str' : f.type === 'number' ? 'i64' : f.type === 'ref' ? 'u64' : enumOf(t, f))
const blank = (f: Field) => (f.type === 'flag' ? 'false' : f.type === 'text' || f.type === 'date' ? '""' : f.type === 'choice' ? `.${pascal(f.options[0]!)}` : '0')
const sorted = (spec: Spec) => [...spec.things.values()].sort((a, b) => (a.plural < b.plural ? -1 : 1))
const doc = (spec: Spec, m: Meaning) => `/// ${sayerOf(spec).say(m)}\n`
const pressName = (spec: Spec, b: Numbered<'button'>) => `press_${buttonName(spec, b).replace(/^press/, '').replace(/([a-z0-9])(?=[A-Z])/g, '$1_').toLowerCase()}`
const NS = 'namespace app\n\n'

const OPS = { eq: '==', ne: '!=', gt: '>', lt: '<', ge: '>=', le: '<=' }

class Writer {
  constructor(private spec: Spec) {}
  private lit(v: Lit, f?: Field | Kind): string { return f?.type === 'choice' ? `.${pascal(String(v))}` : typeof v === 'string' ? quoted(v) : JSON.stringify(v) }
  /** `then` is what to make of the value. Where a link leads to nothing, the whole of it is `none`. */
  work(e: Expr, world: string, names: Record<string, { code: string; t: Thing }>, then: (code: string) => string, none: string, like?: Kind): string {
    const finds: [string, string][] = []
    const kind = (x: Expr) => kindOf(this.spec, x, Object.fromEntries(Object.entries(names).map(([k, v]) => [k, v.t])))
    const found = (set: string, id: string) => { const as = `one${this.ones++}`; finds.push([`(${world}.${name(set)}.find { r => r.id == ${id} })`, as]); return as }
    const say = (x: Expr, as?: Kind): string => {
      if ('lit' in x) return this.lit(x.lit, as)
      if ('var' in x) return x.var === 'me' ? found(this.spec.things.get(this.spec.me!.thing)!.plural, `${world}.me`) : names[x.var]!.code
      if ('find' in x) return found(x.find, say(x.id))
      if ('get' in x) return `${say(x.of)}.${name(x.get)}`
      if ('some' in x || 'count' in x) {
        const set = 'some' in x ? x.some : x.count
        const t = thingOf(this.spec, set)
        const code = x.as
        const all = 'op' in x.where && x.where.op === 'and' && !x.where.of.length
        const test = [this.spec.views.has(set) ? `in_${name(set)}(${world}, ${code})` : '', all ? '' : this.is(x.where, world, { ...names, [x.as]: { code, t } })].filter(Boolean).join(' && ') || 'true'
        return `(${world}.${name(t.plural)}.${'some' in x ? 'any' : 'count'} { ${code} => ${test} })${'some' in x ? '' : '.to_i64()'}`
      }
      if (x.op === 'and') return x.of.map((y) => this.is(y, world, names)).join(' && ')
      if (x.op === 'not') return `!(${this.is(x.of[0], world, names)})`
      if (x.op === 'divides') return `(${say(x.of[0])}) % ${x.by} == 0`
      const [a, b] = x.of
      if (x.op === 'plus' || x.op === 'minus' || x.op === 'times') return `(${say(a)} ${{ plus: '+', minus: '-', times: '*' }[x.op]} ${say(b)})`
      const [ka, kb] = [kind(a), kind(b)]
      if (ka?.type === 'choice' && kb?.type === 'choice') return `"\${${say(a)}}" ${OPS[x.op]} "\${${say(b)}}"`
      return `${say(a, kb)} ${OPS[x.op]} ${say(b, ka)}`
    }
    const code = then(say(e, like))
    return finds.reduceRight((inner, [find, as]) => `match ${find} { .Some(${as}) => ${inner}, .None => ${none} }`, code)
  }
  private ones = 1
  /** Is this so? */
  is(e: Expr, world: string, names: Record<string, { code: string; t: Thing }>): string {
    const code = this.work(e, world, names, (x) => x, 'false')
    return code.startsWith('match ') ? `(${code})` : code
  }
  value(v: Value, it: string, world: string, f?: Field): string {
    if ('lit' in v) return this.lit(v.lit, f)
    if ('its' in v) return `${it}.${name(v.its)}${f?.type === 'text' || f?.type === 'date' ? '.clone()' : ''}`
    if ('calc' in v) throw new Error('worked out by work()')
    if (v.named === 'me') return `who(${world})`
    return name(v.named).toUpperCase()
  }
  pred(p: Pred, t: Thing, world: string, row: string, it: string, about = t): string {
    const names = { row: { code: row, t }, it: { code: it, t: about } }
    if (p.op === 'is') return this.is(p.test, world, names)
    if (p.op === 'me') return `${myName(this.spec, p)}(${world})`
    if (p.op === 'any') return `(${p.of.map((x) => this.pred(x, t, world, row, it, about)).join(' || ')})`
    if (p.op === 'none') return `no_${name(p.set)}(${world})`
    const field = `${row}.${name(p.field)}`
    if (p.op === 'in' || p.op === 'notin') return `${p.op === 'in' ? '' : '!'}has_${name(p.set)}${p.by ? `_by_${name(p.by)}` : ''}(${world}, ${field})`
    const f = t.fields.find((x) => x.name === p.field)
    if (f?.type === 'flag' && p.op === 'eq' && 'lit' in p.value) return p.value.lit ? field : `!${field}`
    if ('calc' in p.value) return this.is({ op: p.op, of: [{ get: p.field, of: { var: 'row' } }, p.value.calc] }, world, names)
    if (isMe(p.value)) return `(who(${world}) != 0 && ${field} ${p.op === 'ne' ? '!=' : '=='} who(${world}))`
    return `${field} ${OPS[p.op]} ${this.value(p.value, it, world, f)}`
  }
  some(s: Some, world: string, row: string, it: string, about?: Thing): string {
    const t = thingOf(this.spec, s.from)
    const parts = s.where.map((p) => this.pred(p, t, world, row, it, about))
    if (this.spec.views.has(s.from)) parts.unshift(`in_${name(s.from)}(${world}, ${row})`)
    return parts.join(' && ') || 'true'
  }
  /** The ids of whatever breaks a promise. */
  wrong(l: Limit): string {
    if (l.kind === 'never') {
      const t = thingOf(this.spec, l.which.from)
      return `    let out: Vec<u64> = []\n    for x in w.${name(t.plural)} { if ${this.some(l.which, 'w', 'x', 'x')} { out.push(x.id) } }\n    out\n`
    }
    const t = thingOf(this.spec, l.of.from)
    const inside = (x: string) => this.some(l.of, 'w', x, x)
    return `    let out: Vec<u64> = []\n    for x in w.${name(t.plural)} {\n        if !(${inside('x')}) { continue }\n        let same: u64 = 0\n        for y in w.${name(t.plural)} { if ${l.per ? `y.${name(l.per)} == x.${name(l.per)} && ` : ''}${inside('y')} { same += 1 } }\n        if same > ${l.max} { out.push(x.id) }\n    }\n    out\n`
  }
  effect(e: Effect, it: string, i: number, about?: Thing): string {
    const names = about && { row: { code: it, t: about }, it: { code: it, t: about } }
    if (e.do === 'add') {
      const t = this.spec.things.get(e.thing)!
      const fields = Object.entries(e.with).map(([k, v]) => {
        const f = t.fields.find((x) => x.name === k)!
        const none = f.type === 'choice' ? `${enumOf(t, f)}${blank(f)}` : blank(f)
        return `, ${name(k)}: ${'calc' in v ? this.work(v.calc, 'now', e.each ? { ...names, row: { code: 'x', t: thingOf(this.spec, e.each) } } : names ?? {}, (x) => (f.type === 'text' || f.type === 'date' ? `${x}.clone()` : x), none, f) : this.value(v, it, 'now', f)}`
      })
      if (e.each) { // every one is worked out first, and then each gets its own id
        const [u, all] = [thingOf(this.spec, e.each), `all${i || ''}`]
        return `let ${all}: Vec<${pascal(t.name)}> = []\nfor x in now.${name(u.plural)} { if ${this.some({ from: e.each, where: [] }, 'now', 'x', 'x')} { ${all}.push(${pascal(t.name)} { id: 0${fields.join('')} }) } }\n` +
          `for one in ${all} {\n    let next = one.clone()\n    next.id = next_${name(t.name)}(now)\n    put_${name(t.name)}(mut now, move next)?\n}`
      }
      return `put_${name(t.name)}(mut now, ${pascal(t.name)} { id: next_${name(t.name)}(now)${fields.join('')} })?`
    }
    const t = thingOf(this.spec, e.which.from)
    const hit = `hit${i || ''}`
    const find = `let ${hit}: Vec<u64> = []\nfor x in now.${name(t.plural)} { if ${this.some(e.which, 'now', 'x', it, about)} { ${hit}.push(x.id) } }\n`
    if (e.do === 'remove') return `${find}for id in ${hit} { drop_${name(t.name)}(mut now, id)? }`
    const f = t.fields.find((x) => x.name === e.field)!
    const at = `now.${name(t.plural)}[i]`
    if ('calc' in e.value) { // worked out for every one before any of them changes
      const text = f.type === 'text' || f.type === 'date' ? '.clone()' : ''
      const next = `next${i || ''}`
      const work = this.work(e.value.calc, 'now', { ...names, row: { code: 'x', t } }, (x) => `.Some(${x}${text})`, '.None', f)
      return `let ${hit}: Vec<u64> = []\nlet ${next}: Vec<${type(t, f)}> = []\nfor x in now.${name(t.plural)} {\n    if !(${this.some(e.which, 'now', 'x', it, about)}) { continue }\n` +
        `    let new: Option<${type(t, f)}> = ${work}\n    if new is .Some(value) {\n        ${hit}.push(x.id)\n        ${next}.push(value${text})\n    }\n}\n` +
        `for k in 0..${hit}.len() {\n    for i in 0..now.${name(t.plural)}.len() {\n        if ${at}.id != ${hit}[k] { continue }\n${this.put(e, t, f, at, `${next}[k]${text}`).replace(/^/gm, '        ')}\n    }\n}`
    }
    const value = this.value(e.value, it, 'now', f)
    if (!limited(this.spec, t, f)) return `${find}for i in 0..now.${name(t.plural)}.len() { if ${hit}.contains(${at}.id) { ${this.put(e, t, f, at, value)} } }`
    return `${find}for i in 0..now.${name(t.plural)}.len() {\n    if !${hit}.contains(${at}.id) { continue }\n${this.put(e, t, f, at, value).replace(/^/gm, '    ')}\n}`
  }
  private put(e: Extract<Effect, { do: 'set' }>, t: Thing, f: Field, at: string, value: string): string {
    if (!limited(this.spec, t, f)) return `${at}.${name(f.name)} ${e.how === 'up' ? '+=' : e.how === 'down' ? '-=' : '='} ${value}`
    return `let next = ${e.how ? `${at}.${name(f.name)} ${e.how === 'up' ? '+' : '-'} ` : ''}${value}\n${changing(t, f, at, 'next')}\n${at}.${name(f.name)} = move next`
  }
  effects(es: Effect[], it: string, pad: string, about?: Thing): string { return es.map((e, i) => this.effect(e, it, i, about).replace(/^/gm, pad) + '\n').join('') }
}

/** Does a sentence limit who may change this? */
const limited = (spec: Spec, t: Thing, f: Field) => spec.guards.some((g) => g.act === 'change' && g.thing === t.name && (!g.field || g.field === f.name))
const changing = (t: Thing, f: Field, at: string, next: string) => `if ${at}.${name(f.name)} != ${next} {\n    let old = ${at}.clone()\n    may_change_${name(t.name)}(now, old, "${f.name}")?\n}`
/** "I am admin" is i_am_admin. */
const myName = (spec: Spec, p: Pred) => sayerOf(spec).condition(p).toLowerCase().replace(/-(?=\d)/g, 'minus_').replace(/\W+/g, '_').replace(/_$/, '')

/** What a meaning's code depends on besides itself. Adding needs a whole shape; the rest, just some fields. */
function shapes(spec: Spec, m: unknown): unknown {
  const text = canonical(m)
  return [
    [...spec.views.keys()].filter((v) => text.includes(`"${v}"`)).map((v) => [v, 'view', thingOf(spec, v).name]),
    [...spec.things.values()]
      .filter((t) => text.includes(`"${t.plural}"`) || text.includes(`"${t.name}"`) || [...spec.views.keys()].some((v) => text.includes(`"${v}"`) && thingOf(spec, v) === t))
      .map((t) => [t.name, t.plural, t.fields.filter((f) => text.includes(`"${f.name}"`))]),
  ]
}

const effectsOf = (x: unknown): Effect[] => ((x as { do?: Effect[] }).do ?? [])
const ruleName = (n: N, k: number) => `${slug(n).replaceAll('-', '_')}${k > 1 ? `_${k}` : ''}`

function units(spec: Spec): Unit[] {
  const out: Unit[] = []
  const put = (path: string, from: unknown, text: () => string) => out.push({ path, from, text: () => text().trimEnd() + '\n' })
  const things = sorted(spec)
  const manifest = 'Package {\n    name: "app"\n    version: "0.1.0"\n}\n'
  put('package.blood', manifest, () => manifest)

  const start = (t: Thing) => (t.single ? `[${pascal(t.name)} { id: 1${Object.entries(t.single).map(([k, v]) => { const f = t.fields.find((x) => x.name === k)!; return `, ${name(k)}: ${f.type === 'choice' ? `${enumOf(t, f)}.${pascal(String(v))}` : JSON.stringify(v)}` }).join('')} }]` : '[]')
  put('world.blood', [things.map((t) => [t.name, t.plural, t.single ? [t.single, t.fields] : 0]), !!spec.me], () =>
    `${NS}/// Everything the program remembers.\n@derive(Eq, Hash, Show)\npub struct World {\n${things.map((t) => `    pub ${name(t.plural)}: Vec<${pascal(t.name)}> = ${start(t)},\n`).join('')}${spec.me ? '    pub me: u64 = 0, // whoever is asking for a change, or 0 for nobody\n' : ''}}\n\n` +
    `/// A sentence said no, and this is the sentence. Nothing was changed.\n@derive(Eq, Show)\npub struct Refused { pub why: str }\n`)

  for (const t of things)
    put(`things/${name(t.name)}.blood`, [t.name, t.plural, t.fields], () => {
      const [T, one, many] = [pascal(t.name), name(t.name), name(t.plural)]
      const enums = t.fields.filter((f) => f.type === 'choice').map((f) => `@derive(Copy, Eq, Hash, Show)\npub enum ${enumOf(t, f)} { ${(f as { options: string[] }).options.map(pascal).join(', ')} }\n\n`).join('')
      return `${NS}${enums}@derive(Eq, Hash, Show)\npub struct ${T} {\n    pub id: u64,\n${t.fields.map((f) => `    pub ${name(f.name)}: ${type(t, f)} = ${f.type === 'choice' ? enumOf(t, f) : ''}${blank(f)},\n`).join('')}}

pub fn has_${many}(w: World, id: u64) -> bool {
    for x in w.${many} { if x.id == id { return true } }
    false
}

/// The lowest id that is not taken.
pub fn next_${one}(w: World) -> u64 {
    let id: u64 = 1
    while has_${many}(w, id) { id += 1 }
    id
}

priv fn put_${one}(mut w: World, move x: ${T}) fails { Refused } {
    may_add_${one}(w, x)?
    w.${many}.push(move x)
    w.${many}.sort_by { (a: ${T}, b: ${T}) -> Ordering => a.id.cmp(b.id) }
}

priv fn drop_${one}(mut w: World, id: u64) fails { Refused } {
    for x in w.${many} { if x.id == id { may_remove_${one}(w, x)? } }
    w.${many}.retain { x => x.id != id }
}
`
    })

  if (spec.ones.length) {
    const ones = spec.ones.map(({ n: _n, ...o }) => o)
    put('names.blood', ones, () => NS + ones.map((o) => `${doc(spec, o)}pub const ${name(o.name).toUpperCase()}: u64 = ${o.id}\n`).join('\n'))
  }

  for (const { n: _n, ...v } of spec.views.values())
    put(`sets/${name(v.name)}.blood`, [v, shapes(spec, v)], () => {
      const t = thingOf(spec, v.of.from)
      return `${NS}${doc(spec, v)}pub fn in_${name(v.name)}(w: World, x: ${pascal(t.name)}) -> bool {\n    ${new Writer(spec).some(v.of, 'w', 'x', 'x')}\n}

pub fn has_${name(v.name)}(w: World, id: u64) -> bool {
    for x in w.${name(t.plural)} { if x.id == id && in_${name(v.name)}(w, x) { return true } }
    false
}
`
    })

  for (const { n: _n, ...v } of spec.numbers.values())
    put(`numbers/${name(v.name)}.blood`, [v, shapes(spec, v)], () => {
      const t = thingOf(spec, v.of.from)
      return `${NS}${doc(spec, v)}pub fn ${name(v.name)}(w: World) -> i64 {\n    let sum: i64 = 0\n    for x in w.${name(t.plural)} { if ${new Writer(spec).some(v.of, 'w', 'x', 'x')} { sum += ${v.sum ? v.sum.map((f) => `x.${name(f)}`).join(' * ') : '1'} } }\n    sum\n}\n`
    })
  if (spec.me) {
    const users = name(spec.things.get(spec.me.thing)!.plural)
    const text = `${NS}${doc(spec, { kind: 'me', thing: spec.me.thing })}/// The id of whoever is asking, or 0 for nobody.\npub fn who(w: World) -> u64 { if has_${users}(w, w.me) { w.me } else { 0 } }\n`
    put('me.blood', text, () => text)
  }
  const asked = new Map<string, Extract<Pred, { op: 'me' | 'none' }>>()
  const ask = (x: unknown): void => {
    if (!x || typeof x !== 'object') return
    const p = x as Pred
    if (p.op === 'me') asked.set(myName(spec, p), p)
    if (p.op === 'none') asked.set(`no_${name(p.set)}`, p)
    Object.values(x).forEach(ask)
  }
  ;[...spec.views.values(), ...spec.numbers.values(), ...spec.rules, ...spec.guards, ...spec.buttons].forEach(ask)
  for (const [fn, p] of asked)
    put(`links/${fn}.blood`, [fn, p, shapes(spec, p), spec.me?.thing ?? 0], () => {
      const t = p.op === 'none' ? thingOf(spec, p.set) : spec.things.get(spec.me!.thing)!
      const w = new Writer(spec)
      const [test, found] = p.op === 'none' ? [w.some({ from: p.set, where: [] }, 'w', 'x', 'x'), 'false'] : [`x.id == w.me${p.is ? ` && ${w.pred(p.is, t, 'w', 'x', 'x')}` : ''}`, 'true']
      return `${NS}pub fn ${fn}(w: World) -> bool {\n    for x in w.${name(t.plural)} { if ${test} { return ${found} } }\n    ${found === 'true' ? 'false' : 'true'}\n}\n`
    })
  // "Books that have a loan" looks through loans by their book.
  const links = new Map<string, { set: string; by: string }>()
  const link = (x: unknown): void => {
    if (!x || typeof x !== 'object') return
    const p = x as { set?: string; by?: string }
    if (typeof p.set === 'string' && typeof p.by === 'string') links.set(`${p.set} ${p.by}`, { set: p.set, by: p.by })
    Object.values(x).forEach(link)
  }
  ;[...spec.views.values(), ...spec.numbers.values(), ...spec.rules, ...spec.everys, ...spec.guards, ...spec.refuses, ...spec.buttons].forEach(link)
  for (const { set, by } of links.values())
    put(`links/${name(set)}_by_${name(by)}.blood`, [set, by, shapes(spec, [set])], () => {
      const t = thingOf(spec, set)
      const inside = spec.views.has(set) ? ` && in_${name(set)}(w, x)` : ''
      return `${NS}/// Does any of ${set} have this as its ${by}?\npub fn has_${name(set)}_by_${name(by)}(w: World, id: u64) -> bool {\n    for x in w.${name(t.plural)} { if x.${name(by)} == id${inside} { return true } }\n    false\n}\n`
    })

  const named = statementFiles([...spec.rules, ...spec.everys, ...spec.guards, ...spec.refuses]).map(({ m, k }) => ({ m, fn: ruleName(m.n, k) }))
  /** Which of the things this changes have limits on that. */
  const checked = (x: unknown): string[] => effectsOf(x).filter((e) => e.do === 'set' && limited(spec, thingOf(spec, e.which.from), { name: e.field } as Field)).map((e) => canonical(e))
  for (const { m: { n: _n, ...m }, fn } of named) {
    const adds = m.kind === 'rule' || m.kind === 'every' ? m.do.flatMap((e) => (e.do === 'add' ? [spec.things.get(e.thing)] : [])) : []
    put(`rules/${fn}.blood`, [fn, m, shapes(spec, m), adds, checked(m)], () => {
      const w = new Writer(spec)
      if (m.kind === 'every') return `${NS}${doc(spec, m)}/// Something with a clock has to call this on time.\npub fn World.every_${fn}(mut w: World) fails { Refused } {\n    let now = w.clone()\n${w.effects(m.do, '', '    ')}    settle(w.clone(), mut now)?\n    w = move now\n}\n`
      if (m.kind === 'refuse') return `${NS}${doc(spec, m)}priv fn ${fn}(w: World) -> Vec<u64> {\n${w.wrong(m.what)}}\n`
      if (m.kind === 'guard') {
        const t = spec.things.get(m.thing)!
        return `${NS}${doc(spec, m)}priv fn ${fn}(w: World, x: ${pascal(t.name)}) -> bool {\n    ${m.when.map((p) => w.pred(p, t, 'w', 'x', 'x')).join(' && ')}\n}\n`
      }
      const t = thingOf(spec, m.set.from)
      const [from, to] = m.on === 'added' ? ['base', 'was'] : ['was', 'base']
      const iff = m.if.length ? `        if !(${m.if.map((p) => w.pred(p, t, 'now', 'it', 'it')).join(' && ')}) { continue }\n` : ''
      return `${NS}${doc(spec, m)}priv fn ${fn}(was: World, base: World, mut now: World) fails { Refused } {
    for it in ${from}.${name(t.plural)} {
        if !(${w.some(m.set, from, 'it', 'it')}) { continue }
        let still = false
        for x in ${to}.${name(t.plural)} { if x.id == it.id && ${w.some(m.set, to, 'x', 'x')} { still = true } }
        if still { continue }
${iff}${w.effects(m.do, 'it', '        ', t)}    }
}
`
    })
  }

  const why = (m: Meaning) => quoted(sayerOf(spec).say(m))
  const wiring = [things.map((t) => t.name), spec.me?.thing ?? 0, named.map(({ m, fn }) => [fn, m.kind, m.kind === 'guard' || m.kind === 'refuse' ? [m, why(m)] : ''])]
  put('settle.blood', wiring, () => {
    const may = things.flatMap((t) => (['add', 'remove'] as const).map((act) => {
      const mine = named.filter(({ m }) => m.kind === 'guard' && m.act === act && m.thing === t.name)
      const body = mine.map(({ m, fn }) => `    if !${fn}(w, x) { fail Refused { why: ${why(m)} } }\n`).join('')
      return `priv fn may_${act}_${name(t.name)}(w: World, x: ${pascal(t.name)}) fails { Refused } {\n${body}}\n`
    }))
    for (const t of things) {
      const mine = named.filter(({ m }) => m.kind === 'guard' && m.act === 'change' && m.thing === t.name)
      if (mine.length) may.push(`priv fn may_change_${name(t.name)}(w: World, x: ${pascal(t.name)}, field: str) fails { Refused } {\n${mine.map(({ m, fn }) => `    if ${m.kind === 'guard' && m.field ? `field == "${m.field}" && ` : ''}!${fn}(w, x) { fail Refused { why: ${why(m)} } }\n`).join('')}}\n`)
    }
    const rules = named.filter(({ m }) => m.kind === 'rule')
    const refuses = named.filter(({ m }) => m.kind === 'refuse')
    const allow = refuses.length ? `    // What was already wrong may stay, or it could never be put right.\n${refuses.map(({ m, fn }) => `    let old_${fn} = ${fn}(first)\n    for id in ${fn}(now) { if !old_${fn}.contains(id) { fail Refused { why: ${why(m)} } } }\n`).join('')}` : ''
    return `${NS}/// Apply every "whenever" until nothing more happens.
priv fn settle(move start: World, mut now: World) fails { Refused } {
${refuses.length ? '    let first = start.clone()\n' : ''}    let was = move start
    loop {
        let base = now.clone()
${rules.map(({ fn }) => `        ${fn}(was, base, mut now)?\n`).join('')}        if now == base { break }
        was = move base
    }
${allow}${spec.me ? `    if who(now) == 0 { now.me = 0 }\n` : ''}}

${may.join('\n')}`
  })

  const buttons = spec.buttons.map((b) => ({ ...b, n: pressName(spec, b) }))
  put('changes.blood', [spec.outsides.map(({ n: _n, ...m }) => m), things.map((t) => [t.name, t.plural, t.fields, !!t.single, t.fields.filter((f) => limited(spec, t, f)).map((f) => f.name)]), buttons, shapes(spec, buttons), buttons.map(checked)], () => {
    const w = new Writer(spec)
    const change = (head: string, body: string) => `${head} {\n    let now = w.clone()\n${body}    settle(w.clone(), mut now)?\n    w = move now\n}\n`
    const all = things.flatMap((t) => {
      const [T, one, many] = [pascal(t.name), name(t.name), name(t.plural)]
      return [
        ...(t.single ? [] : [
          change(`pub fn World.add_${one}(mut w: World, move x: ${T}) fails { Refused }`, `    put_${one}(mut now, move x)?\n`),
          change(`pub fn World.remove_${one}(mut w: World, id: u64) fails { Refused }`, `    drop_${one}(mut now, id)?\n`),
        ]),
        ...t.fields.filter((f) => f.type !== 'ref').map((f) =>
          change(`pub fn World.set_${one}_${name(f.name)}(mut w: World, id: u64, move value: ${type(t, f)}) fails { Refused }`,
            limited(spec, t, f)
              ? `    for i in 0..now.${many}.len() {\n        if now.${many}[i].id != id { continue }\n${changing(t, f, `now.${many}[i]`, 'value').replace(/^/gm, '        ')}\n        now.${many}[i].${name(f.name)} = value${f.type === 'text' || f.type === 'date' ? '.clone()' : ''}\n    }\n`
              : `    for i in 0..now.${many}.len() { if now.${many}[i].id == id { now.${many}[i].${name(f.name)} = value${f.type === 'text' || f.type === 'date' ? '.clone()' : ''} } }\n`)),
      ]
    })
    for (const { n: _n, ...m } of spec.outsides) {
      const t = spec.things.get(m.thing)!
      const many = name(t.plural)
      const fields = answerFields(m).reverse() // the answer goes in last, because nothing can change after it
      const at = `now.${many}[i]`
      all.push(`${doc(spec, m)}/// Something else has to ask, for each one whose answer is still .Waiting, and put in what it hears.\n` +
        change(`pub fn World.answer_${name(t.name)}(mut w: World, id: u64, ${fields.map((f) => `move ${name(f.name)}: ${type(t, f)}`).join(', ')}) fails { Refused }`,
          `    for i in 0..now.${many}.len() {\n        if ${at}.id != id { continue }\n${fields.map((f) => `${changing(t, f, at, name(f.name)).replace(/^/gm, '        ')}\n        ${at}.${name(f.name)} = ${name(f.name)}${f.type === 'text' || f.type === 'date' ? '.clone()' : ''}\n`).join('')}    }\n`))
    }
    buttons.forEach(({ n: fn, ...b }) => {
      if (!b.set) return void all.push(doc(spec, b) + change(`pub fn World.${fn}(mut w: World) fails { Refused }`, w.effects(b.do, '', '    ')))
      const t = thingOf(spec, b.set)
      const inside = spec.views.has(b.set) ? ` || !in_${name(b.set)}(w, it)` : ''
      all.push(doc(spec, b) + change(`pub fn World.${fn}(mut w: World, id: u64) fails { Refused }`,
        `    for it in w.${name(t.plural)} {\n        if it.id != id${inside} { continue }\n${w.effects(b.do, 'it', '        ', t)}    }\n`))
    })
    return `${NS}// Each change below is all or nothing: it works on a copy, and keeps it only if nothing refused.\n\n${all.join('\n')}`
  })

  const texts = spec.page.filter((p) => p.kind === 'text').map((p) => p.text)
  if (texts.length) {
    const main = `${NS}fn main() fails { std.sys.IoError } {\n    provide { std.sys.Host } {\n${texts.map((t) => `        std.sys.Stdio.write_out(${quoted(`${t}\n`)})?\n`).join('')}    }\n}\n`
    put('main.blood', main, () => main)
  }
  return out
}

export const blood: Target = { name: 'blood', version: 6, units, tries: async (...a) => (await import('./blood.try')).tryBlood(...a), most: 1500 }

// ---- holding the generated Blood to the checker's behaviour

/** A Blood test that replays every change the checker explored and compares the results. */
export function bloodConformance(spec: Spec, fields: Slice['fields'], cases: Case[]): string {
  const things = sorted(spec)
  const cell = (f: Field, r: Row) => (f.name in r ? (f.type === 'flag' ? (r[f.name] ? 1 : 0) : f.type === 'choice' ? f.options.indexOf(String(r[f.name])) : r[f.name]) : f.type === 'text' || f.type === 'date' ? '' : 0)
  const row = (t: Thing, r: Row) => [r.id, ...t.fields.map((f) => cell(f, r))].join(',')
  const world = (w: World | null) => (w ? [...things.map((t) => (w[t.plural] ?? []).map((r) => row(t, r)).join(' ')), ...(spec.me ? [w.me?.[0]?.id ?? 0] : [])].join(';') : 'refused')
  const act = (a: Action): string => {
    if (a.do === 'press') return `press ${a.button}/${a.id ?? 0}/`
    if (a.do === 'tick') return `tick ${a.every}/0/`
    if (a.do === 'restart' || a.do === 'effect' || a.do === 'sign') throw new Error('only for checking')
    const t = thingOf(spec, a.set)
    if (a.do === 'add') return `add ${t.name}/0/${row(t, a.row)}`
    if (a.do === 'remove') return `remove ${t.name}/${a.id}/`
    if (a.do === 'answer') return `answer ${t.name}/${a.id}/${answerFields(spec.outsides.find((o) => o.thing === t.name)!).reverse().map((f) => cell(f, { id: 0, ...a.with })).join(',')}`
    return `set ${t.name} ${a.field}/${a.id}/${cell(t.fields.find((f) => f.name === a.field)!, { id: 0, [a.field]: a.value })}`
  }
  const read = (t: Thing, f: Field, text: string) =>
    f.type === 'flag' ? `${text} == "1"` : f.type === 'text' || f.type === 'date' ? `${text}.clone()` : f.type === 'number' ? `std.num.parse_i64(${text}) ?? 0`
    : f.type === 'ref' ? `num(${text})` : `[${f.options.map((o) => `${enumOf(t, f)}.${pascal(o)}`).join(', ')}][num(${text})]`
  const arms: string[] = []
  for (const t of things) {
    if (!(t.plural in fields)) continue
    if (!t.single) arms.push(`if verb == "add ${t.name}" { w.add_${name(t.name)}(${name(t.name)}_of(arg))?; return }`, `if verb == "remove ${t.name}" { w.remove_${name(t.name)}(id)?; return }`)
    for (const f of t.fields) if (f.type !== 'ref') arms.push(`if verb == "set ${t.name} ${f.name}" { w.set_${name(t.name)}_${name(f.name)}(id, ${read(t, f, 'arg')})?; return }`)
  }
  for (const o of spec.outsides) {
    const t = spec.things.get(o.thing)!
    if (t.plural in fields) arms.push(`if verb == "answer ${t.name}" { let c = arg.split(","); w.answer_${name(t.name)}(id, ${answerFields(o).reverse().map((f, i) => read(t, f, `c[${i}]`)).join(', ')})?; return }`)
  }
  spec.buttons.forEach((b, i) => arms.push(`if verb == "press ${i}" { w.${pressName(spec, b)}(${b.set ? 'id' : ''})?; return }`))
  statementFiles([...spec.rules, ...spec.everys]).filter(({ m }) => m.kind === 'every').forEach(({ m, k }, i) => arms.push(`if verb == "tick ${i}" { w.every_${ruleName(m.n, k)}()?; return }`))
  // Named numbers and sets are compared as text: "3 -2|1 2,,4"
  const facts = (c: Case) => `${Object.values(c.numbers).join(' ')}|${Object.values(c.sets).map((ids) => ids.join(' ')).join(',')}`
  const views = [...spec.views.values()]
  return `${NS}// Every change the checker tried, as "situation > change > result > named numbers and sets".

priv fn num(s: str) -> u64 { std.num.parse_u64(s) ?? 0 }
${things.map((t) => `
priv fn ${name(t.name)}_of(s: str) -> ${pascal(t.name)} {
    let c = s.split(",")
    ${pascal(t.name)} { id: num(c[0])${t.fields.map((f, i) => `, ${name(f.name)}: ${read(t, f, `c[${i + 1}]`)}`).join('')} }
}
`).join('')}
priv fn world_of(s: str) -> World {
    let w = World { ${things.map((t) => `${name(t.plural)}: []`).join(', ')} }
    let sets = s.split(";")
${things.map((t, i) => `    for r in sets[${i}].split(" ") { if !r.is_empty() { w.${name(t.plural)}.push(${name(t.name)}_of(r)) } }\n`).join('')}${spec.me ? `    w.me = num(sets[${things.length}])\n` : ''}    w
}

priv fn act(mut w: World, verb: str, id: u64, arg: str) fails { Refused } {
${arms.map((a) => `    ${a}\n`).join('')}}

priv fn facts(w: World) -> str {
    let numbers: Vec<str> = [${[...spec.numbers.keys()].map((n) => `"\${${name(n)}(w)}"`).join(', ')}]
    let sets: Vec<str> = []
${views.map((v) => { const t = thingOf(spec, v.name); return `    let ${name(v.name)}_ids: Vec<str> = []\n    for x in w.${name(t.plural)} { if in_${name(v.name)}(w, x) { ${name(v.name)}_ids.push("\${x.id}") } }\n    sets.push(std.text.join(${name(v.name)}_ids, " "))\n` }).join('')}    let left = std.text.join(numbers, " ")
    let right = std.text.join(sets, ",")
    "\${left}|\${right}"
}

test "behaves as the sentences say" {
    let wrong: Vec<str> = []
    for line in CASES.split("\\n") {
        if line.is_empty() { continue }
        let part = line.split(" > ")
        let how = part[1].split("/")
        let w = world_of(part[0])
        let refused = try { act(mut w, how[0], num(how[1]), how[2])?; false } catch { Refused { .. } => true }
        let ok = if part[2] == "refused" { refused } else { !refused && w == world_of(part[2]) && facts(w) == part[3] }
        if !ok { wrong.push(line.clone()) }
    }
    if !wrong.is_empty() { std.test.fail_msg(wrong[0]) }
    assert wrong.is_empty()
}

const CASES: str = "${cases.map((c) => `${world(c.world)} > ${act(c.action)} > ${world(c.result)} > ${facts(c)}`).join('\\n')}"
`
}

// What a change can touch, worked out from the sentences before anything runs, so that a database only makes two changes
// wait for each other when one could look at what the other does. Every condition is a look at some rows of a table:
// those where one column has a value that the changed row says ("the sessions of that user"), or else all of them.

import { asks, thingOf, type Effect, type Expr, type Limit, type Lit, type Numbered, type Pred, type Some, type Spec, type Thing } from '../ir'

/** A value that is known as soon as a row changes: one of its fields, a fixed one, who is asking, or the id of something new. */
export type Known = { its: string } | { lit: Lit } | { me: true } | { fresh: true }
export type Kind = 'add' | 'remove' | 'change'
/** A change to one row. A row that changes in several fields is several of these. */
export type Change = { thing: Thing; kind: Kind; field?: string }
/** Taken before a change is looked at. `col`: only the rows with that value there; without it, all of a table; `gate`: what everyone
 *  passes who goes by value, and what is shut by a change that can't tell which values it will need. */
export type Need = { table: Thing; col?: string; gate?: true; val?: Known; looks: boolean; writes: boolean; only?: Some[] }
/** Rows that will be pointed at or changed. They are held first, as whoever changes one directly has it before anything else. */
export type Hold = { table: Thing; col: string; val: Known; how: 'keep' | 'change' | 'remove'; looks?: true }
export type Needs = { needs: Need[]; holds: Hold[] }

type Row = { thing: Thing; known: Record<string, Known | undefined>; self?: boolean }
type Seen = Row & { root?: boolean; cols: Set<string>; back: (col: string, values: string) => string | undefined }
type Link = { col: string; val?: Known; of?: Expr; env: Record<string, Seen> }
/** `near`: the ones a sentence is about for which this look can have changed, given values of one of its columns. */
export type Look = { thing: Thing; links: Link[]; cols: Set<string>; near?: { col: string; root?: string; ids: (values: string) => string; owned: boolean } }
type Sentence = { m: Numbered<'rule'> | Numbered<'refuse'>; set: Some; base: Thing; alone: boolean; cols: Set<string>; looks: Look[] }

const mentions = (e: unknown, name: string): boolean => !!e && typeof e === 'object' && ((e as { var?: string }).var === name || Object.values(e).some((x) => mentions(x, name)))
const ALL = '*'
const meets = (cols: Set<string>, field?: string) => field === undefined || cols.has(ALL) || cols.has(field)
const known = (r: Row, f: string): Known | undefined => (r.self ? (f in r.known ? r.known[f] : { its: f }) : r.known[f])
const same = (a?: Known, b?: Known) => JSON.stringify(a) === JSON.stringify(b)

/** Is this what a row of `t` points at, and does it only have to stay? What it pointed at before stays as long as the row itself is held,
 *  so only what it points at now has to be. */
export const pointsAt = (t: Thing, h: Hold): boolean => h.how === 'keep' && points(t, h)
/** Does it matter that what a row of `t` points at wasn't there to be held? */
export const canMiss = (t: Thing, h: Hold): boolean => (h.how !== 'keep' || !!h.looks) && points(t, h)
const points = (t: Thing, h: Hold): boolean => h.col === 'id' && 'its' in h.val && t.fields.some((f) => f.name === (h.val as { its: string }).its && f.type === 'ref' && f.to === h.table.name)

export class Reach {
  readonly sentences: Sentence[]
  /** Every column whose value some change goes by, or no column for all of a table, and which of a row's fields decide it. */
  private families = new Map<string, { table: Thing; col?: string; looks: { cols: Set<string>; only?: Some }[] }>()
  private gated = new Set<Thing>()
  private often = new Set<string>() // looked at by what is added, so that those who look can do so side by side, and otherwise those who write can
  /** Does this keep everyone else who needs it waiting, or only those of the other kind? */
  shuts!: (n: Need) => boolean
  private made = new Map<string, Needs>()
  private tangled = new Map<string, Thing>()

  constructor(private spec: Spec, private sql: { set: (name: string) => string; q: (name: string) => string; table: (t: Thing) => string; oneOf: (value: string, queries: string[]) => string }) {
    this.sentences = [...spec.rules, ...spec.refuses].map((m) => {
      const set = m.kind === 'rule' ? m.set : m.what.kind === 'never' ? m.what.which : m.what.of
      const base = thingOf(spec, set.from)
      const { root, looks } = this.look(set, { thing: base, known: {} })
      if (m.kind === 'refuse' && m.what.kind === 'atmost' && m.what.per) root.cols.add(m.what.per)
      const alone = !looks.length && !asks(spec, set)
      if (!alone && m.kind === 'rule') root.cols.add(ALL) // it is remembered as it was
      return { m, set, base, alone, cols: root.cols, looks }
    })
    // First to see what is looked at, and then again to see who has to say that they change it.
    const all = this.changes()
    const size = () => [...this.families.values()].reduce((n, f) => n + f.looks.length, this.gated.size)
    const settle = () => { for (let before = -1; before !== size();) { before = size(); for (const c of all) this.made.set(this.key(c), this.follow(c)) } }
    settle()
    this.tangle(all)
    if (this.tangled.size) settle()
    // What nobody ever writes needs no waiting for, and what is added is made to wait as little as can be.
    const every = [...this.made.entries()].flatMap(([k, x]) => x.needs.map((n) => ({ n, add: k.includes('/add/') })))
    const id = (n: Need) => `${n.table.name}/${n.col ?? ''}`
    const written = new Set(every.filter((x) => x.n.writes).map((x) => id(x.n)))
    for (const x of this.made.values()) x.needs = x.needs.filter((n) => n.gate || written.has(id(n)))
    for (const { n, add } of every) if (!n.gate && (!n.col || n.col === 'id' || (add && n.looks && !n.writes))) this.often.add(id(n))
    this.shuts = (n) => (n.gate ? n.looks || n.writes : (n.looks && n.writes) || (this.often.has(id(n)) ? n.writes : n.looks))
  }
  /** Columns that something is looked for by. */
  sought(): { table: Thing; col: string }[] { return [...this.families.values()].flatMap((f) => (f.col ? [{ table: f.table, col: f.col }] : [])) }
  /**
   * One change can hold a user and go on to its sessions, while another holds a session and goes on to its user. Those would end up
   * waiting for each other, so when tables lead to each other like that, whoever goes from one to the next does so one at a time.
   */
  private tangle(all: Change[]): void {
    const goes = all.filter((c) => c.kind !== 'add').flatMap((c) => this.of(c).holds.filter((h) => h.how !== 'keep').map((h) => ({ c, from: c.thing, to: h.table })))
    const from = (t: Thing, seen = new Set<Thing>()): Set<Thing> => { for (const g of goes) if (g.from === t && !seen.has(g.to)) { seen.add(g.to); from(g.to, seen) } return seen }
    for (const g of goes) if (g.from === g.to || from(g.to).has(g.from)) this.tangled.set(this.key(g.c), [...this.spec.things.values()].find((t) => t === g.from || (from(g.from).has(t) && from(t).has(g.from)))!)
  }
  /** Every kind of change there can be. What is settled is never changed. */
  changes(): Change[] { return [...this.spec.things.values()].flatMap((thing): Change[] => [{ thing, kind: 'add' }, { thing, kind: 'remove' }, ...thing.fields.filter((f) => !this.spec.guards.some((g) => g.settled && g.thing === thing.name && g.field === f.name)).map((f): Change => ({ thing, kind: 'change', field: f.name }))]) }
  private key(c: Change) { return `${c.thing.name}/${c.kind}/${c.field ?? ''}` }
  of(c: Change): Needs { return this.made.get(this.key(c))! }

  /** The sentences that a change can matter to once it is made. */
  matters(c: Change): Sentence[] {
    return this.sentences.filter((s) => (c.thing === s.base && this.itself(s, c)) || s.looks.some((l) => this.through(l, c)))
  }
  private itself(s: Sentence, c: Change): boolean {
    const m = s.m
    if (s.alone && c.kind === 'remove' && (m.kind === 'rule' ? m.on === 'added' : m.what.kind === 'never')) return false
    if (s.alone && c.kind === 'add' && m.kind === 'rule' && m.on === 'removed') return false
    return meets(s.cols, c.field)
  }
  /** Nothing that is kept can point at something new, and whoever points at it in the same change has changed as well. */
  private through(l: Look, c: Change): boolean { return l.thing === c.thing && meets(l.cols, c.field) && !(c.kind === 'add' && l.near?.owned) }
  /** Does deciding whether this change may be made look at other things? */
  asksFirst(c: Change): boolean {
    return this.guards(c).some((g) => { const r = this.look({ from: c.thing.plural, where: g.when }, { thing: c.thing, known: {}, self: true }); return r.looks.length > 0 })
  }
  private guards(c: Change) { return this.spec.guards.filter((g) => g.thing === c.thing.name && g.act === c.kind && (!g.field || g.field === c.field)) }

  // ---- what a condition looks at

  private look(s: Some, row: Row, it?: Row): { root: Seen; looks: Look[] } {
    const root: Seen = { ...row, root: true, cols: new Set(), back: (col, values) => (col === 'id' ? values : `SELECT id FROM ${this.sql.q(this.sql.table(row.thing))} WHERE ${this.sql.oneOf(this.sql.q(col), [values])}`) }
    const looks: Look[] = []
    this.inSet(s, root, it ? { ...it, cols: new Set(), back: () => undefined } : root, looks)
    return { root, looks }
  }
  private inSet(s: Some, row: Seen, it: Seen, out: Look[]): void {
    const view = this.spec.views.get(s.from)
    if (view) this.inSet(view.of, row, row, out)
    for (const p of s.where) this.pred(p, row, it, out)
  }
  private invert(e: Expr | undefined, env: Record<string, Seen>, values: string): string | undefined {
    if (!e || !('get' in e)) return
    if ('var' in e.of) return env[e.of.var]?.back(e.get, values)
    if ('find' in e.of) return this.invert(e.of.id, env, e.get === 'id' ? values : `SELECT id FROM ${this.sql.set(e.of.find)} WHERE ${this.sql.oneOf(this.sql.q(e.get), [values])}`)
  }
  private enter(set: string, links: Link[], out: Look[], inside?: (row: Seen) => void): Seen {
    const thing = thingOf(this.spec, set)
    const table = this.sql.q(this.sql.table(thing))
    const row: Seen = {
      thing, known: Object.fromEntries(links.map((l) => [l.col, l.val])), cols: new Set(links.map((l) => l.col)),
      back: (col, values) => {
        for (const l of links) { const r = this.invert(l.of, l.env, col === l.col ? values : `SELECT ${this.sql.q(l.col)} FROM ${table} WHERE ${this.sql.oneOf(this.sql.q(col), [values])}`); if (r) return r }
      },
    }
    const by = links.find((l) => this.invert(l.of, l.env, '') !== undefined)
    const from = by?.of && 'get' in by.of && 'var' in by.of.of ? { row: by.env[by.of.of.var]!, field: by.of.get } : undefined
    out.push({ thing, links, cols: row.cols, ...(by ? { near: { col: by.col, ids: (v: string) => this.invert(by.of, by.env, v)!, ...(from?.row.root ? { root: from.field } : {}), owned: by.col === 'id' && !!from?.row.thing.fields.some((f) => f.name === from.field && f.type === 'ref' && f.to === thing.name) } } : {}) })
    this.inSet({ from: set, where: [] }, row, row, out)
    inside?.(row)
    return row
  }
  private me(out: Look[], field = 'id'): Seen { return this.enter(this.spec.things.get(this.spec.me!.thing)!.plural, [{ col: 'id', val: { me: true }, env: {} }], out, (r) => r.cols.add(field)) }
  private pred(p: Pred, row: Seen, it: Seen, out: Look[]): void {
    if (p.op === 'any') return p.of.forEach((x) => this.pred(x, row, it, out))
    if (p.op === 'is') return void this.expr(p.test, { row, it }, out)
    if (p.op === 'none') return void this.enter(p.set, [], out)
    if (p.op === 'me') { const me = this.me(out); if (p.is) this.pred(p.is, me, it, out); return }
    row.cols.add(p.field)
    if (p.op === 'in' || p.op === 'notin') return void this.enter(p.set, [{ col: p.by ?? 'id', val: known(row, p.field), of: { get: p.field, of: { var: 'row' } }, env: { row } }], out)
    this.value(p.value, row, it, out)
  }
  private value(v: Extract<Effect, { do: 'set' }>['value'], row: Seen, it: Seen, out: Look[]): Known | undefined {
    if ('lit' in v) return v
    if ('its' in v) { it.cols.add(v.its); return known(it, v.its) }
    if ('calc' in v) return this.expr(v.calc, { row, it }, out)
    if (v.named === 'me') { this.me(out); return { me: true } }
    return { lit: this.spec.ones.find((o) => o.name === v.named)!.id }
  }
  private expr(e: Expr, env: Record<string, Seen>, out: Look[]): Known | undefined {
    if ('lit' in e) return e
    if ('get' in e) {
      if ('var' in e.of && e.of.var === 'me') { this.me(out, e.get); return e.get === 'id' ? { me: true } : undefined }
      const of = 'var' in e.of ? env[e.of.var]! : 'find' in e.of ? this.find(e.of, env, out) : undefined
      of?.cols.add(e.get)
      return of && known(of, e.get)
    }
    if ('find' in e) return void this.find(e, env, out)
    if ('some' in e || 'count' in e) {
      const conds: Expr[] = 'op' in e.where && e.where.op === 'and' ? e.where.of : [e.where]
      const links = conds.flatMap((c) => this.linked(c, e.as, env))
      this.enter('some' in e ? e.some : e.count, links, out, (row) => void this.expr(e.where, { ...env, [e.as]: row }, out))
      return
    }
    if ('op' in e) for (const x of e.of) this.expr(x, env, out)
  }
  /** "with room equals its room": which column, and what it has to be. */
  private linked(c: Expr, as: string, env: Record<string, Seen>): Link[] {
    if (!('op' in c) || c.op !== 'eq') return []
    const mine = (x: Expr) => 'get' in x && 'var' in x.of && x.of.var === as
    const [a, b] = c.of
    const [col, of] = mine(a) ? [a, b] : mine(b) ? [b, a] : []
    return col && of && 'get' in col && !mentions(of, as) ? [{ col: col.get, of, env, val: this.expr(of, env, []) }] : []
  }
  private find(e: Extract<Expr, { find: string }>, env: Record<string, Seen>, out: Look[]): Seen { return this.enter(e.find, [{ col: 'id', val: this.expr(e.id, env, out), of: e.id, env }], out) }

  // ---- everything a change leads to

  private follow(first: Change): Needs {
    const needs = new Map<string, Need>()
    const holds = new Map<string, Hold>()
    const been = new Set<string>()
    const touch = (table: Thing) => { const k = `${table.name}//gate`; if (this.gated.has(table) && !needs.has(k)) needs.set(k, { table, gate: true, looks: false, writes: false }) }
    const need = (table: Thing, col: string | undefined, val: Known | undefined, how: 'looks' | 'writes', only?: Some[], gate?: true) => {
      if (col && !gate) {
        if (!val) { this.gated.add(table); return need(table, undefined, undefined, how, undefined, true) }
        touch(table)
      }
      const k = `${table.name}/${col ?? ''}/${gate ? 'gate' : JSON.stringify(val)}`
      const n = needs.get(k)
      if (!n) needs.set(k, { table, ...(col ? { col } : {}), ...(gate ? { gate } : {}), ...(val ? { val } : {}), looks: how === 'looks', writes: how === 'writes', ...(only ? { only } : {}) })
      else { n[how] = true; if (only && n.only) n.only = [...n.only, ...only.filter((x) => !n.only!.some((y) => JSON.stringify(x) === JSON.stringify(y)))]; else delete n.only }
    }
    const hold = (table: Thing, col: string, val: Known, how: Hold['how'], looks?: true) => { if ('fresh' in val || (table === first.thing && col === 'id' && 'its' in val && val.its === 'id')) return; const k = `${table.name}/${col}/${JSON.stringify(val)}`; const h = holds.get(k); if (!h || ['keep', 'change', 'remove'].indexOf(how) > ['keep', 'change', 'remove'].indexOf(h.how)) holds.set(k, { table, col, val, how, ...(looks || h?.looks ? { looks: true } : {}) }); else if (looks) h.looks = true }
    const isRef = (t: Thing, col: string) => t.fields.some((f) => f.name === col && f.type === 'ref')
    /** Say that rows are looked at. Nobody can point at something that isn't there yet, so there is nothing to wait for. */
    const watch = (table: Thing, links: { col: string; val?: Known }[], cols: Set<string>, only?: Some, self = false) => {
      if (links.some((l) => l.val && 'fresh' in l.val && (l.col === 'id' || isRef(table, l.col)))) return
      const l = links.find((x) => x.val && !('fresh' in x.val) && x.col === 'id') ?? links.find((x) => x.val && !('fresh' in x.val)) ?? links[0]
      const val = l?.val && !('fresh' in l.val) ? l.val : undefined
      const k = `${table.name}/${l?.col ?? ''}`
      const f = this.families.get(k) ?? { table, ...(l ? { col: l.col } : {}), looks: [] }
      if (!f.looks.some((x) => [...cols].every((c) => x.cols.has(c)) && x.cols.size === cols.size && JSON.stringify(x.only) === JSON.stringify(only))) f.looks.push({ cols, ...(only ? { only } : {}) })
      this.families.set(k, f)
      need(table, l?.col, val, 'looks', only && self ? [only] : undefined)
      if (l?.col === 'id' && val) hold(table, 'id', val, 'keep', true)
    }
    const see = (ls: Look[]) => { for (const l of ls) watch(l.thing, l.links, l.cols) }

    /** `by`: what a sentence sets the field to, when that is what makes the change. */
    const change = (row: Row, kind: Kind, field?: string, by?: { next?: Known }): void => {
      const id = JSON.stringify([row.thing.name, row.self ?? false, Object.entries(row.known).sort(), kind, field, by])
      if (been.has(id)) return
      been.add(id)
      const t = row.thing
      const c: Change = { thing: t, kind, ...(field ? { field } : {}) }
      const tangled = this.tangled.get(this.key(c))
      if (tangled) need(tangled, undefined, undefined, 'writes', undefined, true)
      for (const f of [...this.families.values()]) {
        if (f.table !== t) continue
        const ls = f.looks.filter((l) => meets(l.cols, field))
        if (!ls.length) continue
        const only = row.self && ls.every((l) => l.only) ? ls.map((l) => l.only!) : undefined
        if (!f.col) need(t, undefined, undefined, 'writes', only)
        else if (f.col === 'id' && kind !== 'change') touch(t) // the row itself is what others wait for
        else {
          need(t, f.col, known(row, f.col), 'writes', only)
          if (by && field === f.col) need(t, f.col, by.next, 'writes')
        }
      }
      for (const g of this.guards(c)) see(this.look({ from: t.plural, where: g.when }, row).looks)
      for (const s of this.sentences) {
        const xs: Row[] = []
        if (s.base === t && this.itself(s, c)) xs.push(row)
        for (const l of s.looks) if (this.through(l, c)) {
          const val = l.near && known(row, l.near.col)
          if (l.near?.root !== undefined) { // one step away: "its user"
            for (const v of by && field === l.near.col ? [val, by.next] : [val]) {
              watch(s.base, [{ col: l.near.root, ...(v ? { val: v } : {}) }], new Set([...s.cols, l.near.root]))
              xs.push({ thing: s.base, known: { [l.near.root]: v } })
            }
          } else {
            watch(s.base, l.near ? [{ col: 'id' }] : [], s.cols)
            for (const m of s.looks) watch(m.thing, m.links.map((x) => ({ col: x.col })), m.cols)
            xs.push({ thing: s.base, known: {} })
          }
        }
        for (const x of xs) {
          const gone = kind === 'remove' && x === row
          if (!gone && !s.alone) see(this.look(s.set, x).looks)
          if (s.m.kind === 'refuse') {
            const l: Limit = s.m.what
            if (l.kind === 'atmost' && !(gone && s.alone)) {
              const cols = new Set([...s.cols, ...(l.per ? [l.per] : [])])
              watch(s.base, l.per ? [{ col: l.per, val: known(x, l.per) }] : [], cols, s.alone ? s.set : undefined, x.self)
              if (l.per && by && field === l.per) watch(s.base, [{ col: l.per, ...(by.next ? { val: by.next } : {}) }], cols, s.alone ? s.set : undefined)
            }
            continue
          }
          see(this.look({ from: s.base.plural, where: s.m.if }, x).looks)
          for (const e of s.m.do) effect(e, x)
        }
      }
    }
    const effect = (e: Effect, about: Row): void => {
      const it: Seen = { ...about, cols: new Set(), back: () => undefined }
      const ls: Look[] = []
      if (e.do === 'add') {
        const thing = this.spec.things.get(e.thing)!
        const row = e.each ? this.enter(e.each, [], ls) : it
        const known: Row['known'] = { id: { fresh: true } }
        for (const f of thing.fields) known[f.name] = { lit: f.type === 'flag' ? false : f.type === 'choice' ? f.options[0]! : f.type === 'number' || f.type === 'ref' ? 0 : '' }
        for (const [f, v] of Object.entries(e.with)) known[f] = this.value(v, row, it, ls)
        see(ls)
        return change({ thing, known }, 'add')
      }
      const thing = thingOf(this.spec, e.which.from)
      const links = e.which.where.flatMap((p): Link[] => {
        if (p.op === 'eq' && !('calc' in p.value && mentions(p.value.calc, 'row'))) return [{ col: p.field, val: this.value(p.value, it, it, []), env: {} }]
        return p.op === 'is' ? ('op' in p.test && p.test.op === 'and' ? p.test.of : [p.test]).flatMap((c) => this.linked(c, 'row', { it })) : []
      })
      let next: Known | undefined
      let row: Seen | undefined
      this.enter(e.which.from, links, ls, (r) => {
        row = r
        for (const p of e.which.where) this.pred(p, r, it, ls)
        if (e.do === 'set') { const v = this.value(e.value, r, it, ls); next = e.how ? undefined : v }
      })
      const target: Row = { thing, known: row!.known }
      const pin = links.find((l) => l.val && l.col === 'id') ?? links.find((l) => l.val)
      const own = pin?.col === 'id' && thing === about.thing && same(pin.val, known(about, 'id')) // "that user" itself
      see(ls.filter((l) => !(own && l.cols === row!.cols)))
      if (pin && !own) hold(thing, pin.col, pin.val!, e.do === 'remove' ? 'remove' : 'change')
      change(own ? about : target, e.do === 'remove' ? 'remove' : 'change', e.do === 'set' ? e.field : undefined, e.do === 'set' ? { ...(next ? { next } : {}) } : undefined)
    }
    change({ thing: first.thing, known: first.kind === 'add' ? { id: { fresh: true } } : {}, self: true }, first.kind, first.field)
    // The database holds what a row points at as the change is kept. It is held from the start, or two could end up waiting for each other.
    if (needs.size && first.kind !== 'remove') for (const f of first.thing.fields) if (f.type === 'ref' && (first.kind === 'add' || f.name === first.field)) hold(this.spec.things.get(f.to)!, 'id', { its: f.name }, 'keep')
    return { needs: [...needs.values()].filter((n) => !(n.val && 'fresh' in n.val)), holds: [...holds.values()].filter((h) => !(first.kind === 'remove' && pointsAt(first.thing, h))) }
  }
}

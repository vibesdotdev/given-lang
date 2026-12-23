import { blankOf, camel, canonical, isMe, kept, pascal, plural, singular, slug, thingOf, type Effect, type Limit, type Lit, type Meaning, type Numbered, type Pred, type Some, type Spec, type Thing, type Value } from '../ir'
import { sayerOf } from '../say'
import type { Target, Unit } from './target'

const RUNTIME = await Bun.file(new URL('./given.runtime.ts', import.meta.url)).text()
const STORES = await Bun.file(new URL('./store.runtime.ts', import.meta.url)).text().then((t) => t.replace('./given.runtime', './given'))
const lit = (v: Lit) => JSON.stringify(v)
const key = (name: string) => (/^[a-z_]\w*$/i.test(name) ? name : JSON.stringify(name))
const file = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/\W+/g, '-').toLowerCase()

/** Turns meanings into TypeScript expressions, noting which names each file has to import. */
export class TsWriter {
  uses = new Map<string, Set<string>>() // module -> names
  constructor(private spec: Spec, private up = '../') {}

  private use(module: string, name: string): string {
    this.uses.set(module, (this.uses.get(module) ?? new Set()).add(name))
    return name
  }
  runtime(name: string) { return this.use('given', name) }
  set(name: string): string {
    if (this.spec.views.has(name)) return this.use(`sets/${file(name)}`, camel(name))
    return this.use(`things/${file(singular(name))}`, camel(name))
  }
  value(v: Value, it: string): string {
    if ('lit' in v) return lit(v.lit)
    if ('its' in v) return `${it}.${key(v.its)}`
    if (v.named === 'me') return `${this.use('me', 'me')}.id`
    return this.use(`names/${file(v.named)}`, camel(v.named.toLowerCase()))
  }
  pred(p: Pred, row: string, it: string): string {
    if (p.op === 'me') return `${this.use('me', 'me')}.is(${p.is ? `(my) => ${this.pred(p.is, 'my', '')}` : ''})`
    if (p.op === 'any') return `(${p.of.map((x) => this.pred(x, row, it)).join(' || ')})`
    if (p.op === 'none') return `!${this.set(p.set)}.rows.length`
    const field = `${row}.${key(p.field)}`
    if (p.op === 'in' || p.op === 'notin') return `${p.op === 'in' ? '' : '!'}${this.set(p.set)}.has(${field}${p.by ? `, '${p.by}'` : ''})`
    const op = { eq: '===', ne: '!==', gt: '>', lt: '<', ge: '>=', le: '<=' }[p.op]
    if (isMe(p.value)) return `${this.use('me', 'me')}.is((my) => ${field} ${op} my.id)`
    return `${field} ${op} ${this.value(p.value, it)}`
  }
  /** A row test. The row is named after its thing, or "other" when that name is already taken. */
  test(ps: Pred[], thing: Thing, it = ''): string {
    const row = camel(thing.name) === it ? 'other' : camel(thing.name)
    return ps.length ? `(${row}) => ${ps.map((p) => this.pred(p, row, it)).join(' && ')}` : '() => true'
  }
  some(s: Some): string {
    return s.where.length ? `${this.runtime('view')}(${this.set(s.from)}, ${this.test(s.where, thingOf(this.spec, s.from))})` : this.set(s.from)
  }
  number(name: string): string { return this.use(`numbers/${file(name)}`, camel(name)) }
  button(b: Numbered<'button'>): string { return this.use(`buttons/${file(buttonName(this.spec, b))}`, buttonName(this.spec, b)) }
  limit(l: Limit, why: string): string {
    if (l.kind === 'never') return `${this.runtime('never')}(${this.some(l.which)}, ${lit(why)})`
    return `${this.runtime('atMost')}(${l.max}, ${this.some(l.of)}, ${l.per ? `'${l.per}'` : 'null'}, ${lit(why)})`
  }
  effect(e: Effect, it: string): string {
    if (e.do === 'add') return `${this.set(plural(e.thing))}.add({ ${Object.entries(e.with).map(([f, v]) => `${key(f)}: ${this.value(v, it)}`).join(', ')} })`
    const t = thingOf(this.spec, e.which.from)
    const where = this.spec.views.has(e.which.from) ? [{ field: 'id', op: 'in' as const, set: e.which.from }, ...e.which.where] : e.which.where
    const test = this.test(where, t, it)
    if (e.do === 'remove') return `${this.set(t.plural)}.remove(${test})`
    const value = this.value(e.value, it)
    if (!e.how) return `${this.set(t.plural)}.set(${test}, { ${key(e.field)}: ${value} })`
    const row = camel(t.name) === it ? 'other' : camel(t.name)
    return `${this.set(t.plural)}.set(${test}, (${row}) => ({ ${key(e.field)}: ${row}.${key(e.field)} ${e.how === 'up' ? '+' : '-'} ${value} }))`
  }
  imports(): string {
    return [...this.uses].sort(([a], [b]) => (a < b ? -1 : 1)).map(([m, names]) => `import { ${[...names].sort().join(', ')} } from '${this.up}${m}'\n`).join('')
  }
}

const doc = (spec: Spec, m: Meaning) => `// ${sayerOf(spec).say(m)}\n`

/** "Delete" on each folder is deleteFolder; "+1" on its own is pressPlus1. */
export function buttonName(spec: Spec, b: Numbered<'button'>): string {
  const of = (x: Numbered<'button'>) => {
    const words = x.label.toLowerCase().replace(/\+/g, ' plus ').replace(/-(?=\W*\d|$)/g, ' minus ').replace(/[^a-z0-9]+/g, ' ').trim() || 'button'
    return x.set ? camel(`${words} ${thingOf(spec, x.set).name}`).replace(/^(?=\d)/, 'press') : `press${pascal(words)}`
  }
  const name = of(b)
  const same = spec.buttons.filter((x) => of(x) === name)
  return same.length > 1 ? `${name}${slug(b.n).replace(/\W/g, '').toUpperCase()}${same.filter((x) => x.n === b.n).indexOf(b) || ''}` : name
}

/** What a meaning's code depends on besides itself: which names are sets of what. */
export function namesUsed(spec: Spec, m: unknown): unknown {
  const text = canonical(m)
  return [
    [...spec.views.keys()].filter((v) => text.includes(`"${v}"`)).map((v) => [v, 'view', thingOf(spec, v).name]),
    [...spec.things.values()].filter((t) => text.includes(`"${t.plural}"`) || text.includes(`"${t.name}"`)).map((t) => [t.name, !!t.single]),
  ]
}

/** "@db.users" is the table "users" of the store called "db". */
export function placeOf(from: string, thing: Thing): { store: string; table: string } {
  const at = from.lastIndexOf('.')
  return at < 0 ? { store: from.slice(1), table: thing.plural } : { store: from.slice(1, at), table: from.slice(at + 1) }
}

/** The clocks in the order generated code sets them up, as places in spec.everys. */
export const statementFiles = <T extends { n: unknown }>(xs: T[]): { m: T; k: number }[] => {
  const seen = new Map<unknown, number>()
  return xs.map((m) => { seen.set(m.n, (seen.get(m.n) ?? 0) + 1); return { m, k: seen.get(m.n)! } })
}

export function logicUnits(spec: Spec): Unit[] {
  const units: Unit[] = [{ path: 'given.ts', from: RUNTIME, text: () => RUNTIME }]
  const index: string[] = [`export { change, clock, connect, ids, refusal, startClock } from './given'`]

  for (const t of spec.things.values()) {
    const path = `things/${file(t.name)}`
    index.push(`export * from './${path}'`)
    units.push({
      path: `${path}.ts`,
      from: [t.name, t.plural, t.fields, t.single ?? null],
      text: () => {
        const type = (f: Thing['fields'][number]) => (f.type === 'flag' ? 'boolean' : f.type === 'text' ? 'string' : f.type === 'choice' ? f.options.map(lit).join(' | ') : 'number')
        const T = pascal(t.name)
        const row = (r: [string, Lit][]) => (r.length ? `{ ${r.map(([k, v]) => `${key(k)}: ${lit(v)}`).join(', ')} }` : '{}')
        const how = t.single ? 'single' : 'table'
        return (
          `import { ${how} } from '../given'\n\n` +
          `export type ${T} = { ${['id: number', ...t.fields.map((f) => `${key(f.name)}: ${type(f)}${f.type === 'ref' ? ` /* ${/^[aeiou]/.test(f.to) ? 'an' : 'a'} ${f.to} */` : ''}`)].join('; ')} }\n` +
          `export const ${camel(t.plural)} = ${how}<${T}>('${t.plural}', ${row(t.fields.map((f) => [f.name, blankOf(f)]))}${t.single && Object.keys(t.single).length ? `, ${row(Object.entries(t.single))}` : ''})\n`
        )
      },
    })
  }
  if (spec.me) {
    const t = spec.things.get(spec.me.thing)!
    index.push("export * from './me'")
    const text = `${doc(spec, { kind: 'me', thing: t.name })}import { signedIn } from './given'\nimport { ${camel(t.plural)} } from './things/${file(t.name)}'\n\nexport const me = signedIn(${camel(t.plural)})\n`
    units.push({ path: 'me.ts', from: text, text: () => text })
  }
  const places = [...spec.things.values()].filter((t) => kept(spec, t.name)).map((t) => ({ thing: t, ...placeOf(spec.sources.find((s) => s.thing === t.name)!.from, t) }))
  if (places.length) {
    index.push("import './places'", "export * from './store'")
    units.push({ path: 'store.ts', from: STORES, text: () => STORES })
    const text = `// Where things are kept. Until "connect" says where each of these is, they are only remembered.\n\nimport { keep } from './given'\n${places.map(({ thing: t }) => `import { ${camel(t.plural)} } from './things/${file(t.name)}'\n`).join('')}\n${places.map((p) => `keep('${p.store}', ${camel(p.thing.plural)}, '${p.table}')\n`).join('')}`
    units.push({ path: 'places.ts', from: text, text: () => text })
  }
  for (const { n: _n, ...o } of spec.ones) {
    const path = `names/${file(o.name)}`
    index.push(`export * from './${path}'`)
    units.push({ path: `${path}.ts`, from: o, text: () => `${doc(spec, o)}export const ${camel(o.name.toLowerCase())} = ${o.id}\n` })
  }
  for (const { n: _n, ...v } of spec.views.values()) {
    const path = `sets/${file(v.name)}`
    index.push(`export * from './${path}'`)
    units.push({
      path: `${path}.ts`,
      from: [v, namesUsed(spec, v)],
      text: () => {
        const w = new TsWriter(spec)
        const code = `${doc(spec, v)}export const ${camel(v.name)} = ${w.runtime('view')}(${w.set(v.of.from)}, ${w.test(v.of.where, thingOf(spec, v.of.from))})\n`
        return `${w.imports()}\n${code}`
      },
    })
  }
  for (const { n: _n, ...v } of spec.numbers.values()) {
    const path = `numbers/${file(v.name)}`
    index.push(`export * from './${path}'`)
    units.push({
      path: `${path}.ts`,
      from: [v, namesUsed(spec, v)],
      text: () => {
        const w = new TsWriter(spec)
        const row = camel(thingOf(spec, v.of.from).name)
        const code = v.sum ? `${w.runtime('total')}(${w.some(v.of)}, (${row}) => ${v.sum.map((f) => `${row}.${key(f)}`).join(' * ')})` : `${w.runtime('count')}(${w.some(v.of)})`
        return `${w.imports()}\n${doc(spec, v)}export const ${camel(v.name)} = ${code}\n`
      },
    })
  }
  for (const { m: { n, ...m }, k } of statementFiles([...spec.rules, ...spec.everys, ...spec.guards, ...spec.refuses])) {
    const path = `rules/${slug(n)}${k > 1 ? `-${k}` : ''}`
    index.push(`import './${path}'`)
    units.push({
      path: `${path}.ts`,
      from: [m, namesUsed(spec, m)],
      text: () => {
        const w = new TsWriter(spec)
        const why = lit(sayerOf(spec).say(m))
        const body = (es: Effect[], it: string) => es.map((e) => `  ${w.effect(e, it)}\n`).join('')
        const code = (() => {
          if (m.kind === 'every') return `${w.runtime('every')}(${m.seconds}, () => {\n${body(m.do, '')}})\n`
          if (m.kind === 'refuse') return `${w.limit(m.what, sayerOf(spec).say(m))}\n`
          if (m.kind === 'guard') {
            const t = spec.things.get(m.thing)!
            return `${w.runtime('only')}(${w.set(t.plural)}).${m.act}(${w.test(m.when, t)}, ${why}${m.field ? `, ${lit(m.field)}` : ''})\n`
          }
          const it = camel(thingOf(spec, m.set.from).name)
          const iff = m.if.length ? `  if (!(${m.if.map((p) => w.pred(p, it, it)).join(' && ')})) return\n` : ''
          return `${w.runtime('whenever')}(${w.some(m.set)}).${m.on === 'added' ? 'gains' : 'loses'}((${it}) => {\n${iff}${body(m.do, it)}})\n`
        })()
        return `${w.imports()}\n${doc(spec, m)}${code}`
      },
    })
  }
  for (const b of spec.buttons) {
    const { n: _n, ...m } = b
    const name = buttonName(spec, b)
    index.push(`export * from './buttons/${file(name)}'`)
    units.push({
      path: `buttons/${file(name)}.ts`,
      from: [name, m, namesUsed(spec, m)],
      text: () => {
        const w = new TsWriter(spec)
        const it = m.set ? camel(thingOf(spec, m.set).name) : ''
        const effects = m.do.map((e) => `  ${w.effect(e, it)}\n`).join('')
        const code = `export const ${name} = ${m.set ? `${w.runtime('button')}(${lit(m.label)}, ${w.set(m.set)}, (${it}) =>` : `${w.runtime('alone')}(${lit(m.label)}, () =>`} {\n${effects}})\n`
        return `${w.imports()}\n${doc(spec, m)}${code}`
      },
    })
  }
  const text = index.join('\n') + '\n'
  units.push({ path: 'index.ts', from: text, text: () => text })
  return units
}

/** What the program says when it is simply run. */
const spoken = (spec: Spec): Unit[] => {
  const texts = spec.page.filter((p) => p.kind === 'text').map((p) => p.text)
  if (!texts.length) return []
  const text = texts.map((t) => `console.log(${lit(t)})\n`).join('')
  return [{ path: 'main.ts', from: text, text: () => text }]
}

export const typescript: Target = { name: 'typescript', version: 3, units: (spec) => [...logicUnits(spec), ...spoken(spec)] }

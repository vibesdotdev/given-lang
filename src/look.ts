// Holds a generated page to the sentences, in a real browser. conform.ts compares the logic under a page; this compares
// what is on the screen, and does what a person would: press the buttons, fill in the forms and tick the boxes.
//
// What should be there is worked out from the sentences and the checker's own machine, never from the generated code.
// Svelte's target only says how things are laid out: which column names a row, and how a name is written.

import { existsSync } from 'node:fs'
import { basename, delimiter, join } from 'node:path'
import { describe, kindOfAction, mustExist, Teller, transitions, wander, type Case as Told } from './check'
import { blankOf, camel, plural, saidOf, thingOf, type Column, type Field, type Lit, type N, type Numbered, type Spec, type Thing } from './ir'
import { pageOf } from './page'
import { sayerOf } from './say'
import { heading, nameField, names } from './targets/svelte'
import { namesOf } from './targets/typescript.try'
import { Machine, clone, type Action, type Row, type World } from './world'

// What this uses of Playwright, which is not among the packages here: see browser().
type Place = { locator(css: string): Place; nth(i: number): Place; click(): Promise<void>; focus(): Promise<void>; fill(text: string): Promise<void>; setChecked(on: boolean): Promise<void>; selectOption(o: { index: number }): Promise<unknown> }
type Tab = {
  locator(css: string): Place
  evaluate<R>(run: () => R): Promise<R>
  evaluate<R, A>(run: (a: A) => R, a: A): Promise<R>
  keyboard: { press(key: string): Promise<void> }
  on(what: 'pageerror', run: (e: Error) => void): void
  on(what: 'console', run: (m: { type(): string; text(): string }) => void): void
  setDefaultTimeout(ms: number): void
  addInitScript(run: () => void): Promise<unknown>
  route(url: string, run: (r: { request(): { url(): string }; fulfill(with_: object): Promise<void> }) => Promise<void>): Promise<unknown>
  goto(url: string): Promise<unknown>
}
export type Browser = { newContext(o: object): Promise<{ newPage(): Promise<Tab>; close(): Promise<void> }>; close(): Promise<void> }

/** Something to fill in. `value` is what it says now, and `options` what else it could say. */
type Box = { box: 'text' | 'number' | 'date' | 'checkbox' | 'select'; label: string; value: string | boolean; options?: string[] }
type Control = Box | { press: string }
/** What a person finds on the page, from top to bottom. */
type Part =
  | { heading: string }
  | { says: string }
  | { buttons: string[] }
  | { form: string; controls: Control[] }
  | { list: string; rows: { name?: string; columns: [string, string][]; controls: Control[] }[]; empty?: string }
  | { refused: string }

type Case = Pick<Told, 'world' | 'action' | 'result'>
export type Looked = { situations: number; cases: number; byHand: number; wrong?: string }

// ---- what should be there

class Expected {
  readonly machine: Machine
  constructor(private spec: Spec) {
    const all = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, new Set(t.fields.map((f) => f.name))]))
    this.machine = new Machine(spec, Object.fromEntries(Object.keys(all).map((k) => [k, Array.from({ length: 50 }, (_, i) => i + 1)])), all, { ...spec, refuses: [...spec.refuses, ...mustExist(spec)] }, Infinity, !!spec.me)
  }
  private field(t: Thing, name: string): Field { return t.fields.find((f) => f.name === name)! }
  /** What each of these is called where one can be chosen. */
  private called(t: Thing, r: Row | undefined, id: Lit): string {
    const shown = nameField(t)
    return shown ? String(r?.[shown.name] ?? '') : `${t.name} ${id}`
  }
  private text(w: World, t: Thing, r: Row, c: Column): string {
    if (typeof c !== 'string') return String(this.machine.members(w, { from: c.count, where: [] }).filter((x) => x[c.by] === r.id).length)
    if (c === 'id') return `${t.name} ${r.id}`
    const f = this.field(t, c)
    if (f.type === 'flag') return r[c] ? 'yes' : 'no'
    if (f.type !== 'ref') return String(r[c])
    return this.called(this.spec.things.get(f.to)!, w[plural(f.to)]!.find((x) => x.id === r[c]), r[c]!)
  }
  /** `choosing` is for a form, where nothing is chosen until someone does. */
  box(w: World, f: Field, value: Lit | undefined, choosing = false): Box {
    const label = heading(f.name)
    if (f.type === 'flag') return { box: 'checkbox', label, value: !!value }
    if (f.type === 'choice') return { box: 'select', label, value: String(value), options: f.options }
    if (f.type !== 'ref') return { box: f.type, label, value: String(value) }
    const to = this.spec.things.get(f.to)!
    const all = w[to.plural]!
    const one = all.find((x) => x.id === value)
    return { box: 'select', label, value: one ? this.called(to, one, one.id) : 'Choose one', options: [...(choosing ? ['Choose one'] : []), ...all.map((x) => this.called(to, x, x.id))] }
  }
  rows(w: World, m: Numbered<'show'>): Row[] {
    const rows = this.machine.members(w, { from: m.set, where: [] })
    const { by, down } = m.order ?? { by: 'id' }
    return rows.sort((a, b) => (typeof a[by] === 'string' ? String(a[by]).localeCompare(String(b[by])) : Number(a[by]) - Number(b[by])) * (down ? -1 : 1))
  }
  /** How many lines of a list can be told apart by what they say. */
  apart(w: World, m: Numbered<'show'>, rows: Row[]): number { const t = thingOf(this.spec, m.set); return new Set(rows.map((r) => JSON.stringify((m.fields.length ? m.fields : ['id']).map((c) => this.text(w, t, r, c))))).size }
  /** The boxes and buttons for one of a set, which are only there for those they are for. */
  controls(w: World, t: Thing, r: Row): { input?: string; button?: number }[] {
    const isIn = (set: string) => this.machine.members(w, { from: set, where: [] }).some((x) => x.id === r.id)
    return [
      ...this.spec.inputs.filter((i) => thingOf(this.spec, i.set) === t && isIn(i.set)).map((i) => ({ input: i.field })),
      ...this.spec.buttons.flatMap((b, button) => (b.set && thingOf(this.spec, b.set) === t && isIn(b.set) ? [{ button }] : [])),
    ]
  }
  screen(w: World, typed: Record<string, Lit | undefined>[], refused = ''): Part[] {
    const out: Part[] = []
    const { spec } = this
    const title = spec.page.find((p) => p.kind === 'head' && p.what === 'called')
    if (title?.kind === 'head') out.push({ heading: title.text })
    let forms = 0
    for (const p of spec.page) {
      if (p.kind === 'text') out.push({ says: p.text })
      else if (p.kind === 'tell') out.push({ says: `${heading(p.number)}: ${this.machine.number(w, p.number)}` })
      else if (p.kind === 'value') { const t = thingOf(spec, p.set); out.push({ says: `${heading(p.field)}: ${this.text(w, t, w[t.plural]![0]!, p.field)}`.trim() }) }
      else if (p.kind === 'button') { const last = out.at(-1); if (last && 'buttons' in last) last.buttons.push(p.label); else out.push({ buttons: [p.label] }) }
      else if (p.kind === 'form') {
        const t = spec.things.get(p.thing)!
        const values = typed[forms++]!
        out.push({ form: `Add ${t.name}`, controls: [...p.fields.map((f) => this.box(w, this.field(t, f), values[f], true)), { press: `Add ${t.name}` }] })
      } else if (p.kind === 'show') {
        const t = thingOf(spec, p.set)
        const named = names(t, p.fields[0])
        const rows = this.rows(w, p).map((r) => ({
          ...(named ? { name: this.text(w, t, r, p.fields[0] ?? 'id') } : {}),
          columns: p.fields.slice(named ? 1 : 0).map((c): [string, string] => [heading(typeof c === 'string' ? c : c.count), this.text(w, t, r, c)]),
          controls: this.controls(w, t, r).map((c): Control => (c.input ? this.box(w, this.field(t, c.input), r[c.input]) : { press: spec.buttons[c.button!]!.label })),
        }))
        out.push({ list: heading(p.set), rows, ...(rows.length ? {} : { empty: 'Nothing here.' }) })
      }
    }
    if (refused) out.push({ refused })
    return out
  }
}

// ---- what is there

/** Runs in the browser. It reads what a person could: something hidden, or without a size, is not there. */
function readScreen(): Part[] {
  const seen = (e: Element) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().height > 1
  const text = (e: Element | null | undefined) => (e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim() : '')
  const controls = (e: Element): Control[] => [...e.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('button, input, select')].filter(seen).map((c): Control => {
    if (c instanceof HTMLButtonElement) return { press: text(c) }
    const label = [...(c.labels?.[0]?.childNodes ?? [])].map((n) => (n.nodeType === 3 ? n.textContent : '')).join('').trim() // not what its options say
    if (c instanceof HTMLSelectElement) return { box: 'select', label, value: c.selectedOptions[0]?.label ?? '', options: [...c.options].map((o) => o.label) }
    return { box: c.type as 'text', label, value: c.type === 'checkbox' ? c.checked : c.value }
  })
  const out: Part[] = []
  for (const e of document.querySelectorAll('main > *')) {
    if (e.getAttribute('role') === 'alert') { if (text(e)) out.push({ refused: text(e) }) }
    else if (!seen(e)) continue
    else if (e.matches('h1')) out.push({ heading: text(e) })
    else if (e.matches('form')) out.push({ form: e.getAttribute('aria-label') ?? '', controls: controls(e) })
    else if (e.matches('section')) {
      const label = document.getElementById(e.getAttribute('aria-labelledby') ?? '')
      const items = [...e.querySelectorAll('ul > li')].filter(seen)
      const rows = items.filter((li) => li.firstElementChild).map((li) => ({
        ...(li.querySelector(':scope > span') ? { name: text(li.querySelector(':scope > span')) } : {}),
        columns: [...li.querySelectorAll('dl > div')].map((d): [string, string] => [text(d.querySelector('dt')), text(d.querySelector('dd'))]),
        controls: controls(li),
      }))
      const bare = items.find((li) => !li.firstElementChild)
      out.push({ list: text(label), rows, ...(bare ? { empty: text(bare) } : {}) })
    } else if (e.querySelector('button')) out.push({ buttons: [...e.querySelectorAll('button')].filter(seen).map(text) })
    else out.push({ says: text(e) })
  }
  return out
}

/** The first thing that is not as it should be, in words. */
function differs(got: Part[], want: Part[]): string | undefined {
  const at = Math.max(got.length, want.length)
  for (let i = 0; i < at; i++) {
    const [g, w] = [got[i], want[i]]
    if (JSON.stringify(g) === JSON.stringify(w)) continue
    if (g && w && 'list' in g && 'list' in w && g.list === w.list && g.rows.length === w.rows.length) {
      const k = g.rows.findIndex((r, j) => JSON.stringify(r) !== JSON.stringify(w.rows[j]))
      if (k >= 0) return `line ${k + 1} of ${w.list} should be ${JSON.stringify(w.rows[k])}, and is ${JSON.stringify(g.rows[k])}`
    }
    return `the page should have ${w ? JSON.stringify(w) : 'nothing more'}, and has ${g ? JSON.stringify(g) : 'nothing there'}`
  }
}

// ---- situations

/**
 * The checker leaves out what can't matter to any sentence, so a title is empty wherever it only gets shown. Those get
 * something here, different in every row, or a page that showed the wrong field would look right. It is also awkward to show.
 */
function dressed(spec: Spec, fields: Record<string, Set<string>>, world: World): World {
  const w: World = clone(world)
  for (const t of spec.things.values()) w[t.plural] ??= (t.single ? [1] : [1, 2]).map((id) => ({ id }))
  for (const t of spec.things.values()) w[t.plural] = w[t.plural]!.map((r) => dress(spec, fields, w, t, r))
  return w
}
function dress(spec: Spec, fields: Record<string, Set<string>>, w: World, t: Thing, r: Row): Row {
  const value = (f: Field, i: number): Lit => {
    if (f.type === 'flag') return (r.id + i) % 2 === 1
    if (f.type === 'number') return 90 - 7 * r.id + i
    if (f.type === 'date') return `2026-0${i + 1}-${28 - r.id}`
    if (f.type === 'choice') return f.options[(r.id + i) % f.options.length]!
    if (f.type === 'text') return `${f.name} ${'zyxwvutsrqponmlkjihgfedcba'[r.id]} <b>&{${r.id}}`
    const all = w[plural(f.to)]!
    return all.length ? all[(r.id + i) % all.length]!.id : 0
  }
  return { id: r.id, ...Object.fromEntries(t.fields.map((f, i) => [f.name, fields[t.plural]?.has(f.name) ? r[f.name] ?? blankOf(f) : value(f, i)])) }
}

/** The checker has no reason to try what matters to no sentence, but the page has a form or a box for it all the same. */
function unmattering(spec: Spec, x: Expected, fields: Record<string, Set<string>>, cases: Case[]): Case[] {
  const worlds = [...new Map(cases.map((c) => [JSON.stringify(c.world), dressed(spec, fields, c.world)])).values()]
  const some = <T>(all: T[]): T[] => [...new Set(Array.from({ length: 6 }, (_, i) => all[Math.floor((i * all.length) / 6)]!))].filter((w) => w)
  const like = (world: World, action: Action): Case => ({ world, action, result: null })
  const added = spec.page.flatMap((p) => (p.kind === 'form' && !fields[plural(p.thing)] ? some(worlds).map((w) => like(w, { do: 'add', set: plural(p.thing), row: { id: 0 } })) : []))
  const changed = spec.inputs.flatMap((m) => {
    const t = thingOf(spec, m.set)
    const f = t.fields.find((q) => q.name === m.field)!
    if (fields[t.plural]?.has(f.name) || f.type === 'ref') return []
    return some(worlds.filter((w) => x.machine.members(w, { from: m.set, where: [] }).length)).map((w, i) => {
      const row = x.machine.members(w, { from: m.set, where: [] }).at(i % 2 - 1)!
      const value = f.type === 'flag' ? !row[f.name] : f.type === 'choice' ? f.options.find((o) => o !== row[f.name]) ?? f.options[0]! : f.type === 'number' ? i : i === 5 ? '' : f.type === 'date' ? `2027-01-1${i}` : `again ${i} </li>`
      return like(w, { do: 'change', set: t.plural, id: row.id, with: { [f.name]: value } })
    })
  })
  return [...added, ...changed]
}

type By = { list: number; row: number; apart: number; control: number } | { form: number; values: Record<string, Lit> } | { buttons: number; nth: number }
type Doing = { world: World; action: Action; by?: By }
type Planned = Doing & { ends: World | N; keys: boolean } // what it leads to, or the statement that refuses it

/** Every way a person could do this on the page, such as in each list that has a button for it. */
function byHand(spec: Spec, x: Expected, fields: Record<string, Set<string>>, w: World, a: Action): Doing[] {
  if (a.do === 'press' && !spec.buttons[a.button]!.set) {
    let [row, nth, was] = [-1, 0, '']
    for (const p of spec.page) {
      if (p.kind === 'head') continue
      if (p.kind === 'button') { if (was !== 'button') { row++; nth = 0 } else nth++; if (p.n === spec.buttons[a.button]!.n && p.label === spec.buttons[a.button]!.label) return [{ world: w, action: a, by: { buttons: row, nth } }] }
      was = p.kind
    }
    return []
  }
  if (a.do === 'press' || (a.do === 'change' && Object.keys(a.with).length === 1)) { // nobody can change two things at once by hand
    const set = a.do === 'press' ? spec.buttons[a.button]!.set! : a.set
    const t = thingOf(spec, set)
    const lists = spec.page.filter((p) => p.kind === 'show')
    return lists.flatMap((p, list) => {
      const rows = thingOf(spec, p.set) === t ? x.rows(w, p) : []
      const row = rows.findIndex((r) => r.id === a.id)
      const control = row < 0 ? -1 : x.controls(w, t, w[t.plural]!.find((r) => r.id === a.id)!).findIndex((c) => (a.do === 'press' ? c.button === a.button : c.input !== undefined && c.input in a.with))
      return control < 0 ? [] : [{ world: w, action: a, by: { list, row, apart: x.apart(w, p, rows), control } }]
    })
  }
  if (a.do === 'add') {
    const t = thingOf(spec, a.set)
    const forms = spec.page.filter((p) => p.kind === 'form')
    const form = forms.findIndex((p) => p.thing === t.name && t.fields.every((f) => p.fields.includes(f.name) || !fields[t.plural]?.has(f.name) || a.row[f.name] === blankOf(f)))
    if (form < 0) return []
    const id = Array.from({ length: 50 }, (_, i) => i + 1).find((i) => !w[t.plural]!.some((r) => r.id === i))!
    const full = dress(spec, fields, w, t, { ...a.row, id })
    const values = Object.fromEntries(forms[form]!.fields.map((f) => [f, full[f]!]))
    if (t.fields.some((f) => f.type === 'ref' && f.name in values && !w[plural(f.to)]!.some((r) => r.id === values[f.name]))) return [] // there is nothing to choose
    return [{ world: w, action: { do: 'add', set: a.set, row: { ...Object.fromEntries(t.fields.map((f) => [f.name, blankOf(f)])), ...values, id } }, by: { form, values } }]
  }
  return []
}

/** The same things, one from each group in turn, until there are no more. */
function inTurn<T>(all: T[], group: (x: T) => string, within: (xs: T[]) => T[] = (xs) => xs): T[] {
  const groups = new Map<string, T[]>()
  for (const x of all) { const key = group(x); const g = groups.get(key); if (g) g.push(x); else groups.set(key, [x]) }
  const lists = [...groups.values()].map(within)
  return Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]!] : []))).flat()
}
/**
 * Some of every kind of change, in every place on the page it can be made, and however it ends. Where a list has
 * rows that look different comes first, and the first of them and another in turn, since with only one row a button for the wrong one
 * can't be told from the right one. Each is done with the mouse and with the keyboard, so there are at least two of every kind.
 */
function plan(spec: Spec, x: Expected, fields: Record<string, Set<string>>, cases: Case[], most: number): Planned[] {
  const several = (d: Doing) => (d.by && 'apart' in d.by && d.by.apart > 1 ? 1000 : 0)
  const further = (d: Doing) => String(d.by && 'row' in d.by && d.by.row > 0)
  const much = (d: Doing) => several(d) + Object.values(d.world).reduce((n, rows) => n + rows.length, 0)
  const kind = (d: Doing & { ends: World | N }) =>
    kindOfAction(d.action) + JSON.stringify([d.by && ('list' in d.by ? d.by.list : 'form' in d.by ? d.by.form : 0), typeof d.ends === 'object' || d.ends])
  const like = (d: Doing) => JSON.stringify(Object.values(d.world).map((rows) => rows.length))
  const all = cases.flatMap((c): (Doing & { ends: World | N })[] => {
    const w = dressed(spec, fields, c.world)
    const hands = byHand(spec, x, fields, w, c.action)
    const doings = hands.length ? hands : [{ world: w, action: c.action.do === 'add' ? { ...c.action, row: dress(spec, fields, w, thingOf(spec, c.action.set), c.action.row) } : c.action }]
    return doings.flatMap((d): (Doing & { ends: World | N })[] => { const o = x.machine.step(w, d.action); return o.end === 'ok' ? [{ ...d, ends: o.world }] : o.end === 'refused' ? [{ ...d, ends: o.by }] : [] })
  }).sort((a, b) => much(b) - much(a))
  const seen = new Map<string, number>()
  const kinds = new Set(all.map(kind)).size
  return inTurn(all, kind, (ds) => inTurn(ds, further, (es) => inTurn(es, like))).slice(0, Math.max(most, 2 * kinds)).map((d) => { const n = seen.get(kind(d)) ?? 0; seen.set(kind(d), n + 1); return { ...d, keys: n % 2 === 1 } })
}
/** For every list, some situations with the most in it, whether or not anything can be done there. */
function fullest(spec: Spec, x: Expected, fields: Record<string, Set<string>>, cases: Case[]): World[] {
  const worlds = [...new Map(cases.map((c) => [JSON.stringify(c.world), c.world])).values()].map((w) => dressed(spec, fields, w))
  return spec.page.flatMap((p) => (p.kind === 'show' ? worlds.map((w) => [x.apart(w, p, x.rows(w, p)), w] as const).sort(([a], [b]) => b - a).slice(0, 3).map(([, w]) => w) : []))
}

// ---- the browser

/** Playwright comes from wherever it is installed. Nothing else here needs it, so it is not something this depends on. */
export async function browser(): Promise<Browser | undefined> {
  // Bun's tests don't look where NODE_PATH says, so it is asked for by its place.
  const places = [process.cwd(), import.meta.dir, ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p).map((p) => join(p, 'playwright'))]
  const path = places.flatMap((p) => { try { return [Bun.resolveSync('playwright', p)] } catch { return existsSync(join(p, 'package.json')) && basename(p) === 'playwright' ? [join(p, 'index.js')] : [] } })[0]
  const at = path && (await import(path))
  return (at?.chromium ?? at?.default.chromium)?.launch()
}
export const NO_BROWSER = 'Looking at a page needs Playwright and a browser: npm install playwright && npx playwright install chromium'

/** Build with `given build … --to svelte` first. `open` is a browser to use, or one is started for this. */
export async function look(spec: Spec, dir: string, scope = 2, { most = 150, open }: { most?: number; open?: Browser } = {}): Promise<Looked> {
  const own = open ? undefined : await browser()
  if (!open && !own) throw new Error(NO_BROWSER)
  const context = await (open ?? own!).newContext({ locale: 'en-US' })
  try {
    const tab = await context.newPage()
    const trouble: string[] = []
    tab.on('pageerror', (e) => trouble.push(e.message))
    tab.on('console', (m) => { if (m.type() === 'error') trouble.push(m.text()) })
    tab.setDefaultTimeout(3000)
    // Time goes by when it is told to.
    await tab.addInitScript(() => { const timers: unknown[] = []; Object.assign(window, { timers, setInterval: (run: () => void, ms: number) => timers.push({ run, ms }) }) })
    const html = await pageOf(dir)
    await tab.route('**/*', (r) => (r.request().url() === 'http://page.test/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ status: 404 })))
    await tab.goto('http://page.test/')
    trouble.splice(0, trouble.length, ...trouble.filter((t) => !/404/.test(t))) // no icon
    return await tryPage(spec, tab, trouble, scope, most)
  } finally {
    await context.close()
    await own?.close()
  }
}

async function tryPage(spec: Spec, tab: Tab, trouble: string[], scope: number, most: number): Promise<Looked> {
  const { fields, cases: near } = transitions(spec, scope)
  const cases: Case[] = [...near, ...wander(spec, scope)]
  const x = new Expected(spec)
  const tell = new Teller(spec)
  const called = namesOf(spec)
  // Only code from outside can break a link, so a page where no sentence refuses anything has no place to say so.
  const says = saidOf(spec.guards).length + spec.refuses.length > 0
  /** One statement can refuse in several ways, each said by itself. */
  const why = (n: N) => [...[...spec.guards, ...spec.refuses].filter((m) => m.n === n).map((m) => sayerOf(spec).say(m)), ...mustExist(spec).filter((m) => m.n === n).map((m) => `${describe(spec, { ...m.what, n, implied: true })}.`)]
  const forms = spec.page.filter((p) => p.kind === 'form')
  const blank = (i: number): Record<string, Lit | undefined> => Object.fromEntries(forms[i]!.fields.map((f) => { const q = spec.things.get(forms[i]!.thing)!.fields.find((y) => y.name === f)!; return [f, q.type === 'ref' ? undefined : blankOf(q)] }))
  const typed = forms.map((_, i) => blank(i))
  const situations = new Set<string>()
  const done: Looked = { situations: 0, cases: 0, byHand: 0 }
  const out = (wrong?: string): Looked => ({ ...done, situations: situations.size, ...(wrong ? { wrong } : {}) })
  const compare = async (w: World, refused: string[] = []) => {
    const got = await tab.evaluate(readScreen)
    const last = got.at(-1)
    return trouble[0] ?? differs(got, x.screen(w, typed, last && 'refused' in last && refused.includes(last.refused) ? last.refused : refused[0]))
  }

  /** Puts the page in a situation, by what is under it. */
  const put = (w: World) => tab.evaluate(([w, things, me]) => {
    const { logic } = window as any
    logic.ids.next = (rows: { id: number }[]) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
    for (const [set, t] of Object.entries(things)) logic[t.as].rows = w[set]!.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [t.fields[k] ?? k, v])))
    if (logic.me) logic.me.signIn(me)
    logic.change(() => {}) // and says so to whoever follows it
  }, [w, called.things, w.me?.[0]?.id ?? 0] as const)

  /** Does what no button on the page does, such as time going by. The page has to follow. */
  const beneath = (a: Action) => tab.evaluate(([a, names, everys]) => {
    const { logic, timers } = window as any
    const to = (t: { fields: Record<string, string> }, row: object) => Object.fromEntries(Object.entries(row).map(([k, v]) => [t.fields[k] ?? k, v]))
    if (a.do === 'tick') return timers.slice(-everys)[a.every].run()
    if (a.do === 'press') return logic[names.buttons[a.button]!](a.id)
    if (a.do !== 'add' && a.do !== 'remove' && a.do !== 'change' && a.do !== 'answer') return
    const t = names.things[a.set]!
    if (a.do === 'add') logic.change(() => logic[t.as].add(to(t, a.row)))
    else if (a.do === 'remove') logic.change(() => logic[t.as].remove((r: Row) => r.id === a.id))
    else if (a.do === 'change') logic.change(() => logic[t.as].set((r: Row) => r.id === a.id, to(t, a.with)))
    else logic[t.answer](a.id, to(t, a.with))
  }, [a, called, spec.everys.length] as const)

  /** Fills in one box as a person does. An option is chosen by its place, since two can have the same name. */
  const fill = async (box: Place, w: World, f: Field, value: Lit, inForm: boolean) => {
    await box.focus()
    if (f.type === 'flag') return box.setChecked(!!value)
    if (f.type === 'choice') return void (await box.selectOption({ index: f.options.indexOf(String(value)) }))
    if (f.type === 'ref') return void (await box.selectOption({ index: w[plural(f.to)]!.findIndex((r) => r.id === value) + (inForm ? 1 : 0) }))
    await box.fill(String(value))
  }
  const press = async (button: Place, keys: boolean) => {
    if (!keys) return button.click()
    await button.focus()
    await tab.keyboard.press('Enter')
  }
  const hand = async ({ world: w, action: a, by }: Doing, keys: boolean) => {
    if (!by) return beneath(a)
    if ('buttons' in by) return press(tab.locator('main > p:has(button)').nth(by.buttons).locator('button').nth(by.nth), keys)
    if ('form' in by) {
      const form = tab.locator('main > form').nth(by.form)
      const m = forms[by.form]!
      const boxes = form.locator('input, select')
      for (const [i, name] of m.fields.entries()) await fill(boxes.nth(i), w, spec.things.get(m.thing)!.fields.find((f) => f.name === name)!, by.values[name]!, true)
      typed[by.form] = { ...by.values }
      return press(form.locator('button'), keys)
    }
    const control = tab.locator('main > section').nth(by.list).locator('ul > li').nth(by.row).locator('button, input, select').nth(by.control)
    if (a.do !== 'change') return press(control, keys)
    const [name, value] = Object.entries(a.with)[0]!
    const f = thingOf(spec, a.set).fields.find((q) => q.name === name)!
    if (f.type === 'flag') { if (keys) { await control.focus(); await tab.keyboard.press('Space') } else await control.click() }
    else await fill(control, w, f, value, false)
    if (!['flag', 'choice', 'ref'].includes(f.type)) await tab.keyboard.press(keys ? 'Enter' : 'Tab') // it counts once they are done typing
  }

  for (const w of [x.machine.empty(), ...fullest(spec, x, fields, cases)]) {
    await put(w)
    situations.add(tell.world(w))
    const wrong = await compare(w)
    if (wrong) return out(`${tell.world(w) || 'to begin with'}: ${wrong}`)
  }
  for (const doing of plan(spec, x, fields, [...cases, ...unmattering(spec, x, fields, cases)], most)) {
    const { world: w, ends, keys } = doing
    const refused = typeof ends !== 'object'
    const story = tell.world(w)
    situations.add(story)
    await put(w)
    const before = await compare(w)
    if (before) return out(`${story}: ${before}`)
    const how = doing.by ? `, ${keys ? 'with the keyboard' : 'with the mouse'}` : ''
    const wrong = (what: string) => out(`${story}, then ${tell.action(doing.action)}${how}: ${what}`)
    try { await hand(doing, keys) } catch (e) { return wrong((e as Error).message.split('\n')[0]!) }
    done.cases++
    if (doing.by) done.byHand++
    if (!refused && doing.by && 'form' in doing.by) typed[doing.by.form] = blank(doing.by.form)
    const after = await compare(refused ? w : ends, refused && says ? why(ends) : [])
    if (after) return wrong(after)
    if (keys && doing.by && (await tab.evaluate(() => document.activeElement === document.body))) return wrong('whoever uses the keyboard has to start again from the top of the page')
    if (refused && doing.by && 'form' in doing.by) { // what was typed stays, to be put right; the next one starts afresh
      typed[doing.by.form] = blank(doing.by.form)
      await tab.evaluate(() => (window as any).again())
    }
  }

  // A form can't be sent with nothing chosen, or with something that is not a whole number.
  const all = [...spec.things.values()]
  const w: World = Object.fromEntries([...all.map((t) => [t.plural, [{ id: 1 }]] as const), ['me', []]])
  const full = dressed(spec, {}, w)
  for (const [i, m] of forms.entries()) for (const [k, name] of m.fields.entries()) {
    const f = spec.things.get(m.thing)!.fields.find((q) => q.name === name)!
    for (const bad of f.type === 'ref' ? [undefined] : f.type === 'number' ? ['', '1.5'] : []) {
      await tab.evaluate(() => (window as any).again())
      await put(full)
      const form = tab.locator('main > form').nth(i)
      const boxes = form.locator('input, select')
      for (const [j, other] of m.fields.entries()) { const q = spec.things.get(m.thing)!.fields.find((y) => y.name === other)!; if (j !== k && q.type === 'ref') await fill(boxes.nth(j), full, q, 1, true) }
      if (bad !== undefined) await boxes.nth(k).fill(bad)
      await form.locator('button').click()
      // Nothing may be sent at all. Being refused for another reason would hide that it was.
      const sent = await tab.evaluate((as) => (window as any).logic[as].rows.length !== 1 || !!document.querySelector('[role=alert]')?.textContent, camel(plural(m.thing)))
      if (sent) return out(`a ${m.thing} is sent with ${bad === undefined ? `no ${name} chosen` : `"${bad}" for its ${name}`}`)
      done.cases++
      done.byHand++
    }
  }
  // Nor can a box in a list be left with one: it goes back to what is so.
  for (const [list, p] of spec.page.filter((q) => q.kind === 'show').entries()) {
    const t = thingOf(spec, p.set)
    const r = x.rows(full, p)[0]
    if (r) for (const [control, c] of x.controls(full, t, r).entries()) if (c.input && t.fields.find((f) => f.name === c.input)!.type === 'number') for (const bad of ['', '1.5']) {
      await tab.evaluate(() => (window as any).again())
      forms.forEach((_, i) => (typed[i] = blank(i)))
      await put(full)
      await tab.locator('main > section').nth(list).locator('ul > li').nth(0).locator('button, input, select').nth(control).fill(bad)
      await tab.keyboard.press('Tab')
      const after = await compare(full)
      if (after) return out(`with "${bad}" typed for the ${c.input} of a ${t.name}: ${after}`)
      done.cases++
      done.byHand++
    }
  }
  return out(trouble[0])
}

import { HEADS, camel, kept, pascal, saidOf, thingOf, type Column, type Field, type Head, type Numbered, type Spec, type Thing } from '../ir'
import { sayerOf } from '../say'
import { TsWriter, file, logicUnits, placeOf } from './typescript'
import type { Target, Unit } from './target'

export const STYLE = await Bun.file(new URL('./page.css', import.meta.url)).text()
export const PAGE = await Bun.file(new URL('./page.runtime.ts', import.meta.url)).text().then((t) => t.replace('./given.runtime', './logic/given'))

/** A name as a page says it: last-name is "Last name". */
export const heading = (s: string) => s.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase())
const html = (s: string) => s.replace(/[&<>{}]/g, (c) => `&#${c.charCodeAt(0)};`)
const fieldOf = (t: Thing, name: string) => t.fields.find((f) => f.name === name)!
/** What to call one of these on a page: its name or title, if it has one. */
export const nameField = (t: Thing) => t.fields.find((f) => f.type === 'text')
/** The first of a row's columns says which one it is, when it can do that by itself. A number or a yes can't. */
export const names = (t: Thing, c: Column | undefined): boolean => c === undefined || c === 'id' || (typeof c === 'string' && ['text', 'ref', 'choice'].includes(fieldOf(t, c).type))
/** An empty box is not a number, and 1.5 is not a whole one: the browser says so. */
const typed = (f: Field) => (f.type === 'number' ? ' type="number" required' : f.type === 'date' ? ' type="date"' : '')
const script = (w: TsWriter, more = '') => `<script lang="ts">\n${(w.imports() + more).replace(/^(?=.)/gm, '  ').trimEnd()}\n</script>\n`

/**
 * What the page says about itself, once each: where a link to it is shown, a missing twitter: tag is read from its og:
 * one. Those places don't run a page, so it has to be made on a server, as SvelteKit does, or ahead of time.
 */
function head(spec: Spec): string {
  const say = (what: Head) => spec.page.find((p): p is Numbered<'head'> => p.kind === 'head' && p.what === what)
  const [called, about, at, picture] = HEADS.map(say)
  if (!called && !about && !at && !picture) return ''
  const quoted = (s: string) => `"${html(s).replaceAll('"', '&#34;')}"`
  const og = (name: string, text?: string) => (text ? [`<meta property="og:${name}" content=${quoted(text)} />`] : [])
  return `<svelte:head>\n${[
    ...(called ? [`<title>${html(called.text)}</title>`] : []),
    ...(about ? [`<meta name="description" content=${quoted(about.text)} />`] : []),
    ...(at ? [`<link rel="canonical" href=${quoted(at.text)} />`] : []),
    ...og('type', 'website'), ...og('title', called?.text), ...og('description', about?.text), ...og('url', at?.text), ...og('image', picture?.text), ...og('image:alt', picture?.of),
    `<meta name="twitter:card" content="${picture ? 'summary_large_image' : 'summary'}" />`,
  ].map((l) => `  ${l}\n`).join('')}</svelte:head>\n\n`
}

/** One component per list and per form, on top of the same logic the TypeScript target makes. */
function units(spec: Spec): Unit[] {
  const out = logicUnits(spec).map((u) => ({ ...u, path: `logic/${u.path}` }))
  const used = new Set<string>()
  const component = (name: string): string => { for (let i = 1; ; i++) { const x = i > 1 ? `${name}${i}` : name; if (!used.has(x)) return used.add(x), x } }
  const parts: string[] = []
  let buttons: string[] = [] // next to each other, they are one row
  const imports: string[] = []
  const app = new TsWriter(spec, './logic/')
  const doc = (ms: Parameters<ReturnType<typeof sayerOf>['say']>[0][]) => `<!-- ${ms.map((x) => sayerOf(spec).say(x)).join(' ').replaceAll('--', '- -')} -->\n`

  for (const p of spec.page) {
    if (p.kind === 'button') { buttons.push(`<button onclick={() => ${app.button(p)}()}>${html(p.label)}</button>`); continue }
    if (p.kind === 'head') { if (p.what === 'called') parts.unshift(`<h1>${html(p.text)}</h1>`); continue }
    together()
    if (p.kind === 'text') parts.push(`<p>${html(p.text)}</p>`)
    else if (p.kind === 'tell') parts.push(`<p>${heading(p.number)}: <output>{$${app.number(p.number)}}</output></p>`)
    else if (p.kind === 'value') parts.push(`<p>${heading(p.field)}: <output>{${shown(app, fieldOf(thingOf(spec, p.set), p.field), `$${app.set(p.set)}[0]?`)}}</output></p>`)
    else {
      const name = component(p.kind === 'form' ? `Add${pascal(p.thing)}` : pascal(p.set))
      imports.push(`import ${name} from './${name}.svelte'\n`)
      parts.push(`<${name} />`)
      out.push(p.kind === 'form' ? form(name, p) : list(name, p))
    }
  }
  together()
  function together() { if (buttons.length) parts.push(`<p>${buttons.join(' ')}</p>`); buttons = [] }

  /** What a field of something says to a person. */
  function shown(w: TsWriter, f: Field, of: string): string {
    const value = `${of}.${camel(f.name)}`
    if (f.type === 'flag') return `${value} ? 'yes' : 'no'`
    const to = f.type === 'ref' ? spec.things.get(f.to)! : undefined
    const name = to && nameField(to)
    return name ? `$${w.set(to.plural)}.find((x) => x.id === ${value})?.${camel(name.name)}` : value
  }

  function list(name: string, { n: _n, ...m }: Numbered<'show'>): Unit {
    const thing = thingOf(spec, m.set)
    const buttons = spec.buttons.filter((b) => b.set && thingOf(spec, b.set) === thing)
    const inputs = spec.inputs.filter((i) => thingOf(spec, i.set) === thing).map(({ n: _i, ...i }) => i)
    const bare = buttons.map(({ n: _b, ...b }) => b)
    return {
      path: `${name}.svelte`,
      text: () => {
        const w = new TsWriter(spec, './logic/')
        const it = camel(thing.name)
        const set = w.set(m.set)
        /** Shown only for the ones it is about, when that is not all of them. */
        const when = (of: string, markup: string) => (of === m.set || of === thing.plural ? markup : `{#if $${w.set(of)}.some((x) => x.id === ${it}.id)}${markup}{/if}`)
        const called = file(name)
        const id = `${called}_{${it}.id}`
        const cell = (c: Column): string => {
          if (typeof c !== 'string') return `{$${w.set(c.count)}.filter((x) => x.${camel(c.by)} === ${it}.id).length}`
          if (c === 'id') return `${thing.name} {${it}.id}`
          const f = fieldOf(thing, c)
          return `${f.type === 'ref' && !nameField(spec.things.get(f.to)!) ? `${f.to} ` : ''}{${shown(w, f, it)}}`
        }
        const first = names(thing, m.fields[0]) ? m.fields[0] ?? 'id' : undefined
        const rest = m.fields.slice(first ? 1 : 0).map((c) => `        <div><dt>${heading(typeof c === 'string' ? c : c.count)}</dt> <dd>${cell(c)}</dd></div>\n`)
        const cells = `${first ? `      <span id="${id}">${cell(first)}</span>\n` : ''}${rest.length ? `      <dl${first ? '' : ` id="${id}"`}>\n${rest.join('')}      </dl>\n` : ''}`
        const controls = [
          ...inputs.map((i) => when(i.set, input(w, thing, fieldOf(thing, i.field), it, id))),
          ...buttons.map((b) => when(b.set!, `<button aria-describedby="${id}" onclick={() => ${w.button(b)}(${it}.id)}>${html(b.label)}</button>`)),
        ].map((c) => `      ${c}\n`)
        const text = m.order && m.order.by !== 'id' && fieldOf(thing, m.order.by).type === 'text'
        const by = m.order && camel(m.order.by)
        const order = text ? `a.${by}.localeCompare(b.${by})` : m.order?.down ? `b.${by} - a.${by}` : `a.${by} - b.${by}`
        const rows = `$${set}${m.order ? `.toSorted((a, b) => ${order})` : ''}`
        // Without its bullets, Safari no longer calls this a list, so it says that it is one.
        const body = `  <h2 id="${called}">${heading(m.set)}</h2>\n  <ul role="list">\n    {#each ${rows} as ${it} (${it}.id)}\n    <li>\n${cells}${controls.join('')}    </li>\n    {:else}\n    <li>Nothing here.</li>\n    {/each}\n  </ul>\n`
        return `${doc([m, ...inputs, ...bare])}${script(w)}\n<section aria-labelledby="${called}">\n${body}</section>\n`
      },
    }
  }

  function input(w: TsWriter, t: Thing, f: Field, it: string, id: string): string {
    // A refused change must not stay on the screen as if it had happened, so the box is set to what is so now.
    const save = (value: string, box: 'value' | 'checked' = 'value', first = '') => {
      const [table, now] = [w.set(t.plural), `${w.set(t.plural)}.get(${it}.id)?.${camel(f.name)}`]
      return `aria-describedby="${id}" onchange={({ currentTarget: box }) => { ${first}${table}.set((other) => other.id === ${it}.id, { ${camel(f.name)}: ${value} }); box.${box} = ${box === 'checked' ? `${now} ?? false` : `String(${now} ?? '')`} }}`
    }
    const label = heading(f.name)
    if (f.type === 'flag') return `<label><input type="checkbox" checked={${it}.${camel(f.name)}} ${save('box.checked', 'checked')} /> ${label}</label>`
    if (f.type === 'choice') return `<label>${label} <select value={${it}.${camel(f.name)}} ${save(`box.value as ${f.options.map((o) => `'${o}'`).join(' | ')}`)}>${f.options.map((o) => `<option>${o}</option>`).join('')}</select></label>`
    return `<label>${label} <input${typed(f)} value={${it}.${camel(f.name)}} ${f.type === 'number' ? save('Number(box.value)', 'value', 'if (box.reportValidity()) ') : save('box.value')} /></label>`
  }

  function form(name: string, { n: _n, ...m }: Numbered<'form'>): Unit {
    const thing = spec.things.get(m.thing)!
    const fields = m.fields.map((f) => fieldOf(thing, f))
    return {
      path: `${name}.svelte`,
      text: () => {
        const w = new TsWriter(spec, './logic/')
        const table = w.set(thing.plural)
        w.runtime('change')
        const boxes = fields.map((f) => {
          const label = heading(f.name)
          const at = `values.${camel(f.name)}`
          if (f.type === 'flag') return `<label><input type="checkbox" bind:checked={${at}} /> ${label}</label>`
          if (f.type === 'choice') return `<label>${label} <select bind:value={${at}}>${f.options.map((o) => `<option>${o}</option>`).join('')}</select></label>`
          if (f.type !== 'ref') return `<label>${label} <input${typed(f)} bind:value={${at}} /></label>`
          const to = spec.things.get(f.to)!
          const shown = nameField(to)
          return `<label>${label} <select bind:value={${at}} required><option value={undefined}>Choose one</option>{#each $${w.set(to.plural)} as x (x.id)}<option value={x.id}>${shown ? `{x.${camel(shown.name)}}` : `${to.name} {x.id}`}</option>{/each}</select></label>`
        })
        const blank = `{ ${fields.map((f) => `${camel(f.name)}: ${f.type === 'flag' ? 'false' : f.type === 'number' ? '0' : f.type === 'ref' ? 'undefined as number | undefined' : f.type === 'choice' ? `'${f.options[0]}' as ${f.options.map((o) => `'${o}'`).join(' | ')}` : "''"}`).join(', ')} }`
        const more = `\nconst blank = () => (${blank})\nlet values = $state(blank())\nfunction add(event: SubmitEvent) {\n  event.preventDefault()\n  if (change(() => ${table}.add({ ...values }))) values = blank()\n}\n`
        return `${doc([m])}${script(w, more)}\n<form aria-label="Add ${thing.name}" onsubmit={add}>\n${boxes.map((b) => `  ${b}\n`).join('')}  <button>Add ${thing.name}</button>\n</form>\n`
      },
    }
  }

  const stores = [...new Set([...spec.things.values()].filter((t) => kept(spec, t.name)).map((t) => placeOf(spec.sources.find((s) => s.thing === t.name)!.from, t).store))]
  const start: string[] = []
  if (stores.length) {
    app.uses.set('store', new Set(['browser']))
    app.runtime('connect')
    start.push('', '// On a page, things are kept in the browser. Connect something else here to keep them elsewhere.', ...stores.map((s) => `connect('${s}', browser('${s}'))`))
  }
  if (spec.outsides.length) start.push('', '// Say here what answers each of these, or nothing will:', ...spec.outsides.map((o) => `//   answers('${o.by}', async (${o.thing.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())}) => …)`))
  if (spec.everys.length) { app.runtime('startClock'); start.push('', '$effect(startClock)') }
  const refuses = saidOf(spec.guards).length || spec.refuses.length
  if (refuses) parts.push('<p role="alert" use:why></p>')
  const text = `${script(app, `import './logic/index'\nimport './page.css'\nimport { keepPlace${refuses ? ', why' : ''} } from './page'\n${imports.join('')}${start.join('\n')}`)}\n${head(spec)}<main use:keepPlace>\n${parts.map((p) => `  ${p}\n`).join('')}</main>\n`
  out.push({ path: 'App.svelte', text: () => text }, { path: 'page.css', text: () => STYLE }, { path: 'page.ts', text: () => PAGE })
  return out
}

export const svelte: Target = { name: 'svelte', units, tries: async (spec, dir, ...a) => (await import('./typescript.try')).tryTypescript(spec, `${dir}/logic`, ...a) }

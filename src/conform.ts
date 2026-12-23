// Holds generated code to the checker: put it in every situation the checker reached, make every
// change the checker made, and compare what comes out. A target is not trusted, whoever wrote it.

import { Teller, transitions, type Case } from './check'
import type { CoreChange } from './core'
import { blankOf, thingOf, type Spec } from './ir'
import { sayerOf } from './say'
import type { Target, Try } from './targets/target'
import type { Row, World } from './world'

export type Conformance = { cases: number; wrong?: string }

/** The checker leaves out what can't matter. A target is told everything. */
export function tryOf(spec: Spec, c: Case): Try {
  const full = (set: string, r: Row): Row => ({ ...Object.fromEntries(thingOf(spec, set).fields.map((f) => [f.name, blankOf(f)])), ...r })
  const a = c.action
  const change = a.do === 'add' ? { do: 'add', set: a.set, row: full(a.set, a.row) } : a.do === 'change' ? { do: 'set', set: a.set, id: a.id, with: a.with } : a
  const world = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, (c.world[t.plural] ?? []).map((r) => full(t.plural, r))]))
  return { world, me: c.world.me?.[0]?.id ?? 0, change: change as CoreChange }
}

export async function conform(spec: Spec, target: Target, dir: string, scope: number, limit = target.most): Promise<Conformance> {
  const { fields, cases } = transitions(spec, scope, limit, target.one)
  if (!cases.length && spec.things.size + spec.buttons.length + spec.everys.length) return { cases: 0, wrong: 'nothing could be tried, because no change in this program ever comes to an end' }
  const tries = cases.map((c) => tryOf(spec, c))
  const reply = await target.tries(spec, dir, tries, { cases, fields })
  const out = (wrong?: string) => ({ cases: cases.length, ...(wrong ? { wrong } : {}) })
  if (!('results' in reply)) return out(reply.wrong)
  if (reply.results.length !== cases.length) return out(`it was asked to try ${cases.length} changes, and answered ${reply.results.length}`)
  const slim = (w: World | Record<string, any[]>) => JSON.stringify(Object.keys(fields).map((s) => [...(w[s] ?? [])].map((r) => [r.id, ...[...fields[s]!].sort().map((f) => r[f])])))
  const tell = new Teller(spec)
  const sentences = new Set([...spec.guards, ...spec.refuses].map((m) => sayerOf(spec).say(m)))
  for (const [i, got] of reply.results.entries()) {
    const c = cases[i]!
    const wrong = (what: string) => out(`${tell.world(c.world)}, then ${tell.action(c.action)}: ${what}`)
    if (got.refused !== undefined && c.result) return wrong(`expected ${slim(c.result)}, but it is refused: ${got.refused}`)
    if (got.refused === undefined && !c.result) return wrong(`expected it to be refused, got ${slim(got.world)}`)
    // It has to be a sentence that said no, and not some other trouble. Databases have words of their own for a link to nothing.
    if (got.refused !== undefined && !sentences.has(got.refused) && !c.link) return wrong(`refused, but by no sentence: ${got.refused}`)
    const want = slim(c.result ?? c.world)
    if (slim(got.world) !== want) return wrong(`expected ${want}, got ${slim(got.world)}${c.result ? '' : ', after refusing it'}`)
    for (const [name, ids] of Object.entries(c.sets)) if (String(got.sets[name]) !== String(ids)) return wrong(`expected ${name} to be ${ids}, got ${got.sets[name]}`)
    for (const [name, n] of Object.entries(c.numbers)) if (got.numbers[name] !== n) return wrong(`expected ${name} to be ${n}, got ${got.numbers[name]}`)
  }
  const says = spec.page.flatMap((p) => (p.kind === 'text' ? [`${p.text}\n`] : [])).join('')
  if (reply.says !== undefined && reply.says !== says) return out(`running it says ${JSON.stringify(reply.says)}, not ${JSON.stringify(says)}`)
  return out()
}

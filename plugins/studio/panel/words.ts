// What was pointed at, as somebody would say it.
import type { Pointed, Thing } from '../point/pointed.ts'

const text = (x: unknown, most: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '')

/** It comes from the app's page, so only what has the right shape is taken from it, and not much of it. */
export function pointed(m: Record<string, unknown>): Pointed | null {
  const things = (Array.isArray(m.things) ? m.things.slice(0, 4) : []).map((t): Thing => ({ what: text(t?.what, 40), text: text(t?.text, 120) })).filter((t) => t.what)
  return things.length ? { things, where: text(m.where, 60), page: text(m.page, 120), path: text(m.path, 300) } : null
}
export const called = (t: Thing) => (t.text ? `${t.what} “${t.text}”` : t.what)

/** For Given: everything that helps to find the sentence it is about. */
export function inWords(p: Pointed, which: number): string {
  const [it, ...rest] = p.things.slice(which)
  const inside = rest.map((t) => `, in the ${called(t)}`).join('')
  const small = which ? '' : ` It was ${p.where} of the screen.`
  return `The ${called(it)}${inside}.${small} That is ${p.page ? `on the page “${p.page}”, ` : ''}at the address ${p.path}`
}

export type Bit = { is: '' | 'key' | 'typ' | 'str' | 'num' | 'head'; text: string }
const KINDS: [Bit['is'], RegExp][] = [
  ['head', /^#+ .*/], ['str', /"[^"]*"|`[^`]*`/], ['typ', /(?:\.\.?\/)?[\w./-]*\w\.(?:given|py|ts|js|json|html|css|svelte|go|rs)\b/],
  ['key', /\b(?:For example|When|when|If|if|Only|Never|at most|at least)\b/], ['num', /\b\d+(?:[.,]\d+)?\b/],
]
const ANY = new RegExp(KINDS.map(([, x]) => `(${x.source})`).join('|'), 'g')
/** A line of a Given file, in the same colours as on the site. Given has no special words: this is only to read by. */
export function coloured(line: string): Bit[] {
  const out: Bit[] = []
  let at = 0
  for (const m of line.matchAll(ANY)) {
    if (m.index > at) out.push({ is: '', text: line.slice(at, m.index) })
    out.push({ is: KINDS[m.slice(1).findIndex((g) => g !== undefined)][0], text: m[0] })
    at = m.index + m[0].length
  }
  if (at < line.length) out.push({ is: '', text: line.slice(at) })
  return out
}

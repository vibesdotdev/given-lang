// Colours programs for the pages. Code goes through Shiki. A Given program is coloured by what its words are in that program: the
// things it is about, what is known of them, the groups it names, and the words that say what a sentence does.
import { createCssVariablesTheme, createHighlighter } from 'shiki'

export const safe = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** Straight quotes are for programs. On a page they are curly, except in code. */
export const curly = (text: string) => safe(text).replace(/(\w)'(\w)/g, '$1’$2').replace(/(\w)'(?= )/g, '$1’').replace(/"([^"]*)"/g, '“$1”')

export type Names = { things: Set<string>; fields: Set<string>; groups: Set<string>; values: Set<string> }
const many = (one: string) => (/(s|x|z|ch|sh)$/.test(one) ? `${one}es` : /[^aeiou]y$/.test(one) ? `${one.slice(0, -1)}ies` : one)
/** What a program calls things, from the sentences that say so. */
export function names(text: string): Names {
  const n: Names = { things: new Set(), fields: new Set(), groups: new Set(), values: new Set() }
  const thing = (one: string) => { n.things.add(one); n.things.add(many(one)); n.things.add(`${one}s`) }
  for (const line of text.split('\n').map((x) => x.trim().replace(/\.$/, ''))) {
    const has = /^An? ([a-z][\w-]*) (has|belongs to) (.*)$/.exec(line)
    if (has) {
      thing(has[1]!)
      for (const part of `${has[2] === 'has' ? '' : 'belongs to '}${has[3]!}`.split(/,? and (?=an? |belongs)|, /)) {
        const to = /^belongs to an? ([\w-]+)(?: as ([\w ]+))?/.exec(part), of = /^an? ([\w -]+?) of (.*)$/.exec(part)
        if (to) { thing(to[1]!); if (to[2]) n.fields.add(to[2]) }
        else if (of) { n.fields.add(of[1]!); part.slice(part.indexOf(' of ') + 4).split(/ or |, /).forEach((x) => n.values.add(x)) }
        else if (/^an? /.test(part)) n.fields.add(part.replace(/^an? /, '').replace(/ (number|flag|date|time)$/, ''))
        else part.split(/ or /).forEach((x) => n.values.add(x)) // the rest of "waiting, doing or finished"
      }
    }
    const from = /^Given ([\w -]+) from @/.exec(line), as = /^(?:Instead of statement \d+, get|Get) .* as ([\w -]+)$/.exec(line)
    if (from) n.things.add(from[1]!)
    if (as) n.groups.add(as[1]!)
  }
  return n
}

const WORDS = ['Whenever', 'Every', 'Only', 'when', 'if', 'Refuse anything that leaves', 'Refuse anything that would break', 'There are never', 'There is never', 'Never allow', 'Never', 'Get', 'Given the signed-in', 'Given', 'from', 'Show', 'Put', 'Each', 'For example', 'then', 'Instead of',
  'When', 'refuses', 'say', 'is added to', 'is added', 'is removed from', 'is removed', 'belongs to', 'has', 'add', 'remove', 'mark', 'set', 'change', 'as']
/** One sentence, or what is part of one. */
export function ink(sentence: string, n: Names): string {
  if (sentence.trim().startsWith('#')) return `<span class="rem">${curly(sentence)}</span>`
  const any = (xs: Iterable<string>) => [...xs].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|') || '(?!)'
  const re = new RegExp(`("[^"]*")|(@[\\w.]+)|( # .*$)|\\b(?:(${any(n.groups)})|(${any(WORDS)})|(statement \\d+|-?\\d+|true|false|empty|${any(n.values)})|(${any(n.things)})|(${any(n.fields)}))\\b`, 'g')
  const kinds = ['str', 'str', 'rem', 'grp', 'key', 'num', 'typ', 'prp']
  let out = '', at = 0
  for (const m of sentence.matchAll(re)) {
    const kind = kinds[m.slice(1).findIndex((x) => x !== undefined)]!
    out += curly(sentence.slice(at, m.index)) + `<span class="${kind}">${curly(m[0])}</span>`
    at = m.index + m[0].length
  }
  // A possessive that was cut from its word keeps its quote curly.
  return (out + curly(sentence.slice(at))).replace(/<\/span>'(?=s?\b)/g, '</span>’')
}
export const sentencesOf = (text: string) => text.split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))

const theme = createCssVariablesTheme({ name: 'given', variablePrefix: '--c-', fontStyle: false })
const shiki = await createHighlighter({ themes: [theme], langs: ['typescript', 'svelte', 'css', 'sql', 'python', 'rust', 'bash', 'json'] })
/** Blood isn't known to Shiki. It is written so much like Rust that this colours it well. */
export const LANGS: Record<string, string> = { sh: 'bash', blood: 'rust', ts: 'typescript' }
export const code = (text: string, lang: string) => /<code>([^]*)<\/code>/.exec(shiki.codeToHtml(text.trimEnd(), { lang: LANGS[lang] ?? lang, theme: 'given' }))![1]!

/** What `given` answers in a terminal. */
export const answer = (text: string) => safe(text.trimEnd())
  .replace(/^(BREAKS|careful)\b/gm, '<span class="bad">$1</span>').replace(/^(holds|always)\b/gm, '<span class="good">$1</span>').replace(/^(so far)\b/gm, '<span class="num">$1</span>')
  .replace(/^( +)(\d+\.) /gm, '$1<span class="rem">$2</span> ').replace(/^(# .*)$/gm, '<span class="rem">$1</span>').replace(/( {2}# .*)$/gm, '<span class="rem">$1</span>')

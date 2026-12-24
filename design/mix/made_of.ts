// Which part of an app is in which language: a few sentences beside the program. Lane "add" reads these for real, in Blood; this knows just enough
// of them for a prototype.

import type { Program } from '../../tests/given'

export type Made = { page: string; server: string; sections: { name: string; by: string }[]; buttons: { at: number; by: string }[]; keeping: string }

export function madeOf(text: string, p: Program): Made {
  const out: Made = { page: '', server: '', sections: [], buttons: [], keeping: '' }
  const no = (line: string, why: string) => { throw new Error(`${line}\n${why}`) }
  for (const line of text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    let m: RegExpExecArray | null
    if ((m = /^Build the (page|server) with (\w+)\.$/.exec(line))) out[m[1] as 'page' | 'server'] = m[2]!
    else if ((m = /^Build the section "(.+)" with (\w+)\.$/.exec(line))) {
      if (!p.page.some((x: any) => x.section === m![1])) no(line, `There is no section "${m[1]}" on the page.`)
      out.sections.push({ name: m[1]!, by: m[2]! })
    } else if ((m = /^Build the "(.+)" button on the server with (\w+)\.$/.exec(line))) {
      const at = p.buttons.flatMap((b: any, i: number) => (b.label === m![1] ? [i] : []))
      if (at.length !== 1) no(line, at.length ? `There are ${at.length} "${m[1]}" buttons.` : `There is no "${m[1]}" button.`)
      out.buttons.push({ at: at[0], by: m[2]! })
    } else if ((m = /^Keep everything in (\w+)\.$/.exec(line))) out.keeping = m[1]!
    else no(line, "I don't know this kind of sentence.")
  }
  const can: Record<string, [string, string[]]> = { page: [out.page, ['Svelte', '']], server: [out.server, ['Blood', '']], keeping: [out.keeping, ['SQLite', '']] }
  for (const [what, [by, all]] of Object.entries(can)) if (!all.includes(by)) no(`${by}`, `Nothing here can do the ${what} with ${by}.`)
  for (const s of out.sections) if (s.by !== 'Blood' && s.by !== out.page) no(s.name, `Nothing here can make a section with ${s.by}.`)
  for (const b of out.buttons) if (b.by !== 'TypeScript' && b.by !== out.server) no(p.buttons[b.at].label, `Nothing here can do a button with ${b.by}.`)
  return out
}

// Gets the documents ready for the site, just before it is built: bun site/paint.ts FOLDER. Their programs and commands are coloured as
// on the other pages. README.md is called a page, or GitHub Pages leaves it out when there is an index.html. On GitHub they stay as they are.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answer, code, ink, names, safe, sentencesOf } from './ink'

/** Lines that are all sentences are a Given program. Others are what `given` answers, or a shape of something. */
const isGiven = (text: string) => { const lines = sentencesOf(text); return lines.length > 0 && lines.every((x) => /^[A-Z].*[.…](  ?#.*)?$/.test(x) && !/^(BREAKS|With this it holds)/.test(x)) }

export function paint(markdown: string): string {
  return markdown.replace(/^( *)```(\w*)\n([^]*?)^ *```$/gm, (_, inside: string, lang: string, text: string) => {
    const own = inside ? text.replace(new RegExp(`^${inside}`, 'gm'), '') : text
    const html = !lang && isGiven(own)
      ? `<div class="window"><ol class="given">${own.trimEnd().split('\n').map((x) => (!x.trim() ? '<li class="gap"></li>' : x.startsWith('#') ? `<li class="note">${ink(x, names(own))}</li>` : `<li>${ink(x, names(own))}</li>`)).join('')}</ol></div>`
      : `<pre tabindex="0"><code>${lang ? code(own, lang) : /^(BREAKS|holds|always|so far)/m.test(own) ? answer(own) : safe(own.trimEnd())}</code></pre>`
    // An empty line would end the HTML for Markdown, and braces are Liquid's.
    return `${inside}{% raw %}${html.replace(/\n(?=\n)/g, '\n&#8203;')}{% endraw %}`.replaceAll('\n', `\n${inside}`)
  })
}
if (import.meta.main) {
  const at = process.argv[2] ?? '.'
  for (const [file, title] of [['README.md', 'Guide'], ['DESIGN.md', ''], ['PRIOR-ART.md', '']] as const) {
    const text = paint(readFileSync(join(at, file), 'utf8'))
    writeFileSync(join(at, file), title ? `---\ntitle: ${title}\n---\n${text}` : text)
  }
}

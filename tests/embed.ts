// What generated TypeScript and Svelte need beside them, and what tries a page and the databases, as part of the program: blood/files has
// them as they are, and blood/embedded.blood as texts. bun tests/embed.ts makes that anew, and a test says when it is due.
import { readdirSync, readFileSync } from 'node:fs'

const file = (name: string) => readFileSync(new URL(`../blood/files/${name}`, import.meta.url), 'utf8')
const raw = (name: string, says: string, text: string) => { let end = '#'; while (text.includes(`"${end}`)) end += '#'; return `/// ${says}\npub const ${name}: str = r${end}"${text}"${end}\n` }
/** Each target's own files, from targets/. For now they are in the program: a later step takes them out. */
const targets = new URL('../targets/', import.meta.url)
const held = (readdirSync(targets, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').split('/targets/').at(-1)!).sort()
  .map((path) => ({ name: path.split('/')[0]!, path: path.split('/').slice(1).join('/'), text: readFileSync(new URL(path, targets), 'utf8') }))
const all = held.map(({ name, path, text }, i) => raw(`TARGET_${i}`, `targets/${name}/${path}`, text)).join('\n')
const given = `/// What is in the folder of this target.\npub fn target_files(name: str) -> Vec<File> {\n    match name {\n${[...new Set(held.map((f) => f.name))].map((name) => `        "${name}" => [${held.flatMap((f, i) => (f.name === name ? [`File { path: "${f.path}", text: TARGET_${i} }`] : [])).join(', ')}]\n`).join('')}        _ => []\n    }\n}\n`
export const EMBEDDED = `namespace given.english\n\n// Made by tests/embed.ts from blood/files, so change it there.\n\n${[
  raw('RUNTIME', 'given.ts', file('given.ts')), raw('STORES', 'store.ts', file('store.ts')), raw('SOURCES', 'source.ts', file('source.ts')),
  raw('RUN', 'What tries them.', file('run.mjs')), raw('LOOK', 'What opens a page in a browser.', file('look.mjs')),
  raw('TRY_POSTGRES', 'What tries Postgres.', file('try.postgres.sql')), raw('TRY_MYSQL', 'What tries MySQL.', file('try.mysql.sql')), all, given].join('\n')}`
if (import.meta.main) await Bun.write(new URL('../blood/embedded.blood', import.meta.url), EMBEDDED)

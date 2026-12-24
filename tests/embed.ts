// What generated TypeScript and Svelte need beside them, and what tries a page and the databases, as part of the program: blood/files has
// them as they are, and blood/embedded.blood as texts. bun tests/embed.ts makes that anew, and a test says when it is due.
import { readFileSync } from 'node:fs'

const file = (name: string) => readFileSync(new URL(`../blood/files/${name}`, import.meta.url), 'utf8')
const raw = (name: string, says: string, text: string) => { if (text.includes('"#')) throw new Error(`${name} has "# in it`); return `/// ${says}\npub const ${name}: str = r#"${text}"#\n` }
export const EMBEDDED = `namespace given.english\n\n// Made by tests/embed.ts from blood/files, so change it there.\n\n${[
  raw('RUNTIME', 'given.ts', file('given.ts')), raw('STORES', 'store.ts', file('store.ts')), raw('SOURCES', 'source.ts', file('source.ts')),
  raw('PAGE', 'page.ts, for a page, which has the rest in a folder of its own', file('page.ts').replace("'./given'", "'./logic/given'")), raw('STYLE', 'page.css', file('page.css')),
  raw('EDIT', 'edit.ts, for a page with a form to change something', file('edit.ts')), raw('EDIT_STYLE', 'edit.css', file('edit.css')),
  raw('LAYOUT', 'layout.css, for a page with sentences about where things go', file('layout.css')),
  raw('RUN', 'What tries them.', file('run.mjs')), raw('LOOK', 'What opens a page in a browser.', file('look.mjs')),
  raw('TRY_POSTGRES', 'What tries Postgres.', file('try.postgres.sql')), raw('TRY_MYSQL', 'What tries MySQL.', file('try.mysql.sql'))].join('\n')}`
if (import.meta.main) await Bun.write(new URL('../blood/embedded.blood', import.meta.url), EMBEDDED)

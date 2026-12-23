// The files that generated TypeScript needs, and what tries the databases, as part of the program in Blood: bun src/embed.ts. A test says when it is due.

import { readFileSync } from 'node:fs'
import { RUNTIME, STORES } from './targets/typescript'

const file = (name: string) => readFileSync(new URL(`./targets/${name}`, import.meta.url), 'utf8')
const raw = (name: string, says: string, text: string) => { if (text.includes('"#')) throw new Error(`${name} has "# in it`); return `/// ${says}\npub const ${name}: str = r#"${text}"#\n` }
export const EMBEDDED = `namespace given.english\n\n// Made by src/embed.ts from src/targets, so change it there.\n\n${[
  raw('RUNTIME', 'given.ts', RUNTIME), raw('STORES', 'store.ts', STORES), raw('RUN', 'What tries them.', file('run.mjs')),
  raw('TRY_POSTGRES', 'What tries Postgres.', file('try.postgres.sql')), raw('TRY_MYSQL', 'What tries MySQL.', file('try.mysql.sql'))].join('\n')}`
if (import.meta.main) await Bun.write(new URL('../blood/embedded.blood', import.meta.url), EMBEDDED)

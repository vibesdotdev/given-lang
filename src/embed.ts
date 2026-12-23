// The files that generated TypeScript and Svelte need, as part of the program in Blood: bun src/embed.ts. A test says when it is due.

import { PAGE, STYLE } from './targets/svelte'
import { RUNTIME, STORES } from './targets/typescript'

const RUN = await Bun.file(new URL('./targets/run.mjs', import.meta.url)).text()
const raw = (name: string, says: string, text: string) => { if (text.includes('"#')) throw new Error(`${name} has "# in it`); return `/// ${says}\npub const ${name}: str = r#"${text}"#\n` }
export const EMBEDDED = `namespace given.english\n\n// Made by src/embed.ts from src/targets, so change it there.\n\n${[
  raw('RUNTIME', 'given.ts', RUNTIME), raw('STORES', 'store.ts', STORES), raw('PAGE', 'page.ts, for a page', PAGE), raw('STYLE', 'page.css', STYLE), raw('RUN', 'What tries them.', RUN)].join('\n')}`
if (import.meta.main) await Bun.write(new URL('../blood/embedded.blood', import.meta.url), EMBEDDED)

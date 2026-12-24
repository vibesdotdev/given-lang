// Can what was written be made into a page? node compiles.mjs svelte
// Vite builds it as for publishing, and nothing is written. What is wrong is said, with the file and the line.

import { build } from 'vite'
import { relative, resolve, sep } from 'node:path'

const dir = resolve(process.argv[2] ?? '.')
try {
  await build({ logLevel: 'silent', build: { write: false, minify: false, rollupOptions: { input: `${dir}/App.svelte` } } })
} catch (e) {
  const of = e.errors?.[0] ?? e
  const file = of.id ?? of.loc?.file
  const line = of.loc?.line ?? of.start?.line
  const said = String(of.message).split('\n')[0].replaceAll(`${dir}${sep}`, '').replaceAll(`${dir.replaceAll(sep, '/')}/`, '')
  const at = file ? `${relative(dir, file)}${line ? `:${line}` : ''}` : ''
  console.error(said.startsWith(at) ? said : `${at} ${said}`)
  process.exit(1)
}

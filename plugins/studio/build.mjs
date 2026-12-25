// Makes dist/: the program, the page it serves, and the small script that points at things in the app.
import { build } from 'esbuild'
import { compile } from 'svelte/compiler'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'

const here = (p) => new URL(p, import.meta.url).pathname

/** Svelte's compiler, for esbuild. */
export const svelte = {
  name: 'svelte',
  setup(b) {
    const styles = new Map()
    b.onLoad({ filter: /\.svelte$/ }, ({ path }) => {
      const { js, css, warnings } = compile(readFileSync(path, 'utf8'), { filename: path, generate: 'client', css: 'external' })
      for (const w of warnings) console.warn(`${path}: ${w.message}`)
      styles.set(path, css?.code ?? '')
      return { contents: css ? `${js.code}\nimport ${JSON.stringify(path + '.style')}` : js.code, loader: 'js' }
    })
    b.onResolve({ filter: /\.svelte\.style$/ }, ({ path }) => ({ path, namespace: 'style' }))
    b.onLoad({ filter: /./, namespace: 'style' }, ({ path }) => ({ contents: styles.get(path.slice(0, -6)), loader: 'css' }))
  },
}

if (process.argv[1] === here('build.mjs')) {
  rmSync(here('dist'), { recursive: true, force: true })
  mkdirSync(here('dist/fonts'), { recursive: true })
  await build({ entryPoints: [here('host/studio.ts')], outfile: here('dist/given-studio.js'), bundle: true, platform: 'node', format: 'esm', target: 'node22', banner: { js: '#!/usr/bin/env node' } })
  await build({ entryPoints: [here('panel/page.ts')], outfile: here('dist/page.js'), bundle: true, format: 'esm', target: 'es2022', minify: true, plugins: [svelte], external: ['*.woff2'] })
  await build({ entryPoints: [here('point/point.ts')], outfile: here('dist/point.js'), bundle: true, format: 'iife', target: 'es2022', minify: true })
  cpSync(here('panel/page.html'), here('dist/page.html'))
  // The site's own fonts. Without them the page uses what the computer has.
  const fonts = here('../../site/fonts')
  if (existsSync(fonts)) cpSync(fonts, here('dist/fonts'), { recursive: true })
}

// Makes dist/: the program, the page it serves, the small script that points at things in the app, and the plugin for Vibes Desktop.
import { build } from 'esbuild'
import { compile } from 'svelte/compiler'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))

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
  await build({ entryPoints: [here('panel/page.ts')], outfile: here('dist/page.js'), bundle: true, format: 'esm', target: 'es2022', minify: true, plugins: [svelte], conditions: ['production'], external: ['*.woff2'] })
  await build({ entryPoints: [here('point/point.ts')], outfile: here('dist/point.js'), bundle: true, format: 'iife', target: 'es2022', minify: true })
  cpSync(here('panel/page.html'), here('dist/page.html'))
  cpSync(here('icon.png'), here('dist/icon.png'))

  // The desktop loads a plugin as one file, so its styles are in there too.
  const plugin = (STYLES) => build({ entryPoints: [here('vessel/plugin.ts')], outdir: here('dist'), write: false, bundle: true, format: 'esm', target: 'es2022', minify: true, plugins: [svelte], conditions: ['browser', 'production'], define: { STYLES: JSON.stringify(STYLES) } }).then((r) => (end) => r.outputFiles.find((f) => f.path.endsWith(end)).text)
  const styles = (await plugin(''))('.css')
  const code = (await plugin(styles))('.js')
  const { version, license, description } = JSON.parse(readFileSync(here('package.json'), 'utf8'))
  const { PORTS } = await import('./host/ports.mjs')
  const manifest = {
    name: 'given-studio', description, license, type: 'module', files: ['*.js'],
    // Somebody who builds the studio gets every change of it in the desktop, also when it still has the same version.
    version: `${version}-h${createHash('sha256').update(code).digest('hex').slice(0, 12)}`,
    exports: { './vessel.plugin': { browser: './vessel.plugin.js', default: './vessel.plugin.js' } },
    vibes: { plugin: './vessel.plugin', desktop: { frameOrigins: PORTS.map((p) => `http://127.0.0.1:${p + 1}`) } },
  }
  mkdirSync(here('dist/plugin'))
  writeFileSync(here('dist/plugin/vessel.plugin.js'), code)
  writeFileSync(here('dist/plugin/package.json'), JSON.stringify(manifest, null, 2))
  execFileSync('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', '..'], { cwd: here('dist/plugin'), shell: process.platform === 'win32', stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, npm_config_dry_run: 'false' } })
  renameSync(here(`dist/given-studio-${manifest.version}.tgz`), here('dist/plugin.tgz'))
  writeFileSync(here('dist/plugin.json'), JSON.stringify({ version: manifest.version }))
  rmSync(here('dist/plugin'), { recursive: true })
  // The site's own fonts. Without them the page uses what the computer has.
  const fonts = here('../../site/fonts')
  if (existsSync(fonts)) cpSync(fonts, here('dist/fonts'), { recursive: true })
}

// How the app is run and built. This file is yours: once you change it, "given run" leaves it alone.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// The rules are set up once for each page, so new ones need the page to start again. What was filled in is kept, as it is in the browser.
const again = {
  name: 'given',
  hotUpdate({ file, modules }) {
    if (file.endsWith('.css') || !modules.length) return // or not of the page, such as what a server keeps beside it
    this.environment.hot.send({ type: 'full-reload' })
    return []
  },
}

// What is built opens without a connection too, when all that the app has is in the browser: from the second time on, and with "https:" or on this
// computer, as browsers want. offline.js is told which files there are, and gets another name for them when any of them is different.
const inBrowser = readdirSync('.').some((d) => existsSync(`${d}/logic/store.ts`))
const offline = {
  name: 'given-offline',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'script', children: `navigator.serviceWorker?.register(${JSON.stringify(`${base}offline.js`)})`, injectTo: 'body' }],
  writeBundle({ dir }) {
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'offline.js' && !f.name.endsWith('.map')).map((f) => join(f.parentPath, f.name)).sort()
    const all = createHash('sha256')
    for (const f of files) all.update(f).update(readFileSync(f))
    const names = files.map((f) => f.slice(join(dir, '/').length).replaceAll('\\', '/')).map((f) => (f === 'index.html' ? './' : encodeURI(f)))
    writeFileSync(join(dir, 'offline.js'), readFileSync('offline.js', 'utf8').replace('«version»', `given ${all.digest('hex').slice(0, 16)}`).replace(`['«files»']`, JSON.stringify(names)))
  },
}

// An address such as /issues/7 needs the app to be at the start of its site. An app of one page can be anywhere on one.
const base = readdirSync('.').some((d) => existsSync(`${d}/addresses.ts`)) ? '/' : './'

export default defineConfig({ base, clearScreen: false, plugins: [svelte(), again, ...(inBrowser ? [offline] : [])] })

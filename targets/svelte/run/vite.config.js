// How the app is run and built. This file is yours: once you change it, "given run" leaves it alone.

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

export default defineConfig({ base: './', clearScreen: false, plugins: [svelte(), again] })

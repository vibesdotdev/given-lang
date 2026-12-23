// Bundles a generated Svelte app into one HTML file, to look at it: bun src/page.ts DIR OUT.html

import { basename, join, resolve } from 'node:path'
import { compile } from 'svelte/compiler'

// What the page says about itself goes in the file as it is, for those who read it without running it.
const HEAD = /<svelte:head>\n([^]*?)<\/svelte:head>\n/
const [dir, out] = process.argv.slice(2).map((p) => resolve(p))
if (!dir || !out) throw new Error('bun src/page.ts DIR OUT.html')

// Svelte sets itself up in a file imported only for its side effects, which Bun leaves out, so the
// page does that step itself.
const operations = join(import.meta.dir, '../node_modules/svelte/src/internal/client/dom/operations.js')
const entry = `import { mount } from 'svelte'
import { init_operations } from '${operations}'
import App from '${dir}/App.svelte'
import * as logic from '${dir}/logic/index'
Object.assign(window, { logic })
init_operations()
// ?as=1 shows the page as user 1. A real page signs people in some other way, and then calls me.signIn.
if (logic.me) logic.me.signIn(Number(new URLSearchParams(location.search).get('as') ?? 0))
mount(App, { target: document.body })`

const built = await Bun.build({
  entrypoints: [join(import.meta.dir, 'entry.ts')],
  target: 'browser',
  conditions: ['browser', 'svelte'],
  minify: true,
  plugins: [
    {
      name: 'svelte',
      setup(b) {
        b.onResolve({ filter: /entry\.ts$/ }, (a) => ({ path: a.path, namespace: 'entry' }))
        b.onLoad({ filter: /.*/, namespace: 'entry' }, () => ({ loader: 'ts', contents: entry }))
        // Generated code has no node_modules of its own, so Svelte comes from here.
        b.onResolve({ filter: /^svelte($|\/)/ }, (a) => ({ path: Bun.resolveSync(a.path, import.meta.dir).replace('index-server.js', 'index-client.js') }))
        b.onLoad({ filter: /\.svelte$/ }, async (a) => ({ loader: 'js', contents: compile((await Bun.file(a.path).text()).replace(HEAD, ''), { filename: a.path, generate: 'client' }).js.code }))
      },
    },
  ],
})
const js = (await built.outputs[0]!.text()).replaceAll('</script', '<\\/script')
const style = 'body{font:16px system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem}li{margin:.5rem 0}button{margin-left:.5rem}'
const head = HEAD.exec(await Bun.file(join(dir, 'App.svelte')).text())?.[1] ?? ''
const title = head.includes('<title>') ? '' : `<title>${basename(dir)}</title>`
await Bun.write(out, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">${title}\n${head}<style>${style}</style><body><script type="module">${js}</script></body>`)
console.log(out)

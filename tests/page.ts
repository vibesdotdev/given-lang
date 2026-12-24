// Bundles a generated Svelte app into one HTML file, to look at it: bun tests/page.ts DIR OUT.html

import { basename, join, resolve } from 'node:path'
import { compile } from 'svelte/compiler'

// What App.svelte says about the page goes in the file as it is, for those who read it without running it.
const HEAD = /<svelte:head>\n([^]*?)<\/svelte:head>\n/

/** As App.svelte has them. */
const ORDER = ['layout.css', 'page.css', 'look.css', 'edit.css', 'pages.css', 'find.css']
export async function pageOf(dir: string): Promise<string> {
  // Svelte sets itself up in a file imported only for its side effects, which Bun leaves out, so the
  // page does that step itself.
  const operations = join(import.meta.dir, '../node_modules/svelte/src/internal/client/dom/operations.js')
  const entry = `import { mount, unmount } from 'svelte'
import { init_operations } from '${operations}'
import App from '${dir}/App.svelte'
import * as logic from '${dir}/logic/index'
init_operations()
// ?as=1 shows the page as user 1. A real page signs people in some other way, and then calls me.signIn.
if (logic.me) logic.me.signIn(Number(new URLSearchParams(location.search).get('as') ?? 0))
let app = mount(App, { target: document.body })
Object.assign(window, { logic, again: () => { unmount(app); app = mount(App, { target: document.body }) } })`

  // Unless it says where someone is, which only the page itself can.
  const fixed = !/\{\$/.test(HEAD.exec(await Bun.file(join(dir, 'App.svelte')).text())?.[1] ?? '')
  const styles: [string, string][] = [] // a file is done when it is, and the order they are in matters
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
          b.onLoad({ filter: /\.svelte$/ }, async (a) => ({ loader: 'js', contents: compile((await Bun.file(a.path).text()).replace(fixed && basename(a.path) === 'App.svelte' ? HEAD : '', ''), { filename: a.path, generate: 'client', css: 'injected' }).js.code }))
          b.onLoad({ filter: /\.css$/ }, async (a) => { styles.push([a.path, await Bun.file(a.path).text()]); return { loader: 'js', contents: '' } })
        },
      },
    ],
  })
  const style = styles.sort(([a], [b]) => ORDER.indexOf(basename(a)) - ORDER.indexOf(basename(b))).map(([, x]) => x).join('')
  const js = (await built.outputs[0]!.text()).replaceAll('</script', '<\\/script')
  const head = (fixed && HEAD.exec(await Bun.file(join(dir, 'App.svelte')).text())?.[1]) || ''
  const title = head.includes('<title>') ? '' : `<title>${basename(dir)}</title>`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">${title}\n${head}<style>${style.replaceAll('</style', '<\\/style')}</style><body><script type="module">${js}</script></body>`
}

if (import.meta.main) {
  const [dir, out] = process.argv.slice(2).map((p) => resolve(p))
  if (!dir || !out) throw new Error('bun tests/page.ts DIR OUT.html')
  await Bun.write(out, await pageOf(dir))
  console.log(out)
}

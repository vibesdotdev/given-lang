// The studio in a window of Vibes Desktop: what given-studio asks of vibes, and the plugin as it is packed, in a page like the
// desktop's. test/vibes.mjs is in the place of vibes and of the desktop. To look at the plugin with a real runtime and the real
// Vessel, which are big (600 MB) and so aren't installed with the studio:
//   npm i --prefix /tmp/vessel @vibesdotdev/vessel @vibesdotdev/kernel && VESSEL_PACKAGES=/tmp/vessel/node_modules npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { folder, here, playwright, studio } from './help.mjs'

const from = process.env.VESSEL_PACKAGES
const until = async (is, what) => { for (let i = 0; i < 100; i++) { try { const x = is(); if (x) return x } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 100)) } assert.fail(what) }

/** A computer with vibes, a home for it, and an app. */
async function computer(t) {
  const f = await folder()
  const at = mkdtempSync(join(tmpdir(), 'given-desktop-'))
  mkdirSync(join(at, 'bin'))
  copyFileSync(here('vibes.mjs'), join(at, 'bin/vibes'))
  // Without "type": "module" beside it, node takes a program without an ending for something else.
  copyFileSync(here('../package.json'), join(at, 'bin/package.json'))
  const home = join(at, 'home')
  const started = []
  t.after(async () => { for (const s of started) await s.stop(); f.gone(); rmSync(at, { recursive: true, force: true }) })
  return {
    f, home, read: (file) => readFileSync(join(home, file), 'utf8'),
    async start(env = {}, words = []) { const s = await studio(f.at, words, { PATH: `${join(at, 'bin')}${delimiter}${process.env.PATH}`, VIBES_HOME: home, HOME: at, ...env }); started.push(s); return s },
  }
}
const launched = (c) => until(() => JSON.parse(c.read('launch.json')), 'the desktop got no launch')

test('given-studio adds its plugin, installs the desktop, and opens it with the address', async (t) => {
  const c = await computer(t)
  const s = await c.start()
  assert.deepEqual(await launched(c), { version: 1, app: 'given.studio', input: { address: s.address } })
  assert.equal(JSON.parse(c.read('product.json')).name, 'Given Studio')
  assert.match(c.read('asked.log'), /^plugins list.*\nplugins add given-studio@file:given-studio-\w+\.tgz --global\ndesktop status.*\ndesktop install --no-open/)
  const { vibes, exports, version } = JSON.parse(c.read('node_modules/given-studio/package.json'))
  assert.ok(vibes.desktop.frameOrigins.includes(`http://127.0.0.1:${Number(new URL(s.origin).port) + 1}`), 'the desktop may show the app')
  assert.equal(vibes.plugin, './vessel.plugin')
  // The desktop's host, which has no page, loads it too.
  const { default: plugin } = await import(join(c.home, 'node_modules/given-studio', exports['./vessel.plugin'].browser))
  assert.equal(plugin.id, 'given-studio')
  assert.ok(version.startsWith(`${JSON.parse(readFileSync(here('../package.json'))).version}-h`))

  // The second time everything is there, and a folder has the same address again.
  await s.stop()
  rmSync(join(c.home, 'asked.log')); rmSync(join(c.home, 'launch.json'))
  const again = await c.start()
  assert.equal((await launched(c)).input.address, again.address)
  assert.equal(again.origin, s.origin)
  assert.doesNotMatch(c.read('asked.log'), /add|install/)
  // And a second studio, also of the same folder, has another address.
  const other = await c.start()
  assert.notEqual(other.origin, again.origin)
})

test('without vibes, or with an old desktop, it says so and the browser does it too', async (t) => {
  const c = await computer(t)
  const none = await c.start({ PATH: join(process.execPath, '..') })
  const said = await until(() => /in your browser/.test(none.said()) && none.said(), 'it says nothing')
  assert.match(said, /Vibes is not installed\.\nInstall it with: /)
  assert.equal((await fetch(none.origin)).status, 200)
  const old = await c.start({ OLD_DESKTOP: 'yes' })
  assert.match(await until(() => /in your browser/.test(old.said()) && old.said(), 'it says nothing'), /An older one/)
})

test('the plugin as it is packed, in a page like that of the desktop', async (t) => {
  const c = await computer(t)
  const s = await c.start()
  await launched(c)
  const pack = join(c.home, 'node_modules/given-studio')
  const { vibes } = JSON.parse(readFileSync(join(pack, 'package.json')))
  const files = { '/plugin.js': join(pack, 'vessel.plugin.js') }
  if (from) {
    const { build } = await import('esbuild')
    const { svelte } = await import('../build.mjs')
    const out = join(c.home, 'runtime')
    await build({ entryPoints: [here('runtime.ts')], outdir: out, bundle: true, format: 'esm', target: 'es2022', plugins: [svelte], nodePaths: [from], conditions: ['svelte', 'browser'], external: ['node:*', '/plugin.js'], define: { 'import.meta.env.SSR': 'false' }, logLevel: 'error' })
    files['/found.js'] = join(out, 'runtime.js')
  }
  const desktop = http.createServer((q, a) => {
    if (q.url === '/found.js' && !from) return a.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(here('found.mjs')))
    if (files[q.url]) return a.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(files[q.url]))
    // A cookie as the desktop has them. The app is on this computer too, and must not get it.
    a.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'vessel_launch_refresh=secret; Path=/; HttpOnly; SameSite=Strict', 'content-security-policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; connect-src 'self' http://127.0.0.1:*; frame-src ${vibes.desktop.frameOrigins.join(' ')}` })
      .end('<!doctype html><style>body{margin:0}#window{height:100vh}</style><body><div id="window"></div><script type="module" src="/found.js"></script>')
  }).listen(0, '127.0.0.1')
  await new Promise((r) => desktop.on('listening', r))
  const browser = await playwright().chromium.launch()
  t.after(async () => { await browser.close(); desktop.close(); desktop.closeAllConnections() })
  const context = await browser.newContext({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const open = async (address) => {
    await page.goto(`http://127.0.0.1:${desktop.address().port}`)
    await page.waitForFunction(() => window.found || window.failed)
    assert.equal(await page.evaluate(() => window.failed), undefined)
    await page.evaluate((launchInput) => { window.shown = window.found.surface.mount(document.getElementById('window'), { launchInput }) }, address && { address })
  }

  // Opened by hand, without given-studio: it says what to do. An address with a wrong secret gets nowhere.
  await open()
  await page.getByText('Which app?').waitFor()
  await open(`${s.origin}/#${'a'.repeat(43)}`)
  await page.getByText('This address was from an earlier start of the studio.').waitFor()

  // And then the whole round.
  await page.evaluate((address) => window.shown.update({ launchInput: { address } }), s.address)
  const inside = page.frameLocator('iframe')
  await inside.getByRole('heading', { name: 'Dinner' }).waitFor()
  await page.getByRole('button', { name: 'Point at something in the app' }).click()
  await inside.locator('html[style*=crosshair]').waitFor()
  await inside.getByText('Add me').click()
  await page.getByText('button “Add me”').first().waitFor()
  await page.getByLabel('What should be different?').fill('It should say “Count me in”')
  if (process.env.PICTURES) await page.screenshot({ path: `${process.env.PICTURES}/16-desktop.png` })
  await page.getByRole('button', { name: 'See how that would change' }).click()
  await page.getByRole('button', { name: 'Yes, build it' }).click()
  await inside.getByRole('button', { name: 'Count me in' }).waitFor()
  assert.equal(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage })), '{}', 'the secret is kept nowhere')

  // The app sees none of the desktop's cookies, and its own page can't ask the studio, also when it knows that others can.
  assert.ok((await context.cookies()).some((k) => k.name === 'vessel_launch_refresh'))
  const seen = await page.frames()[1].evaluate(async () => { document.cookie = 'mine=1; path=/'; return (await fetch('/me')).text() })
  assert.match(seen, /mine=1/)
  assert.doesNotMatch(seen, /vessel_/)
  assert.equal(await page.frames()[1].evaluate((to) => fetch(`${to}/api/events`, { headers: { authorization: 'Bearer x' } }).then((r) => r.status, () => 'refused'), s.origin), 'refused')

  await page.evaluate(() => window.shown.unmount())
  assert.equal(await page.locator('#window > *').count(), 0)
})

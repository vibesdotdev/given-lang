// The same panel as a window in Vessel. The packages of the desktop are big (600 MB), so they aren't installed with the studio:
//   npm i --prefix /tmp/vessel @vibesdotdev/vessel @vibesdotdev/kernel && VESSEL_PACKAGES=/tmp/vessel/node_modules npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { folder, freePort, here, playwright, studio } from './help.mjs'

const from = process.env.VESSEL_PACKAGES
test('the studio in a window of Vessel', { skip: from ? false : 'VESSEL_PACKAGES doesn’t say where the packages are' }, async (t) => {
  const { build } = await import('esbuild')
  const { svelte } = await import('../build.mjs')
  const out = mkdtempSync(join(tmpdir(), 'given-vessel-'))
  await build({ entryPoints: [here('desktop.ts')], outdir: out, bundle: true, splitting: true, format: 'esm', target: 'es2022', plugins: [svelte], nodePaths: [from], conditions: ['svelte', 'browser'], external: ['node:*'], define: { 'import.meta.env.SSR': 'false' }, logLevel: 'error' })

  let port = await freePort()
  const shown = `http://127.0.0.1:${port + 1}`
  let frames = ''
  const desktop = http.createServer((q, a) => {
    if (q.url !== '/') return a.writeHead(200, { 'content-type': q.url.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(readFileSync(join(out, q.url.slice(1))))
    a.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': `default-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self' http://127.0.0.1:*; frame-src ${frames || "'none'"}` })
      .end('<!doctype html><link rel="stylesheet" href="/desktop.css"><style></style><body><div id="window"></div><script type="module" src="/desktop.js"></script>')
  }).listen(0, 'localhost')
  await new Promise((r) => desktop.on('listening', r))
  const origin = `http://localhost:${desktop.address().port}`

  const f = await folder()
  const s = await studio(f.at, ['--port', String(port), '--also-from', origin])
  const browser = await playwright().chromium.launch()
  t.after(async () => { await browser.close(); await s.stop(); f.gone(); desktop.close(); desktop.closeAllConnections(); rmSync(out, { recursive: true }) })
  const page = await browser.newPage({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 2 })
  page.setDefaultTimeout(10000)

  const open = async () => {
    await page.goto(origin)
    await page.waitForFunction(() => window.found || window.failed)
    assert.equal(await page.evaluate(() => window.failed), undefined)
    await page.evaluate(() => { document.getElementById('window').style.height = '100vh'; document.body.style.margin = '0' })
    await page.getByLabel('The address').fill('http://evil.example/#aaaaaaaaaaaaaaaaaaaaaaaaaaa')
    await page.getByRole('button', { name: 'Open the studio' }).click()
    await page.getByText('That isn’t the whole address.').waitFor()
    await page.getByLabel('The address').fill(s.address)
    await page.getByRole('button', { name: 'Open the studio' }).click()
    await page.getByLabel('What should be different?').waitFor()
  }
  // As the desktop is now: everything is there, but not the app.
  const refused = page.waitForEvent('console', (m) => /frame-src|Framing/.test(m.text()))
  await open()
  await refused
  const { app, surface, surfaces } = await page.evaluate(() => window.found)
  assert.equal(app.launch.surfaceId, surface.surfaceId)
  assert.ok(surfaces.includes('given.studio.surface'))

  // And with the one address of VESSEL.md: the whole round.
  frames = shown
  await open()
  const inside = page.frameLocator('iframe')
  await page.getByRole('button', { name: 'Point at something in the app' }).click()
  await inside.locator('html[style*=crosshair]').waitFor()
  await inside.getByText('Add me').click()
  await page.getByText('button “Add me”').first().waitFor()
  await page.getByLabel('What should be different?').fill('It should say “Count me in”')
  if (process.env.PICTURES) await page.screenshot({ path: `${process.env.PICTURES}/16-vessel.png` })
  await page.getByRole('button', { name: 'See how that would change' }).click()
  await page.getByRole('button', { name: 'Yes, build it' }).click()
  await inside.getByRole('button', { name: 'Count me in' }).waitFor()
  assert.equal(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage })), '{}', 'the secret is kept nowhere')
})

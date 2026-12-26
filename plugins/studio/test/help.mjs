// A folder with an app, a studio for it, and a browser.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const here = (p) => new URL(p, import.meta.url).pathname
const require = createRequire(import.meta.url)
/** Playwright isn't one of our packages: it is big, and whoever tests pages has it already. */
function playwright() {
  try { return require('playwright') } catch { return createRequire(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/`)('playwright') }
}
/** BROWSER=http://127.0.0.1:9222 tries it in a browser that already runs there. */
export const openBrowser = () => { const { chromium } = playwright(); return process.env.BROWSER ? chromium.connectOverCDP(process.env.BROWSER) : chromium.launch() }
export const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })
const GIVEN = '# Dinner\n\nA page with the guest list for my dinner on Friday.\nFriends write their name in ./guests.given.\nThe button says "Add me".\n'

export async function folder(noPage = false) {
  const at = mkdtempSync(join(tmpdir(), 'given-studio-'))
  writeFileSync(join(at, 'main.given'), GIVEN)
  writeFileSync(join(at, 'port'), String(await freePort()))
  mkdirSync(join(at, '.given'))
  copyFileSync(here('../../../site/pictures/' + (existsSync(here('../../../site/pictures/full.png')) ? 'full.png' : '../share.png')), join(at, '.given/shot.png'))
  if (noPage) writeFileSync(join(at, 'no-page'), '')
  return {
    at, read: (f) => readFileSync(join(at, f), 'utf8'), write: (f, s) => writeFileSync(join(at, f), s),
    asked: () => readFileSync(join(at, 'asked.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)),
    own: `http://127.0.0.1:${readFileSync(join(at, 'port'), 'utf8')}`,
    gone() { if (existsSync(join(at, 'pid'))) try { process.kill(Number(readFileSync(join(at, 'pid'), 'utf8'))) } catch { /* gone */ } rmSync(at, { recursive: true, force: true }) },
  }
}
/** Starts given-studio, with whatever runs these tests. */
export async function studio(at, words = [], env = {}) {
  const child = spawn(process.env.STUDIO_ON || process.execPath, [here('../dist/given-studio.js'), at, ...words], { env: { ...process.env, GIVEN_PROGRAM: here('given.mjs'), XDG_STATE_HOME: join(at, 'state'), ...env } })
  let said = ''
  child.stderr.on('data', (d) => (said += d))
  const address = await new Promise((ok, no) => {
    child.stdout.on('data', (d) => { said += d; const m = /http:\S+/.exec(said); if (m) ok(m[0]) })
    child.on('close', () => no(new Error(said)))
  })
  const [origin, secret] = address.split('/#')
  return { address, origin, secret, stop: () => new Promise((r) => { if (child.exitCode !== null) return r(); child.on('close', r); child.kill('SIGINT') }), said: () => said }
}

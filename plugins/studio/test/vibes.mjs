#!/usr/bin/env node
// Stands in for vibes, and for the desktop that it installs. It answers as those do, and keeps what it was asked in VIBES_HOME.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const home = process.env.VIBES_HOME
const at = (f) => join(home, f)
const words = process.argv.slice(2)
mkdirSync(home, { recursive: true })
const launch = words.find((w) => w.startsWith('--vessel-launch='))?.split('=')[1]
if (launch) {
  if (process.env.OLD_DESKTOP) { console.log('An older one, which knows nothing of launches.'); process.exit(1) }
  const folder = at(`profile/${process.env.VIBES_PROFILE}/vessel`)
  copyFileSync(join(folder, 'product.json'), at('product.json'))
  renameSync(join(folder, 'launches', `${launch}.json`), at('launch.json'))
  process.exit(0)
}
appendFileSync(at('asked.log'), `${words.join(' ')}\n`)
const say = (o) => console.log(JSON.stringify(o))
const [what, how, name] = words
if (what === 'plugins' && how === 'list') say({ scopes: [{ kind: 'global', root: home }], plugins: existsSync(at('added')) ? [{ specifier: 'given-studio/vessel.plugin' }] : [] })
else if (what === 'plugins' && how === 'add') {
  // As npm does: what is in the file becomes the package.
  const { execFileSync } = await import('node:child_process')
  mkdirSync(at('node_modules/given-studio'), { recursive: true })
  execFileSync('tar', ['xzf', at(name.split('@file:')[1]), '-C', at('node_modules/given-studio'), '--strip-components=1'])
  writeFileSync(at('added'), '')
} else if (what === 'desktop' && how === 'status') say({ install: { installed: existsSync(at('desktop')), binaryPath: existsSync(at('desktop')) ? process.argv[1] : null } })
else if (what === 'desktop' && how === 'install') { writeFileSync(at('desktop'), ''); say({ installed: true, action: '' }) }
else { console.error(`vibes knows no ${words.join(' ')}`); process.exit(1) }

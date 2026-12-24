// The first things a person types, from the website and the README, run as they stand there: installing it, getting Svelte, and an app that answers.
import { expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RUN, STEPS } from '../site/steps'
import { dir } from './helpers'
import { network } from './network'

/** Somebody with nothing but a shell and Node. Runs these lines, the last of which stays running, until the app has an address, and gives what the page says. */
async function typed(lines: string): Promise<{ said: string; page: string; at: string }> {
  const at = dir()
  mkdirSync(join(at, 'home'), { recursive: true })
  const { path } = network(at, { programs: true })
  const { GIVEN_TARGETS: _, GIVEN_HOME: _h, ...env } = process.env
  const all = lines.trim().replace(/\ngiven run (?=[^\n]*$)/, '\nexec given run ')
  const p = Bun.spawn(['bash', '-ec', all], { cwd: at, env: { ...env, HOME: join(at, 'home'), PATH: `${join(at, 'home/.local/bin')}:${path}`, npm_config_cache: join(at, 'npm') }, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  const err = new Response(p.stderr).text()
  let said = ''
  try {
    for await (const x of p.stdout) {
      said += new TextDecoder().decode(x)
      const address = / is at (http:\S+)/.exec(said)?.[1]
      if (address) return { said, page: await (await fetch(address)).text(), at }
    }
    throw new Error(`it ended with ${await p.exited}:\n${said}${await err}`)
  } finally { p.kill(); await p.exited }
}
const INSTALLED = /^given \d+\.\d+\.\d+ is in \S+\/\.local\/bin\/given\n/

test.skipIf(process.platform === 'win32')('on the website', async () => {
  const { said, page, at } = await typed(STEPS)
  expect(said).toMatch(INSTALLED)
  expect(said).toMatch(/svelte \d+\.\d+\.\d+ can apply rules[^]*Nothing of it was run\. What will be/)
  expect(said).toContain('workshops is at http')
  expect(page).toContain('/main.ts')
  expect(existsSync(join(at, 'out/workshops/svelte/App.svelte'))).toBe(true)
}, 300_000)
test.skipIf(process.platform === 'win32')('on the page about the screen, once it is installed', async () => {
  expect((await typed(`curl -fsSL https://given.vibes.dev/install.sh | sh\n${RUN}`)).said).toContain('repairs is at http')
}, 300_000)
test('at the top of the website, which has the last two of them', () => {
  expect(/<pre class="first"[^>]*><code>([^<]*)<\/code>/.exec(readFileSync('site/pages/index.html', 'utf8'))![1]!.split('\n')).toEqual(STEPS.split('\n').slice(-2))
})
test.skipIf(process.platform === 'win32')('in the README', async () => {
  const part = /\n## Your first program\n([^]*?)\n### /.exec(readFileSync('README.md', 'utf8'))![1]!
  const blocks = [...part.matchAll(/```sh\n([^]*?)```/g)].map((x) => x[1]!)
  expect(blocks.length).toBe(3)
  const [first, then, code] = blocks as [string, string, string]
  // Its two promises break, as it says, and that ends with 1. What runs until it is stopped comes last here.
  const run = /\ngiven run team\.given[^\n]*\n$/.exec(then)![0]
  const { said, at } = await typed(`${first.replace(/given check team\.given.*/, 'given check team.given || [ $? = 1 ]')}${then.replace(run, '\n')}given check team.given\n${code.trimEnd()}${run.split('#')[0]!.trimEnd()}`)
  const added = said.indexOf('Nothing of it was run'), before = said.slice(0, added), after = said.slice(added)
  expect(before.match(/^BREAKS/gm)!.length).toBe(2)
  expect(after).not.toContain('BREAKS')
  expect(after).toMatch(/typescript: \d+ written[^]*behaves as the sentences say in all \d+ changes tried[^]*team is at http/)
  expect(existsSync(join(at, 'team.build.lock'))).toBe(true)
}, 300_000)

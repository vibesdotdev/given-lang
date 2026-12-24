// What CI leaves out for a change, which must never be something the change could break.
import { expect, test } from 'bun:test'
import { spawnSync } from 'bun'

const what = (...files: string[]) => spawnSync(['bash', '.github/changed.sh'], { stdin: Buffer.from(files.map((x) => `${x}\n`).join('')) }).stdout.toString().trim()
test('the website needs no Mac, and nothing that is about Given', () => {
  expect(what('site/site.css', 'README.md', 'design/targets/README.md', '_layouts/default.html', 'tests/site.test.ts')).toBe('site')
  expect(what('.gitignore', 'site/apps.ts')).toBe('site')
})
test('neither do tests, which are all run', () => {
  expect(what('site/site.css', 'tests/together.test.ts')).toBe('tests')
  expect(what('.github/workflows/ci.yml', 'site/site.css')).toBe('tests')
  expect(what('bunfig.toml', 'tests/limit.ts')).toBe('tests')
})
test('everything is tried for whatever is in the programs, or not known, or can not be told', () => {
  for (const x of ['blood/cli.blood', 'package.json', 'install.sh', 'tests/install.sh', '.github/workflows/binaries.yml', 'samples/bank.given', 'new.txt']) for (const files of [[x], ['site/site.css', x], [x, 'tests/site.test.ts']]) expect(what(...files)).toBe('programs')
  expect(what()).toBe('programs')
})

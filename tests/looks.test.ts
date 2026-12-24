// What somebody makes of a page with patterns of their own: design/targets/looks has a list as cards, and the same page in React.
import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { compile } from 'svelte/compiler'
import { ask, type Code } from './given'
import { KINDS } from './texts'

const folder = (at: string): Code[] => (readdirSync(at, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => { const path = `${f.parentPath}/${f.name}`.replaceAll('\\', '/'); return { path: path.slice(at.length + 1), text: readFileSync(path, 'utf8') } })
const REPAIRS = readFileSync('samples/repairs.given', 'utf8')
const write = (text: string, more: object): Record<string, string> => Object.fromEntries(ask<{ files: Code[] }>({ files: [{ path: '/x/app.given', text }], path: '/x/app.given', ask: 'write', to: 'svelte', ...more }).files.map((f) => [f.path, f.text]))
const cards = folder('design/targets/looks/cards')

test('a pattern of the project itself writes the lists that are to be shown that way, and nothing else changes', () => {
  const plain = write(REPAIRS, {}), mine = write(REPAIRS, { own: cards, ways: { 'waiting repairs': 'cards' } })
  expect(Object.keys(mine).filter((f) => mine[f] !== plain[f])).toEqual(['WaitingRepairs.svelte'])
  expect(Object.keys(mine)).toEqual(Object.keys(plain))
  for (const [filename, text] of Object.entries(mine)) if (filename.endsWith('.svelte')) expect(compile(text, { filename }).warnings).toEqual([])
  // What the page looks at for a way to press or read something is as it was.
  for (const line of plain['WaitingRepairs.svelte']!.split('\n').filter((l) => /<button|<div><dt>/.test(l))) expect(mine['WaitingRepairs.svelte']).toContain(line.trim())
})
test('a pattern of the project goes before the one of the target, and what it needs may come from there', () => {
  const mine = write(REPAIRS, { own: [{ path: 'small.txt', text: 'part.words = <p class="lead">«html text»</p>\npressed.link = <a class="button" href="«attr to»">«html label»</a>' }] })
  expect(mine['App.svelte']).toContain('<a class="button" href="https://example.com/hours">Opening hours</a>')
})
test('a way that nobody has a pattern for is said', () => {
  expect(() => write(REPAIRS, { ways: { customers: 'tiles' } })).toThrow('shows customers as tiles, and nothing here can')
})
test('the same facts are enough for React', () => {
  const made = (text: string) => write(text, { ask: 'made', name: 'react', folder: folder('design/targets/looks/react'), on: ['typescript'] })
  const js = new Bun.Transpiler({ loader: 'tsx' })
  for (const text of [REPAIRS, KINDS]) for (const [path, x] of Object.entries(made(text))) if (path.endsWith('.tsx')) { js.transformSync(x); expect(x).not.toMatch(/svelte|\$state|class="/) }
  const list = made(REPAIRS)['WaitingRepairs.tsx']!
  expect(list).toContain('const customersNow = follow(customers)') // read in the middle of a line, and followed at the top
  expect(list).toContain('onClick={() => startRepair(repair.id)}>Start</button>')
})
test('a thing may be called what a language keeps for itself', () => {
  const page = write('A class has a name.\nShow classes as a list with name.\nEach class has a "Close" button to remove that class.\nShow a form to add a class with name.', {})
  for (const [filename, text] of Object.entries(page)) if (filename.endsWith('.svelte')) for (const generate of ['client', 'server'] as const) expect(compile(text, { filename, generate }).warnings).toEqual([])
  expect(page['Classes.svelte']).toContain('{#each $classes as class_ (class_.id)}')
})

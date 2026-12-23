// The front page shows what `given` answers. If it answers something else now, the page is made again: bun site/make.ts
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { make } from '../site/make'

const file = (name: string) => readFileSync(join(import.meta.dir, '..', name), 'utf8')

test('the front page and its app are what given makes of site/library.given', async () => {
  const { page, app } = await make()
  // Not toBe: a page is long, and where it differs is what matters.
  const differs = (was: string, is: string) => is.split('\n').filter((x, i) => x !== was.split('\n')[i]).slice(0, 3).map((x) => x.slice(0, 300))
  expect(differs(file('index.html'), page)).toEqual([])
  expect(file('index.html').length).toBe(page.length)
  expect(file('site/app.html') === app).toBe(true)
}, 120_000)

test('each promise on the page breaks when the rule it rests on is taken out, and only then', () => {
  const verdicts = JSON.parse(/const verdicts = (.*)/.exec(file('index.html'))![1]!) as Record<string, string>
  const broken = (rules: string) => [...verdicts[rules]!.matchAll(/no-line">([^<]*)/g)].map((x) => x[1])
  const [loans, books, readers] = ['There is never more than 1 loan per book.', 'Every loan belongs to a book that still exists.', 'Every loan belongs to a reader that still exists.']
  expect(Object.keys(verdicts).length).toBe(16)
  for (const rules of Object.keys(verdicts)) expect(broken(rules)).toEqual([rules[0] === '0' ? loans : '', rules[2] === '0' ? books : '', rules[3] === '0' ? readers : ''].filter((x) => x))
})

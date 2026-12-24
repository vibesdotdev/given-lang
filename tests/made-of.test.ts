// app.build.given: what an app is made of, in sentences, held to the app and to what each target can do.
import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { given } from './given'
import { dir } from './helpers'

const APP = `A price has a name and an amount.
Show prices as a list with name and amount.
Show a "Clear" button to remove prices.
Put prices in a section called "Prices".
`
const target = (name: string, can: string[], more: object = {}) => ({ [`${name}/target.json`]: JSON.stringify({ name, version: '1.0.0', form: 3, can, program: ['node', './it.mjs'], ...more }), [`${name}/it.mjs`]: "import { writeFileSync } from 'node:fs'\nwriteFileSync('../ran', '')\n" })
function place(sentences?: string) {
  const at = dir()
  const files: Record<string, string> = { 'app.given': APP, ...target('front', ['rules', 'pages', 'sections']), ...target('plain', ['rules', 'pages']), ...target('back', ['rules', 'serving'], { keeps: ['store'], serve: { tries: ['node', './it.mjs'], run: { start: ['node', './it.mjs', '«port»'] } } }), ...target('side', ['rules', 'asking']), ...target('store', ['keeping']), ...target('other', ['keeping']) }
  if (sentences !== undefined) files['app.build.given'] = sentences
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) }
  const env = { GIVEN_HOME: join(at, 'home') }
  const says = (...words: string[]) => given(words, at, env)
  for (const t of ['front', 'plain', 'back', 'side', 'store', 'other']) expect(says('add', `./${t}`).err).toBe('')
  return { at, says }
}

test('all five kinds of sentence are read, whatever their case, and said back', () => {
  const x = place('build the page with front.\nBuild the server with back. Build section "Prices" with front.\nBUILD the "Clear" button on the server with Side.\nKeep everything in store.\n')
  const r = x.says('read', 'app.build.given')
  expect(r.err).toBe('')
  expect(r.out).toBe('1  Build the page with Front.\n2  Build the server with Back.\n3  Build the section "Prices" with Front.\n4  Build the "Clear" button on the server with Side.\n5  Keep everything in Store.\n')
})

test('it is formatted, and what somebody noted stays', () => {
  const x = place('# Made of\n\nbuild the page with front.   # looks best\nkeep everything\n  in store. build the server with back.\n')
  const good = '# Made of\n\nBuild the page with Front. # looks best\nKeep everything in Store.\nBuild the server with Back.\n'
  expect(x.says('fmt', 'app.build.given', '--check')).toMatchObject({ code: 1, out: 'app.build.given would change.\n' })
  expect(x.says('fmt', 'app.build.given', '--show').out).toBe(good)
  expect(x.says('fmt', 'app.build.given').code).toBe(0)
  expect(readFileSync(join(x.at, 'app.build.given'), 'utf8')).toBe(good)
  expect(x.says('fmt', 'app.build.given', '--check').out).toContain('clear already')
})

describe('it is refused before anything is written or run', () => {
  const cases: [string, string, RegExp][] = [
    ['a kind of sentence it doesn\'t have', 'Build the moon with front.', /app\.build\.given:1 I don't know this kind of sentence here: "Build the moon with front"[^]*Build the page with Svelte/],
    ['a target that was not added', 'Build the page with Magic.', /:1 Magic was not added to this app\. If there is such a target: given add magic/],
    ['the same part twice', 'Build the page with front.\nBuild the page with plain.', /:2 Line 1 already says what the page is built with/],
    ['a section that isn\'t there', 'Build the page with front.\nBuild the section "Costs" with front.', /:2 The page has no section "Costs"\. It has "Prices"/],
    ['a button that isn\'t there', 'Build the server with back.\nBuild the "Send" button on the server with side.', /:2 There is no "Send" button\. There is "Clear"/],
    ['a page in what makes none', 'Build the page with back.', /:1 Back can't show pages\. It can apply rules and be a server/],
    ['a server in what is none', 'Build the server with front.', /:1 Front can't be a server/],
    ['a part of somebody else\'s page', 'Build the page with front.\nBuild the section "Prices" with plain.', /:2 Plain can't share a page/],
    ['a page that has no room for others', 'Build the page with plain.\nBuild the section "Prices" with front.', /:2 Plain can't share a page/],
    ['a button in what can\'t ask', 'Build the server with back.\nBuild the "Clear" button on the server with front.', /:2 Front can't ask a server for changes/],
    ['a section of a page nobody makes', 'Build the section "Prices" with front.', /nothing says what that is built with/],
    ['keeping where nothing is kept', 'Keep everything in front.', /:1 Front can't keep things/],
    ['a database the server doesn\'t know', 'Build the server with back.\nKeep everything in other.', /:2 A server in Back can't keep things in Other\. It can keep them in Store/],
    ['nothing in it', '# later\n', /doesn't say yet what the app is made of/],
    ['a page that can\'t ask a server', 'Build the page with front.\nBuild the server with back.', /:1 Front can't ask a server for changes, so its page can't have one/],
  ]
  for (const [what, sentences, why] of cases) test(what, () => {
    const x = place(sentences)
    const r = x.says('build', 'app.given')
    expect(r.err).toMatch(why)
    expect([r.code, existsSync(join(x.at, 'out')), existsSync(join(x.at, 'home/ran')), existsSync(join(x.at, 'app.lock'))]).toEqual([1, false, false, false])
  })
})

test('with one target nothing has to be said, and with several it is asked', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), APP)
  const says = (...words: string[]) => given(words, at, { GIVEN_HOME: join(at, 'home') })
  expect(says('add', 'svelte').err).toBe('')
  const r = says('build', 'app.given')
  expect(r.err).toBe('')
  expect(r.out).toMatch(/svelte: \d+ written/) // and not TypeScript, which only came along
  writeFileSync(join(at, 'app.build.given'), 'Build the page with Svelte.\n')
  expect(says('build', 'app.given').out).toMatch(/svelte: 0 written/)
  const x = place()
  expect(x.says('build', 'app.given').err).toMatch(/were added\. Say which one to build with, such as --to/)
})

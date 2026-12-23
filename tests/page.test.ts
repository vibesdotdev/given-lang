// What a page says about itself: in search results, and wherever a link to it is pasted.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compile } from 'svelte/compiler'
import { liftAll } from '../src/lift'
import { read, ReadError } from '../src/read'
import { svelte } from '../src/targets/svelte'
import { dir } from './helpers'

const HEAD = `The page is called "Tom & Jerry's {list}".
The page is about "Who is here <today>".
The page is at "https://example.com/members?a=1&b=2".
The page has the picture "https://example.com/members.png" of "a list of names".`
const app = (text: string) => svelte.units(read(text)).find((u) => u.path === 'App.svelte')!.text()
const back = (text: string) => liftAll([{ path: 'App.svelte', text }])

describe('what a page says about itself', () => {
  test('is said once in each tag, and what was not said is left out', () => {
    expect(app(HEAD)).toContain(`<svelte:head>
  <title>Tom &#38; Jerry's &#123;list&#125;</title>
  <meta name="description" content="Who is here &#60;today&#62;" />
  <link rel="canonical" href="https://example.com/members?a=1&#38;b=2" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Tom &#38; Jerry's &#123;list&#125;" />
  <meta property="og:description" content="Who is here &#60;today&#62;" />
  <meta property="og:url" content="https://example.com/members?a=1&#38;b=2" />
  <meta property="og:image" content="https://example.com/members.png" />
  <meta property="og:image:alt" content="a list of names" />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>
`)
    const little = app('The page is called "Members".')
    expect(little.match(/<(title|meta|link)/g)!.length).toBe(4)
    expect(little).toContain('content="summary"')
    expect(app('Show "Hello".')).not.toContain('svelte:head')
    for (const generate of ['client', 'server'] as const) expect(compile(app(HEAD), { filename: 'App.svelte', generate }).warnings).toEqual([])
  })
  test('comes back as the same sentences, and from the tags other people write', () => {
    expect(back(app(HEAD)).sentences.join('\n')).toBe(HEAD)
    const other = back(`<svelte:head>
  <title>Members</title>
  <meta property="og:title" content="Members" />
  <meta name="twitter:image" content="https://example.com/a.png" />
  <meta property="og:url" content="/members" />
  <meta name="description" content={words} />
  <meta name="robots" content="noindex" />
</svelte:head>`)
    expect(other.sentences).toEqual(['The page is called "Members".', 'The page has the picture "https://example.com/a.png".'])
    expect(other.unknown.length).toBe(3)
  })
  test('is said once, and with whole addresses', () => {
    const no = (text: string, why: RegExp) => { try { read(text) } catch (e) { return expect((e as ReadError).message).toMatch(why) } throw new Error(`${text} was read`) }
    no('The page is called "A".\nThe page is called "B".', /statement 1 already says that/)
    no('The page is at "/members".', /not a whole address/)
    no('The page has the picture "members.png".', /not a whole address/)
    no('The page is called "".', /nothing between/)
    expect(read('The page is called "A".\nInstead of statement 1, the page is called "B".').page).toMatchObject([{ text: 'B' }])
    expect(read('A page has a title.\nA page has a picture.').things.get('page')!.fields.length).toBe(2) // a thing can be a page too
  })
  test('is in the file itself, for those who read it without running it', () => {
    const d = dir()
    for (const u of svelte.units(read(`${HEAD}\nShow "Hello".`))) { mkdirSync(dirname(join(d, u.path)), { recursive: true }); writeFileSync(join(d, u.path), u.text()) }
    const p = Bun.spawnSync([process.execPath, 'tests/page.ts', d, `${d}.html`])
    expect(p.stderr.toString()).toBe('')
    const html = Bun.file(`${d}.html`).text()
    return html.then((h) => {
      expect(h.slice(0, h.indexOf('<style>'))).toContain('<meta property="og:title"')
      expect(h.match(/og:title/g)!.length).toBe(1) // and running it does not add a second
    })
  }, 30_000)
})

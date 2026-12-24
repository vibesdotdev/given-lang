// What a page looks like, said in app.build.given: the sentences, what is refused, and that everything on the page can be read whatever was said.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { about_, ask, given, read, type Code } from './given'
import { dir } from './helpers'

const APP = 'A repair has a bike and a price number.\nShow repairs as a list with bike and price.\n'
const SPEC = read(APP)
function place(look: string) {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), APP)
  writeFileSync(join(at, 'app.build.given'), look)
  return { at, says: (...words: string[]) => given(words, at) }
}
const said = (look: string) => { const r = place(look).says('fmt', 'app.build.given', '--show'); expect(r.err).toBe(''); return r.out.endsWith(' is clear already.\n') ? look : r.out.trimEnd() }
const refused = (look: string) => { const r = place(look).says('build', 'app.given', '--to', 'svelte', '--upto', '1'); expect([r.code, r.out]).toEqual([1, '']); return r.err }
/** Every colour of the page, by day and by night. */
function colours(look: string) {
  const css = ask<{ files: Code[] }>({ ask: 'write', ...about_(SPEC), to: 'svelte', look }).files.find((f) => f.path === 'look.css')!.text
  const all = [...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)]
  return { css, day: Object.fromEntries(all.map((m) => [m[1]!, m[2]!])), night: Object.fromEntries(all.map((m) => [m[1]!, m[3]!])) }
}

describe('a sentence about looks is read, and said back clearly', () => {
  const same = ['The page is dark green on cream, with round corners, serif headings and a lot of space.', 'The page is always dark.', 'The page has large type and shadows.', 'At night, the page is cream on very dark green.',
    'Buttons are orange.', 'Buttons are white on dark blue.', 'The header is black on yellow.', 'Headings are rust.', 'Links are teal.', 'The background is pale blue.', 'The text is navy.', 'Show repairs as a table.']
  for (const s of same) test(s, () => expect(said(s)).toBe(s))
  const loose: [string, string][] = [
    ['make the page dark green on cream', 'The page is dark green on cream.'], ['Use dark green on cream, serif type and rounded corners.', 'The page is dark green on cream, with serif type and round corners.'],
    ['Dark green on cream, with square corners.', 'The page is dark green on cream, with square corners.'], ['Everything should be navy on white, with lots of space.', 'The page is navy on white, with a lot of space.'],
    ['The corners are slightly rounded.', 'The page has slightly round corners.'], ['The text is large.', 'The page has large type.'], ['The headings are in serif.', 'The page has serif headings.'],
    ['The page has a cream background and dark green text.', 'The background is cream.\nThe text is dark green.'], ['The page is cream on very dark green at night.', 'At night, the page is cream on very dark green.'],
    ['The website is grey on black, with orange buttons and no lines.', 'The page is grey on black, with no lines.\nButtons are orange.'], ['The page is #1F3A2D on #fff.', 'The page is #1f3a2d on #ffffff.'],
    ['The page is dark.', 'The page is always dark.'], ['Show the repairs in a table.', 'Show repairs as a table.'],
  ]
  for (const [a, b] of loose) test(a, () => expect(said(`${a.replace(/\.$/, '')}.`)).toBe(b))
  test('notes stay, and so does what the app is made of', () => expect(said('# Ours\nBuild the page with svelte.\n\nbuttons are orange. # as the van')).toBe('# Ours\nBuild the page with Svelte.\n\nButtons are orange. # as the van'))
})

describe('it is refused, with what would do', () => {
  const cases: [string, string, RegExp][] = [
    ['words that can\'t be read', 'The page is yellow on white.', /:1 Yellow can't be read on white: the contrast is 1\.6 to 1, and words need 4\.5\.\nVery dark yellow on white can: \d+\.\d to 1\./],
    ['and what is behind them, when nobody said', 'The text is cream.', /:1 Cream can't be read on white, which is what is behind it:/],
    ['on a button', 'Buttons are white on yellow.', /:1 White can't be read on yellow:[^]*Black on yellow can/],
    ['in the header', 'The page is navy on white.\nThe header is grey on navy.', /:2 Grey can't be read on navy/],
    ['headings', 'The page is black on white.\nHeadings are pink.\nButtons are red.', /:2 Pink can't be read on white/],
    ['at night', 'At night, the page is navy on black.', /:1 Navy can't be read on black/],
    ['a colour with no name', 'The page is glaucous on white.', /:1 I don't know the look "glaucous on white"[^]*#1f3a2d/],
    ['for buttons', 'Buttons are glaucous.', /:1 I don't know the colour "glaucous"\.\nThere are white, black, grey/],
    ['half a colour', 'Buttons are #12.', /"#12" is not a colour/],
    ['a look that says nothing', 'The page is modern.', /I don't know the look "modern"[^]*with round corners/],
    ['the same thing twice', 'Buttons are orange.\nButtons are blue.', /:2 The colour of buttons was said before: orange/],
    ['corners twice', 'The page has round corners.\nThe page has square corners.', /:2 What corners are like was said before/],
    ['a night that never comes', 'The page is always light.\nAt night, the page is white on black.', /:2 The page is always light, so it has no other colours at night/],
    ['a list that isn\'t there', 'Show customers as cards.', /:1 The page doesn't show customers\. It shows repairs/],
    ['a header that isn\'t there', 'The header is white on dark green.', /:1 The page has no header to give a colour\. In app\.given, say "Show a header at the top\."/],
    ['a way that nobody has', 'Show repairs as tickets.', /The look of the app shows repairs as tickets, and nothing here can/],
  ]
  for (const [what, look, why] of cases) test(what, () => expect(refused(look)).toMatch(why))
})

describe('whatever was said, everything can be read', () => {
  const need: [string, string[], number][] = [
    ['ink', ['paper', 'card', 'button'], 450], ['quiet', ['paper', 'card', 'button'], 450], ['edge', ['paper', 'card', 'button'], 300], ['heading', ['paper', 'card'], 450], ['link', ['paper', 'card'], 450],
    ['on-strong', ['strong'], 450], ['strong-edge', ['paper', 'card'], 300], ['on-header', ['header'], 450], ['header-link', ['header'], 450], ['wrong', ['on-wrong'], 450], ['wrong', ['paper'], 300], ['danger', ['paper', 'card'], 450], ['on-danger', ['danger'], 450],
  ]
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05 }
  const contrast = (a: string, b: string) => Math.floor((Math.max(light(a), light(b)) / Math.min(light(a), light(b))) * 100 + 1e-6)
  const names = /There are (.*)\. Each can be/.exec(refused('Buttons are glaucous.'))![1]!.split(/, | and /)
  function held(look: string) {
    const c = colours(look), wrong: string[] = []
    for (const [when, of] of [['day', c.day], ['night', c.night]] as const) for (const [a, on, least] of need) for (const b of on) { const n = contrast(of[a]!, of[b]!); if (n < least) wrong.push(`${look} by ${when}: ${a} ${of[a]} on ${b} ${of[b]} is ${n / 100}`) }
    return wrong
  }
  test('there are more than 40 names', () => expect(names.length).toBeGreaterThan(40))
  test('every colour, light and dark, as the background', () => expect(names.flatMap((n) => ['', 'very dark ', 'dark ', 'light ', 'pale '].flatMap((s) => held(`The background is ${s}${n}.`)))).toEqual([]), 60_000)
  test('every colour as that of the buttons and of the header, on white and on something dark', () => expect(names.flatMap((n) => ['white', 'very dark blue', 'grey'].flatMap((on) => held(`The background is ${on}. Buttons are ${n}. The header is light ${n}.`)))).toEqual([]), 60_000)
  test('every colour of words that is let through, on some backgrounds', () => {
    let tried = 0
    for (const ink of names) for (const paper of ['cream', 'very dark green', 'yellow', 'pale blue']) {
      let wrong: string[]
      try { wrong = held(`The page is ${ink} on ${paper}.`) } catch (e) { expect(String(e)).toContain('can\'t be read'); continue }
      tried++
      expect(wrong).toEqual([])
    }
    expect(tried).toBeGreaterThan(60)
  }, 60_000)
  test('what it offers instead can be read, and is taken', () => {
    let offered = 0
    for (const ink of names) for (const paper of ['white', 'dark blue', 'orange']) {
      const r = place(`The page is ${ink} on ${paper}.`).says('read', 'app.build.given')
      if (!r.code) continue
      const instead = /\n(.*) can: \d/.exec(r.err)![1]!
      offered++
      expect([instead, place(`The page is ${instead}.`).says('read', 'app.build.given').err]).toEqual([instead, ''])
    }
    expect(offered).toBeGreaterThan(20)
  }, 60_000)
})

describe('what a target makes of it', () => {
  test('a page without a look has no file for one, and one with it says which sentences it is from', () => {
    expect(ask<{ files: Code[] }>({ ask: 'write', ...about_(SPEC), to: 'svelte' }).files.map((f) => f.path)).not.toContain('look.css')
    expect(colours('The page has round corners.').css).toMatch(/ \* The page has round corners\.[^]*--corner: \.75rem;/)
    expect(Object.keys(colours('The page has round corners.').day)).toEqual([]) // the colours are the ones of page.css
  })
  test('a look and a way are only written, and what the app does is the same', () => {
    const x = place('Show repairs as cards.\nThe page is always dark.')
    expect(x.says('build', 'app.given', '--to', 'svelte', '--out', 'out', '--upto', '1')).toMatchObject({ code: 0, err: '' })
    expect(readdirSync(join(x.at, 'out'))).toContain('look.css')
    expect(readFileSync(join(x.at, 'out/Repairs.svelte'), 'utf8')).toContain('class="cards"')
    expect(readFileSync(join(x.at, 'out/look.css'), 'utf8')).toContain('color-scheme: dark;')
  })
  for (const n of ['workshop', 'night', 'ledger']) test(`design/looks/${n} is clear, and builds`, () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, 'repairs.given'), readFileSync('samples/repairs.given', 'utf8'))
    writeFileSync(join(at, 'repairs.build.given'), readFileSync(`design/looks/${n}/repairs.build.given`, 'utf8'))
    expect(given(['fmt', 'repairs.build.given', '--check'], at).code).toBe(0)
    expect(given(['build', 'repairs.given', '--to', 'svelte', '--out', 'out', '--upto', '1'], at)).toMatchObject({ code: 0, err: '' })
  })
})

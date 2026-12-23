// Pages in a real browser: every sample shows and does what its sentences say, and a page that doesn't is caught.
// Where there is no Playwright these are skipped, and the test run says so.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { Glob } from 'bun'
import { compile } from 'svelte/compiler'
import { browser, look, NO_BROWSER } from '../src/look'
import { pageOf } from '../src/page'
import { read, readLoosely } from '../src/read'
import { svelte } from '../src/targets/svelte'
import { dir, KINDS } from './helpers'

const open = await browser().catch(() => undefined)
if (!open && process.env.CI) throw new Error(NO_BROWSER) // there it has to be, or nobody would notice
if (!open) console.warn(`Pages are not compared with their sentences. ${NO_BROWSER}`)
afterAll(async () => void (await open?.close()), 60_000)

const root = resolve(import.meta.dir, '../samples')
const samples = [...new Glob('**/*.given').scanSync(root)].map((f) => f.replace('.given', '')).sort()
const load = (name: string) => [readFileSync(`${root}/${name}.given`, 'utf8'), `${root}/${name}.given`] as const

/** Writes the page, with some of it changed by `edit`. */
function made(text: string, key = '', edit: (path: string, text: string) => string = (_, t) => t): string {
  const d = dir()
  for (const u of svelte.units(read(text, key))) { mkdirSync(dirname(join(d, u.path)), { recursive: true }); writeFileSync(join(d, u.path), edit(u.path, u.text())) }
  return d
}

type Tab = Awaited<ReturnType<Awaited<ReturnType<NonNullable<typeof open>['newContext']>>['newPage']>>
async function opened(text: string, viewport: { width: number; height: number }, use: (tab: Tab) => Promise<void>, colorScheme = 'light') {
  const context = await open!.newContext({ viewport, colorScheme, hasTouch: true })
  const tab = await context.newPage()
  const html = await pageOf(made(text))
  await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
  await tab.goto('http://page.test/')
  await use(tab)
  await context.close()
}

describe.skipIf(!open)('in a browser', () => {
  for (const name of samples.filter((n) => !readLoosely(...load(n)).errors.length))
    test(`${name} shows and does what it says`, async () => {
      const r = await look(read(...load(name)), made(...load(name)), 2, { open })
      expect(r.wrong).toBeUndefined()
      expect(r.situations).toBeGreaterThan(0)
    }, 60_000)

  test('so does a page with everything on it', async () => {
    const r = await look(read(KINDS), made(KINDS), 2, { open, most: 400 })
    expect(r.wrong).toBeUndefined()
    expect(r.byHand).toBeGreaterThan(200)
  }, 60_000)

  test('and one without its style, or with a style of someone\'s own', async () => {
    expect((await look(read(KINDS), made(KINDS, '', (p, t) => (p === 'page.css' ? '' : t)), 2, { open })).wrong).toBeUndefined()
    await opened(KINDS, { width: 800, height: 600 }, async (tab) => {
      const color = () => tab.evaluate(() => getComputedStyle(document.querySelector('form button')!).color)
      expect(await color()).not.toBe('rgb(1, 2, 3)')
      await tab.evaluate(() => void document.head.appendChild(Object.assign(document.createElement('style'), { textContent: 'button { color: rgb(1, 2, 3) }' })))
      expect(await color()).toBe('rgb(1, 2, 3)')
    })
  }, 60_000)

  for (const colorScheme of ['light', 'dark'])
    test(`can be read and used by anyone, on a small phone, in the ${colorScheme}`, () => opened(KINDS, { width: 320, height: 640 }, async (tab) => {
      await tab.evaluate(() => {
        const { teams, people, badges, settings } = (window as any).logic
        teams.add({ name: 'Averyveryverylongnamewithoutanyspacesinitatall' })
        people.add({ lastName: 'Lovelace', birthday: '1815-12-10', age: 36, role: 'owner', admin: true, team: 1 }, { lastName: 'Bo', team: 1 })
        badges.add({ person: 1 }), settings.set(() => true, { team: 1 })
        people.set(() => true, { admin: true }) // refused, so that there is something to say
      })
      const found = await tab.evaluate(() => {
        const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        const rgb = (c: string) => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); return [...paint.getImageData(0, 0, 1, 1).data] }
        const light = (c: string) => rgb(c).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0)
        const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
        const under = (e: Element | null): string => (!e ? 'white' : rgb(getComputedStyle(e).backgroundColor)[3] ? getComputedStyle(e).backgroundColor : under(e.parentElement))
        const name = (e: Element) => `${e.tagName} ${e.textContent!.trim().slice(0, 20)}`
        const all = [...document.querySelectorAll('main *')]
        const controls = [...document.querySelectorAll<HTMLElement>('button, input, select')]
        return {
          faint: all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && contrast(getComputedStyle(e).color, under(e)) < 4.5).map(name),
          faintEdges: controls.filter((e) => e.getAttribute('type') !== 'checkbox' && contrast(getComputedStyle(e).borderTopColor, under(e.parentElement)) < 3).map(name),
          small: controls.map((e) => (e.getAttribute('type') === 'checkbox' ? e.closest('label')! : e)).filter((e) => e.getBoundingClientRect().height < 40).map(name),
          unnamed: controls.filter((e) => !(e.textContent || (e as HTMLInputElement).labels?.[0]?.textContent?.trim())).map(name),
          aboutNothing: [...document.querySelectorAll('[aria-describedby], [aria-labelledby]')].filter((e) => !document.getElementById((e.getAttribute('aria-describedby') ?? e.getAttribute('aria-labelledby'))!)).map(name),
          sameId: [...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, i, ids) => ids.indexOf(id) !== i),
          sideways: document.documentElement.scrollWidth - innerWidth,
          texts: all.length,
          controls: controls.length,
          said: document.querySelector('[role=alert]')!.textContent,
        }
      })
      expect(found).toMatchObject({ faint: [], faintEdges: [], small: [], unnamed: [], aboutNothing: [], sameId: [], sideways: 0, said: 'Refuse anything that leaves more than 1 admins.' })
      expect(found.controls).toBeGreaterThan(20)
      // The Tab key goes to every one of them, in the order they are read, and shows where it is.
      const visited: number[] = []
      const date = 2 // the parts of a date are stops of their own
      for (let i = 0; i < found.controls * (1 + date) && !visited.includes(found.controls - 1); i++) {
        await tab.keyboard.press('Tab')
        const at = await tab.evaluate(() => { const e = document.activeElement!; return { what: e.outerHTML.slice(0, 150), at: [...document.querySelectorAll('button, input, select')].indexOf(e), ring: getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) >= 2 } })
        expect([at.what, at.ring]).toEqual([at.what, true])
        if (visited.at(-1) !== at.at) visited.push(at.at)
      }
      expect(visited).toEqual(Array.from({ length: found.controls }, (_, i) => i))
      // Being refused twice for the same reason is said twice.
      expect(await tab.evaluate(async () => {
        const place = document.querySelector('[role=alert]')!
        let times = 0
        new MutationObserver(() => times++).observe(place, { childList: true })
        for (let i = 0; i < 2; i++) { (window as any).logic.people.set(() => true, { admin: true }); await new Promise((r) => setTimeout(r)) }
        return times
      })).toBe(2)
    }, colorScheme), 60_000)

  // Each of these is a mistake that still compiles, and that comparing the logic underneath can't see.
  const mistakes: [string, string, string | RegExp, string][] = [
    ['shows another field', 'People.svelte', '{person.birthday}</dd>', '{person.role}</dd>'],
    ['calls a column something else', 'People.svelte', '<dt>Birthday</dt>', '<dt>Role</dt>'],
    ['leaves a column out', 'People.svelte', /<div><dt>Team.*\n/, ''],
    ['counts all of them', 'Teams.svelte', /\.filter\(\(x\) => x\.team === team\.id\)/, ''],
    ['sorts the other way', 'People.svelte', 'a.lastName.localeCompare(b.lastName)', 'b.lastName.localeCompare(a.lastName)'],
    ['forgets to sort', 'People2.svelte', '.toSorted((a, b) => b.age - a.age)', ''],
    ['lists all of them', 'Admins.svelte', '$admins as', '$people as'],
    ['shows a button to those it is not for', 'People.svelte', /\{#if \$owners[^}]*\}(<button.*)\{\/if\}/, '$1'],
    ['has a button for something else', 'People.svelte', /removePerson\(person\.id\)/, 'demotePerson(person.id)'],
    ['has a button that does nothing', 'App.svelte', '() => pressBigger()', '() => pressBigger'],
    ['is about another row', 'People.svelte', 'removePerson(person.id)', 'removePerson($people[0]!.id)'],
    ['shows yes for no', 'App.svelte', "? 'yes' : 'no'", "? 'no' : 'yes'"],
    ['keeps showing a tick that was refused', 'People.svelte', /box\.checked = people[^}]*/, ''],
    ['keeps showing a choice that was refused', 'People.svelte', /box\.value = String\(people\.get\(person\.id\)\?\.role \?\? ''\)/, ''],
    ['saves another field', 'People.svelte', '{ age: Number(box.value) }', '{ age: person.age }'],
    ['takes 1.5 for a number', 'AddPerson.svelte', 'type="number"', 'type="number" step="any"'],
    ['takes nothing for a number', 'AddPerson.svelte', 'type="number" required', 'type="number"'],
    ['takes 1.5 for a number in a list', 'People.svelte', 'if (box.reportValidity()) ', ''],
    ['lets nothing be chosen', 'AddBadge.svelte', ' required', ''],
    ['leaves a form filled in', 'AddTeam.svelte', ') values = blank()', ') {}'],
    ['empties a form that was refused', 'AddPerson.svelte', /if \((change.*)\) values = blank\(\)/, '$1; values = blank()'],
    ['leaves a choice out', 'AddPerson.svelte', '<option>member</option>', ''],
    ['forgets a field that was filled in', 'AddPerson.svelte', '{ ...values }', "{ ...values, birthday: '' }"],
    ['says nothing when it refuses', 'App.svelte', '<p role="alert" use:why></p>', ''],
    ['has a label for nothing', 'AddTeam.svelte', /<label>Name (<input.*?\/>)<\/label>/, '<label>Name</label> $1'],
    ['hides a list', 'page.css', /$/, '\nsection:nth-of-type(2) { visibility: hidden }'],
    ['covers a button', 'page.css', /$/, '\nmain::after { content: ""; position: fixed; inset: 0 }'],
    ['shows text too small to see', 'page.css', /$/, '\ndd { display: none }'],
    ['does not follow what changes', 'Admins.svelte', '$admins as', 'admins.rows as'],
    ['does not save what matters to no sentence', 'People.svelte', '{ birthday: box.value }', '{}'],
    ['is stuck when time goes by', 'App.svelte', '$effect(startClock)', ''],
    ['loses the place of whoever uses a keyboard', 'App.svelte', ' use:keepPlace', ''],
  ]
  test('a page that is wrong is caught', async () => {
    const missed: string[] = []
    const text = `${KINDS}\nEvery 5 minutes, increase the size of the setting by 1.`
    expect((await look(read(text), made(text), 2, { open })).wrong).toBeUndefined()
    for (const [what, file, from, to] of mistakes) {
      let changed = false
      const d = made(text, '', (path, t) => { if (path !== file) return t; const x = t.replace(from, to); changed = x !== t; return x })
      if (!changed) throw new Error(`nothing in ${file} to change for "${what}"`)
      if (file.endsWith('.svelte')) compile(readFileSync(join(d, file), 'utf8'), { filename: file })
      const r = await look(read(text), d, 2, { open })
      if (!r.wrong) missed.push(what)
      else if (process.env.SHOW) console.log(`${what}: ${r.wrong.slice(-260)}`)
    }
    expect(missed).toEqual([])
  }, 300_000)
})

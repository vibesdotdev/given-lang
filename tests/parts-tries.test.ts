// Parts that a person wrote, tried in a real browser: these three are kept, and every fault that is put into them is found. What tries them knows
// of things, places and values only, so each check is asked for a fault in each of the three sentences where there is anything for it to look at.
import { describe, expect, test as every } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { given, type Ended } from './given'
import { dir } from './helpers'
import { drawn, NO_BROWSER } from './parts'

const test = every.skipIf(NO_BROWSER)

const APPS = {
  table: { file: 'guests.svelte', n: 5, text: `A guest has a name and a chair number.
Refuse anything that leaves guests with chair less than 0.
Refuse anything that leaves guests with chair more than 6.
Refuse anything that leaves guests where the number of guests with chair equals their chair is more than 1.
Show guests around a table, and let me drag them to a chair.
` },
  thermometer: { file: 'money-spent.svelte', n: 5, text: `An expense has a cost number.
There is one trip. A trip has a budget number.
Get the total cost of expenses as money spent.
Show money spent as a thermometer that fills up to the budget.
` },
  calendar: { file: 'workouts.svelte', n: 2, text: `A workout has a day date and a kind of run, swim or rest.
Show workouts on a calendar with their kind, and let me press a day to add one.
` },
}
type App = keyof typeof APPS
function made(app: App, text: string | undefined, ...more: string[]): Ended & { at: string; part: string } {
  const at = dir()
  const part = join(at, 'parts/app', APPS[app].file)
  mkdirSync(join(at, 'parts/app'), { recursive: true })
  writeFileSync(join(at, 'app.given'), APPS[app].text)
  if (text !== undefined) writeFileSync(part, text)
  return { ...given(['make', 'app.given', '--to', 'svelte', ...more], at), at, part }
}

/** [what is wrong, what is written instead of what, what is said]. */
type Fault = [string, [string, string][], RegExp]
const FAULTS: Record<App, Record<string, Fault[]>> = {
  table: {
    things: [
      ['a name is cut short', [['{guest.name} <small>', '{guest.name.slice(0, 2)} <small>']], /Ada should say its name, Ada, and says "Ad chair 0"/],
      ['somebody without a chair is left out', [['{#each standing as guest (guest.id)}{@render one(guest)}{/each}', '']], /Ada is not there/],
      ['somebody is there twice', [['<div class="table">Table</div>', '<div class="table">{#each guests.slice(0, 1) as g (g.id)}{@render one(g)}{/each}</div>']], /Ada is there 2 times/],
      ['somebody can\'t be seen', [['.guest { border', '.seat .guest:nth-of-type(2) { visibility: hidden }\n  .guest { border']], /can't be seen/],
    ],
    places: [
      ['a chair that nobody may sit on', [['places.chair.filter((c) => c > 0)', '[...places.chair.filter((c) => c > 0), 7]']], /a place "Chair 7" that no sentence allows/],
      ['a chair is missing', [['c > 0)', 'c > 0 && c < 6)']], /there is no place for chair 6/],
      ['a chair says it is another one', [['>Chair {chair}</button>', '>Chair {chair + 1}</button>']], /nothing says that the place for chair 1 is that one, but "Chair 2"/],
      ['a chair is another one than it says', [['{@attach place({ chair })}>Chair {chair}<', '{@attach place({ chair: 7 - chair })}>Chair {chair}<']], /the place for chair 1 is that one, but "Chair 6"/],
    ],
    moves: [
      ['the mouse goes through whoever sits there', [['.guest { border', '.guest { pointer-events: none; border']], /nobody can pick it up/],
    ],
    afresh: [['it keeps its own list', [['$props()\n', '$props()\n  const first = $state(guests.map((g) => ({ ...g })))\n'], ['guests.filter((g) => g.chair === chair)', 'first.filter((g) => g.chair === chair)'], ['guests.filter((g) => !chairs', 'first.filter((g) => !chairs']], /./]],
    fits: [
      ['a long name is cut off', [['.guest { border', '.guest { white-space: nowrap; overflow: hidden; border']], /cut off/],
      ['it is wider than a phone', [['.room { display', '.room { width: 600px; display']], /on a phone.*(wider than the screen|cut off)/],
      ['something lies over it', [['.seat { display', '.table { position: absolute; inset: 0; z-index: 5 }\n  .seat { display']], /lies over/],
    ],
    alone: [['it breaks with many guests', [['<div class="room">', '<div class="room">{guests.length > 5 ? guests.at(99)!.name : \'\'}']], /undefined/]],
  },
  thermometer: {
    values: [
      ['the number is not in it', [['<dd>{moneySpent}</dd>', '<dd></dd>']], /Money spent should be \d+, and that is nowhere in it/],
      ['nothing says what it is', [['<dt>Money spent</dt>', '<dt>So far</dt>']], /nothing in it says "Money spent"/],
      ['it is rounded', [['<dd>{moneySpent}</dd>', '<dd>{Math.round(moneySpent / 10) * 10}</dd>']], /Money spent should be/],
      ['it stops at the budget', [['<dd>{moneySpent}</dd>', '<dd>{Math.min(moneySpent, budget ?? 0)}</dd>']], /Money spent should be/],
    ],
    afresh: [['it stays as it was at first', [['$props()\n', '$props()\n  const first = $state(moneySpent)\n'], ['<dd>{moneySpent}</dd>', '<dd>{first}</dd>']], /./], ['only the drawing stays as it was', [['const share = $derived(', 'const share = $state('], ['share * 100}%', 'share * 100}%']], /drawn from the start/]],
    fits: [['a large number is cut off', [['dl { min-width: 0;', 'dl { min-width: 0; width: 7rem; overflow: hidden; white-space: nowrap;'], ['overflow-wrap: anywhere', 'overflow-wrap: normal']], /cut off/]],
    alone: [['it breaks when there is nothing', [['<div class="both">', '<div class="both">{moneySpent === 0 ? [].at(0)!.a : \'\'}']], /undefined/]],
  },
  calendar: {
    things: [
      ['the kind is left out', [['</time> {w.kind}</div>{/each}\n    </li>', '</time></div>{/each}\n    </li>'], ['</time> {w.kind}</div>{/each}\n\n', '</time></div>{/each}\n\n']], /should say its kind/],
      ['workouts of another month are left out', [['{#each elsewhere as w', '{#each [] as w']], /is not there/],
    ],
    places: [
      ['a day that isn\'t one', [['length: 30', 'length: 31']], /"2026-06-31", which is no day/],
      ['a day that says it is another', [['aria-label="{i + 1} June 2026"', 'aria-label="{i + 2} June 2026"']], /nothing says that the place for 2026-06-01 is that day/],
      ['a day is there twice', [['</ol>', '</ol>\n<button type="button" aria-label="1 June 2026" {@attach place({ day: days.at(0)! })}>1</button>']], /2026-06-01 is there twice/],
      ['a workout is in a day', [['{@attach place({ day })}>{i + 1}</button>', '{@attach place({ day })}>{i + 1}{#each workouts.filter((w) => w.day === day) as w (w.id)}<i {@attach thing(w)}><time datetime={w.day}>a</time> {w.kind}</i>{/each}</button>'], ['{#each workouts.filter((w) => w.day === day) as w (w.id)}<div', '{#each [] as w}<div']], /is inside another/],
    ],
    moves: [['pressing a day does nothing', [['button { width', 'button { pointer-events: none; width']], /nobody can press it/]],
    afresh: [['what was added stays where it was first', [['$props()\n', '$props()\n  const first = $state(workouts.length)\n'], ['<p>June 2026</p>', '<p>June 2026 {#if first > 2}<b>busy</b>{/if}</p>']], /drawn from the start/]],
    fits: [['it is wider than a phone', [['repeat(auto-fill, minmax(5.5rem, 1fr))', 'repeat(7, 5.5rem)']], /on a phone.*(wider|cut off)/]],
    alone: [['it breaks with a workout without a day', [['<p>June 2026</p>', '<p>June 2026</p>{#each workouts as w (w.id)}{w.day === \'\' ? [].at(0)!.a : \'\'}{/each}']], /undefined/]],
  },
}
const planted = (app: App, changes: [string, string][]) => {
  let text = drawn(app)
  for (const [from, to] of changes) { if (!text.includes(from)) throw new Error(`There is no "${from}" in ${app}.svelte`); text = text.replaceAll(from, () => to) }
  return text
}

for (const app of Object.keys(APPS) as App[]) describe(app, () => {
  test('one that is written by hand is kept', () => {
    const r = made(app, drawn(app))
    expect(r.err).toBe('')
    expect(r.out).toContain('as version 1.')
    expect(r.out).not.toContain('yours to decide')
    const kept = JSON.parse(readFileSync(join(r.at, 'parts/app/parts.json'), 'utf8'))[APPS[app].file]
    expect(kept.versions.map((v: { n: number; by: string }) => [v.n, v.by])).toEqual([[1, 'hand']])
  }, 30_000)
  test('the file to start from is right as it is', () => {
    const r = made(app, undefined, '--by-hand')
    expect(r.err).toBe('')
    const again = given(['make', 'app.given', '--to', 'svelte'], r.at)
    expect(again.err).toBe('')
    expect(again.out).toContain('as version 1.')
    expect(again.out).not.toContain('yours to decide')
  }, 30_000)
  for (const [check, all] of Object.entries(FAULTS[app])) for (const [what, changes, says] of all) test(`${check}: ${what}`, () => {
    const text = planted(app, changes)
    const r = made(app, text)
    if (process.env.SAY) console.log(`${app} ${check}: ${what}\n${r.err}`)
    expect(r.code).toBe(1)
    expect(r.err).toMatch(says)
    expect(r.err).toContain("It isn't kept")
    expect(readFileSync(r.part, 'utf8')).toBe(text)
  }, 30_000)
})

test('a guest who lies right over their chair can be dragged back to it, which is no fault', () => {
  // This was said to be wrong once: without any way to go, the mouse only pressed it.
  const r = made('table', drawn('round'))
  expect(r.err).toBe('')
  expect(r.out).toContain('as version 1.')
}, 30_000)

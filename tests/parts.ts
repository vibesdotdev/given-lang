// What the tests of parts share: apps with a part that a person wrote, in a folder of their own.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, delimiter, join } from 'node:path'
import { given } from './given'
import { dir } from './helpers'

/** Trying a part takes Playwright and a browser. Without it these tests are left out, but never where all of them have to run. */
export const NO_BROWSER = ![join(process.cwd(), 'node_modules/playwright'), ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p).flatMap((p) => (basename(p) === 'playwright' ? [p] : [join(p, 'playwright')]))].some((p) => existsSync(join(p, 'package.json')))
if (NO_BROWSER && process.env.CI) throw new Error('Trying a part needs Playwright and a browser: npm install playwright && npx playwright install chromium')

export const TABLE = `A guest has a name and a chair number.
Refuse anything that leaves guests with chair less than 0.
Refuse anything that leaves guests with chair more than 6.
Refuse anything that leaves guests where the number of guests with chair equals their chair is more than 1.
Show guests around a table, and let me drag them to a chair.
`
export const CALENDAR = `A workout has a day date and a kind of run, swim or rest.
Refuse anything that leaves workouts where the number of workouts with day equals their day is more than 1.
Show workouts on a calendar with their kind, and let me press a day to add one.
`
export const drawn = (name: string) => readFileSync(join(import.meta.dir, 'parts', `${name}.svelte`), 'utf8')
/** An app in a folder of its own, with this in place of what somebody drew. */
export function app(text: string, file: string, part?: string) {
  const at = dir()
  mkdirSync(join(at, 'parts/app'), { recursive: true })
  const says = (x: string) => writeFileSync(join(at, 'app.given'), x)
  const draws = (x: string) => writeFileSync(join(at, 'parts/app', file), x)
  says(text)
  if (part !== undefined) draws(part)
  return { at, says, draws, to: 'svelte', run(verb: string, ...more: string[]) { return given([verb, 'app.given', '--to', this.to, ...more], at) } }
}

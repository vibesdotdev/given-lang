// What day it is, and counting in days. A day is a text, 2026-12-23. What is no day at all, such as the empty one, gives
// undefined, and so does what would be before the year 1 or after 9999. Nothing here uses hours, so no clock that changes for summer
// can make a day longer or shorter.

import { change, keepUp, keepsUp, single, type Day, type Row, type Table } from './given'

/** The time it is now. A test can put something else here. */
export const time = { now: (): number => Date.now() }

const DAY = 86_400_000
const written = (n: number): Day | undefined => (n >= -719_162 && n <= 2_932_896 ? new Date(n * DAY).toISOString().slice(0, 10) : undefined)
/** Days since 1 January 1970. */
function counted(day: Day | undefined): number | undefined {
  if (!day || !/^\d{4}-\d\d-\d\d$/.test(day)) return undefined
  const n = Date.parse(`${day}T00:00:00Z`) / DAY
  return written(n) === day ? n : undefined
}
export function daysAfter(day: Day | undefined, many: number): Day | undefined {
  const n = counted(day)
  return n === undefined ? undefined : written(n + many)
}
/** A month after 31 January is the last day of February, as there is no 31st. */
export function monthsAfter(day: Day | undefined, many: number): Day | undefined {
  if (counted(day) === undefined) return undefined
  const [y, m, d] = day!.split('-').map(Number) as [number, number, number]
  const months = y * 12 + m - 1 + many
  if (months < 12 || months >= 120_000) return undefined
  const first = `${String(Math.floor(months / 12)).padStart(4, '0')}-${String((months % 12) + 1).padStart(2, '0')}`
  for (let last = d; ; last--) if (counted(`${first}-${String(last).padStart(2, '0')}`) !== undefined) return `${first}-${String(last).padStart(2, '0')}`
}
/** A week starts on Monday. */
export function firstOfWeek(day: Day | undefined): Day | undefined {
  const n = counted(day)
  return n === undefined ? undefined : written(n - ((n + 719_162) % 7))
}
export const firstOfMonth = (day: Day | undefined): Day | undefined => (counted(day) === undefined ? undefined : `${day!.slice(0, 7)}-01`)
export const firstOfYear = (day: Day | undefined): Day | undefined => (counted(day) === undefined ? undefined : `${day!.slice(0, 4)}-01-01`)
export function daysBetween(from: Day | undefined, to: Day | undefined): number | undefined {
  const [a, b] = [counted(from), counted(to)]
  return a === undefined || b === undefined ? undefined : b - a
}

/** The day it is somewhere at that time. Without a place: where this runs, wherever that is by then. */
export function dayIn(place: string | undefined, at: number): Day {
  const parts = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', { timeZone: place, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`
}

/**
 * The one thing that has the day it is. Midnight is a change like any other: "whenever" acts on it, and whoever follows a set sees
 * it change. It passes when the clock says so, and before any change at the latest. Days go by one at a time, also when many went by
 * unseen, and never back, not even for whoever travels.
 */
export function calendar(place?: string): Table<Row & { day: Day }> {
  const today = single<Row & { day: Day }>('today', { day: '' }, { day: dayIn(place, time.now()) })
  const now = () => {
    for (const to = dayIn(place, time.now()); today.rows[0]!.day < to; )
      if (!change(() => { const at = today.rows[0]!.day; if (at < to) today.set(() => true, { day: daysAfter(at, 1) ?? to }) })) return // a sentence refuses it
  }
  const start = () => {
    let timer: ReturnType<typeof setTimeout>
    const wait = () => { timer = setTimeout(() => { wait(); keepUp() }, 60_000 - (time.now() % 60_000)) } // midnight is at a whole minute everywhere
    const looks = ['visibilitychange', 'focus', 'pageshow'] // a computer that slept has missed it
    wait()
    keepUp()
    looks.forEach((on) => globalThis.addEventListener?.(on, keepUp))
    return () => { clearTimeout(timer); looks.forEach((on) => globalThis.removeEventListener?.(on, keepUp)) }
  }
  keepsUp.push({ table: today, now, start })
  return today
}

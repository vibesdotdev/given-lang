// What day it is, and counting in days: that every target counts the same, that midnight does what the sentences say, and that the
// days on which something turns are the ones that are tried. design/days/README.md says what each promises.
import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { spawnSync } from 'bun'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, check, inForce, lift, now, own, read, ReadError, says, units, write } from './given'
import { dir, prepared } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const PLACE = 'Today is the day in "Europe/Amsterdam".\n'
const ISSUES = `An issue has a title, a due date and a done flag.\n`
/** One of everything that is worked out from a day, so that every target has to know how. */
const ALL = `A trip has a start date, an end date and a days number.
${PLACE}Get trips whose start is before today as past trips.
Get trips whose start is tomorrow as next trips.
Get trips whose start is on or after 3 days after today as later trips.
Get trips whose end is 1 month after their start as month trips.
Get trips whose end is after 1 year after their start as long trips.
Get trips where their start is in the same week as their end as week trips.
Get trips where their start is in last month as old trips.
Get trips where their start is not in this year as other trips.
Get trips whose start is within the last 30 days as recent trips.
Get trips where the number of days from their start to their end is more than their days as slow trips.
Get trips where the number of days from their end to today equals 2 as ended trips.
Whenever a trip is added to past trips, set end of that trip to 2 days after today.
Whenever a trip is added to ended trips, increase days of that trip by 1.`
const refused = (text: string) => { try { read(text) } catch (e) { const { message, hint } = e as ReadError; return `${message}. ${hint}` } throw new Error(`${text} was read`) }
const said = (text: string) => says(read(text)).at(-1)

// ---- every day there is, worked out here in the plainest way there is: by going along the calendar

const long = (y: number, m: number) => (m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)
const text = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const along: string[] = []
for (let y = 1; y <= 9999; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= long(y, m); d++) along.push(text(y, m, d))
const place = new Map(along.map((d, i) => [d, i]))
const after = (day: string, by: number) => { const i = place.get(day); return i === undefined ? null : (along[i + by] ?? null) }
const months = (day: string, by: number) => {
  if (!place.has(day)) return null
  let [y, m] = day.split('-').map(Number) as [number, number]
  for (; by > 0; by--) [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1]
  for (; by < 0; by++) [y, m] = m === 1 ? [y - 1, 12] : [y, m - 1]
  return y < 1 || y > 9999 ? null : text(y, m, Math.min(Number(day.slice(8)), long(y, m)))
}
const week = (day: string) => { const i = place.get(day); return i === undefined ? null : along[i - (i % 7)]! } // the first day of the year 1 was a Monday
const between = (a: string, b: string) => (place.has(a) && place.has(b) ? place.get(b)! - place.get(a)! : null)

/** Every day of the years where something is odd, the ends of all there is, and what is no day at all. */
const days = [...along.filter((d) => /^(1900|2000|2026|2027|2028|2100)-/.test(d)), ...along.slice(0, 40), ...along.slice(-40), '', 'now', 'x', '2026-02-30', '2027-02-29', '1900-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '0000-05-05', '2026-01-01 ', '20260101']
const BY = [-400, -31, -1, 0, 1, 7, 30, 365]
const MONTHS = [-13, -12, -1, 0, 1, 2, 11, 12, 48]
const others = ['2028-02-29', '2026-12-31', '', '2026-02-30']
/** For each day: so many days and months after it, the first day of its week, month and year, and how far some others are. */
const wanted = days.map((d) => [...BY.map((n) => after(d, n)), ...MONTHS.map((n) => months(d, n)), week(d), place.has(d) ? `${d.slice(0, 7)}-01` : null, place.has(d) ? `${d.slice(0, 4)}-01-01` : null, ...others.map((o) => between(d, o))])
const agrees = (made: unknown[][]) => {
  expect(made.length).toBe(days.length)
  expect(days.map((d, i) => ({ d, made: made[i], wanted: wanted[i]! })).filter((x) => !Bun.deepEquals(x.made, x.wanted)).slice(0, 3)).toEqual([])
}
/** The same in SQL, as the target writes it. */
const query = (later: (n: number) => string, month: (n: number) => string, first: (unit: string) => string, apart: (o: string) => string) => [...BY.map(later), ...MONTHS.map(month), ...['week', 'month', 'year'].map(first), ...others.map(apart)]

describe('days are counted the same', () => {
  const spec = read(ALL)
  test('in TypeScript', async () => {
    const d = dir()
    write(spec, 'typescript', d)
    const t = await import(join(d, 'day.ts'))
    agrees(days.map((x) => [...BY.map((n) => t.daysAfter(x, n)), ...MONTHS.map((n) => t.monthsAfter(x, n)), t.firstOfWeek(x), t.firstOfMonth(x), t.firstOfYear(x), ...others.map((o) => t.daysBetween(x, o))].map((v) => v ?? null)))
  })
  test('in Python, from patterns', () => {
    const asked = `import json, sys, days as t
q = json.load(sys.stdin)
print(json.dumps([[*(t.days_after(x, n) for n in q["by"]), *(t.months_after(x, n) for n in q["months"]), *(t.first_of(u, x) for u in ["week", "month", "year"]), *(t.days_between(x, o) for o in q["others"])] for x in q["days"]]))`
    const r = spawnSync(['python3', '-B', '-c', asked], { cwd: 'examples/targets/python-patterns/files', stdin: Buffer.from(JSON.stringify({ days, by: BY, months: MONTHS, others })), stderr: 'pipe' })
    expect(r.stderr.toString()).toBe('')
    agrees(JSON.parse(r.stdout.toString()))
  })
  test('in Blood', () => {
    const d = dir()
    write(spec, 'blood', d)
    const list = (xs: (string | number)[]) => `[${xs.map((x) => JSON.stringify(x)).join(', ')}]`
    writeFileSync(join(d, 'main.blood'), `namespace app
fn show(x: Option<str>) -> str { if x is .Some(s) { s.clone() } else { "-" } }
fn main() fails { std.sys.IoError } {
    let days: Vec<str> = ${list(days)}
    let by: Vec<i64> = ${list(BY)}
    let months: Vec<i64> = ${list(MONTHS)}
    let others: Vec<str> = ${list(others)}
    provide { std.sys.Host } {
        for d in days {
            let out: Vec<str> = []
            for n in by { out.push(show(days_after(d, n))) }
            for n in months { out.push(show(months_after(d, n))) }
            out.push(show(first_of_week(d))); out.push(show(first_of_month(d))); out.push(show(first_of_year(d)))
            for o in others { out.push(if days_between(d, o) is .Some(n) { "$n" } else { "-" }) }
            std.sys.Stdio.write_out("\${std.text.join(out, ",")}\\n")?
        }
    }
}
`)
    const r = spawnSync(['blood', 'run', 'app.main'], { cwd: d, stderr: 'pipe', env: { ...process.env, PATH: `${process.env.HOME}/.blood/bin:${process.env.PATH}` } })
    expect(r.stderr.toString().split('\n').filter((l) => /error|rejected/.test(l))).toEqual([])
    agrees(r.stdout.toString().trim().split('\n').map((l) => l.split(',').map((x) => (x === '-' ? null : /^-?\d+$/.test(x) ? Number(x) : x))))
  }, 60_000)
  // What each database is asked is taken from what is written for it, with the day in the place of a column.
  test('in SQLite', () => {
    const db = new Database(':memory:')
    const work = (s: string) => { // the value that a set compares its start with
      const sql = units(read(`A trip has a start date, an end date and a days number.\n${s}`), 'sqlite').find((u) => u.path === 'sets/found.sql')!.text
      return /WHERE coalesce\((?:"trips"\."(?:end|days)" = )?(\(SELECT [^]*\))(?: = "trips"\."(?:end|days)")?, 0\);/.exec(sql)![1]!.replaceAll('"trips"."start"', 'x.d')
    }
    const n = (k: number, unit: string) => `${Math.abs(k)} ${unit}s ${k < 0 ? 'before' : 'after'} their start`
    const cols = query((k) => work(`Get trips whose end is ${n(k, 'day')} as found.`), (k) => work(`Get trips whose end is ${n(k, 'month')} as found.`),
      (u) => work(`Get trips whose end is the first day of the ${u} of their start as found.`), () => work('Get trips where the number of days from their start to their end equals their days as found.').replace('"trips"."end"', '?'))
    db.run('CREATE TABLE x (d TEXT)')
    for (const d of days) db.run('INSERT INTO x VALUES (?)', [d])
    agrees(db.query(`SELECT ${cols.join(', ')} FROM x ORDER BY rowid`).values(...others))
  })
  test.skipIf(!process.env.GIVEN_DATABASES)('in Postgres and MySQL', () => {
    for (const target of ['postgres', 'mysql'] as const) {
      const pg = target === 'postgres'
      const name = `given_days_${process.pid}`
      const run = (on: string, sql: string) => {
        const r = spawnSync(pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres'] : ['mysql', '--batch', '--skip-column-names', ...(on ? [on] : [])], { stdin: Buffer.from(sql), stderr: 'pipe' })
        expect(r.stderr.toString()).toBe('')
        return r.stdout.toString().trim()
      }
      run('', `CREATE DATABASE ${name};`)
      try {
        run(name, units(spec, target).find((u) => u.path === 'tables/_days.sql')!.text)
        const cols = query((n) => `given_days_after(d, ${n})`, (n) => `given_months_after(d, ${n})`, (u) => `given_first_of_${u}(d)`, (o) => `given_days_between(d, '${o}')`)
        run(name, `CREATE TABLE x (n INTEGER, d VARCHAR(20)); INSERT INTO x VALUES ${days.map((d, i) => `(${i}, '${d}')`).join(', ')};`)
        agrees(run(name, `SELECT ${pg ? 'json_build_array' : 'JSON_ARRAY'}(${cols.join(', ')}) FROM x ORDER BY n;`).split('\n').map((l) => JSON.parse(l)))
        // What day it is comes from the clock of the database, in that place.
        for (const where of pg ? ['Europe/Amsterdam', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'] : ['UTC']) {
          run('', `DROP DATABASE ${name}; CREATE DATABASE ${name};`.replace('; ', ';\n'))
          run(name, units(read(ALL.replace('Europe/Amsterdam', where)), target).find((u) => u.path === 'schema.sql')!.text)
          const is = () => new Intl.DateTimeFormat('en-CA', { timeZone: where }).format()
          if (!pg) run(name, 'CALL given_new_day();')
          expect(run(name, 'SELECT day FROM today;')).toBe(is())
        }
      } finally { run('', `DROP DATABASE ${name};`) }
    }
  }, 120_000)
})

describe('what day it is', () => {
  test('is that of the place, whatever its clock does', async () => {
    const d = dir()
    write(read(ALL), 'typescript', d)
    const { dayIn } = await import(join(d, 'day.ts'))
    // Places where the clock changes at midnight, by half an hour, or where a whole day was left out. Python has the same list of them, and another way to read it.
    const places = ['Europe/Amsterdam', 'America/New_York', 'America/Santiago', 'Australia/Lord_Howe', 'Asia/Kolkata', 'Pacific/Apia', 'UTC']
    const spans = [[Date.UTC(2026, 0, 1), 9000], [Date.UTC(2011, 11, 20), 400]] as const
    const at = spans.flatMap(([from, many]) => Array.from({ length: many }, (_, i) => from + i * 3_600_000 - 1000))
    const r = spawnSync(['python3', '-c', 'import json, sys, datetime, zoneinfo\nq = json.load(sys.stdin)\nprint(json.dumps([[datetime.datetime.fromtimestamp(t / 1000, zoneinfo.ZoneInfo(p)).date().isoformat() for t in q["at"]] for p in q["places"]]))'], { stdin: Buffer.from(JSON.stringify({ at, places })), stderr: 'pipe' })
    expect(r.stderr.toString()).toBe('')
    const second = JSON.parse(r.stdout.toString()) as string[][]
    places.forEach((p, i) => expect([p, at.filter((t, k) => dayIn(p, t) !== second[i]![k]).slice(0, 3)]).toEqual([p, []]))
  }, 60_000)
  test('goes on one day at a time, and never back', async () => {
    const d = dir()
    write(read(`${ISSUES}A note has a day date.\n${PLACE}Get issues whose due is before today as late issues.\nWhenever an issue is added to late issues, add a note with day equals today.`), 'typescript', d)
    const t = await import(join(d, 'index.ts'))
    t.time.now = () => Date.parse('2020-01-01T12:00Z') // before what it was when this began, so nothing happens
    const first = t.today.rows[0].day
    for (const n of [1, 3]) t.change(() => t.issues.add({ due: after(first, n)! }))
    expect(t.today.rows[0].day).toBe(first)
    t.time.now = () => Date.parse(`${after(first, 6)}T12:00Z`)
    t.change(() => {})
    expect(t.today.rows[0].day).toBe(after(first, 6))
    expect(t.notes.rows.map((r: { day: string }) => r.day)).toEqual([after(first, 2)!, after(first, 4)!])
  })
  test('is kept in the browser, so that what a week away brings comes once, whichever tab is first', async () => {
    const d = dir()
    write(read(`${ISSUES}A note has a day date.\n${PLACE}Given issues from @db.issues.\nGiven notes from @db.notes.\nGet issues whose due is before today as late issues.\nWhenever an issue is added to late issues, add a note with day equals today.`), 'typescript', d)
    const kept = new Map<string, string>()
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
    // Each tab is a program of its own.
    const tab = async (n: number, day: string) => {
      const at = dir()
      write(read(`${ISSUES}A note has a day date.\n${PLACE}Given issues from @db.issues.\nGiven notes from @db.notes.\nGet issues whose due is before today as late issues.\nWhenever an issue is added to late issues, add a note with day equals today.`), 'typescript', at)
      const t = await import(join(at, 'index.ts'))
      t.time.now = () => Date.parse(`${day}T12:00:00`)
      t.today.rows = [{ id: 1, day }]
      t.connect('db', t.browser('db', storage))
      return t
    }
    const one = await tab(1, '2028-02-27')
    one.change(() => one.issues.add({ due: '2028-02-28' }))
    const two = await tab(2, '2028-03-05'), three = await tab(3, '2028-03-05')
    for (const t of [two, three, one]) { t.time.now = () => Date.parse('2028-03-05T12:00:00'); t.change(() => {}) }
    for (const t of [one, two, three]) expect([t.today.rows[0].day, t.notes.rows.map((r: { day: string }) => r.day)]).toEqual(['2028-03-05', ['2028-02-29']])
  })
  test('is kept in a SQLite file, so that a program that was off goes through the days that went by, once', async () => {
    const text = `${ISSUES}A note has a day date.\n${PLACE}Given issues from @db.issues.\nGiven notes from @db.notes.\nGet issues whose due is before today as late issues.\nWhenever an issue is added to late issues, add a note with day equals today.`
    const path = join(dir(), 'app.db')
    prepared(text, path).close()
    const started = async (day: string) => {
      const at = dir()
      write(read(text), 'typescript', at)
      const t = await import(join(at, 'index.ts'))
      t.time.now = () => Date.parse(`${day}T12:00:00Z`)
      t.today.rows = [{ id: 1, day }]
      t.connect('db', t.sqlite(new Database(path)))
      return t
    }
    const one = await started('2028-02-27')
    one.change(() => one.issues.add({ due: '2028-02-28' }))
    for (const t of [await started('2028-03-05'), await started('2028-03-05')]) expect([t.today.rows[0].day, t.notes.rows.map((r: { day: string }) => r.day)]).toEqual(['2028-03-05', ['2028-02-29']])
    // One from before this has no table for it, and is told so.
    new Database(path).exec('DROP TABLE today')
    await expect(started('2028-03-06')).rejects.toThrow('There is no table "today". "given data" can make it.')
  })
})

describe('the checker', () => {
  const story = (text: string) => check(read(text)).filter((c) => c.status !== 'holds').map((c) => c.story.join(' '))
  test('says that nobody can stop midnight', () => {
    expect(story(`${ISSUES}${PLACE}Refuse anything that leaves issues whose due is before today.`)[0]).toContain('nobody can stop midnight')
    expect(story(`${ISSUES}${PLACE}Only add an issue when its due is on or after today.`)).toEqual([])
  })
  test('finds what only goes wrong on a day some way off, and stays small', () => {
    for (const [far, day] of [['30 days', '2028-03-30'], ['1 month', '2028-03-29'], ['1 year', '2029-03-01'], ['400 days', '2029-04-04']] as const) {
      const text = `A loan has a start date.\n${PLACE}Only add a loan when its start equals today.\nOnly change start of a loan when there are no loans.\nThere are never loans whose start is before ${far} before today.`
      const [c] = check(read(text)).filter((c) => c.title.startsWith('There are never'))
      expect([far, c!.status]).toEqual([far, 'broken'])
      expect(c!.story.join(' ')).toContain('it becomes')
      expect(c!.situations ?? 0).toBeLessThan(2000)
      void day
    }
  })
  test('has one that is right say so, and one that is a day off break', () => {
    const app = (when: string) => `A loan has a start date and an end date.\n${PLACE}Only add a loan when its end is ${when} its start.\nOnly change start of a loan when there are no loans.\nOnly change end of a loan when there are no loans.\nThere are never loans where the number of days from their start to their end is more than 7.`
    const status = (text: string) => check(read(text)).find((c) => c.title.startsWith('There are never'))!.status
    expect(status(app('on or before 1 week after'))).toBe('holds')
    expect(status(app('on or before 8 days after'))).toBe('broken')
  })
  test('makes nothing of which of two gets the first new id at midnight', () => {
    expect(story(`${ISSUES}A note has a title.\n${PLACE}Get issues whose due is before today as late issues.\nWhenever an issue is added to late issues, add a note with title equals that issue's title.`)).toEqual([])
  })
  test('follows an example through the days', () => {
    const of = (more: string) => check(read(`${ISSUES}${PLACE}For example, ${more}.`)).find((c) => c.title.startsWith('Example'))!.status
    expect(of('today is 2028-02-28 and add an issue with due equals 2028-02-29 and wait 2 days, then there is 1 issue whose due is before today')).toBe('holds')
    expect(of('today is 2028-02-28 and add an issue with due equals 2028-02-29 and wait 1 day, then there is 1 issue whose due is before today')).toBe('broken')
    expect(of('today is 2028-02-28 and add an issue, then there are no issues whose due is before today')).toBe('holds') // no date is before no day
    expect(of('today is 2028-02-28 and today is 2028-02-27, then there are no issues')).toBe('broken')
  })
})

describe('the sentences', () => {
  const get = (x: string) => said(`${ISSUES}${PLACE}Get issues ${x} as some issues.`)
  test('are said back in one way', () => {
    for (const [one, other] of [['whose due is tomorrow', 'with due equals tomorrow'], ['whose due is 1 day after today', 'with due equals tomorrow'], ['whose due is 14 days before today', 'with due equals 14 days before today'], ['whose due is 12 months after today', 'with due equals 1 year after today'],
      ['whose due is before 3 days ago', 'whose due is before 3 days before today'], ['whose due is within the last 30 days', 'whose due is within the last 30 days'], ['whose due is in this week', 'where their due is in this week'], ['whose due is before today and done equals false', 'whose due is before today and done equals false']] as const)
      expect([one, get(one)]).toEqual([one, `Get issues ${other} as some issues.`])
    const s = read(ALL)
    expect(says(read(says(s).join('\n')))).toEqual(says(s))
    expect(now(s)).toContain('Today is the day in "Europe/Amsterdam".')
  })
  test('know every place there is', () => {
    const lost = [...Intl.supportedValuesOf('timeZone'), 'UTC', 'Asia/Calcutta', 'Europe/Kyiv'].filter((p) => p.includes('/')).filter((p) => { try { read(`Today is the day in "${p}".`); return false } catch { return true } })
    expect(lost).toEqual([]) // add them to blood/places.blood
  }, 60_000)
  test('come back from the code that was made of them', () => {
    const kinds = (ms: unknown[]) => ms.map((m) => JSON.stringify(m)).filter((m) => !/"kind":"(told|page)"/.test(m)).sort()
    const back = lift(own(ALL, 'typescript'))
    expect(back.unknown).toEqual([])
    expect(says(read(back.sentences.join('\n'))).sort()).toEqual(says(read(ALL)).sort())
    expect(kinds(back.meanings).length).toBe(kinds(inForce(read(ALL))).length)
  })
  test('are refused kindly when they are nearly right', () => {
    expect(refused(`${ISSUES}Today is the day in "+01:00".`)).toContain('wrong for half of the year')
    for (const [said_, meant] of [['Amsterdam', 'Europe/Amsterdam'], ['europe/amsterdam', 'Europe/Amsterdam'], ['Europe/Amsterdm', 'Europe/Amsterdam'], ['New York', 'America/New_York'], ['Asia/Calcuta', 'Asia/Calcutta'], ['Europe/London ', 'Europe/London'], ['America/Buenos Aires', 'America/Buenos_Aires']])
      expect([said_, refused(`${ISSUES}Today is the day in "${said_}".`)]).toEqual([said_, `I don't know a place called "${said_}". Did you mean "${meant}"? Today is the day in "${meant}".`])
    for (const x of ['Mars/Olympus', 'the Netherlands', 'EST', '/', '']) expect(refused(`${ISSUES}Today is the day in "${x}".`)).toContain('large city nearest')
    expect(refused(`${ISSUES}Today is the day where each person is.`)).toContain("can't depend on who looks")
    expect(refused(`${ISSUES}${PLACE}Today is the day in "Asia/Tokyo".`)).toContain('Instead of statement 2')
    expect(refused('A today has a name.')).toContain('today is a day')
    expect(refused(`${ISSUES}Get today with day equals 2026-01-01 as x.`)).toContain('today is a day')
  })
  test('say whose today it is, where that would be left to chance', () => {
    const text = `${ISSUES}Get issues whose due is before today as late issues.`
    for (const to of ['blood', 'sqlite', 'postgres', 'mysql']) expect(() => units(read(text), to)).toThrow('whose today')
    expect(units(read(text), 'typescript').find((u) => u.path === 'things/today.ts')!.text).toContain('calendar()')
    expect(read(text).program.given).toBe(4)
    expect(read(ISSUES).program.given).toBe(3)
  })
})

describe('every target does what the sentences say', () => {
  for (const target of ['typescript', 'svelte', 'blood', 'sqlite', ...(process.env.GIVEN_DATABASES ? ['postgres', 'mysql'] : [])])
    test(target, () => { const b = build(read(ALL), target, dir(), undefined, 1); expect([b.wrong, b.untried]).toEqual([undefined, undefined]) }, 120_000)
})

// Half a minute before midnight in one place, seen by someone in another, in the night in which the clock goes forward.
const open = await browser()
describe.skipIf(!open)('on a page', () => {
  test('midnight passes while it is open', async () => {
    const d = dir()
    write(read(readFileSync('samples/tracker.given', 'utf8'), '/x/tracker.given'), 'svelte', d)
    mkdirSync(d, { recursive: true })
    writeFileSync(join(d, 'page.html'), await pageOf(d))
    const tab = (await open!.newPage({ timezoneId: 'America/Los_Angeles' })) as Tab & { clock: { install(o: object): Promise<void>; runFor(ms: number): Promise<void> } }
    const wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    await tab.clock.install({ time: new Date('2026-03-28T22:59:30Z') })
    await tab.goto(`file://${join(d, 'page.html')}`)
    const row = async () => (await tab.locator('main li').allTextContents()).join(' ').replace(/\s+/g, ' ').trim()
    const left = async () => /Left today:?\s*(\d+)/.exec((await tab.locator('main').textContent())!)![1]
    const done = tab.getByRole('button', { name: 'Done', exact: true })
    await tab.locator('main form input').fill('Walk')
    await tab.keyboard.press('Enter')
    await done.click()
    expect([await left(), await done.count(), await row()]).toEqual(['0', 0, expect.stringMatching(/Streak checks ?1.*week ?1/)])
    await tab.clock.runFor(31_000) // it is Sunday, and nobody touched anything
    expect([await left(), await done.count(), await row()]).toEqual(['1', 1, expect.stringMatching(/Streak checks ?1/)])
    await done.click()
    await tab.clock.runFor(22.9 * 3_600_000) // this one has 23 hours
    expect([await left(), await row()]).toEqual(['0', expect.stringMatching(/Streak checks ?2.*week ?2/)])
    await tab.clock.runFor(0.2 * 3_600_000)
    expect([await left(), await row()]).toEqual(['1', expect.stringMatching(/Streak checks ?2.*week ?0/)]) // a new week
    await tab.clock.runFor(24 * 3_600_000)
    expect([await left(), await row()]).toEqual(['1', expect.stringMatching(/Streak checks ?0/)])
    expect(wrong).toEqual([])
    await tab.close()
  }, 60_000)
  test('midnight changes a list that someone is looking through, and not what they look for', async () => {
    const d = dir()
    const app = `${ISSUES}${PLACE}Get issues whose due is before today as late issues.\nShow late issues as a list with title and due.\nShow a search box for late issues by title and due.\nShow a way to sort late issues by due.\n`
    expect(refused(`${app}Show a filter for late issues by due.`)).toContain('due is a date')
    write(read(app), 'svelte', d)
    const html = await pageOf(d)
    const tab = (await open!.newPage({ timezoneId: 'Asia/Tokyo' })) as Tab & { clock: { install(o: object): Promise<void>; runFor(ms: number): Promise<void> } }
    const wrong: string[] = []
    tab.on('pageerror', (e) => wrong.push(e.message))
    try {
      await tab.clock.install({ time: new Date('2026-12-31T22:59:30Z') })
      await tab.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
      await tab.goto('http://app.test/')
      await tab.evaluate(`logic.change(() => { for (const [title, due] of [['Broken link', '2026-12-30'], ['Dead link', '2026-12-31'], ['Slow page', '2026-12-31'], ['Old link', '2026-12-01'], ['No link', '']]) logic.issues.add({ title, due }) })` as never)
      const list = async () => (await tab.locator('section ul > li').allTextContents()).map((x) => /^\s*(\w+ \w+)/.exec(x)?.[1])
      const box = tab.getByRole('searchbox')
      await box.fill('link')
      expect(await list()).toEqual(['Broken link', 'Old link'])
      await tab.getByRole('combobox', { name: 'Sort by' }).selectOption({ label: 'Earliest due first' })
      expect(await list()).toEqual(['Old link', 'Broken link'])
      await tab.clock.runFor(31_000) // a new year in Amsterdam, and long since in Tokyo
      expect([await box.inputValue(), await list()]).toEqual(['link', ['Old link', 'Broken link', 'Dead link']])
      await box.fill('2026-12-31')
      expect((await list()).sort()).toEqual(['Dead link', 'Slow page'])
      expect(wrong).toEqual([])
    } finally { await tab.close() }
  }, 60_000)
})

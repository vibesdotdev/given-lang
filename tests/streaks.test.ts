// "The streak of a habit is the number of days in a row with a check": that it is the same as the two sets it can be said with, and as
// going back one day at a time by hand, in the code and in every database, and that nothing about it is guessed. design/days/README.md.
import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { spawnSync } from 'bun'
import { join } from 'node:path'
import { check, inForce, lift, now, own, read, ReadError, readIn, says, units, write } from './given'
import { dir } from './helpers'
import { pageOf } from './page'
import { browser } from './tab'

const HABITS = `A habit has a name.
A check belongs to a habit and has a day date and a done flag.
Today is the day in "Europe/Amsterdam".
Whenever a habit is removed, remove that habit's checks.
`
const ONCE = 'Refuse anything that leaves two checks with the same habit and day.\n'
const STREAK = 'The streak of a habit is the number of days in a row with a check, up to today or yesterday.'
const LONG = `Get checks whose day is before today as past checks.
Get checks where the number of past checks with habit equals their habit and day is on or after their day equals the number of days from their day to today as long checks.`
const refused = (text: string) => { try { read(text) } catch (e) { const { message, hint } = e as ReadError; return `${message}. ${hint}` } throw new Error(`${text} was read`) }
const loose = (text: string) => readIn({ '/x/app.given': text })
const said = (text: string) => says(read(text)).at(-1)
const after = (d: string, n: number) => new Date(Date.parse(`${d}T00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

type Check = { habit: number; day: string; done: boolean }
/** Back from today, or from yesterday if today still has to come, for as long as there is one. */
const byHand = (all: Check[], habit: number, today: string) => {
  const has = (d: string) => all.some((c) => c.habit === habit && c.day === d)
  let n = 0
  for (let d = has(today) ? today : after(today, -1); has(d); d = after(d, -1)) n++
  return n
}
/** Days that go on from the end of a year with a leap day in the next, and on each some checks: many in a row, and gaps, one ahead of time, and one without a day. */
const rounds = (() => {
  let seed = 7
  const chance = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  let today = '2027-12-28'
  return Array.from({ length: 90 }, () => {
    today = after(today, chance(3))
    const checks: Check[] = []
    for (const habit of [1, 2]) {
      const gap = chance(12)
      for (let k = -2; k < 12; k++) if (k !== gap && chance(9) && (k >= 0 || !chance(3))) checks.push({ habit, day: after(today, -k), done: chance(8) > 0 })
      if (!chance(5)) checks.push({ habit, day: '', done: true })
    }
    return { today, checks }
  })
})()
const TEXT = `${HABITS}${ONCE}${STREAK}\n${LONG}\nGet checks that are done as done checks.\nThe run of a habit is the number of days in a row with a done check.`
const SETS = ['streak checks', 'long checks', 'run done checks']
const byHands = rounds.map(({ today, checks }) => [1, 2].flatMap((h) => { const n = byHand(checks, h, today); return [n, n, byHand(checks.filter((c) => c.done), h, today)] }))

describe('a streak is what the two sets say, and what counting by hand gives', () => {
  test('that the days tried have what matters', () => {
    expect(new Set(rounds.map((r) => r.today.slice(0, 7))).size).toBeGreaterThan(2)
    expect(rounds.some((r) => r.checks.some((c) => c.day > r.today)) && rounds.some((r) => r.checks.some((c) => c.day === r.today)) && rounds.some((r) => r.today.endsWith('-01'))).toBe(true)
    expect(new Set(byHands.flat()).size).toBeGreaterThan(8)
  })
  test('in TypeScript', async () => {
    const d = dir()
    write(read(TEXT), 'typescript', d)
    const t = await import(join(d, 'index.ts'))
    const sets = [t.streakChecks, t.longChecks, t.runDoneChecks]
    t.time.now = () => Date.parse('2027-12-27T12:00Z')
    t.change(() => { t.habits.add({}); t.habits.add({}) })
    for (const [i, { today, checks }] of rounds.entries()) {
      t.time.now = () => Date.parse(`${today}T12:00Z`)
      t.change(() => { t.checks.remove(() => true) })
      for (const c of checks) t.change(() => t.checks.add(c))
      expect([today, [1, 2].flatMap((h) => sets.map((s) => s.rows.filter((c: Check) => c.habit === h).length))]).toEqual([today, byHands[i]])
    }
  })
  test('up to the last moment of a day, and from the first of the next', async () => {
    const d = dir()
    write(read(TEXT), 'typescript', d)
    const t = await import(join(d, 'index.ts'))
    const at = (when: string) => { t.time.now = () => Date.parse(when); t.change(() => {}); return [t.today.rows[0].day, t.streakChecks.rows.length, t.longChecks.rows.length] }
    at('2028-02-27T12:00Z')
    t.change(() => { t.habits.add({}) })
    for (const day of ['2028-02-27', '2028-02-28', '2028-02-29']) t.change(() => t.checks.add({ habit: 1, day }))
    expect(at('2028-02-29T22:59:59.999Z')).toEqual(['2028-02-29', 3, 3])
    expect(at('2028-02-29T23:00:00.000Z')).toEqual(['2028-03-01', 3, 3]) // midnight in Amsterdam. Not done yet, and still the streak it was
    expect(at('2028-03-01T22:59:59.999Z')).toEqual(['2028-03-01', 3, 3])
    expect(at('2028-03-01T23:00:00.000Z')).toEqual(['2028-03-02', 0, 0])
  })
  // Rows are put in by hand, as another program could: what counts is what the sets make of them.
  const VIEWS = SETS.map((s) => s.replaceAll(' ', '_'))
  const asks = [1, 2].flatMap((h) => VIEWS.map((v) => `(SELECT count(*) FROM ${v} WHERE habit = ${h})`))
  test('in SQLite', () => {
    const db = new Database(':memory:')
    db.exec(units(read(TEXT), 'sqlite').find((u) => u.path === 'schema.sql')!.text)
    db.exec('PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;')
    db.run(`UPDATE today SET day = '2027-12-27'`)
    db.run(`INSERT INTO habits (name) VALUES ('a'), ('b')`)
    for (const [i, { today, checks }] of rounds.entries()) {
      db.run(`UPDATE today SET day = '${today}'`)
      db.run('DELETE FROM checks')
      for (const c of checks) db.run('INSERT INTO checks (habit, day, done) VALUES (?, ?, ?)', [c.habit, c.day, c.done])
      expect([today, Object.values(db.query(`SELECT ${asks.map((a, k) => `${a} AS a${k}`).join(', ')}`).get() as object)]).toEqual([today, byHands[i]])
    }
  })
  test.skipIf(!process.env.GIVEN_DATABASES)('in Postgres and MySQL', () => {
    for (const target of ['postgres', 'mysql'] as const) {
      const pg = target === 'postgres'
      const name = `given_streaks_${process.pid}`
      const run = (on: string, sql: string) => {
        const r = spawnSync(pg ? ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', on || 'postgres'] : ['mysql', '--batch', '--skip-column-names', ...(on ? [on] : [])], { stdin: Buffer.from(sql), stderr: 'pipe' })
        expect(r.stderr.toString()).toBe('')
        return r.stdout.toString().trim()
      }
      run('', `CREATE DATABASE ${name};`)
      try {
        run(name, units(read(TEXT), target).find((u) => u.path === 'schema.sql')!.text)
        const change = (sql: string) => (pg ? sql : `CALL given_start(); ${sql} CALL given_finish();`)
        let ids = 0
        const there: number[] = [] // MySQL changes one row at a time
        const saw = run(name, [...['a', 'b'].map((x) => change(`INSERT INTO habits (name) VALUES ('${x}');`)), ...rounds.flatMap(({ today, checks }) => [...there.splice(0).map((id) => change(`DELETE FROM checks WHERE id = ${id};`)), change(`UPDATE today SET day = '${today}';`),
          ...checks.map((c) => (there.push(++ids), change(`INSERT INTO checks (habit, day, done) VALUES (${c.habit}, '${c.day}', ${c.done});`))), `SELECT ${pg ? 'json_build_array' : 'JSON_ARRAY'}(${asks.join(', ')});`])].join('\n'))
        expect(saw.split('\n').filter((l) => l.startsWith('[')).map((l) => JSON.parse(l))).toEqual(byHands)
      } finally { run('', `DROP DATABASE ${name};`) }
    }
  }, 120_000)
  test('and in the checker, which follows it over midnight', () => {
    const story = (days: string, many: number, set: string) => check(read(`${TEXT}\nGet the number of checks as all of them.\nFor example, today is 2028-02-28 and add a habit and add a check with habit equals 1 and day equals 2028-02-28 and ${days}, then there are ${many || 'no'} ${set}.`)).find((c) => c.title.startsWith('Example'))!.status
    for (const set of ['streak checks', 'long checks']) {
      expect(story('wait 1 day and add a check with habit equals 1 and day equals 2028-02-29 and wait 1 day', 2, set)).toBe('holds')
      expect(story('wait 1 day and add a check with habit equals 1 and day equals 2028-02-29 and wait 2 days', 0, set)).toBe('holds')
      expect(story('wait 1 day and add a check with habit equals 1 and day equals 2028-02-29 and wait 2 days', 2, set)).toBe('broken')
    }
  }, 60_000)
})

describe('the sentence', () => {
  test('is said back with what it means, however it was said', () => {
    for (const x of ["A habit's streak is how many days in a row it has a check.", 'The streak of a habit counts the days in a row that it has checks.', 'Each habit has a streak of days in a row with a check.', 'The streak of a habit is the number of consecutive days with a check.',
      'The streak of a habit is the number of days in a row with a check.', 'The streak of a habit is the number of days in a row with a check, by its day.']) {
      const s = says(loose(`${HABITS}${ONCE}${x}`)).at(-1)
      expect([x, s]).toEqual([x, STREAK])
    }
    const s = read(`${HABITS}${ONCE}${STREAK}`)
    expect(says(read(says(s).join('\n')))).toEqual(says(s))
    expect(now(s)).toContain(STREAK)
    for (const to of ['typescript', 'sqlite', 'postgres', 'mysql', 'blood']) expect([to, units(s, to).some((u) => u.text.includes(STREAK))]).toEqual([to, true])
  })
  test('gives a number to show and to compare', () => {
    const with_ = (x: string) => said(`${HABITS}${ONCE}${STREAK}\nEach habit has a page at "/habits/" followed by its id.\n${x}`)
    expect(with_('Show habits as a list with name and streak.')).toBe('Show habits as a list with name and streak.')
    expect(with_('Show the name, streak and number of checks of each habit on its page.')).toBe('Show the name, streak and the number of checks of each habit on its page.')
    expect(with_('Show the number of checks of each habit on its page.')).toBe('Show the number of checks of each habit on its page.')
    expect(with_('Get habits whose streak is at least 7 as strong habits.')).toBe('Get habits where their streak is at least 7 as strong habits.')
    expect(with_("Get checks where their habit's streak is more than 2 as good checks.")).toBe("Get checks where their habit's streak is more than 2 as good checks.")
    expect(with_('Only remove a habit when its streak is less than 3.')).toBe('Only remove a habit when its streak is less than 3.')
  })
  test('is to a target what any set is', () => {
    const s = read(`${HABITS}${ONCE}${STREAK}\nShow habits as a list with streak.`)
    expect(inForce(s).slice(-2)).toMatchObject([{ kind: 'view', name: 'streak checks' }, { kind: 'show', fields: [{ count: 'streak checks', by: 'habit' }] }])
  })
  test('comes back from the code that was made of it', () => {
    const text = `${HABITS}${ONCE}${STREAK}`
    const back = lift(own(text, 'typescript'))
    expect(back.unknown).toEqual([])
    expect(says(read(back.sentences.join('\n'))).sort()).toEqual(says(read(text)).sort())
  })
  test('is refused kindly where something would have to be guessed', () => {
    const no = (more: string, once = ONCE) => refused(`${HABITS}${once}${more}`)
    const plain = 'The streak of a habit is the number of days in a row with a check'
    expect(no(`A check has a due date.\n${plain}.`)).toContain('more than one date: day and due')
    expect(said(`${HABITS}${ONCE}A check has a due date.\n${plain}, by its day date.`)).toBe('The streak of a habit is the number of days in a row with a check by its day, up to today or yesterday.')
    expect(no(`A check has a due date.\n${plain} by its due.`)).toContain('two checks with the same habit and the same due')
    expect(no(`A visit belongs to a habit.\n${plain.replace('check', 'visit')}.`)).toContain('a visit has no date')
    expect(no(`${plain}.`, '')).toBe('nothing says that a habit has at most one check a day, and with two on one day the days can\'t be counted. Append: Refuse anything that leaves two checks with the same habit and the same day.')
    expect(no(`${plain}.\nForget statement 5.`)).toContain('at most one check a day')
    expect(no(`${plain}.`, 'Refuse anything that leaves two checks with the same day and done.\n')).toContain('at most one check a day')
    expect(no(`${plain.replace('a check', 'a done check')}.`)).toContain('Get checks … as done checks')
    expect(no(`${plain} that is done.`)).toContain('Name them first')
    expect(no(`${plain}, up to today.`)).toContain("a day isn't missed until it is over")
    expect(no(`${plain}.\nShow a form to add a habit with streak.`)).toContain('is counted')
    expect(no(`${plain}.\nShow habits as a list with name, sorted by streak.`)).toContain('is counted')
    expect(no(`${plain}.\nA habit has a streak number.`)).toContain('of its own too')
    expect(no(`${plain}.\n${plain}.`)).toContain('an earlier statement already says')
  })
  test('takes any rule that comes to one a day', () => {
    const plain = STREAK.replace(', up to today or yesterday', '')
    for (const rule of ['Refuse anything that leaves checks where the number of checks with habit equals their habit and day equals their day is more than 1.', 'Refuse anything that leaves more than 1 check per habit.', ONCE.trim()]) {
      const s = says(read(`${HABITS}${plain}\n${rule}`)) // also when it comes later
      expect(s).toContain(STREAK)
    }
  })
})

const open = await browser()
describe.skipIf(!open)('on a page', () => {
  test('the page of a habit shows its streak and how many checks it has, and they go on with what someone does there', async () => {
    const d = dir()
    write(read(`${HABITS}${ONCE}${STREAK}
Get habits whose streak is at least 2 as strong habits.
Show habits as a list with name and streak.
Show strong habits as a list with name.
Each habit has a page at "/habits/" followed by its id.
Show the streak and the number of checks of each habit on its page.
Each habit has a "Done" button to add a check with habit equals that habit and day equals today.
Each habit has a "Before" button to add a check with habit equals that habit and day equals yesterday.`), 'svelte', d)
    const html = await pageOf(d)
    const site = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { 'content-type': 'text/html' } }) })
    const tab = await open!.newPage({})
    try {
      await tab.goto(`http://127.0.0.1:${site.port}/`)
      await tab.evaluate(`logic.change(() => { logic.habits.add({ name: 'Walk' }); logic.habits.add({ name: 'Read' }); logic.checks.add({ habit: 2, day: '2020-01-01' }) })` as never)
      await tab.getByRole('link', { name: 'Walk', exact: true }).nth(0).click()
      const facts = async () => (await tab.locator('dl div').allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim())
      expect(await facts()).toEqual(['Streak 0', 'Checks 0'])
      await tab.getByRole('button', { name: 'Done', exact: true }).click()
      expect(await facts()).toEqual(['Streak 1', 'Checks 1'])
      await tab.getByRole('button', { name: 'Before', exact: true }).click()
      expect(await facts()).toEqual(['Streak 2', 'Checks 2'])
      await tab.goBack()
      expect((await tab.locator('main li').allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim())).toEqual([expect.stringMatching(/^Walk Streak 2/), expect.stringMatching(/^Read Streak 0/), expect.stringMatching(/^Walk/)])
    } finally { await tab.close(); site.stop(true) }
  }, 60_000)
})

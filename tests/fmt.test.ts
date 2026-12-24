// `given fmt`, with a model that gives fixed answers: what someone wrote becomes clear, stays marked, or leads to a question.
import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { canonical, FORMS, given, program, read, says } from './given'
import { dir } from './helpers'
import { program as made, reaching, WHOSE, worked } from './random'
import { ask, lines } from './ways/score'

const BASE = `A user has a name, an email and an active flag.
A note has a title, a body and a done flag and belongs to a user as author.
Given users from @db.users.
Given notes from @db.notes.
Given the signed-in user as me.
`
type Reading = { clear: string[]; by?: string; filled?: string[] }
type Reply = { readings: Reading[]; missing?: string }
/** A folder with one file in it, and a model that knows an answer to some lines. It gives the next one each time it is asked. */
class Desk {
  at = dir()
  constructor(source: string, public answers: Record<string, Reply | Reply[]> = {}, public model = true) {
    mkdirSync(`${this.at}/tmp`, { recursive: true })
    this.source = source
    writeFileSync(`${this.at}/model.ts`, `
      import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
      const asked = await Bun.stdin.text()
      const n = readdirSync('${this.at}').filter((f) => f.startsWith('asked')).length
      writeFileSync('${this.at}/asked' + n, asked)
      const all = JSON.parse(readFileSync('${this.at}/answers.json', 'utf8'))
      const lines = asked.slice(asked.indexOf('Its author wrote')).split('\\n\\n')[0].split('\\n').slice(1).map((l) => /^(\\d+)\\. (.*)$/.exec(l))
      const times = (w) => readdirSync('${this.at}').filter((f) => f.startsWith('asked') && readFileSync('${this.at}/' + f, 'utf8').split('Its author wrote')[1].includes('. ' + w + '\\n')).length
      console.log('Here you are:\\n' + JSON.stringify(lines.flatMap(([, n, w]) => { const a = all[w]; return a ? [{ n: Number(n), ...(Array.isArray(a) ? a[Math.min(times(w), a.length) - 1] : a) }] : [] })))`)
  }
  get source() { return readFileSync(`${this.at}/app.given`, 'utf8') }
  set source(s: string) { writeFileSync(`${this.at}/app.given`, s) }
  get lock() { return existsSync(`${this.at}/app.given.lock`) ? JSON.parse(readFileSync(`${this.at}/app.given.lock`, 'utf8')) : {} }
  /** The lines after the program they are added to. */
  get added() { return this.source.replace(BASE, '').trim() }
  get asked() { return readdirSync(this.at).filter((f) => f.startsWith('asked')).length }
  get env() {
    writeFileSync(`${this.at}/answers.json`, JSON.stringify(this.answers))
    return { ...process.env, TMPDIR: `${this.at}/tmp`, GIVEN_COMMAND: this.model ? `'${process.execPath}' ${this.at}/model.ts` : '' }
  }
  run(...words: string[]) {
    const p = Bun.spawnSync([program, ...words], { cwd: this.at, env: this.env, stdin: 'ignore' })
    return { code: p.exitCode, out: p.stdout.toString() + p.stderr.toString() }
  }
  fmt(...more: string[]) { return this.run('fmt', 'app.given', ...more) }
}
const one = (...clear: string[]): Reply => ({ readings: [{ clear }] })
const DELETE = 'Somebody leaves and their notes go too'
const DELETED = 'Whenever a user is removed from users, remove notes with author equals that user.'
const DELETED_TOO = "Whenever a user is removed, remove that user's notes." // the same, but not in the clear form
const BAR = 'It should show a chart of what sells best'
const HEADER = 'It should show a header bar at the top of the screen'
const ACTIVE = "Inactive folks are not to write anything"
const WHO: Reply = { readings: [{ clear: ['Only add a note when I am active.'], by: 'It depends on who is asking' }, { clear: ["Only add a note when its author's active equals true."], by: 'It depends on whose note it is' }] }

describe('what is clear', () => {
  test('is written one way, without a model, and still means exactly the same', () => {
    const files = [...['samples', 'examples'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.given')).map((f) => readFileSync(`${d}/${f}`, 'utf8'))), FORMS.slice(0, -4).join('\n'),
      ...Array.from({ length: 40 }, (_, i) => made(i)), ...Array.from({ length: 40 }, (_, i) => worked(i))]
    let changed = 0
    for (const source of files) {
      let spec
      try { spec = read(source) } catch { continue } // some samples are there to be refused, and some programs made at random
      const d = new Desk(source)
      const core = () => d.run('core', 'app.given').out.replace(/"says": *"(?:[^"\\]|\\.)*"/g, '')
      const was = core()
      expect([source, d.fmt().code, d.asked]).toEqual([source, 0, 0])
      if (d.source !== source) changed++
      expect(core()).toBe(was)
      // Each statement by itself means the same to the reader that knows only the clear form, and is what it says back.
      const now = read(d.source)
      expect(now.statements.map((x) => canonical(x.meanings))).toEqual(spec.statements.map((x) => canonical(x.meanings)))
      for (const x of now.statements) if (x.meanings.length === 1 && x.meanings[0]!.kind !== 'forget' && !x.words.includes('because')) expect(`${x.words}.`).toBe(x.says[0]!)
      expect([source, d.fmt('--check').code]).toEqual([source, 0])
    }
    expect(changed).toBeGreaterThan(30)
  }, 120_000)
  test('a change of words is shown, and what was written is kept, with why and with what it replaces', () => {
    const d = new Desk(`${BASE}${DELETED_TOO.slice(0, -1)}, because nobody can read them.\nInstead of statement 6, whenever a user becomes active, remove that user's notes, because we said so.`)
    const { code, out } = d.fmt()
    expect([code, d.asked, d.added]).toEqual([0, 0, `${DELETED.slice(0, -1)}, because nobody can read them.\nInstead of statement 6, whenever a user is added to users with active equals true, remove notes with author equals that user, because we said so.`])
    expect(out).toContain(`   →  ${DELETED.slice(0, -1)}`)
    expect(d.lock.words['6'].said).toContain('nobody can read them')
    expect(d.run('why', 'app.given', '6').out).toContain('As you wrote it')
  })
  test('comments, headings and spaces survive, and formatting twice changes nothing', () => {
    const d = new Desk(`# Notes\n${BASE}\n# What people want\n- ${DELETE}   # asked for by support\n\n  1) ${BAR}!\nOnly remove a user\n# as they said\nwhen it has no notes.   # twice`, { [DELETE]: one(DELETED), [BAR]: { readings: [], missing: 'a sentence that shows a chart.' } })
    expect(d.fmt('--check').code).toBe(1)
    expect([d.fmt().code, d.asked]).toEqual([0, 1])
    expect(d.source).toBe(`# Notes\n${BASE}\n# What people want\n${DELETED}   # asked for by support\n\n  Not settled: it should show a chart of what sells best. # Missing: a sentence that shows a chart\nOnly remove a user\n# as they said\nwhen it has no notes.   # twice`)
    const [source, lock] = [d.source, JSON.stringify(d.lock)]
    expect([d.fmt().code, d.fmt('--check').code, d.asked]).toEqual([0, 0, 1])
    expect([d.source, JSON.stringify(d.lock)]).toEqual([source, lock])
    expect(d.run('why', 'app.given', '6').out).toContain(`As you wrote it:\n  ${DELETE}`)
  })
  test('is said back by the grammar, in any language', () => {
    const d = new Desk(`${BASE}Cuando se borra un usuario, borra también sus notas.`, { 'Cuando se borra un usuario, borra también sus notas': { readings: [{ clear: ["whenever a user is removed from users, remove notes with author equals that user"], filled: ['also the finished ones'] }] } })
    const { code, out } = d.fmt()
    expect([code, d.added]).toEqual([0, DELETED])
    expect(out).toContain('Filled in: also the finished ones.')
    expect(d.lock.words['6']).toMatchObject({ said: 'Cuando se borra un usuario, borra también sus notas', filled: ['also the finished ones'] })
  })
})

describe('what only changes how a page looks', () => {
  test('is chosen without asking anyone, and it says what was chosen', () => {
    const d = new Desk(`${BASE}${DELETED}\nThe page is called "Notes".\n${HEADER}.`, {})
    const r = d.fmt()
    expect([r.code, d.asked]).toEqual([0, 0])
    expect(r.out).toContain('Show a header at the top.')
    expect(r.out).toContain('Filled in: a header that scrolls away with the rest of the page. For one that doesn\'t, say "Show a header that stays at the top".')
    expect(d.added).toBe(`${DELETED}\nThe page is called "Notes".\nShow a header at the top.`)
    expect(d.run('build', 'app.given', '--to', 'svelte', '--out', 'out', '--even-if-unsure').code).toBe(0)
    expect(readFileSync(`${d.at}/out/App.svelte`, 'utf8')).toContain('<header>\n  <h1>Notes</h1>\n</header>')
  }, 30_000)
  test('and what is missing for it is told', () => {
    const d = new Desk(`${BASE}${HEADER}.`, {})
    expect(d.fmt()).toEqual({ code: 0, out: expect.stringContaining('Nothing says yet what is in the header') })
    const build = d.run('build', 'app.given', '--to', 'svelte', '--out', 'out')
    expect([build.code, existsSync(`${d.at}/out`)]).toEqual([1, false])
  })
})
describe('what is not settled', () => {
  test('a chart stays, says what is missing, and is not built', () => {
    const d = new Desk(`${BASE}${DELETED}\n${BAR}.`, { [BAR]: { readings: [], missing: 'a sentence that shows a chart' } })
    expect(d.fmt().code).toBe(0)
    expect(d.added).toBe(`${DELETED}\nNot settled: it should show a chart of what sells best. # Missing: a sentence that shows a chart`)
    expect(d.run('read', 'app.given').out).toContain('Not settled: it should show a chart of what sells best.')
    expect(d.run('now', 'app.given').out).toMatch(/What is not settled\n\nNot settled: it should show a chart/)
    const check = d.run('check', 'app.given')
    expect([check.code, check.out]).toEqual([0, expect.stringContaining('Missing: a sentence that shows a chart.')])
    const build = d.run('build', 'app.given', '--to', 'typescript', '--out', 'out')
    expect([build.code, existsSync(`${d.at}/out`)]).toEqual([1, false])
    expect(build.out).toContain('Nothing is built while something is not settled.')
    expect(d.run('build', 'app.given', '--to', 'typescript', '--out', 'out', '--unsettled').code).toBe(0)
    // Once it has been accepted, it may still become anything, and the note about what is missing goes.
    d.answers = { [BAR]: one('Show "a chart".') }
    expect([d.fmt('--again').code, d.added]).toEqual([0, `${DELETED}\nShow "a chart".`])
    expect(d.run('check', 'app.given').out).toMatch(/^Line \d+ changed\. It was: Not settled: .* Now: Show "a chart"\.$/m)
    d.source = d.source.replace('Show "a chart".', 'Not settled: a chart.')
    expect(d.run('check', 'app.given').out).not.toContain(' changed. ') // since it was built
  }, 30_000)
  test('without a model, everything still works, and one can be asked later', () => {
    const d = new Desk(`${BASE}${DELETE}\nGet users with active equals true as active users\n`, { [DELETE]: one(DELETED) }, false)
    const { code, out } = d.fmt()
    expect([code, out]).toEqual([0, expect.stringContaining('no model was asked')])
    expect(d.added).toBe('Not settled: somebody leaves and their notes go too.\nGet users with active equals true as active users.')
    d.model = true
    expect([d.fmt().code, d.added]).toEqual([0, `${DELETED}\nGet users with active equals true as active users.`])
    expect(d.lock.words['6'].said).toBe(DELETE)
  })
  test('one that a person marked is left alone', () => {
    const d = new Desk(`${BASE}Not settled: something about "quotes.`)
    expect([d.fmt().code, d.asked, d.added]).toEqual([0, 0, 'Not settled: something about "quotes.'])
  })
  test('the part that can be said is offered, and not taken', () => {
    const line = 'Delete old notes, and the notes of deleted users'
    const d = new Desk(`${BASE}${line}`, { [line]: { readings: [{ clear: [DELETED] }], missing: 'when a note is old' } })
    expect(d.fmt('--show').out).toContain(`This much can be said, with --answer 6=a: ${DELETED}`)
    expect([d.fmt().code, d.added]).toEqual([0, 'Not settled: delete old notes, and the notes of deleted users. # Missing: when a note is old'])
    expect([d.fmt('--answer', `6=${DELETED}`).code, d.added]).toEqual([0, DELETED])
  })
  test('proposals that can not be read, use what nobody declared or put words in the page are thrown out', () => {
    for (const bad of ['Delete the notes too.', 'Whenever a user is removed, remove comments with user equals that user.', 'Show "Welcome to Notes".', 'Not settled: their notes.']) {
      const d = new Desk(`${BASE}${DELETE}`, { [DELETE]: [one(bad), one(DELETED)] })
      expect([bad, d.fmt().code, d.asked, d.added]).toEqual([bad, 0, 2, DELETED])
      const never = new Desk(`${BASE}${DELETE}`, { [DELETE]: one(bad) })
      expect([bad, never.fmt().code, never.asked, never.added.slice(0, 56)]).toEqual([bad, 0, 3, 'Not settled: somebody leaves and their notes go too. # M'])
    }
  }, 60_000)
})

describe('questions', () => {
  test('are asked with the shortest situation in which the readings differ, and nothing is written before the answer', () => {
    const d = new Desk(`${BASE}${ACTIVE}.`, { [ACTIVE]: WHO })
    const was = d.source
    const { code, out } = d.fmt()
    expect([code, d.source, d.lock]).toEqual([2, was, {}])
    expect(out).toContain(`6. "${ACTIVE}" could mean two things.
    What happens:
      1. user 1 is added (active)
      2. note 1 is added (belongs to user 1)
  a. It depends on who is asking: that is refused
     Only add a note when I am active.
  b. It depends on whose note it is: that is allowed`)
    expect(out).toContain('given fmt app.given --answer 6=a')
    expect([d.fmt('--answer', '6=b', '--answer', '6=b').code, d.asked, d.added]).toEqual([0, 1, "Only add a note when its author's active equals true."])
  })
  test('the same behaviour is no question, and neither is what is only looks', () => {
    const list = 'the notes on a page, please'
    const d = new Desk(`${BASE}${DELETE}\n${list}`, {
      [DELETE]: { readings: [{ clear: [DELETED] }, { clear: ['Whenever a user is removed, remove notes with author equals that user.'] }] },
      [list]: { readings: [{ clear: ['Show notes as a list with title.'] }, { clear: ['Show notes as a list with title and body, newest first.'] }] },
    })
    const { code, out } = d.fmt()
    expect([code, d.added]).toEqual([0, `${DELETED}\nShow notes as a list with title.`])
    expect(out).toContain('Show notes as a list with title and body, newest first.')
  })
  test('a link that only one reading settles tells them apart, and one that only one reading has does not', () => {
    const give = 'Notes can be handed over'
    const d = new Desk(`${BASE}${give}.`, { [give]: { readings: [{ clear: ['Only change author of a note when its author is me.'] }, { clear: ['Only remove a note when its author is me.'] }] } })
    expect(d.fmt().out).toMatch(/note 1's author becomes|note 1 is removed/)
    const tags = 'Notes can have tags'
    const e = new Desk(`${BASE}${tags}.`, { [tags]: { readings: [{ clear: ['A tag has a name and belongs to a note.'] }, { clear: ['A tag has a name.', 'A tagging belongs to a note and has a tag.'] }] } })
    expect(e.fmt().out).not.toContain("tag 1's note becomes")
    const f = new Desk(BASE)
    expect(f.fmt('--add', 'Only change author of a note when its author is me.').out).toContain("note 1's author becomes user 2")
  })
  test('can be left, or answered in other words', () => {
    const d = new Desk(`${BASE}${ACTIVE}.`, { [ACTIVE]: WHO, 'nobody removes notes': one('Only remove a note when it is not in notes.') })
    expect([d.fmt('--answer', '6=leave').code, d.added]).toEqual([0, "Not settled: inactive folks are not to write anything."])
    expect([d.fmt().code, d.asked]).toEqual([0, 1])
    d.source = `${BASE}${ACTIVE}.`
    expect([d.fmt('--answer', "6=Only add a note when its author is me.").code, d.added]).toEqual([0, 'Only add a note when its author equals me.'])
    expect(d.lock.words['6'].said).toBe(ACTIVE)
  })
  test('a letter is not taken for the answer to another question', () => {
    const d = new Desk(`${BASE}${ACTIVE}.`, { [ACTIVE]: WHO })
    const { code, out } = d.fmt('--answer', '6=b')
    expect([code, d.source]).toEqual([2, `${BASE}${ACTIVE}.`])
    expect(out).toContain('no longer known')
  })
  test('in a terminal, one after the other, and then it is written', () => {
    if (process.platform !== 'linux' || !Bun.which('script')) return
    const d = new Desk(`${BASE}${ACTIVE}.`, { [ACTIVE]: WHO })
    const p = Bun.spawnSync(['script', '-qec', `${program} fmt app.given`, '/dev/null'], { cwd: d.at, env: d.env, stdin: Buffer.from('what?\n'.replace('what?', 'a') + 'b\n') })
    expect(p.stdout.toString()).toContain('Which one? [a/b, leave, or say it another way]')
    expect([p.exitCode, d.added]).toEqual([0, 'Only add a note when I am active.'])
  })
})

describe('what the checker asks by itself', () => {
  const asks = (line: string, clear: string[], about: string, answers: [string, string][], before = '') => {
    for (const [letter, end] of answers) {
      const d = new Desk(`${BASE}${before}${line}.`, { [line]: one(...clear) })
      const { code, out } = d.fmt()
      expect([line, code, out]).toEqual([line, 2, expect.stringContaining(about)])
      expect([letter, d.fmt('--answer', `${d.source.split('\n').length}=${letter}`).code, d.added.replace(before.trim(), '').trim()]).toEqual([letter, 0, end])
      expect(d.fmt('--check').code).toBe(0)
    }
  }
  test('a promise that nothing keeps', () => asks('Five notes is plenty for anyone', ['There are never more than 5 notes per author.'], 'is a promise that nothing keeps',
    [['a', 'Never allow more than 5 notes per author.'], ['b', 'There are never more than 5 notes per author.']]), 30_000)
  test('a right that people can give themselves', () => asks('Only active people add notes', ['Only add a note when I am active.'], 'anyone can make that so',
    [['a', 'Only add a note when I am active.\nOnly add a user when its active equals false or I am active or there is no user with active equals true.\nOnly change active of a user when I am active or there is no user with active equals true.'], ['b', 'Only add a note when I am active.']]))
  test('a limit that only holds at the start', () => asks("An untitled note is no good", ['Only add a note when its title is not empty.'], 'is only looked at when a note is added',
    [['a', 'Never allow notes with title equals empty.'], ['b', 'Only add a note when its title is not empty.']]))
  const LANE = 'Only add a booking when the number of bookings with lane equals its lane and day equals its day is less than'
  const POOL = 'A booking has a lane number, a day date and a paid flag.\n'
  const twice = (n: number) => `Never allow bookings where the number of bookings with lane equals their lane and day equals their day is more than ${n}.`
  test('a limit that moving one gets round', () => {
    asks('no two on one lane and day', [`${LANE} 1.`], 'changing it later gets round that', [['a', twice(1)], ['b', `${LANE} 1.`]], POOL)
    asks('nobody else there', ['Only add a booking when there is no booking with lane equals its lane and day equals its day.'], "booking 1's day becomes", [['a', twice(1)]], POOL)
    asks('four at most', [`${LANE} 4.`], 'changing it later gets round that', [['a', twice(4)]], POOL)
    // What is refused would not be the same here, so the only way is that it can't be moved.
    const paid = 'Only add a booking when the number of bookings with lane equals its lane and paid equals true is less than 1.'
    asks('one paid', [paid], "Its lane can't be changed afterwards", [['a', `${paid}\nOnly change lane of a booking when there are no bookings.`]], POOL)
  }, 30_000)
  test('the answer keeps the forbidden thing from happening', () => {
    const d = new Desk(`${BASE}${POOL}lanes.`, { lanes: one(`${LANE} 1.`) })
    expect(d.fmt('--answer', '7=a').code).toBe(2) // nothing was asked yet
    expect(d.fmt('--answer', '7=a').code).toBe(0)
    d.source += `\n${twice(1).replace('Never allow', 'There are never')}`
    expect(d.run('check', 'app.given').out).toMatch(/(holds|always) +There are never bookings where/)
  })
  test('a rule that never lets anything through', () => asks('Notes only when there are notes', ['Only add a note when there are notes.'], 'never lets anything through',
    [['a', 'Only add a note when there is a note or there are no notes.'], ['b', 'Only add a note when there is a note.']]))
  test('something anyone could do while others are limited', () => asks('a button to delete a note', ['Each note in notes has a "Delete" button to remove that note.'], 'is something anyone could do',
    [['a', 'Each note in notes has a "Delete" button to remove that note.\nOnly remove a note when its author equals me.'], ['b', 'Each note in notes has a "Delete" button to remove that note.']], 'Only change a note when its author equals me.\n'))
  test('a limit that goes by a name anyone can put there', () => asks('Active authors only', ["Only add a note when its author's active equals true."], 'goes by its author, and anyone can name someone else',
    [['a', "Only add a note when its author's active equals true.\nOnly add a note when its author equals me."], ['b', "Only add a note when its author's active equals true."]]))
  test('a promise that it breaks', () => asks('keep the notes of deleted users', ['Forget statement 6.'], 'breaks statement 7: There are never notes whose author is not in users',
    [['b', 'Forget statement 6.']], `${DELETED}\nThere are never notes whose author is not in users.\n`))
})

describe('numbers', () => {
  test('of a program that was clear or is mentioned never move, and what is needed besides goes to the end', () => {
    const line = 'my own stuff goes on the page'
    const clear = ['Get notes with author equals me as my notes.', 'Show my notes as a list with title.']
    const d = new Desk(`${BASE}${line}.\nShow users as a list with name.\nInstead of statement 7, show users as a list with email.`, { [line]: one(...clear) })
    expect([d.fmt().code, d.added]).toEqual([0, `${clear[0]}\nShow users as a list with name.\nInstead of statement 7, show users as a list with email.\n${clear[1]}`])
    const e = new Desk(`${BASE}${line}.\nShow users as a list with name.`, { [line]: one(...clear) })
    expect([e.fmt().code, e.added]).toEqual([0, `${clear.join('\n')}\nShow users as a list with name.`])
    expect(Object.keys(e.lock.words)).toEqual(['6', '7'])
  })
  test('an accepted file grows by what is added to it', () => {
    const d = new Desk(`${BASE}Get users with active equals true as active users.`, { [DELETE]: one(DELETED) })
    expect(d.run('check', 'app.given').code).toBe(1) // notes of removed users
    d.source += `\n${DELETE}`
    expect([d.fmt().code, d.run('check', 'app.given').code]).toEqual([0, 0])
    d.source += `\n${BAR}`
    expect([d.fmt().code, d.run('check', 'app.given').code]).toEqual([0, 0])
    expect(d.lock.words['7'].said).toBe(DELETE)
    // Saying it in other words can change what was accepted, and then that is said.
    const was = d.source
    d.source = was.replace('Get users with active equals true as active users.', 'only active people')
    d.answers = { 'only active people': one('Get users with active equals false as active users.') }
    expect(d.fmt()).toEqual({ code: 0, out: expect.stringContaining('Line 6 changed. It was: Get users with active equals true as active users. Now: Get users with active equals false as active users.') })
    d.source = was.replace('Get users with active equals true as active users.', 'only active people')
    d.answers = { 'only active people': one('Get users with active equals true as active users.') }
    d.source = d.source + ' '
    expect([d.fmt().code, d.source]).toEqual([0, `${was} `])
  })
})

test('--add writes it at the end, and shows the difference it makes', () => {
  const d = new Desk(BASE, { [DELETE]: one(DELETED) })
  const shown = d.fmt('--add', DELETE, '--show')
  expect([shown.code, d.source]).toEqual([0, BASE])
  expect(shown.out).toContain('A difference this makes:\n  1. user 1 is added\n  2. note 1 is added (belongs to user 1)\n  3. user 1 is removed\n  Before: that leaves')
  expect([d.fmt('--add', DELETE).code, d.source]).toEqual([0, `${BASE}\n${DELETED}\n`])
  const e = new Desk('', { 'A list of things to do': one('A todo has a title and a done flag.', 'Show todos as a list with title.') })
  expect([e.fmt('--add', 'A list of things to do').code, e.source]).toEqual([0, 'A todo has a title and a done flag.\nShow todos as a list with title.\n'])
})
test('a model is told what the files that this one uses say', () => {
  const d = new Desk(`Use users from ./people.\nA note belongs to a user.\nGiven notes from @db.notes.\n`, { [DELETE]: one(DELETED.replace('author', 'user')) })
  writeFileSync(`${d.at}/people.given`, 'A user has a name and an active flag.\nGiven users from @db.users.\nGet users with active equals true as active users.\n')
  expect([d.fmt('--add', DELETE).code, d.asked]).toEqual([0, 1])
  expect(readFileSync(`${d.at}/asked0`, 'utf8')).toContain('\n\nUsed from people.given:\nA user has a name and an active flag.\n')
  expect(d.source).toStartWith('Use users from ./people.\n') // and it stays clear, though the wish has no full stop
})
test('--add does not write what breaks a promise, unless the file broke it already', () => {
  const visit = 'A visit belongs to a user'
  const d = new Desk(`${BASE}${DELETED}\n`)
  const was = d.source
  const { code, out } = d.fmt('--add', visit)
  expect([code, d.source, d.lock]).toEqual([1, was, {}])
  expect(out).toContain('BREAKS Every visit belongs to a user that still exists.\n       1. user 1 is added')
  const both = `${visit}. Whenever a user is removed from users, remove visits with user equals that user.`
  expect(out).toContain(`given fmt app.given --add '${both}'`)
  expect([d.fmt('--add', both).code, d.source]).toEqual([0, `${was}\n${both}\n`])
  // One that nothing keeps, in clear words or in others.
  expect([d.fmt('--add', 'There are never more than 2 notes per author.').code, d.source.includes('are never')]).toEqual([1, false])
  const e = new Desk(`${BASE}${DELETED}\n`, { few: one('There are never more than 2 notes per author.') })
  const asked = e.fmt('--add', 'few')
  expect([asked.code, asked.out.includes('only promised'), asked.out]).toEqual([2, false, expect.stringContaining('Never allow more than 2 notes per author.')])
  // Notes of users who are gone were there before.
  const f = new Desk(BASE)
  expect([f.fmt('--add', 'Show users as a list with name.').code, f.added]).toEqual([0, 'Show users as a list with name.'])
  // It is found again when what holds is known already, and after what only says no.
  const g = new Desk(`${BASE}${DELETED}\n`)
  expect(g.run('check', 'app.given').code).toBe(0)
  expect([g.fmt('--add', 'Never allow more than 3 notes.').code, g.fmt('--add', 'Forget statement 6.').code, g.run('check', 'app.given').code]).toEqual([0, 1, 0])
}, 30_000)
test('says how it is used, and what is wrong with a file', () => {
  const d = new Desk('Use users from ./nowhere.\n')
  expect([d.run('fmt').code, d.fmt('--answer', 'x').code, d.fmt('--what').code, d.run('fmt', 'none.given').code]).toEqual([1, 1, 1, 1])
})

describe('what it is made of', () => {
  const run = (...args: string[]) => { const p = Bun.spawnSync([program, ...args], { stdout: 'pipe', stderr: 'pipe' }); return p.stdout.toString() + p.stderr.toString() }
  test('something first heard of as "its member" is something it has', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    const text = 'Get fines with paid equals false as unpaid fines.\nOnly add a booking when the number of unpaid fines with member equals its member is less than 1.\nA booking has a day date.\n'
    writeFileSync(`${at}/a.given`, text)
    expect(run('check', `${at}/a.given`)).toMatch(/^always The sentences finish/m)
    expect(read(text).program.things.find((t) => t.name === 'booking')!.fields.map((f) => [f.name, f.type])).toEqual([['member', 'number'], ['day', 'date']])
  })
  test('every lock file here is of the file beside it', () => {
    const kept = ['samples', 'examples'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.given.lock')).map((f) => `${d}/${f.slice(0, -5)}`))
    expect(kept.length).toBeGreaterThan(3)
    const at = `${dir()}-locks`
    for (const d of ['samples', 'examples']) Bun.spawnSync(['cp', '-r', d, `${at}-${d}`])
    for (const f of kept) expect([f, run('check', `${at}-${f}`)]).toEqual([f, expect.not.stringMatching(/ changed\. |^Gone, | is new: |means something else/m)])
  }, 60_000)
})

describe('ordinary sentences', () => {
  /** What `fmt` makes of one line that nobody tidied, held against everything the line can mean. */
  const held = (base: string, words: string): 'written' | 'asked' | 'unsettled' => {
    const { all } = ask(base, words)
    const d = new Desk(`${base}${words}\n`, {}, false)
    const { code, out } = d.fmt()
    const added = d.source.slice(base.length).trim()
    if (all.length > 1 && all.every((a) => a.says.join().startsWith('Show a header'))) { // only looks are at stake
      expect([words, code, added]).toEqual([words, 0, all[0]!.says.join('\n')])
    } else if (all.length > 1) { // it is asked, with each of them to choose from, and nothing is picked
      expect([words, code, d.source]).toEqual([words, 2, `${base}${words}\n`])
      for (const x of all.slice(0, 4)) for (const y of x.says) expect(out).toContain(y)
      return 'asked'
    }
    expect([words, code]).toEqual([words, 0])
    if (!all.length) { expect(added).toStartWith('Not settled: '); return 'unsettled' }
    // One line is written for each sentence, with the same meaning, and there it stays.
    expect(added).toBe(all[0]!.says.join('\n'))
    const now = read(d.source)
    expect(now.statements.slice(read(base).statements.length).map((x) => x.meanings.length === 1 ? x.says[0]! : `${x.words}.`)).toEqual(all[0]!.says)
    expect([words, d.fmt('--check').code]).toEqual([words, 0])
    return 'written'
  }
  for (const [list, written, asked] of [['known', 108, 12], ['aside', 49, 6], ['clarify', 21, 3], ['fresh', 23, 10]] as const)
    test(`are written in their one clear form: ${list}`, () => {
      const got = lines(list).map((x) => held(x.base, x.words))
      expect(got.filter((x) => x === 'written').length).toBeGreaterThanOrEqual(written)
      expect(got.filter((x) => x === 'asked').length).toBeGreaterThanOrEqual(asked)
    }, 120_000)
  test('are never made to be about everyone without asking', () => {
    let k = 0, asked = 0
    for (const { words } of reaching()) if (!(k++ % 131)) { const got = held(WHOSE, words); expect([words, got]).not.toEqual([words, 'written']); if (got === 'asked') asked++ }
    expect(asked).toBeGreaterThan(20)
  }, 120_000)
  test('that take two sentences become two, and the numbers of others follow', () => {
    const d = new Desk(`${BASE}Show my own notes   # mine\n${DELETED}\n`, {}, false)
    expect(d.fmt().code).toBe(0)
    expect(d.added).toBe(`Get notes with author equals me as my own notes.\nShow my own notes as a list with title, body and done.   # mine\n${DELETED}`)
    expect(d.lock.words['6'].said).toBe('Show my own notes')
    // One that was accepted as one stays one, as others may know the ones after it by their number.
    const e = new Desk(`${BASE}Show my own notes.\n${DELETED}\n`, {}, false)
    expect(e.run('check', 'app.given').code).toBe(0)
    expect([e.fmt().code, e.added]).toEqual([0, `Show my own notes.\n${DELETED}`])
  })
  test('that mean two things are asked about, even if a few of each thing are too few to tell them apart', () => {
    const d = new Desk(`${BASE}A user can have at most 9 notes\nEmails are unique\n`, {}, false)
    const { code, out } = d.fmt()
    expect([code, out]).toEqual([2, expect.stringContaining('"Emails are unique" could mean two things')])
    expect(d.fmt('--answer', '7=b', '--answer', '7=b').code).toBe(0) // and then that nothing keeps it
    expect(d.added).toContain('There is never more than 1 user per email.')
    const e = new Desk(`${BASE}There must not be more than 9 notes per user, or so\nEach user has at most 9 notes\n`, {}, false)
    expect(e.fmt()).toEqual({ code: 2, out: expect.stringContaining('"Each user has at most 9 notes" could mean two things') })
  })
})

describe('"Never allow …"', () => {
  // How it was written first, and how it is written now. Both are read, and mean the same.
  const LIMITS = ['more than 1 kept repair', 'more than 2 repairs per bike', 'repairs with cost more than 100', 'more than 3 repairs with kept equals true per bike', 'repairs that have no parts', 'repairs whose bike is not in bikes',
    'repairs where their end is before their start', 'repairs with more parts than their places', 'two repairs with the same bike that overlap', 'two repairs with the same bike and cost']
  const base = 'A bike has a name.\nA repair belongs to a bike and has a cost number, a places number, a kept flag, a start date and an end date.\nA part belongs to a repair.\nGet repairs with kept equals true as kept repairs.\n'
  const old = (x: string) => x.replaceAll('Never allow', 'Refuse anything that leaves')
  test('is how a limit is said back, and the words of before are read as the same', () => {
    for (const x of LIMITS) {
      const [now, before] = [read(`${base}Never allow ${x}.`), read(`${base}Refuse anything that leaves ${x}.`)]
      expect([x, now.statements.at(-1)!.meanings]).toEqual([x, before.statements.at(-1)!.meanings])
      expect(before.statements.at(-1)!.says[0]).toStartWith('Never allow ')
      expect(before.statements.at(-1)!.says).toEqual(now.statements.at(-1)!.says)
      expect(now.program).toEqual(before.program)
    }
  })
  test('is read however it goes on', () => {
    const spec = read(`${base}Never allow more than 4 repairs.\nInstead of statement 5, never allow more than 6 repairs.\nWhen statement 6 refuses, say "Full."`)
    expect(says(spec).slice(4)).toEqual(['Never allow more than 6 repairs.', 'When statement 6 refuses, say "Full.".'])
  })
  test('changes nothing for what was accepted, built or edited before it', () => {
    const SMALL = 'A repair has a mechanic and a cost number.\nA note has a text.\n'
    const at = join(dir(), 'x')
    mkdirSync(at, { recursive: true })
    const run = (...words: string[]) => given(words, at, { GIVEN_SOLVER: 'none' })
    const [app, lock, made] = [join(at, 'app.given'), join(at, 'app.given.lock'), join(at, 'made/rules/s003.sql')]
    const mark = (x: string) => new Bun.CryptoHasher('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16)
    writeFileSync(app, old(`${SMALL}Never allow more than 2 repairs per mechanic.\n`))
    const build = () => run('build', 'app.given', '--to', 'sqlite', '--out', 'made', '--upto', '1')
    expect(build().code).toBe(0)
    const accepted = JSON.parse(readFileSync(lock, 'utf8')).statements
    // What a Given that wrote the words of before left behind.
    const [now, before] = [readFileSync(made, 'utf8'), old(readFileSync(made, 'utf8'))]
    expect(now).toStartWith('-- Never allow more than 2 repairs per mechanic.')
    writeFileSync(made, before)
    writeFileSync(lock, readFileSync(lock, 'utf8').replace(mark(now), mark(before)))
    const again = build()
    expect([again.code, again.out]).toEqual([0, expect.stringContaining('sqlite: 0 written')])
    expect(again.out).not.toContain('edited by hand')
    expect(readFileSync(made, 'utf8')).toBe(before)
    // Somebody's own edit is still theirs.
    writeFileSync(made, `${before}-- mine\n`)
    expect(build().out).toContain('left alone rules/s003.sql: it was edited by hand')
    // And making the sentences clear is not a change of what was accepted.
    expect(run('fmt', 'app.given').code).toBe(0)
    expect(readFileSync(app, 'utf8')).toBe(`${SMALL}Never allow more than 2 repairs per mechanic.\n`)
    expect(build().out).toContain('sqlite: 0 written')
    expect(JSON.parse(readFileSync(lock, 'utf8')).statements).toEqual(accepted)
  })
})

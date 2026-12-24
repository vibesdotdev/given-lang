// What a thing has, called by more than one word: "A guest has a full name."
import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, given, lift, read, readIn, ReadError, says, type Spec } from './given'
import { dir, files, lock, prepared } from './helpers'
import { KINDS } from './texts'

/** As people write it, and not only in the clear form. */
const loose = (text: string) => readIn({ '/x/app.given': text })
const said = (text: string) => says(loose(text)).at(-1)!
const why = (text: string) => { try { return `it was read as ${said(text)}` } catch (e) { if (!(e instanceof ReadError)) throw e; return `${e.message}\n${e.hint}` } }
const GUEST = 'A guest has a full name, a phone number text, a birth date, a shoe size number, a home town of ghent or rome and a very shy flag.\n'

describe('saying what there is', () => {
  for (const x of ['A guest has a full name.', 'A guest has a full name and a street address.', 'A guest has a shoe size number and a very shy flag.', 'A guest has a birth date date.', 'A guest has a phone number text.',
    'A guest has a home town of ghent or rome.', 'A guest has a number plate.', 'A guest has a limit number, a due date and a phone number.', 'A visit belongs to a guest as main guest and belongs to a guest as second guest.'])
    test(x, () => expect(said(x)).toBe(x))
  test('and what the kind is', () => {
    const kinds = (x: string) => Object.fromEntries(read(x).program.things[0]!.fields.map((f) => [f.name, f.type]))
    expect(kinds(GUEST)).toEqual({ 'full-name': 'text', 'phone-number': 'text', birth: 'date', 'shoe-size': 'number', 'home-town': 'choice', 'very-shy': 'flag' })
    expect(kinds('A guest has a limit number, a due date and a phone number.')).toEqual({ limit: 'number', due: 'date', phone: 'number' }) // as they always were
  })
  for (const [x, y] of [['Every guest has a first name and a last name.', 'A guest has a first name and a last name.'], ['Guests have a full name.', 'A guest has a full name.'], ['A guest is very shy or not.', 'A guest has a very shy flag.'],
    ['A guest has a note text.', 'A guest has a note.'], ['A guest has a full-name.', 'A guest has a full-name.']]) test(x!, () => expect(said(x!)).toBe(y!))
})

describe('saying something about it', () => {
  for (const [x, y] of [
    ['Show guests as a list with full name as the title and birth date, sorted by full name.', 'Show guests as a list with full name as the title and birth, sorted by full name.'],
    ['Show guests as a list with full name, highest shoe size first.'],
    ['Show a form to add a guest with a full name and a phone number.', 'Show a form to add a guest with full name and phone number.'],
    ['Never allow guests whose full name is empty.', 'Never allow guests with full name equals empty.'],
    ['Never allow guests whose shoe size is more than 60.'],
    ['Never allow more than 1 guest per phone number.'],
    ['Get guests that are very shy as very shy guests.', 'Get guests with very shy equals true as very shy guests.'],
    ['Get guests whose home town is rome as romans.', 'Get guests with home town equals "rome" as romans.'],
    ['Each guest has a checkbox for very shy.', 'Each guest in guests has a checkbox for very shy.'],
    ['Each guest has a "Hide" button to mark that guest as very shy.', 'Each guest in guests has a "Hide" button to set very shy of that guest to true.'],
    ['Whenever a guest becomes very shy, set full name of that guest to "full name".', 'Whenever a guest is added to guests with very shy equals true, set full name of that guest to "full name".'],
    ["Only change a guest's full name when it is very shy.", 'Only change full name of a guest when its very shy equals true.'],
    ['Never show the phone number of a guest.'],
    ['For example, add a guest with full name equals "a", then there is 1 guest with full name equals "a".'],
    ['Show guests as a list with full-name.', 'Show guests as a list with full name.'],
  ]) test(x!, () => expect(said(GUEST + x)).toBe(y ?? x!))
  test('by what belongs to it, and what can be looked for', () => {
    const list = `${GUEST}A visit belongs to a guest as main guest.\nShow guests as a list with full name.\n`
    expect(said(`${list}Let people search guests by full name.`)).toBe('Show a search box for guests by full name.')
    expect(said(`${list}Let people sort guests by full name and birth date.`)).toBe('Show a way to sort guests by full name and birth.')
    expect(said(`${list}Show a form to change a guest with full name and home town.`)).toBe('Show a form to change a guest with full name and home town.')
    expect(said(`${list}Let people filter guests by home town.`)).toBe('Show a filter for guests by home town.')
    expect(said(`${list}Whenever a visit is added, set full name of its main guest to "x".`)).toBe('Whenever a visit is added to visits, set full name of that visit\'s main guest to "x".')
    expect(said(`${list}Never allow more than 2 visits per main guest.`)).toBe('Never allow more than 2 visits per main guest.')
  })
  test('a set that has the same words in its name is still that set', () => {
    const s = `${GUEST}Get guests whose full name is empty as full name guests.\nShow full name guests as a list with full name.`
    expect(read(s).statements[2]!.meanings[0]).toMatchObject({ kind: 'show', set: 'full name guests' })
    expect(said(s)).toBe('Show full name guests as a list with full name.')
  })
  test('a due date is a date, also where something else has a "due date" of its own', () => {
    const s = read('A box has a due date text.\nA task has a due date.')
    expect(s.program.things.map((t) => t.fields[0])).toMatchObject([{ name: 'due-date', type: 'text' }, { name: 'due', type: 'date' }])
  })
})

describe('what can not be read says what helps', () => {
  for (const [x, ...parts] of [
    ['A guest has a unique email.', 'is a rule about it', 'Never allow more than 1 guest per email.'],
    ['A guest has a unique email address.', 'Never allow more than 1 guest per email address.'],
    ['A guest has a required email.', 'Never allow guests whose email is empty.'],
    ['A guest has a date of birth.', `can't have "of"`, 'a birth date'],
    ['A guest has a bike number plate.', 'one thing that a guest has, or two', 'a bike-number-plate', 'a bike number and a plate'],
    ['A guest has a bike a problem.', 'Put "and" or a comma between'],
    ['A trip belongs to a guest and has a guest number.', 'the guest of a trip is already a guest', 'a guest number text'],
    [`${GUEST}Get guests that are very shy as "https://example.com/a.png" guests.`, "has a sign that a name can't have"],
    ['A guest has a name for each host.', '"for" is a word that holds a sentence together'],
    ['Show guests as a list with full name.', 'A guest has a full name.', 'before this one'],
    [`${GUEST}Show guests as a list with last name.`, 'a guest has no "last name"', 'A guest has a last name.', 'It has: full name, phone number'],
    [`${GUEST}Each guest has a page at "/guests/" followed by its full name.`, 'Never allow more than 1 guest per full name.'],
  ]) test(x!.split('\n').at(-1)!, () => { for (const p of parts) expect(why(x!)).toContain(p); expect(why(x!)).not.toContain('user as author') })
})

test('a number that is only written down is said to lose its 0, and a text is not', () => {
  const d = dir()
  mkdirSync(d, { recursive: true })
  const check = (text: string) => { writeFileSync(join(d, 'app.given'), text); return given(['check', 'app.given'], d).out }
  expect(check('A guest has a phone number.')).toContain('0612 is kept as 612. To keep it as it is typed, say "a phone number text" instead of "a phone number".')
  expect(check('A guest has a phone number text, a table number and a phone.')).not.toContain('careful')
  expect(check('A room has a number of seats.')).toContain('can only be "seats"')
})

/** Every name of something that is there, made longer. */
const longer = (text: string, name: string, by: string) => text.split('"').map((part, i) => (i % 2 ? part : part.replace(new RegExp(`(?<![\\w-./@])${name}(?![\\w-])`, 'g'), `${by}${name}`))).join('"')
const alone = (x: unknown) => JSON.stringify(x).replaceAll('-', ' ')
test('samples mean the same with "full name" as with "full-name"', () => {
  let many = 0
  const all = [KINDS, ...readdirSync('samples').filter((f) => f.endsWith('.given')).map((f) => readFileSync(`samples/${f}`, 'utf8'))]
  for (const text of all) {
    let spec: Spec
    try { spec = read(text) } catch { continue }
    const taken = new Set(spec.program.things.flatMap((t) => [t.name, t.set, ...t.fields.flatMap((f) => f.options ?? [])]))
    for (const name of new Set(spec.program.things.flatMap((t) => t.fields.filter((f) => f.type !== 'ref' && !taken.has(f.name) && !f.name.includes('-')).map((f) => f.name)))) {
      let one: Spec
      try { one = read(longer(text, name, 'very-')) } catch { continue } // where the word is something else too
      const other = read(longer(text, name, 'very '))
      expect([name, alone(other.statements.map((s) => s.meanings))]).toEqual([name, alone(one.statements.map((s) => s.meanings))])
      const back = says(other)
      expect([name, says(read(back.join('\n')))]).toEqual([name, back])
      many++
    }
  }
  expect(many).toBeGreaterThan(20)
}, 60_000)

describe('built', () => {
  const APP = `${GUEST}Given guests from @db.guests.
Never allow more than 1 guest per full name.
Never allow guests whose shoe size is more than 60.
Show a form to add a guest with full name, phone number and shoe size.
Show guests as a list with full name and phone number, sorted by full name.`
  for (const to of ['typescript', 'svelte', 'blood', 'sqlite', 'postgres', 'mysql'])
    test(to, () => {
      const [one, other] = [dir(), dir()]
      const text = to === 'svelte' ? APP.replace(/Given guests.*\n/, '') : APP
      build(read(text), to, one, lock(), 1)
      build(read(text.replaceAll('full name', 'full-name').replaceAll('phone number', 'phone-number').replaceAll('shoe size', 'shoe-size').replaceAll('home town', 'home-town').replaceAll('very shy', 'very-shy').replace('phone-number text', 'phone-number')), to, other, lock(), 1)
      const plain = (d: string) => Object.fromEntries(Object.entries(files(d)).map(([f, x]) => [f, x.replace(/\b(full|phone|shoe|home|very)[- ](name|number|size|town|shy)\b/g, '$1 $2').replaceAll('number text', 'number')]))
      expect(plain(one)).toEqual(plain(other)) // only what is said about it differs
      if (to === 'svelte') expect(Object.values(files(one)).join()).toContain('Full name')
    }, 60_000)
  test('a database keeps the 0, and refuses in the same words', () => {
    const db: Database = prepared(APP, undefined, '--rules')
    for (const x of ['recursive_triggers', 'foreign_keys']) db.run(`PRAGMA ${x} = ON`)
    db.run(`INSERT INTO guests ("full-name", "phone-number") VALUES ('Ann', '0612')`)
    expect(db.query('SELECT "phone-number" AS n FROM guests').get()).toEqual({ n: '0612' })
    expect(() => db.run(`INSERT INTO guests ("full-name") VALUES ('Ann')`)).toThrow('full name')
  })
  test('comes back from code', async () => {
    const d = dir()
    const spec = read(`${GUEST}Never allow guests whose shoe size is more than 60.\nGet guests that are very shy as shy guests.\nShow shy guests as a list with full name.`)
    build(spec, 'svelte', d, lock(), 1)
    const back = lift(Object.entries(files(d)).filter(([f]) => !/(^|\/)(given|day|store|page)\.ts$/.test(f)).map(([path, text]) => ({ path, text })))
    expect(back.sentences.sort()).toEqual(says(spec).sort())
  })
})

describe('a sentence that ends in a quoted one', () => {
  const START = 'A guest has a name.\nNever allow more than 4 guests.\n'
  const written = (text: string) => { const d = dir(); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'app.given'), START + text); const r = given(['fmt', 'app.given'], d, { GIVEN_COMMAND: '' }); return [r.code, readFileSync(join(d, 'app.given'), 'utf8').slice(START.length)] }
  test('gets no second full stop', () => {
    expect(written('when statement 2 refuses say "The table is full."\n')).toEqual([0, 'When statement 2 refuses, say "The table is full."\n'])
    expect(written('when statement 2 refuses say "Full!" # sorry\nshow "Really?"\nshow guests as a list with name\n')).toEqual([0, 'When statement 2 refuses, say "Full!" # sorry\nShow "Really?"\nShow guests as a list with name.\n'])
    expect(written('when statement 2 refuses say "Full"\n')).toEqual([0, 'When statement 2 refuses, say "Full".\n'])
  })
  test('can still have one, and stays as it is', () => expect(written('When statement 2 refuses, say "Full.".\nShow "Hi.".\n')).toEqual([0, 'When statement 2 refuses, say "Full.".\nShow "Hi.".\n']))
  test('and one that goes on after it on the next line goes on', () => {
    expect(read(`${START}Each guest has a "Really?"\nbutton to remove that guest.`).statements).toHaveLength(3)
    expect(read(`${START}Show "Hello."\nShow "What now?" # a note\n\nShow guests as a list with name.`).statements).toHaveLength(5)
  })
})

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { ask as asked, FORMS as every, read, type ReadError, sentences } from './given'
import { inFiles, joined, program, reaching, scrambled, WHOSE, worked, type Files } from './random'
import { ask, how, lines, type How } from './ways/score'

/** What the clear form alone makes of it: each meaning, said back. */
const clear = (text: string): string[] => read(text).statements.flatMap((s) => s.says)
const PEOPLE = 'A user has a name, an email, an active flag and an admin flag.\nA note has a title and a done flag and belongs to a user as author.\n'
const ME = `${PEOPLE}Given the signed-in user as me.\n`

const FORMS = every.slice(0, -1) // without the one that is not settled

describe('the lists of ordinary sentences', () => {
  // How many of each have to be read, or asked about, as they should be. No other may be read as something else.
  for (const [list, enough] of [['known', 120], ['aside', 53], ['clarify', 24], ['fresh', 33], ['shared', 7]] as const)
    test(list, () => {
      const tally: Record<How, number> = { right: 0, asked: 0, refused: 0, fairly: 0, WRONG: 0 }
      const wrong: string[] = []
      for (const x of lines(list)) {
        const r = ask(x.base, x.words)
        const h = how(x, r)
        tally[h]++
        if (h === 'WRONG') wrong.push(x.words)
        // Whatever it was read as is in the clear form, and reads back as itself.
        const before = clear(x.base).length
        for (const a of r.all) expect(clear(`${x.base}${a.says.join(' ')}`).slice(before)).toEqual(a.says)
        for (const n of r.near) expect(clear(`${x.base}${n}`).slice(before)).toEqual([n])
        expect(r.near.length).toBeLessThan(3)
      }
      expect(wrong).toEqual([])
      expect(tally.right + tally.asked).toBeGreaterThanOrEqual(enough)
    }, 60_000)
})

const theirs = (files: Files, path: string, only: { clear?: true } = {}) => JSON.stringify(asked({ ask: 'read', ...only, path, files: Object.entries(files).map(([path, text]) => ({ path, text })) }))
test('what the clear form reads is read as it was', () => {
  let read_ = 0
  const same = (files: Files, path = Object.keys(files)[0]!) => {
    const was = theirs(files, path, { clear: true })
    if (was.startsWith('{"trouble"')) return
    read_++
    expect(theirs(files, path)).toBe(was)
  }
  const samples = [...new Bun.Glob('samples/*.given').scanSync('.'), ...new Bun.Glob('examples/*.given').scanSync('.')].sort()
  for (const f of samples) same({ [`/x/${f}`]: readFileSync(f, 'utf8') })
  expect(read_).toBe(samples.length - 2) // two samples are there to be refused
  same({ '/x/forms.given': FORMS.slice(0, -3).join('\n') })
  same(joined(inFiles))
  for (let i = 0; i < 100; i++) { same({ '/x/a.given': program(i) }); same({ '/x/a.given': worked(i) }) }
  expect(read_).toBe(samples.length - 2 + 202)
  const texts = samples.map((f) => sentences(readFileSync(f, 'utf8'))).concat([FORMS.slice(0, -3)])
  for (const lines of scrambled(texts, 23, 1000)) same({ '/x/a.given': lines.join('\n') })
}, 600_000) // 4 s of processor time. The limits here have room for a machine that is busy

describe('a sentence that could mean two things', () => {
  test('is not read, and both are given', () => {
    const two = ask(ME, "Users who aren't active can't add notes")
    expect(two.all).toEqual([
      { says: ['Only add a note when I am active.'], by: 'It depends on who is asking' },
      { says: ["Only add a note when its author's active equals true."], by: 'It depends on whose note it is' },
    ])
    const at = theirs({ '/x/a.given': `${ME}Users who aren't active can't add notes.` }, '/x/a.given')
    const { trouble } = JSON.parse(at) as { trouble: ReadError }
    expect(trouble.message).toBe('this could mean two things')
    for (const a of two.all) expect(trouble.hint).toContain(a.says[0]!)
  })
  test('a rule and a promise', () => {
    const says = (words: string) => ask(PEOPLE, words).all.map((a) => a.says.join(' '))
    const [rule, promise] = ['Refuse anything that leaves more than 1 user per email.', 'There is never more than 1 user per email.']
    expect(says('Emails are unique')).toEqual([rule!, promise!])
    expect(says('Emails must be unique')).toEqual([rule!])
    expect(says('There is never more than one user per email')).toEqual([promise!])
  })
})

test('what nothing can say is told in plain words, and what is close is offered', () => {
  expect(ask(ME, 'Only admins can see notes').all).toMatchObject([{ says: ['Only show a note when I am admin.'] }])
  expect(ask(ME, 'Admins can delete notes').trouble!.message).toContain('this changes nothing')
  expect(ask(ME, 'A user that wrote something can never be deleted').near).toEqual([])
  expect(ask(ME, 'A user with their notes in here is not to be deleted by anyone ever, only kept').near).toContain('Only remove a user when it has no notes.')
  const r = ask(ME, 'The page should look modern and fresh')
  expect([r.all, r.near]).toEqual([[], []])
})

test('where things go can be said in many ways', () => {
  const base = `${PEOPLE}The page is called "Notes".\nGet the number of notes as all of them.\nShow all of them.\nShow users as a list with name.\nShow a form to add a note with title.\nShow notes as a list with title.\nShow a "Help" link to "/help".\nShow a "Clear" button to remove notes.\n`
  const all = (words: string, more = '') => ask(`${base}${more}`, words).all.map((a) => a.says.join(' '))
  const HEADER = 'Show a header at the top.\n'
  const bars = ['Show a header at the top.', 'Show a header that stays at the top.']
  for (const x of ['It should show a header bar at the top of the screen', 'There should be a header at the top', 'The page needs a header bar', "I want a header with the page's name"]) expect([x, all(x)]).toEqual([x, bars])
  for (const x of ['Show a sticky header', 'The page should have a header that stays at the top when I scroll', 'There should be a header that is always visible']) expect([x, all(x)]).toEqual([x, [bars[1]!]])
  const same: [string, string[]][] = [
    ['Put notes below the form to add a note.', ['The notes should be below the form', 'The note form goes above the notes', 'Show the list of notes underneath the form']],
    ['Put users and notes beside each other.', ['Users and notes should be side by side', 'The notes should be next to the users', 'Put the users to the left of the notes', 'Show notes to the right of the users']],
    ['Put the "Help" link and the "Clear" button in the header.', ['The "Help" link and the "Clear" button should be in the header', 'Show the "Help" link and the "Clear" button in the header bar']],
    ['Show a "Site" link to "https://example.com".', ['Show a link to "https://example.com" called "Site"']],
    ['Show links to the sections.', ['There should be a navigation bar', 'Show a nav menu']],
  ]
  for (const [is, said] of same) for (const x of said) expect([x, ...all(x, HEADER)]).toEqual([x, is])
  for (const x of ['The header should be blue', 'Put users in a nice place', 'The notes should be next to the cats', 'Show a footer', 'Notes should be next']) expect([x, all(x, HEADER)]).toEqual([x, []])
})

test('conditions follow a link', () => {
  const base = `${PEOPLE}A session belongs to a user.\n`
  for (const start of ['There are never', 'Refuse anything that leaves'])
    expect(ask(base, `${start} sessions whose user is not active`).all.map((a) => a.says)).toEqual([[`${start} sessions where their user's active equals false.`]])
})

test('a word that is known in one place is known in the others', () => {
  const base = 'A member has a name, an email and an active flag.\nA room has a name, a size number and an open flag.\nA booking has a paid flag and a price number and belongs to a member and belongs to a room.\n'
  const all = (words: string) => ask(base, words).all.map((a) => a.says.join(' '))
  const same: [string, string[]][] = [
    ["Only add a booking when its room's open equals true.", ["You can't book a closed room", "A room can't be booked if it is closed", 'Rooms can only be booked when they are open']],
    ["Whenever a booking is added to bookings, set open of that booking's room to false.", ['When a member books a room, close it', 'When a room is booked, close it', 'Booking a room closes it', 'Rooms close when they are booked']],
    ['Whenever a member is removed from members, remove bookings with member equals that member.', ['When a member leaves, their bookings go too', 'When a member goes, so do their bookings', 'Deleting a member cancels all of their bookings']],
    ['Refuse anything that leaves more than 3 bookings per member.', ['Members are limited to 3 bookings each', 'Members can have 3 bookings at most', "A member can't book more than 3 rooms"]],
    ['Refuse anything that leaves more than 1 booking per room.', ['A room can only be booked once', "A room can't be booked twice"]],
    ['Refuse anything that leaves more than 1 member per email.', ['Each email can only be used once', "An email can't be used more than once", "Two members can't share an email"]],
    ['Show bookings as a list with paid and price, highest price first.', ['Show the bookings, most expensive first', 'Show the most expensive bookings first']],
  ]
  for (const [is, said] of same) for (const x of said) expect([x, ...all(x)]).toEqual([x, is])
  const why = (words: string) => ask(base, words).trouble?.message
  expect(why('Show the rooms, most expensive first')).toBe('a room has no number that says how expensive it is')
  expect(why('There must always be at least one active member')).toBe('sentences can say that there are never too many, but not that there are always enough')
})

describe('what is done to others', () => {
  // By what it means: does each effect go by the one that the sentence is about?
  const everyones = (says: string[], of: string) => !says.join(' ').split(/, (?=remove|set|increase|decrease)/).slice(1).join(' ').includes(`that ${of}`)
  test('is never read as everyone\'s without asking', () => {
    const silent: string[] = [], refused: string[] = []
    let asked = 0
    for (const { words, of } of reaching()) {
      const { all } = ask(WHOSE, words)
      if (!all.length) refused.push(words)
      else if (all.length === 1 || !all.some((x) => everyones(x.says, of)) || !all.some((x) => !everyones(x.says, of))) silent.push(words)
      else asked++
    }
    expect(silent).toEqual([])
    expect(asked).toBeGreaterThan(4600)
  }, 600_000) // 26 s of processor time
  test('is all of them when it says so', () => {
    const odd: string[] = []
    let read_ = 0, k = 0
    for (const { words, of } of reaching('all ')) {
      if (k++ % 7) continue
      const { all } = ask(WHOSE, words)
      if (all.length > 1 || (all.length && !everyones(all[0]!.says, of))) odd.push(words)
      read_ += all.length
    }
    expect(odd).toEqual([])
    expect(read_).toBeGreaterThan(600)
  }, 600_000)
  test('is what the clear form says it is', () => {
    for (const x of ['remove bookings', 'remove open bookings', 'set paid of bookings to false', 'remove bookings with paid equals true', 'remove bookings with member equals that member']) {
      const words = `Whenever a member is removed from members, ${x}`
      expect(ask(WHOSE, words)).toMatchObject({ clear: true, all: [{ says: [`${words}.`] }] })
    }
    // "All" of one of them says nothing about the others.
    expect(ask(WHOSE, 'When a member leaves, delete all bookings and close rooms').all.map((x) => x.says[0])).toEqual([
      'Whenever a member is removed from members, remove bookings and set open of rooms with host equals that member to false.',
      'Whenever a member is removed from members, remove bookings and set open of rooms to false.',
    ])
  })
})

test('who may do something is not what there may be', () => {
  expect(ask(WHOSE, 'Nobody without an email can book').all.map((x) => x.says.at(-1))).toEqual(['Only add a booking when my email is not empty.', "Only add a booking when its member's email is not empty."])
  expect(ask(WHOSE, 'Mark the member as inactive when their last booking is removed').near).toEqual([])
  expect(ask(WHOSE, 'Nobody can book without an email').near).toEqual(["Only add a booking when its member's email is not empty."])
})

test('one of them is never read as all of them, however it is said', () => {
  const base = 'A member has a name.\nA room has a name.\nA booking belongs to a member and belongs to a room.\nA task belongs to a member as owner and belongs to a member as reviewer.\n'
  const all = (words: string) => ask(base, words).all.map((a) => a.says.join(' '))
  const one = ["Whenever a booking is removed from bookings, remove that booking's member."]
  for (const x of ['Whenever a booking is deleted, delete the member', 'When a booking gets cancelled, delete the member', 'Deleting a booking deletes the member', 'If someone deletes a booking, the member is deleted']) expect(all(x)).toEqual(one)
  for (const x of ['Whenever a task is removed, delete the member', 'When a task goes, delete the member']) expect(all(x)).toEqual(["Whenever a task is removed from tasks, remove that task's owner.", "Whenever a task is removed from tasks, remove that task's reviewer."])
  for (const x of ['Whenever a member is removed, delete the booking', 'When a member leaves, delete the booking']) expect(all(x)).toEqual(['Whenever a member is removed from members, remove bookings with member equals that member.', 'Whenever a member is removed from members, remove bookings.'])
  for (const x of ['Whenever a member is removed, delete the room', 'When a member leaves, delete the room', 'Every hour, delete the room']) expect(all(x)).toEqual([])
  expect(all('Whenever a booking is removed, remove all members')).toEqual(['Whenever a booking is removed from bookings, remove members.'])
})

test('what looks like something it is not', () => {
  // Each of these was once read as something else than it says.
  const all = (words: string) => ask(ME, words).all.map((a) => a.says.join(' '))
  for (const x of ['Some users are active', 'Delete a user when their notes are done', 'Users can have at most 5 notes and 10 notes', 'When every note is done, delete the user']) expect(all(x)).toEqual([])
  expect(all('Users can only delete notes they wrote')).toEqual(['Only remove a note when its author equals me.'])
  expect(all('Admins must be active')).toEqual(['Refuse anything that leaves users with admin equals true and active equals false.'])
})

test('numbers and nouns agree, however they were written', () => {
  const said = (words: string) => clear(`${PEOPLE}${words}`).at(-1)
  for (const x of ['There are never more than 1 notes per author.', 'There is never more than 1 note per author.']) expect(said(x)).toBe('There is never more than 1 note per author.')
  for (const x of ['For example, add a user, then there is 1 users.', 'For example, add a user, then there is 1 user.']) expect(said(x)).toBe('For example, add a user, then there is 1 user.')
  expect(said('There are never more than 2 notes per author.')).toBe('There are never more than 2 notes per author.')
})

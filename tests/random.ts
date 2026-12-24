/** A random but readable program, the same one every time for a given seed. */
export const program = (seed: number): string => {
  let x = seed * 2654435761 + 1
  const pick = <T>(xs: T[]): T => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return xs[x % xs.length]! }
  const event = () => pick(['a user is added', 'a user is removed', 'a user is removed from active users', 'a user becomes active', 'a user stops being late', 'a user becomes not late'])
  const effect = () => pick(["remove that user's sessions", 'add a session with user equals that user', 'mark that user as late', 'mark that user as not active', 'remove users with late equals true', 'mark sessions with user equals that user as old', 'remove that user'])
  const iff = () => pick(['', '', ', if its late is true', ', if its id is in active users'])
  const more = Array.from({ length: 1 + (seed % 3) }, () => `Whenever ${event()}${iff()}, ${effect()}${pick(['', ` and ${effect()}`])}.`)
  more.push(pick(['Whenever a session is added, mark that session\'s user as active.', 'Whenever a session is removed, mark that session\'s user as late.', 'Only add a session when its user is in active users.', 'Only remove a user when it is not late.']))
  return ['A user has an active flag and a late flag.', 'A session belongs to a user and has an old flag.', 'Get users with active equals true as active users.', ...more].join('\n')
}

/** The same, with conditions and amounts that are worked out from other things. */
export const worked = (seed: number): string => {
  let x = seed * 2654435761 + 7
  const pick = <T>(xs: T[]): T => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return xs[x % xs.length]! }
  const how = () => pick(['more than', 'less than', 'at least', 'at most', 'not', ''])
  const amount = (whose: string) => pick([`${whose} cost`, `${whose} room's size`, `${whose} room's owner's age`, `the number of bookings with room equals ${whose} room`, `the number of all open rooms`, '2', 'my age'])
  const sum = (whose: string) => { const a = amount(whose); return pick([a, a, `${a} plus ${amount(whose)}`, `${a} times 2`, `${a} minus ${amount(whose)} times 2`, `${a} plus 1`]) }
  const worth = (whose: string) => { let s = sum(whose); while (/^\d+$/.test(s)) s = sum(whose); return s }
  const about = (whose: string) => pick([
    () => `the number of bookings with room equals ${whose} room is ${how()} ${pick(['1', '2'])}`,
    () => `${whose} room's size times ${pick(['1', '2'])} is ${how()} ${sum(whose)}`,
    () => `${whose} room's size is divisible by ${pick(['2', '3'])}`,
    () => `${whose} cost is ${how()} ${worth(whose)}`,
    () => `there is ${pick(['another', 'no other'])} booking with room equals ${whose} room and cost is ${how()} ${whose} cost`,
    () => `there is ${pick(['a', 'no'])} room with owner equals ${whose} room's owner and size is ${how()} ${worth(whose)}`,
    () => `${whose} room is ${pick(['', 'not '])}in open rooms`,
    () => `${whose} room's owner is ${pick(['', 'not '])}me`,
    () => `my age is ${how()} ${worth(whose)}`,
  ])()
  const asks = /\b(my|me)\b/
  const plain = (make: () => string) => { let s = make(); while (asks.test(s)) s = make(); return s }
  const lines = [
    `Get bookings where ${plain(() => about('their'))} as odd bookings.`,
    `Only ${pick(['add', 'remove', 'change'])} a booking when ${about('its')} and ${about('its')}.`,
    `Whenever a booking is ${pick(['added', 'removed', 'added to odd bookings'])}${pick(['', `, if ${plain(() => about('its'))}`])}, ${pick([
      () => `set size of that booking's room to ${plain(() => worth("that booking's"))}`,
      () => `decrease cost of odd bookings by ${plain(() => worth("that booking's"))}`,
      () => `remove bookings with room equals that booking's room and ${plain(() => about('their'))}`,
      () => `set cost of odd bookings to ${plain(() => worth('their'))}`,
      () => `add a booking with room equals that booking's room and cost equals ${plain(() => worth("that booking's"))}`,
    ])()}.`,
    `Refuse anything that leaves ${pick(['odd bookings', 'bookings'])} where ${plain(() => about('their'))}.`,
  ]
  return ['A user has an age number.', 'A room has a size number and an open flag and belongs to a user as owner.', 'A booking belongs to a room and has a cost number.', 'Given the signed-in user as me.', 'Get rooms with open equals true as open rooms.', 'Whenever a user is removed, remove rooms with owner equals that user.', 'Whenever a room is removed, remove bookings with room equals that room.', ...lines].join('\n').replaceAll('  ', ' ')
}

/** Code with a few words of it taken out, swapped or changed, as someone would leave it halfway. */
export const spoiled = (code: string, seed: number): string => {
  let x = (seed * 2654435761 + 5) >>> 0
  const pick = <T>(xs: T[]): T => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return xs[x % xs.length]! }
  const SIGNS = ['===', '!==', '>', '<', '>=', '&&', '||', '+', '-', '*', '%', '??']
  const parts = code.match(/\s+|\w+|===|!==|=>|\.\.\.|&&|\|\||[-+]=|\+\+|--|[^\w\s]/g)!
  const where = (test: (t: string) => boolean) => parts.flatMap((t, i) => (test(t) ? [i] : []))
  for (let left = pick([1, 1, 2, 3]); left > 0; left--) {
    const [any, word, sign] = [where((t) => !/^\s/.test(t)), where((t) => /^\w/.test(t)), where((t) => SIGNS.includes(t))]
    pick([
      () => { parts[pick(any)] = '' },
      () => { parts[pick(word)] = parts[pick(word)]! },
      () => { parts[pick(word)] = pick(['0', '1', '2.5', '"a"', 'true', 'false', 'id', 'null', 'me']) },
      () => { if (sign.length) parts[pick(sign)] = pick(SIGNS) },
      () => { const breaks = where((t) => t.includes('\n')); const at = pick(breaks); const next = breaks.find((i) => i > at) ?? parts.length; parts.splice(at, next - at) },
    ])()
  }
  return parts.join('')
}
type UpTo = (n: number) => number
const drawn = (seed: number): UpTo => { let s = seed; return (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) } }
const ODD = ['and', 'or', 'not', 'their', 'its', 'that', 'is', 'my', '0', '1.5', '99999999999999999999', '2026-02-30', '2026-12-23', 'empty', '"', ',', '.', 'é', '’s', 'constructor', 'id', 'number of', 'because', '-3', 'another', 'plus', 'times', 'divisible by 3']
/** One text with a word or two taken out, put in, swapped or changed, or a sentence said again instead of another. */
function odd(text: string[], words: string[], upTo: UpTo): string[] {
  const lines = [...text]
  for (let j = 1 + upTo(2); j; j--) {
    const at = upTo(lines.length), w = lines[at]!.split(' '), i = upTo(w.length), how = upTo(5)
    if (how === 0) w.splice(i, 1)
    else if (how === 1) w.splice(i, 0, words[upTo(words.length)]!)
    else if (how === 2) w[i] = words[upTo(words.length)]!
    else if (how === 3) [w[i], w[(i + 1) % w.length]] = [w[(i + 1) % w.length]!, w[i]!]
    else lines.push(`Instead of statement ${1 + upTo(lines.length)}, ${lines[upTo(lines.length)]}`)
    lines[at] = w.join(' ')
  }
  return lines
}
const wordsOf = (lines: string[]) => [...new Set(lines.flatMap((x) => x.split(' ')))].concat(ODD)
/** Texts that are nearly right, the same ones every time, as long as nobody adds a text or changes one: then they are all others. tests/kept has these. */
export function* scrambled(texts: string[][], seed: number, count: number): Generator<string[]> {
  const upTo = drawn(seed), words = wordsOf(texts.flat())
  for (let k = 0; k < count; k++) yield odd(texts[upTo(texts.length)]!, words, upTo)
}
/** So many of each text, drawn from that text alone. A new sample adds its own, and those of the others stay what they were, so what was tried yesterday is tried today. */
export function* each(texts: string[][], seed: number, many: number): Generator<string[]> {
  for (const text of texts) {
    let from = seed
    for (const c of text.join('\n')) from = (Math.imul(from, 31) + c.codePointAt(0)!) >>> 0
    const upTo = drawn(from % 2147483648), words = wordsOf(text)
    for (let k = 0; k < many; k++) yield odd(text, words, upTo)
  }
}

/** The same program some time later: sentences replaced by others or taken out, again and again. Not all of these can be read. */
export const amended = (lines: string[], seed: number, times: number, reads: (text: string) => boolean): string[] => {
  let s = seed
  const upTo = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
  let out = [...lines]
  for (let k = 0; k < times; k++) {
    const next = lines[upTo(lines.length)]!, n = 1 + upTo(out.length)
    const more = [...out, [`Forget statement ${n}.`, next, `Instead of statement ${n}, ${next}`, `Instead of statement ${n}, ${out[n - 1]!.replace(/^Instead of statement \d+, /, '')}`][upTo(4)]!]
    if (reads(more.join('\n'))) out = more
  }
  return out
}

export type Files = Record<string, string>
/** A program in three files that use each other. */
export const inFiles: Record<string, string[]> = {
  '/x/main.given': ['Use everything from ./lib/people.', 'Use orders and big orders from ./lib/shop.given.', 'A visit belongs to a user.', 'A user has a city.', 'Refuse anything that would break statement 7 of people.', 'Show people here.', 'Show big orders as a list with total and user, highest total first.', 'Whenever an order is added, add a visit with user equals that order\'s user.', 'Each user in active users has a "Go" button to remove that user\'s visits.'],
  '/x/lib/people.given': ['A user has a name and an active flag and an age number.', 'Given the signed-in user as me.', 'Given user with id equals 4 as Root.', 'Get users with active equals true as active users.', 'Get the number of active users as people here.', 'Never remove Root.', 'There are never more than 3 active users.'],
  '/x/lib/shop.given': ['Use users and Root from ./people.', 'Use active users from ./people.', 'An order belongs to a user and has a total number.', 'Get orders with total more than 5 as big orders.', 'Whenever a user is removed, remove that user\'s orders.', 'Only add an order when its user is in active users.', 'There is one till with total equals 3.'],
}
export const joined = (files: Record<string, string[]>): Files => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.join('\n')]))

/** What does something to others when something happens, said in many ways, without saying whose they are. `all` says it is all of them. */
export const WHOSE = 'A member has a name, an email and an active flag.\nA room has a name and an open flag and belongs to a member as host.\nA booking has a paid flag and a price number and belongs to a member and belongs to a room.\nA task has a paid flag and a price number and belongs to a member as owner and belongs to a member as reviewer.\nA receipt has a paid flag and a price number and belongs to a booking.\nGet bookings with paid equals false as open bookings.\n'
export function* reaching(all = ''): Generator<{ words: string; of: string }> {
  const does: [string, string][] = [['remove', 'are removed'], ['delete', 'are deleted'], ['get rid of', 'go'], ['mark', 'are marked as not paid'], ['set the price of', ''], ['increase the price of', ''], ['reduce the price of', '']]
  const end = (verb: string) => (verb === 'mark' ? ' as not paid' : verb.startsWith('set') ? ' to 0' : / the price/.test(verb) ? ' by 1' : '')
  for (const [of, others] of [['member', ['bookings', 'tasks', 'receipts']], ['booking', ['receipts']], ['room', ['bookings', 'receipts']]] as const)
    for (const when of [`a ${of} is removed`, `a ${of} is deleted`, ...(of === 'member' ? ['a member leaves', 'a member becomes inactive', 'the member is no longer active'] : of === 'booking' ? ['a booking becomes paid', 'a booking is marked as paid'] : ['a room is closed', 'a room becomes not open'])])
      for (const many of others)
        for (const set of [many, `the ${many}`, `paid ${many}`, `the unpaid ${many}`, `${many} with price more than 10`, `${many} that are not paid`, `${many} whose price is less than 5`, ...(many === 'bookings' ? ['open bookings'] : [])])
          for (const [active, passive] of does) {
            const which = `${all}${all && set.startsWith('the ') ? set.slice(4) : set}`
            const say = [`${active} ${which}${end(active)}`, ...(passive ? [`${which} ${passive}`] : [])]
            for (const x of say) for (const words of [`When ${when}, ${x}`, `Whenever ${when}, ${x}`, `${x[0]!.toUpperCase()}${x.slice(1)} when ${when}`]) yield { words, of }
          }
}

/** Sentences that set each other off, in every way that could make a difference to whether they finish and agree: what says no to them, what they count,
 *  and sets that others change. Most only remove and set, so that something can be seen of them without trying. */
export const setting = (seed: number): string => {
  let x = seed * 2654435761 + 11
  const pick = <T>(xs: T[]): T => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return xs[x % xs.length]! }
  const event = () => pick([
    'a user is removed', 'a team is removed', 'a session is removed', 'a session is added', 'a user becomes active', 'a user becomes not late', 'a user is removed from active users', 'a team is added to busy teams',
    'a team is removed from busy teams', 'a session becomes old',
  ])
  const effect = (e: string) => pick([
    ...(e.includes('a user') ? ['remove sessions with user equals that user', 'remove sessions with user equals that user', 'mark sessions with user equals that user as old', 'mark that user as late', 'remove users with team equals that user\'s team'] : []),
    ...(e.includes('a team') ? ['remove users with team equals that team', 'remove users with team equals that team', 'mark users with team equals that team as late', 'mark users with team equals that team as not active'] : []),
    ...(e.includes('a session') ? ['mark that session\'s user as active', 'mark that session\'s user as late', 'mark that session as old', 'remove that session\'s user'] : []),
    'remove all late users', 'mark all sessions as not old', 'remove all old sessions', 'mark all idle users as late', 'remove all active users', 'mark all users as active',
    pick(['add a session with user equals 1', 'remove all empty teams', 'mark all active users as not late']),
  ])
  const iff = (e: string) => pick(['', '', '', ', if the number of all old sessions is more than 0', ', if the number of all users is less than 2', ...(e.includes('a user') ? [', if its late is true', ', if its team is in busy teams'] : [])])
  const more = Array.from({ length: 1 + (seed % 3) }, () => { const e = event(); return `Whenever ${e}${iff(e)}, ${effect(e)}${pick(['', '', ` and ${effect(e)}`])}.` })
  const no = () => pick([
    'Only remove a user when it is not late.', 'Only remove a user when it has no sessions.', 'Only remove a session when it is old.', 'Only remove a session when its user is in active users.', 'Only change late of a user when it is active.',
    'Only change old of a session when the number of all sessions is less than 2.', 'Only change active of a user when it has no sessions.', 'Refuse anything that leaves more than 1 active users.', 'Refuse anything that leaves users with late equals true and active equals true.',
  ])
  for (let i = 0; i < seed % 4; i++) more.push(no())
  return ['A team has a name.', 'A user has an active flag and a late flag and belongs to a team.', 'A session belongs to a user and has an old flag.',
    'Get users with active equals true as active users.', 'Get teams that have users as busy teams.', 'Get teams that have no users as empty teams.', 'Get users with late equals true as late users.', 'Get users that have no sessions as idle users.', 'Get sessions with old equals true as old sessions.', ...more].join('\n')
}

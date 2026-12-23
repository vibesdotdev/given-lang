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
  const amount = (whose: string) => pick([`${whose} cost`, `${whose} room's size`, `${whose} room's owner's age`, `the number of bookings with room equals ${whose} room`, `the number of open rooms`, '2', 'my age'])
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

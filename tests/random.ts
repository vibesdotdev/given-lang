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

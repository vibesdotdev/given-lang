import { afterAll, expect } from 'bun:test'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Spec } from '../src/ir'
import { read } from '../src/read'
import { build } from '../src/build'
import type { Target } from '../src/targets/target'

const root = mkdtempSync(join(tmpdir(), 'given-'))
afterAll(() => rmSync(root, { recursive: true, force: true }), 60_000) // a busy machine takes its time
let dirs = 0
export const dir = () => join(root, String(++dirs))
export const lock = () => ({ statements: [], checks: {}, built: {} })
/** The generated files under a folder, without what running them leaves behind. */
export const files = (d: string): Record<string, string> =>
  Object.fromEntries(
    (readdirSync(d, { recursive: true }) as string[])
      .filter((f) => /\.(ts|svelte|blood)$/.test(f) && !/conform|\.blood\//.test(f) && statSync(join(d, f)).isFile())
      .sort()
      .map((f) => [f, readFileSync(join(d, f), 'utf8')]),
  )
export const inForce = (s: Spec) => s.statements.filter((x) => !x.forgottenBy).flatMap((x) => x.meanings).filter((m) => m.kind !== 'forget')

export const BASE = `Given user with ID equals 4 as user A, and user array from @db.users, get users with active equals true as active users.`
export const FULL = `A user has a name and an active flag.
A session belongs to a user.
Given users from @db.users.
Given user with id equals 4 as user A.
Get users with active equals true as active users.
Whenever a user is removed from active users, remove that user's sessions.
Only add a session when its user is in active users.
Never remove user A.
Show active users as a list with name.
Each user in active users has a "Sign in" button to add a session with user equals that user.
Each user in active users has a "Deactivate" button to mark that user as not active.`
export const NEVER = 'There are never sessions whose user is not in active users.'

/** A page with one of everything that can be on one, and names and texts that are awkward to show. */
export const KINDS = `A team has a name.
A person has a last-name and a birthday date and an age number and a role of guest, member or owner and an admin flag and belongs to a team.
A badge belongs to a person.
A setting has a dark flag and a size number and a mode and belongs to a team.
There is one setting with dark equals true and size equals 3 and mode equals "a".
Get people with admin equals true as admins.
Get people with role equals owner as owners.
Whenever a team is removed, remove people with team equals that team.
Whenever a person is removed, remove badges with person equals that person.
Only change role of a person when its last-name is not empty.
Only add a person when its age is less than 100.
Refuse anything that leaves more than 1 admins.
The page is called "All & <sundry>".
Show "Everything <there> is & {more}".
Show a "Tidy" button to remove admins.
Show the dark of the setting.
Show the size of the setting.
Show the mode of the setting.
Show the team of the setting.
Show a "Lights" button to set the dark of the setting to false.
Show a "Bigger" button to increase the size of the setting by 1.
Show a form to add a team with name.
Show a form to add a person with last-name, birthday, age, role, admin and team.
Show a form to add a badge with person.
Show teams as a list with name and the number of owners.
Show people as a list with age, last-name, birthday, role, admin, team and the number of badges, sorted by last-name.
Show people as a list with last-name, highest age first.
Show admins as a list.
Show badges as a list with person.
Each person has a checkbox for admin.
Each person in admins has an input for last-name.
Each person has an input for age.
Each person in owners has an input for birthday.
Each person has an input for role.
Each person has a "Remove" button to remove that person.
Each person in owners has a "Demote" button to mark that person as guest.`

/** One program, as it might grow. */
export const grow = [
  BASE,
  'Whenever user is removed from users, remove sessions with user equals that user.',
  'A user also has a name.',
  `Instead of statement 2, whenever a user is removed from active users, remove that user's sessions.`,
  'Only add a session when its user is in active users.',
  NEVER,
  'Show active users as a list with name.',
  'Each user in active users has a "Sign out" button to remove that user\'s sessions.',
  'Forget statement 5.',
  'Only add a session if its user is in active users.',
  'Never remove user A.',
]

/** Build after every added sentence, and compare with building from nothing. */
export async function growing(target: Target) {
  const [d, l] = [dir(), lock()]
  for (let i = 1; i <= grow.length; i++) {
    const spec = read(grow.slice(0, i).join('\n'))
    const b = await build(spec, target, d, l, 1)
    expect(b.agrees?.wrong).toBeUndefined()
    if (i % 3 === 2 || i === grow.length) {
      const clean = dir()
      await build(spec, target, clean, lock(), 1)
      expect(files(d)).toEqual(files(clean))
    }
  }
}

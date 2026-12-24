// Programs that more than one test uses.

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
A setting has a dark flag and a size number and a mode.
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

const many = [...'abcdefghijklmnopqrs'].map((x) => `s${x}`)
/** Programs that are hard to check: sums, numbers without an end, circles, and more than there is room for. */
export const ODD = [
  'A crate has a wide number and a tall number.\nOnly change wide of a crate when its wide plus its tall is less than 9.\nThere are never crates where their wide plus their tall is more than 9.',
  'A line has a price number and a tax number.\nOnly add a line when its price is at most 100 and its tax is at most 75.\nThere are never lines where their price plus their tax times 2 is more than 249.\nThere are never lines where 7 minus their price times 3 is less than their tax.',
  'A cell has a size number and a big flag.\nGet cells with big equals true as big cells.\nWhenever a cell is added to big cells, set size of that cell to its size times 4000000000 and set size of that cell to its size times 4000000000.',
  'A note has a text.\nWhenever a note is added, add a note.',
  'A person belongs to a person as boss.\nThere are never more than 1 person per boss.',
  "A team belongs to a member as lead.\nA member belongs to a team.\nThere are never teams where their lead's team is not their id.",
  'A user has a name.\nA log belongs to a user.\nWhenever a user is added, add a log with user equals that user and add a log with user equals that user and add a log with user equals that user.\nThere are never more than 4 logs per user.',
  'A user has a name.\nA task belongs to a user as owner and has a done flag.\nWhenever a user is removed, remove tasks with owner equals that user.\nOnly change owner of a task when its done equals false.\nThere are never more than 2 tasks per owner.',
  `A box has ${many.map((x) => `a ${x} flag`).join(' and ')}.\nThere are never boxes with ${many.map((x) => `${x} equals true`).join(' and ')}.\nRefuse anything that would break statement 2.`,
]

/** Code nobody made from sentences, with some of everything that is and isn't understood. */
export const ORDINARY = `export interface TeamMember { id: number; name: string; active: boolean; score: number; joined: Day; role: 'admin' | 'guest' }
interface Task {
  id: number
  title: string
  teamMemberId: number
  boss: number /* a team-member */
  done: boolean
  hours: number
  tags: string[]
}
let teamMembers: TeamMember[] = []
let tasks: Task[] = []
const openTasks = () => tasks.filter((t) => !t.done)
const bigTasks = tasks.filter((t) => t.hours > 3 && (t.done || t.title === 'x'))
const recent = teamMembers.filter((m) => m.joined > '2026-01-01' || m.score * 2 > 1.5)
const recentOnes = teamMembers.filter((m) => m.joined > '2026-01-01')
const taskA = 4

export function removeMember(id: number) {
  teamMembers = teamMembers.filter((m) => m.id !== id)
  tasks = tasks.filter((t) => t.teamMemberId !== id)
}
function kick(m: number) {
  teamMembers = teamMembers.filter((x) => x.id !== m)
}
function finish(id: number) {
  const task = tasks.find((t) => t.id === id)
  if (!task) return
  task.done = true
  task.hours += 1
}
function finishAgain(id: number) { tasks = tasks.map((t) => (t.id === id ? { ...t, done: true } : t)) }
function rename(old: string) {
  const task = tasks.find((t) => t.title === old)
  if (task) task.title = 'new'
}
const addTask = (title: string, teamMemberId: number) => {
  const member = teamMembers.find((m) => m.id === teamMemberId)
  if (!member?.active) { return }
  tasks = [...tasks, { id: 1, title, teamMemberId, done: false, hours: 0, tags: [] }]
}
function addOther(teamMemberId: number) {
  if (!teamMembers.some((m) => m.id === teamMemberId)) throw new Error('no')
  tasks.push({ id: Date.now(), teamMemberId, title: \`a\` } as Task)
}
function dropTeam(team: number) {
  tasks = tasks.filter((t) => t.hours !== team)
  teamMembers = teamMembers.filter((t) => t.score !== team)
}
if (tasks) {}
tasks.length = 0
`

/** Every sentence about where things go. */
export const LAID = `A member has a name and a phone.
A loan has a book and belongs to a member.
Given members from @db.members.
Given loans from @db.loans.
Whenever a member is removed, remove loans with member equals that member.
Get the number of loans as books out.
The page is called "Shelf".
Show a header that stays at the top.
Show links to the sections.
Show books out.
Show a "Help" link to "https://example.com/help".
Show a "Clear" button to remove loans.
Show "Bring it back in three weeks.".
Show a form to add a loan with book and member.
Show loans as a list with book and member.
Show a form to add a member with name and phone.
Show members as a list with name, phone and the number of loans, sorted by name.
Each loan has a "Returned" button to remove that loan.
Put the links to the sections, books out, the "Help" link and the "Clear" button in the header.
Put loans and the form to add a loan in a section called "Loans".
Put members and the form to add a member in a section called "Members".
Put loans and the form to add a loan beside each other.
Put the form to add a member below members.
Put "Bring it back in three weeks." below the section "Members".
`

/** Letters from everywhere, and the signs that some language reads as its own, in every place where someone can write them. */
export const LETTERS = `A dish has a title, a hot flag, a count number and a course of soup, main or dessert.
A note belongs to a dish and has a text.
Given dishes from @db.dishes.
Given notes from @db.notes.
Get dishes with hot equals true as hot dishes.
Get dishes with title equals "Crème brûlée <b>&amp; \${1} {x} 寿司" as sweet dishes.
Only add a dish when its title is not "Straße 'ß' \\ \`Ωμέγα\`".
Only remove a dish when it has no notes.
When statement 7 refuses, say "Größe ändern: 👩‍👩‍👧 “שלום” <i> & {this} $1 $$ \${it} \`x\` \\ 'ok'."
Refuse anything that leaves more than 3 dishes.
When statement 10 refuses, say "Zu viel: ναι & <b> {x} 日本 \\ $1."
The page is called "Café Größe — 日本 & <Ωμέγα> {x}".
The page is about "Ψωμί, 寿司 & <שלום> {x} \${y}".
Show "Ça va? שלום עולם 👩‍👩‍👧 <b>fett</b> & {nicht} \${so} $x \`ah\` \\ 'ja'".
Show the number of hot dishes.
Show dishes as a list with title, course and the number of notes.
Show notes as a list with text.
Show a form to add a dish with title and course.
Show a "Größe ändern 👩‍👩‍👧" button to add a dish with title equals "Ελιά ñ ß {x} <b> $1".
Show a "→ 🧹" button to remove notes.
Show a "עזרה & {x}" link to "https://example.com/caf%C3%A9".
Show "→".
Show links to the sections.
Put the form to add a dish in a section called "Neues für heute: Süßes & <寿司>".
Put "→" in a section called "日本語".
Show a page called "Über uns & {日本}" at "/about".
Put notes on the page "Über uns & {日本}".
Show links to the pages.
Put the form to add a dish behind a "Neu ✎ {ß}" button.
Each dish has an input for title.
Ask before removing a note.
Each note has a "Weg ✗" button to remove that note.
Each dish has a "寿司" button to set title of that dish to "寿司".
Each dish has a "日本" button to set title of that dish to "日本 <{ß}>".
Each dish has a "Heiß {🔥}" button to mark that dish as hot.
For example, press "Größe ändern 👩‍👩‍👧", then there is 1 dish.
For example, add a dish with title equals "Straße 'ß' \\ \`Ωμέγα\`", then it is refused.`

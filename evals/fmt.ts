// How much of what people would really write does `given fmt` make clear? Each line is added by itself to a small program and formatted
// with a real model, so this is not part of the tests. A question counts as asked, and is then answered with its first choice until
// the line is clear.   bun evals/fmt.ts PROGRAM [how many times] [how many at once]
// PROGRAM is what `blood build given.main -o=given` makes in blood/.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const BASE = `A user has a name, an email and an active flag.
A note has a title, a body and a done flag and belongs to a user as author.
Given users from @db.users.
Given notes from @db.notes.
Given the signed-in user as me.`
// The 30 of the trial this was designed from, in design/clarify.
const TRIAL = `Users have a name and an email.
Every note belongs to one user.
When a user is deleted, delete their notes.
If a user is deleted, their notes should be deleted too.
Deleting a user deletes all of their notes.
Only the author can delete a note.
Only the author of a note may edit it.
You can only edit your own notes.
People can't edit someone else's notes.
Nobody may have more than five notes.
A user can have at most 5 notes.
Each user can write up to five notes.
Titles can't be empty.
A note must have a title.
Two users can't have the same email.
Emails are unique.
Inactive users can't add notes.
A user who isn't active cannot write notes.
Show all notes, newest first.
Show my notes sorted by title.
Let users mark notes as done.
There should be a button to delete a note.
Notes start out as drafts.
Active users are users with active equal to true.
Active users are the users who are active.
It should show a header bar at the top of the screen.
Cuando se borra un usuario, borra también sus notas.
Nadie puede tener más de cinco notas.
Make it feel fast and friendly.
Old notes should be cleaned up.`.split('\n')
// 20 more, written before any result was looked at.
const MORE = `Deactivating someone should also get rid of their unfinished notes.
Once a note is done, nobody can change it any more.
Only active users are allowed to see notes.
A note without a body isn't allowed.
Tell me how many notes are still open.
Admins can delete any note.
No two notes by the same person should have the same title.
You can't be deleted while you still have notes.
I want a list of everyone who has never written a note.
Add a form for new notes, just the title.
Send the author an email when their note is done.
Notes can have tags.
Finished notes disappear after 30 days.
The page should be called Notebook.
People should be able to search their notes.
Wer inaktiv ist, darf keine Notizen löschen.
Un utilisateur ne peut pas modifier son adresse e-mail.
New users are inactive until someone activates them.
Make the delete button red.
When a note is done, add another one with the same title.`.split('\n')

const program = resolve(process.argv[2] ?? 'given')
const times = Number(process.argv[3] ?? 1)
const wide = Number(process.argv[4] ?? 6)

async function one(line: string, at: string) {
  mkdirSync(at, { recursive: true })
  const path = `${at}/app.given`
  writeFileSync(path, `${BASE}\n${line}\n`)
  const answers: string[] = []
  let questions = ''
  for (;;) {
    const p = Bun.spawn([program, 'fmt', path, ...answers], { stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' })
    const [out, err, code] = [await new Response(p.stdout).text(), await new Response(p.stderr).text(), await p.exited]
    if (code === 2 && answers.length < 16) { questions += out.slice(0, out.indexOf('\nNothing was written')); answers.push('--answer', `${/^(\d+)\. "/m.exec(out)![1]}=a`); continue }
    const text = readFileSync(path, 'utf8')
    const left = text.slice(BASE.length).trim()
    const how = code !== 0 ? 'failed' : /Not settled:/.test(left) ? 'not settled' : questions ? 'asks' : 'clear'
    return { line, how, left, questions, out: out + err }
  }
}

for (let run = 1; run <= times; run++) {
  const from = Date.now()
  const lines = [...TRIAL, ...MORE]
  const done: Awaited<ReturnType<typeof one>>[] = []
  let next = 0
  await Promise.all(Array.from({ length: wide }, async () => { for (let i = next++; i < lines.length; i = next++) done[i] = await one(lines[i]!, `${tmpdir()}/given-fmt-eval/${process.pid}-${run}-${i}`) }))
  for (const [name, part] of [['the 30', done.slice(0, TRIAL.length)], ['20 more', done.slice(TRIAL.length)]] as const) {
    console.log(`\n==== run ${run}, ${name}`)
    for (const d of part) console.log(`\n${d.how.toUpperCase().padEnd(12)}${d.line}\n${d.left.replace(/^/gm, '   → ')}${d.questions && `\n${d.questions.trim().replace(/^/gm, '   | ')}`}${d.how === 'failed' ? d.out : ''}${/Filled in.*|It could also.*|Not used.*/.test(d.out) ? `\n${d.out.split('\n').filter((l) => /Filled in|It could also|Not used|This much/.test(l)).join('\n')}` : ''}`)
    const tally = (how: string) => part.filter((d) => d.how === how).length
    console.log(`\nrun ${run}, ${name}: ${['clear', 'asks', 'not settled', 'failed'].map((h) => `${h} ${tally(h)}`).join(', ')}`)
  }
  console.log(`run ${run} took ${Math.round((Date.now() - from) / 1000)} s`)
}

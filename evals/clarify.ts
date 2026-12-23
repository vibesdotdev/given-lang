// How much of what people would really write can be made clear? Each line below is added by itself to a small program,
// a model proposes what it could mean, and only what the fixed grammar reads counts. Where two readings are left, the
// checker looks for a situation in which they differ; if there is none, there was nothing to ask.
// Asks a real model, so it is not part of the tests:  bun evals/clarify.ts [lines at a time]

import { differences, localModel } from '../src/draft'
import { canonical, type Spec } from '../src/ir'
import { FORMS, read } from '../src/read'

const BASE = `A user has a name, an email and an active flag.
A note has a title, a body and a done flag and belongs to a user as author.
Given users from @db.users.
Given notes from @db.notes.
Given the signed-in user as me.`
const LINES = `Users have a name and an email.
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

type Answer = { n: number; readings: { clear: string[]; filled?: string[] }[]; missing?: string }
const prompt = (lines: string[], from: number) => `Given is a small controlled language. These are examples of every kind of sentence it has:
${FORMS.map((f) => `  ${f}`).join('\n')}

This program is written in it:
${BASE.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n')}

Its author wrote the lines below in their own words. Each is on its own: read it as the one line added to that program.
For each, give every reading a reasonable author could have meant, most likely first, as the sentences to add in that language, and usually that is one reading.
- "clear": the sentences. Use only the kinds above, with the names the program has. A named set has to be made ("Get … as …") before it is used.
- To change what a numbered sentence says, write "Instead of statement 2, …". If the program says it already, "clear" is empty.
- "filled": every detail you had to choose that the author did not say and might have wanted otherwise, each in a few words. Leave it out when there is none.
- If part of it can't be said with these kinds of sentence, do NOT bend it into something else: give the readings for what can be said, or none, and say in "missing" what kind of sentence the language lacks.
Answer with only a JSON array: [{"n":1,"readings":[{"clear":["…"],"filled":["…"]}],"missing":"…"}]

${lines.map((l, i) => `${from + i}. ${l}`).join('\n')}`

const same = (a: Spec, b: Spec) => {
  const page = (s: Spec) => canonical(s.page.map(({ n: _n, ...m }) => m))
  const facts = (s: Spec) => canonical([[...s.things.values()].map((t) => t.fields), s.promises.map(({ n: _n, ...m }) => m)] as never)
  if (page(a) !== page(b) || facts(a) !== facts(b)) return ['They show or promise something else.']
  try { return [...differences(a, b, 1), ...differences(b, a, 1)] } catch { return ['They are about different things.'] }
}
const size = Number(process.argv[2] ?? 10)
const batches = Array.from({ length: Math.ceil(LINES.length / size) }, (_, i) => LINES.slice(i * size, (i + 1) * size))
const answers = (await Promise.all(batches.map(async (b, i) => { const out = await localModel(prompt(b, i * size + 1)); return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1)) as Answer[] }))).flat()
const tally: Record<string, number> = {}
for (const [i, line] of LINES.entries()) {
  const a = answers.find((x) => x.n === i + 1)
  const read_: { clear: string[]; spec: Spec; filled?: string[] }[] = []
  const bad: string[] = []
  for (const r of a?.readings ?? []) { try { read_.push({ ...r, spec: read(`${BASE}\n${r.clear.join('\n')}`) }) } catch (e) { bad.push(`${r.clear.join(' ')} — ${(e as Error).message}`) } }
  const kept: typeof read_ = []
  const asks: string[] = []
  for (const r of read_) { const ds = kept.map((k) => same(k.spec, r.spec)); if (ds.every((d) => d.length)) { if (kept.length) asks.push(ds[0]![0]!); kept.push(r) } }
  const how = !kept.length ? 'not settled' : a?.missing ? 'partly' : kept.length > 1 ? 'asks' : 'clear'
  tally[how] = (tally[how] ?? 0) + 1
  console.log(`\n${how.toUpperCase().padEnd(12)}${line}`)
  for (const k of kept) console.log(`   → ${k.clear.join(' ') || '(it says so already)'}${k.filled?.length ? `\n       filled in: ${k.filled.join('; ')}` : ''}`)
  if (asks.length) console.log(asks[0]!.split('\n').map((l) => `     ${l}`).join('\n'))
  if (a?.missing) console.log(`   missing: ${a.missing}`)
  for (const b of bad) console.log(`   thrown out: ${b}`)
}
console.log('\n', tally)

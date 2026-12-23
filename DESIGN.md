# Design

```
 English  ──read──▶  middle form  ──generate──▶  Blood │ TypeScript │ Svelte │ SQLite
    ▲                 │        ▲                              │
    └──────say────────┘        └────────────lift──────────────┘
                      │
                      └──check──▶  every reachable situation, up to N of each thing
```

## Decisions

1. **The middle form is the program.** English is read into it, targets are generated from it, and code
   is lifted into it. It knows nothing about any target, so Blood is one target among several.
2. **A fixed grammar reads the English.** The same sentence always means the same thing. A sentence
   outside the grammar is refused with a hint, never guessed at. Everything understood is said back in
   the same grammar, and reading that back must give the same meaning.
3. **Named sets are live.** "Get users with active equals true as active users" names a set that is
   always up to date. It is not a query that runs once.
4. **Every event is a set gaining or losing a member.** "Removed from active users" covers being
   deleted and being switched off, in one sentence. Forgetting the second case is a common bug.
5. **"Whenever" holds everywhere.** It belongs to the data and not to one function, so no code path can
   skip it. One change and everything it sets off happen together or not at all.
6. **The file only grows.** An accepted sentence can be reworded but its meaning cannot change. To
   change it, append "Instead of statement 4, …" or "Forget statement 4." Numbers therefore never move,
   and results, generated files and error messages can refer to them.

## What is checked

`given check` starts from an empty world and tries every possible change, in every order, up to a small
number of each thing. It reports:

- **Broken promises:** the shortest story that breaks one, and sentences that would fix it. Suggested
  sentences are checked before they are offered.
- **Fights:** two sentences that give different results depending on which goes first.
- **Loops:** sentences that set each other off and never finish.
- **What a promise rests on:** the statements that would break it if they were removed.

`given build` then replays the same changes through the generated code and compares every result.

## What is cached

| Kept | Until this changes |
|---|---|
| A generated file | The meaning it came from, or the shapes and names its text uses |
| A check | Any statement that could affect it, found by following what each one reads and writes |
| The comparison with generated code | Any generated file |

Rewording a sentence without changing its meaning redoes nothing. Files edited by hand are never
overwritten.

## Databases

`Given users from @db.users.` names a table `users` in a store called `db`. Where that store is belongs
to the program that runs, not to the sentences.

- **The program applies the sentences.** Generated TypeScript calls `connect('db', sqlite(file))`. A change
  and everything it sets off is one transaction. If someone else changed the file first, the change is
  made again on what is there now. Svelte pages keep things in the browser until told otherwise.
- **The database applies the sentences.** `given data --rules` puts them in as triggers and views, so any
  program, or a person typing SQL, is held to them. A database is used one way or the other, never both.
- **`given data` compares a database with the sentences.** It lists missing tables and columns, places
  where the two disagree, and rows that already break a promise. It only adds, and only with `--apply`.

## Files that use each other

`Use users and active users from ./accounts.` brings names in. The used file's rules and promises stay in
force, because "whenever" belongs to the data. What was settled in that file is not checked again unless
this file could affect it. Files cannot use each other in a circle.

## Who is asking

`Given the signed-in user as me.` lets sentences about what someone may do use "I", "my" and "me":
`Only remove a note when its author is me or I am an admin.`

- **Nobody is a case of its own.** With nobody signed in, every comparison with "me" is false, including
  "is not me", so forgetting to sign someone in refuses rather than allows. Someone who is removed is nobody.
- **Rights belong to changes, not to facts.** "Never" and "Refuse anything that…" can't mention "me",
  because whether something is so can't depend on who looks. Follow-ups count as asked for by whoever set them
  off. Nobody is asking when time goes by.
- **`given check` watches for rights that leak.** If someone without a right can hand it out, it shows how
  and offers the sentence that stops it. This is a warning, since sometimes it is meant.
- **Proving who someone is stays outside.** Given is told who is asking, and holds no passwords. A server
  wraps each request in `me.as(id, work)`; a page calls `me.signIn(id)`. In SQLite, `given_me` is set and
  cleared inside one transaction, and one that leaves it set can't be committed.
- **It limits changes, not looking.** "Get notes with author equals me as my notes" picks what to show. It
  does not hide the rest from someone who reads the data directly. A rule in a page can be got around by
  whoever runs the page, so rights have to be applied by a server or the database as well.

## Things worked out from other things

A condition or an amount can follow links ("its room's size"), look through others ("its person has a
membership in its room"), count, and do arithmetic. All of these are one small language inside the middle
form, `Expr`, so a new way to say something seldom needs a new kind of meaning.

- **"Its" and "their" point at different things.** "Its" and "that booking's" are what the sentence is about.
  "Their" is each of the ones being looked through. `remove bookings where their room's owner is that user`.
- **Nothing is not a value.** A link can lead to something that is gone. Comparing with that is never true,
  not even "is not", and an amount that can't be worked out changes nothing.
- **Amounts are worked out before anything changes,** so the order rows are changed in makes no difference.
- **There are no brackets.** Times comes before plus. A sum that would need brackets needs a field of its own.
- **There is no division**, because it would need an answer for zero. "Is divisible by 3" can be said.
- **Dates are days**, written 2026-12-23. There is no "today" yet.

## Things outside

A payment service, a weather report, or a function written by hand. The sentences say what is asked, what can
come back and what must stay true. They don't say how.

```
A charge belongs to an order and has an amount number.
Each charge is answered by @bank.charge with paid, declined or failed after 30 seconds.
Whenever an order is added, add a charge with order equals that order and amount equals that order's total.
Whenever a charge becomes paid, mark that charge's order as paid.
```

- **A question is a thing, and its answer is a field that only the outside fills in.** So nothing else in the
  language had to be added for it. Asking is "add a charge", hearing back is "becomes paid", and every other
  sentence works on charges as on anything else.
- **A change never waits for a network.** The question is stored with the change that asked it, and sent once that is
  kept. A change that is refused asks nothing. The answer is a change of its own.
- **The checker never runs outside code.** It tries every allowed answer at every moment one could arrive,
  including never. What it proves holds whatever the code does within its description.
- **A question is answered once.** A second answer is refused, and so is one outside the description. After a crash
  the question is sent again with the same id, so the other side can tell. Nothing here can stop a service that
  ignores that id from doing the work twice.
- **The program is told what answers:** `answers('@bank.charge', async (charge) => 'paid')`. Until then questions wait.
  SQLite and Blood can't ask by themselves. They list what is waiting, and take the answer.
- **An answer can't be used inside a condition,** such as "when @passwords.strength of its password is at least 3".
  That would need the checker to try every function there could be.

## Loose English

`given draft` asks a model for sentences. The answer must be readable by the fixed grammar, is said back,
is checked, and is shown with the shortest situation in which it changes anything. Nothing is added
without `--accept`. The model is never part of reading, checking or building.

## Code back to sentences

Generated code comes back exactly. Ordinary code comes back as a draft, because it shows what a program
does and not what was meant. A "whenever" is only drafted when every function that makes the same change
also does the same follow-up. If they differ, both are named and nothing is assumed. Code that fits no
sentence is listed with its line number.

## What this does not do

- **It is not a proof for any number of things.** It covers every case up to N of each (2 unless you
  say otherwise). Most mistakes of this kind show up with two or three, but that is not a proof.
- **It cannot tell whether a sentence says what you meant.** Saying it back is the only safeguard.
- **SQLite is the only database.** Others would need a store of their own.
- **The markup is not compared.** The logic under a Svelte component is replayed and compared. The
  component itself is only compiled.
- **The Blood target reuses the lowest free id,** which a real system should not do.
- **Not sayable yet:** keeping a field secret, today's date and times of day, searching, grids and turns, and numbered lists. `samples/` has one app for each,
  and `tests/samples.test.ts` lists which are waiting.
- **Lifting knows a handful of common patterns** and reads only TypeScript and Svelte.

## Next: not built yet

Two things stand between this and a general language. Each is a way to add support without changing the
core, instead of one more sentence for one more sample.

### Targets as plug-ins

Today four targets are listed in `src/targets/all.ts`, and `src/conform.ts` has its own code for comparing each.
Instead, a target is any program that answers these messages, one JSON object a line:

| Sent | Answered with |
|---|---|
| `about` | its name and version, and the parts of the middle form it can't express |
| `generate` + middle form | files, each with what it was made from, so caching still works |
| `load` + a situation, and who is asking | `ok` |
| `do` + a change | the new situation and the value of every number and named set, or the statement that refused |

- `given build --to ./my-target` runs it. A sentence it can't express is an error naming that sentence.
- **A target is not trusted.** It is accepted when it agrees with the checker on every change tried, so a
  person or a model can write one. This is testing, as bounded as the rest, and says nothing about markup.
- The middle form becomes a published format with a version, since others will depend on it.
- First step: move the four that exist onto it. If they don't fit, the messages are wrong.

### Not tied to Bun

Bun is where this was quickest to try out, not a decision. The goal is one `given` program written in Blood.

1. The middle form is published and targets move to the messages above, so they can stay in any language.
2. Then the checker and the reader are written in Blood, held to the same answers as this version.
3. Lifting comes last. It needs TypeScript's and Svelte's own parsers, so it can stay a separate program.

## Open questions

- **Proof for any number.** The middle form is small enough to hand to a solver. That would replace "up
  to 2 of each" with "always" for many promises.
- **Long files.** After a hundred appended sentences, people need a view of only what is in force. The
  data for that exists; the view does not.

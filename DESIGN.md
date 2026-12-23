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
- **Not sayable yet:** who is making a change, dates and overlapping times, belonging to two things at once, searching, grids and turns,
  numbered lists, calling other services and what to do when they fail. `samples/` has one app for each,
  and `tests/samples.test.ts` lists which are waiting.
- **Lifting knows a handful of common patterns** and reads only TypeScript and Svelte.

## Open questions

- **Proof for any number.** The middle form is small enough to hand to a solver. That would replace "up
  to 2 of each" with "always" for many promises.
- **Long files.** After a hundred appended sentences, people need a view of only what is in force. The
  data for that exists; the view does not.

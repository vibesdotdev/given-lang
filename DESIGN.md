# Design

```
 English  ──read──▶  middle form  ──generate──▶  Blood │ TypeScript │ Svelte │ SQLite │ Postgres │ MySQL
    ▲                 │        ▲                              │
    └──────say────────┘        └────────────lift──────────────┘
                      │
                      └──check──▶  every reachable situation, up to N of each thing, and a proof for any number
```

What this owes to Alloy, TLA+, Ivy, Inform, Datalog, SQL and others, and where they do better, is in [PRIOR-ART.md](PRIOR-ART.md).

## Decisions

1. **The middle form is the program.** English is read into it, targets are generated from it, and code
   is lifted into it. It knows nothing about any target, so Blood is one target among several.
2. **A fixed grammar reads the English.** The same sentence always means the same thing. A sentence
   outside the grammar is refused with a hint, never guessed at. Everything understood is said back in
   the same grammar, and reading that back must give the same meaning.

   What a thing has can be called by as many words as people use: "A guest has a full name and a street address."
   The sentence that says so makes it a name, and from there on the words are read together wherever they
   come. In code it is `fullName`, and "full-name" is another way to write it. The last word is the kind if it is
   one: "a birth date" is a birth that is a date, "a limit number" a limit that is a number, as they always were,
   and they can be called "birth date" and "limit number" too. So "a phone number" is a number, and that loses
   the 0 in front. It isn't read otherwise, as that would change programs that are there, but `given check` and
   `given build` say so where a number is most likely only written down, and that "a phone number text" keeps it
   as it is typed. A name has no "of", "for" or other word that holds a sentence together, and where the words
   could be one name or two ("a bike number plate"), nothing is guessed: it is refused, with how to say each.
3. **Named sets are live.** "Get users with active equals true as active users" names a set that is
   always up to date. It is not a query that runs once.
4. **Every event is a set gaining or losing a member.** "Removed from active users" covers being
   deleted and being switched off, in one sentence. Forgetting the second case is a common bug.
5. **"Whenever" holds everywhere.** It belongs to the data and not to one function, so no code path can
   skip it. One change and everything it sets off happen together or not at all.
6. **A file is edited like any other, and nothing changes silently.** Change a line, delete it, or put one in the
   middle, and build. The build says first what is different since the last one: "Line 4 changed. It was: …. Now: …."
   A statement has a number, its place in the file, which people read and write, and a name that stays with it for good, which is
   what generated files, constraints and refusals go by. So what didn't change isn't written again, an edit by hand stays with its
   sentence, and "When statement 4 refuses, …" can't come to be about another one: [how that works](design/editing/README.md).
   To keep the old sentence in the file, append "Instead of statement 4, …" or "Forget statement 4." instead. What is left
   after all that is [a document of its own](#the-program-as-it-is-now).

## What is checked

`given check` starts from an empty world and tries every change that anyone could make from outside, in every order, up to a
small number of each thing: adding, removing, and changing any one or several fields at once. There are three answers, and
only the first is good news:

- **holds**, followed by what was covered: "up to 2 books and 2 loans". Where numbers matter, it lists the ones it tried.
  They are chosen from what the sentences compare and add up, so that both sides of every limit are reached.
- **broken**, with the shortest story that breaks it.
- **gave up**, with why: there was too much to try, or the sentences go on adding for ever. That is not a yes. `given build`
  builds nothing then, unless told `--even-if-unsure`, and never builds what is broken. `given run` goes on, as that is how
  someone tries an app, and says first which sentence nobody could settle.

How much a whole check may try is fixed, and counted in changes, not in seconds, so every computer finds the same. Every
promise has an equal share. One that had too little is tried with one of each thing, which finds the short ways to break it,
and then gets what others left over, if that is more than it had. What a promise rests on comes last, and says "and maybe more" when
it isn't finished. With `--upto 3` or higher there is more to try with, and it takes longer. So it does with `--take-longer`,
which tries up to ten times as much, and is said where something gave up for that reason. What it finds is kept in the record,
so building afterwards doesn't need it. "Nobody finds out what they may not see" has as much again, shared in the same way. A solver
has one limit for a whole program too, counted in its own steps, and says so of each promise that it didn't get to.

What it looks for:

- **Broken promises:** the shortest story that breaks one, and sentences that would fix it. Suggested
  sentences are checked before they are offered.
- **Fights:** two sentences that give different results depending on which goes first.
- **Loops:** sentences that set each other off and never finish.
- **What a promise rests on:** the statements that would break it if they were removed.

**What something belongs to is settled when it is made.** "A loan belongs to a book" means that book, for as long as the loan
is there, so nobody has to write a sentence against moving it. A program that does want it to change says so: with a
"whenever", a button or a clock that sets it, with "Only change the book of a loan when …", or by showing an input for it. The same goes for what a
question to the outside says, once it is asked. Every target refuses such a change in words, "A loan's book is settled when it is made.",
and an id never changes at all. Code from outside can also ask to belong to something that isn't there. That is refused too.

`given build` then replays the same changes through the generated code, the refused ones too, and compares every result. A
comparison in which nothing could be tried is a failure, not agreement.

## What is proved

With z3 or cvc5 there, the Blood program goes on from the check and tries to prove each promise that didn't break, for any number of
things. [blood/logic.blood](https://github.com/vibesdotdev/given-lang/tree/main/blood/logic.blood) turns the published form into SMT-LIB, the text that solvers share, in which nothing has a size. Then it asks two
things. Can it be wrong at the start? And if it is so before some change, along with everything else that is proved, can it be wrong after
that change and all it sets off? If the answer to both is no, no number of changes gets there.

| Said | Means |
|---|---|
| `always` | proved |
| `so far` | nothing that was tried breaks it, and it is not proved. It says what was tried and which change and sentences are in the way |
| `GAVE UP` | there was too much to try, and it is not proved either |
| `BREAKS` | here is how |
| `careful Nobody can ever …` | sentences that together always refuse something. Only a warning |

- **"I don't know" is never a yes.** Nor is running out of time, a crash, or an answer to something else.
- **Promises lean on each other.** One can be needed to show another, so those about the same things are proved together. One that can't be
  is dropped, and the rest are shown again without it. What a guard asks when something is added is tried in the same way, since it is often
  what is missing. When a promise is only so far, stating what it needs as a promise too can be enough.
- **What can't be followed exactly is made looser,** never tighter: after three rounds of the same "whenever", or when the order might matter,
  whatever it writes to may be anything. So a true promise can go without a proof, and a false one can't get one.
- **A proof is kept with what it rests on:** every sentence that has a part in it, the other promises that could be leant on, and what
  can't be changed. If any of that changes, or a promise it could lean on goes, it is void. Without a solver, one that is not void still counts.

A mistake in the logic could prove anything, so `tests/prove.test.ts` attacks it in two ways. It takes sentences out of samples, makes programs at
random, and sees whether the checker can break what was proved. And it takes changes the machine made and asks the solver whether each could
have come out as it did.

**That the sentences finish, and never disagree,** takes no solver. [blood/finish.blood](https://github.com/vibesdotdev/given-lang/tree/main/blood/finish.blood) sees it from what each "whenever" looks at and changes:

- When none of them adds anything, what is removed runs out. When a field is only ever set to one thing, it changes at most once. So then they finish.
- What a change sets off goes in rounds. If nothing that is due in a round changes what something else due looks at, any order gives the same.
  What a guard asks counts as looked at, and so does how many there are.
- No sentence may refuse midnight, so nothing that refuses, and no "whenever", may look at what day it is.

Where one of these isn't so, situations are tried as before. If there are too many, they are tried again with only the fields that matter to this and without what only makes
fewer of them possible. If that holds, all of it does. If that finds something, it may not be possible, so then it still gives up. Even what is proved is tried a little, as that finds
sentences that never do anything. `blood/finish_tests.blood` tries them on programs made at random, and what is proved may never break.

What a proof does not cover:

- **The code that is made.** That is tried with every change up to a small number, as before, and not proved.
- **What gets around the triggers.** A proof is about one change and all it sets off, then the next, and that is how the schemas for Postgres
  and MySQL take whatever is in one transaction. What can still get past that is under [one change at a time](#one-change-at-a-time).
- **What was there already.** It starts from nothing. `given data` looks for what breaks a promise in a database that you have.
- **Numbers past 9007199254740991.** To the solver whole numbers have no end. Generated code refuses larger ones.
- **Totals.** A promise can compare how many there are with any amount. It can't yet say anything about the total of a field.

## The program as it is now

A file that keeps its history, with "Instead of statement 4, …", is mostly that after a while. `given now` prints the rest: what is in force, in the clear form,
under headings, in an order where nothing is used before it is said. `given why FILE.given 12` says how a statement came to be.
[examples/workshop.given](examples/workshop.given) is a year of one workshop: 115 statements, of which 63 are left.

- **It is a program.** Reading the document gives the same program, apart from the numbers. The tests hold it to that for every sample
  and for thousands of programs with sentences replaced and taken out at random.
- **The number after each sentence,** `# 4, 12`, is where in the file it is from. Anything after a `#` at the end of a sentence is a
  note, in any file, and so is not read.
- **What a thing has is one sentence,** whichever statements it came from. It stays when they are replaced, because other sentences
  may rely on it, and so does what another file brought. Both are still shown.
- **"Whenever" stays in the order of the file,** because that is the order they are done in. Something on the page takes the place
  of what it replaced.
- **`given why` never starts a check.** Which promises rest on a statement comes from the lock file. If something they depend on
  has changed since, it says how many are not known.

## What someone is told

"Never allow more than 2 cards in progress." tells the program what to do. Whoever drags a third card there is told "There can't
be more than 2 cards in progress." [blood/tells.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/tells.blood) makes that from what the sentence means, once, and every target and the published form have the same words.
No model is part of it.

| Written | Told |
|---|---|
| Only add a visit when its door is not in full doors. | A visit can only be added when its door is not a full door. |
| Only change a note when its author equals me. | You can only change your own notes. |
| Only remove a user when I am admin. | You have to be an admin to remove a user. |
| Never allow more than 1 user per email. | There can't be two users with the same email. |
| Never allow products whose stock is less than 0. | A product's stock can't be less than 0. |
| Never allow workshops with more signups than their places. | A workshop can't have more signups than its places. |
| Never allow two bookings with the same room that overlap. | There can't be two bookings with the same room that overlap. |
| A loan belongs to a book. | There can't be a loan without its book. |

**Your own words** are a sentence too: `When statement 7 refuses, say "That lane is taken that day."` For a statement of another file it is
`When statement 7 of lanes refuses, say "…"`.

- They have to be about something that can refuse: "Only …", "Never allow …" or what something belongs to. Anything else is an error that says why, and so is saying it twice.
- `now` puts them right after what they are about, and `given why 7` shows what is told either way.
- They change no meaning, so nothing is checked again. But nobody checks that they are true, either.
- They go when that statement is replaced or forgotten, as they may be wrong for what comes instead.
- What belongs to two things in one statement has one set of words for both. Say it in two statements to have two.

The sentence as it was written is for whoever made the program. `check`, its stories and the comments in what is generated keep that, and code can get
at the number of the statement, which is "7", or "lanes 7" if it is from another file:

| Target | What is told | The statement |
|---|---|---|
| TypeScript, Svelte | `refusal.value`, or the message of `Refused` | `refusal.statement`, or `statement` of `Refused` |
| Blood | `why` of `Refused` | `statement` of `Refused` |
| SQLite | the error. If that only says FOREIGN KEY, at the end of a transaction, someone was left signed in or a change half done: `SELECT why FROM given_refused` before `ROLLBACK` | `given_tells`, which has the statement for each `why` |
| Postgres | the error | its constraint name: `statement 7` |
| MySQL | the error, up to 128 characters and with a ? for characters of 4 bytes. All of it is in `@given_refused` | `@given_statement` |

The grammar goes by the names you chose. A flag called `rush` gives "it is not rush", and a set called `overdue` "a booking in overdue". Your own words are for that.

## What is cached

| Kept | Until this changes |
|---|---|
| A generated file | Its text. It is made again each time, which is quick, and written only if it differs |
| A check | Any statement that could affect it, found by following what each one reads and writes |
| A proof | Any of those, or a promise that it could lean on |
| The comparison with generated code | The program's meaning, or any generated file |

These are kept in a lock file beside the sentences, and either `given` program can go on from what the other wrote.

It also has the words and the name of each statement as they were at the last build, so the next one can [say what changed](design/editing/README.md).

Rewording a sentence without changing its meaning redoes nothing, and neither does putting another one above it. Files edited by hand are never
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

## Sources

`Given users from @crm.users.` can also be about something Given doesn't own: a service, files, somebody's database. How it is reached is in `app.sources.json`, beside
`app.given`, and what reaches it is any program that reads one JSON message and answers it. [design/sources.md](design/sources.md) says why it is like this.

```json
{ "crm": { "run": "./sources/http-json", "with": { "address": "https://crm.example/api", "key": { "env": "CRM_KEY" } } } }
```

| setting | |
|---|---|
| `run` | the program, or a list with what goes after it. It is started directly, without a shell |
| `with` | what only that program understands. A secret is never in it, only the name of the variable that has it |
| `every`, `seconds` | how often it is read (60), and how long it may take to answer (10) |
| `acts` | `false` for a second copy of a program, so that only one of them does what "whenever" says about what happened elsewhere |

Generated TypeScript connects them with `sources('app.sources.json')`, from its `sources.ts`. From then on:

- **A change here is there before it returns,** or it is undone and says why. New things have the id that the source gave them, and so has everything that belongs to them.
- **A change there arrives here** at the next reading. "Whenever" acts on it, "only" isn't asked, and every promise is looked at. What would break one isn't taken, and neither is anything of a reading with something of the wrong shape.
- **`troubles`** says which source is behind, since when and why. It catches up by itself.

**What runs it.** Only the program that was made, and `given data`, which says first what it is about to run. **`given data` on somebody else's folder runs what that folder says,** so look at `app.sources.json` there first. Nothing else
in `given` does.

**A source of your own** gets these, each with `"source":1`, its settings in `with`, and `tables`: `[{"table":"users","set":"users","fields":[{"name":"plan","type":"choice","options":["free","paid"]}]}]`.
Types are those of [the published form](#the-published-form).

| `ask` | also has | answer |
|---|---|---|
| `about` | | `{"source":1,"writes":"one","repeats":true}`, and `"lacks":[{"table","field","why"}]` for what it doesn't have. `writes` is `"one"` row at a time, `"together"` for all of a change or none, or left out |
| `read` | `since`, the version that is known | `{"version":"a","rows":{"users":[{"id":1,"plan":"free"}]}}`, or `{"same":true}` |
| `write` | `since`, `key`, and `writes`: `{"table","new":1,"put":{…}}`, `{"table","put":{"id":1,…},"was":{…}}` or `{"table","drop":1,"was":{…}}` | `{"kept":true,"version":"b","ids":{"1":7}}`, `{"stale":true}` if something is no longer as it was, or `{"cannot":"why"}` |

An id is a text or a whole number. A link to something new in the same message is `{"new":1}`. With `repeats` it does nothing twice for the same `key`. Trouble goes to standard error, with an end code other than 0.

**It is not trusted.** `given data app.given` says what is missing, what has the wrong shape, which sentences change what can only be read, and which rows break a promise. With `--try` it also holds the
source to what it says, in a place that is empty: everything comes back as it was put there, what is old is turned down, and of eight programs at the same moment one wins.

`examples/sources/files` (Python: CSV and JSON files, writes together) and `examples/sources/http-json` (JavaScript: a service with ETags) are two, and `given` knows nothing about either.

**What is not promised:** that others keep to the sentences there; that something newer than the last reading is known; that a change over two places is whole if the program stops halfway;
that anything is set off by what happened while no program was running; and, if the answer to adding something gets lost and the source doesn't say `repeats`, whether it was added.

## Files that use each other

`Use users and active users from ./accounts.` brings names in. The used file's rules and promises stay in
force, because "whenever" belongs to the data. What was settled in that file is not checked again unless
this file could affect it. Files cannot use each other in a circle.

## Postgres and MySQL

`--to postgres` and `--to mysql` make a schema that applies every sentence itself, whatever program uses it.

- **Every row that is changed is a change of its own.** Everything it sets off happens first, every "whenever" in rounds, and only
  then is it seen whether anything refuses it: the order the checker uses. A button, or anything else that is said to do several things, is one change.
- **Only what was changed is looked at.** Every change is noted down as it was and as it is, and a sentence looks
  at the rows those can matter to, also when it looks through other sets. What it looks for has an index.
- **Changes wait only for what could matter to them.** Next section.
- **Postgres** does this by itself, with ordinary `INSERT`, `UPDATE` and `DELETE`. Who is asking is `SET LOCAL given.me = 4`.
- **MySQL** can't do that within a statement, so changes go between `CALL given_start()` and `CALL given_finish()`, with
  `CALL given_next()` in between if there are several. They are refused outside if any sentence could mind.
- They are tried on a real database, made by `psql` or `mysql` wherever those already reach, and dropped after.
  `tests/databases.sh COMMAND` runs something with both.

### One change at a time

A transaction can hold several changes, and one statement can change many rows. Taking them all as one change is not
safe: "Only add a visit when its door is not in full doors" would be asked before "Whenever a door is added to open doors, set full
of that door to true" has acted, so opening a door and adding a visit in one transaction broke a promise that is proved. So they
are taken in turn, each judged by all that the ones before it set off. That is what the checker, the proofs and SQLite mean by a change, so
what holds there holds here, and doing things in one transaction or in several comes to the same. If one is refused, Postgres keeps nothing of
the transaction.

- **Postgres** acts on a row just before the next one is judged, and on the last one as the statement ends. This goes for several
  rows in one statement, for `WITH`, for `COPY` and for functions of your own.
- It costs time: adding 10,000 rows in one statement took 3 seconds, where it took a quarter of a second as one change.
- What something points at has to be there first: a loan can't be added before its book in the same transaction.
- If a row sets something off that changes a row the same statement was still to change, Postgres refuses the statement.
- `TRUNCATE` tells nobody which rows go, so it is refused.
- **SQLite** acts after each row and before the next, by triggers. What one sentence does to several rows, or a button, is one change: what is in `changes/`
  puts a row in `given_change` and takes it out again. What something points at has to be there first here too.
- **MySQL** doesn't let a trigger change the table it is on, so it can't act within a statement. It refuses the second row until
  `given_next()` or `given_finish()` has acted on the first, also when one statement changes both. Only that statement is refused: what was
  done before it stays until you finish or roll back. Rows that no sentence minds can be changed many at a time.

What remains:

- **MySQL can't stop a plain `COMMIT`** before `given_finish()`, nor a statement like `CREATE TABLE`, which does the same. That one row can then be
  seen by whoever only looks, without what it sets off and even if a sentence refuses it, until the next `given_start()` by anyone. Nothing is based on it: next section.
- **MySQL tells no trigger about `TRUNCATE`,** or about rows that a foreign key takes away. The schema has no such keys, but it can't stop the first.
- **Whoever may switch triggers off** or set `given.within` by hand can get past all of this, on both. Give a program an account that owns no tables, and never one that is a superuser.
  Any account can set `given.within`, so this guards against mistakes and not against someone who may already write any SQL they like.

### What was never finished

On MySQL a program can forget `given_finish()` and `COMMIT`, or be cut off right after it did. The next `given_start()`, whoever calls it, clears that up before anything else, in
a transaction of its own:

1. It takes back every row that was left like that, the last one first.
2. It does them again, the first one first, each as a change of its own and by who asked for it. "Only" is asked again too, as what it went by may
   have changed. What is allowed is acted on and kept.
3. What a sentence refuses stays as it was before, and is written down in `given_undone`: the row as it was and as it would have been, who
   asked, when, what they would have been told, and which `statement` said no. `SELECT * FROM given_undone` is where to look if something is missing. Emptying it does no harm.

- **Whoever finds it gets no error about it,** and then makes their own change. If several find it at once, one does the work and the rest wait for that.
- **Someone still at work is left alone.** What they did can't be seen before it is kept, so it can't be found either.
- **Nothing is based on it before that.** A change that was already going on when it was left is told to try again (`40001`), whether it was about to be kept or refused.
- **If the row was changed since:** only another program that forgot could have done that, as everyone else has to clear up first or try again. All that was left is taken back and
  done again in the order it happened, so both count and each is judged. What no sentence minds isn't written down as it happens, so that is kept as it is found: a new note on a
  loan stays when its new lane is refused, and a row that was removed stays removed. If what a change was about is gone, because what added it was refused, that change goes too, and is written down.
- **If the database won't put it back** in ten tries, which we know no way to bring about, it stays and `given_undone` says `KEPT`. A broken promise could last
  there. Stopping everyone for good would be worse.
- `given_finish()`, `given_next()` and buttons after such a `COMMIT` are refused, and say so. A savepoint of your own is only good until the next `given_next()`.

### Side by side

All sentences are known when the schema is made, so `blood/reach.blood` works out then, for each kind of change, what it
and all it sets off can look at and can write: rows with some value in some column ("sessions with this user"), or a
whole table when that can't be told. A change waits for another only if one looks at what the other writes. A user added
where no sentence minds waits for nobody.

**Why this is safe.** Everything a sentence looks at is locked before it looks, everything written that a sentence could look
at is locked before it is kept, and all of it stays locked until the end. The look comes after the lock and sees all that was
kept by then. So of two changes where the order matters, one is over before the other looks, and what comes out is
what doing them one at a time, in the order they were kept, would give. Every changed row takes its own locks, so if the
guess of what comes next is too small, that can cost a deadlock but not a promise.

- **Locks are taken in one order**: rows first, by table and id, then the rest, by number. "This value in this column" is one
  of 256 numbers, so now and then two groups wait for each other for nothing.
- **Deadlocks are rare, not impossible.** The row someone changes is locked by the database before any trigger runs, and locks
  are kept until the transaction ends. So two changes that reach the same rows from different ends can still meet, and more often if a transaction holds several. The database ends one of them (`40P01` in Postgres,
  `1213` in MySQL), nothing of it is kept, and it has to be tried again.
- **Postgres** uses advisory locks. `READ COMMITTED` always sees the latest. `REPEATABLE READ` and `SERIALIZABLE` go on seeing
  what was there when they began, so there a change that has to look is told to try again (`40001`) if anything at all was kept since.
- **MySQL** always uses `READ COMMITTED`. `given_start` can't know what is coming, so it waits for nothing: what decides whether a row
  may be changed is locked as that happens, and the rest by `given_next` or `given_finish`, which know everything. There the locks are rows in
  `given_lock`. In the middle of a statement MySQL can't look again, so if someone else got in between it says to try again.
- **What still waits**: changes to the same group, changes that all look at one total, such as "at most 5 admins", and changes
  whose reach can't be told from their own values.
- **How it is tried**: `tests/together.test.ts` has 12 clients do random things to the same few rows, on every isolation level, and then
  does all that was kept once more, one at a time, with `given` itself. Some do up to three changes in one transaction, or three rows in one statement. Both have to end the same. With the waiting taken out, they don't.

## Who is asking

`Given the signed-in user as me.` lets sentences about what someone may do use "I", "my" and "me":
`Only remove a note when its author is me or I am an admin.`

- **Nobody is a case of its own.** With nobody signed in, every comparison with "me" is false, including
  "is not me", so forgetting to sign someone in refuses rather than allows. Someone who is removed is nobody.
- **Rights belong to changes, not to facts.** "Never …" and "Never allow …" can't mention "me",
  because whether something is so can't depend on who looks. Follow-ups count as asked for by whoever set them
  off. Nobody is asking when time goes by.
- **`given check` watches for rights that leak.** If someone without a right can hand it out, it shows how
  and offers the sentence that stops it. This is a warning, since sometimes it is meant.
- **Proving who someone is stays outside.** Given is told who is asking, and holds no passwords. A server
  wraps each request in `me.as(id, work)`; a page calls `me.signIn(id)`. In SQLite, `given_me` is set and
  cleared inside one transaction, and one that leaves it set can't be committed.
- **A page can be got around by whoever runs it,** so rights have to be applied by a server or the database as well.

## Who may see what

```
Only show an issue when its author is me or I have a membership in its team.
Only show the email of a user when it is me.
Never show the password of a user.
Everyone may know the number of issues.
Everyone may know when statement 5 refuses.
```

For whoever may not see an issue it isn't there, and a hidden field has nothing in it. Every list, set, count and link they are shown is worked out from what is left, so it can't
tell what a list left out. What a program *does* goes by all there is, whoever looks. [design/seeing](design/seeing/README.md) has what counts as seeing, and what was decided for each way out.

- **`given check` looks for what gets out all the same.** Two situations that are the same to someone have to stay the same, whatever that person does. If they don't, it shows both: a refusal that
  goes by something hidden, a change that lets someone see more, a "whenever" that writes something hidden where it can be seen, a set that comes out wrong. Each has a sentence that allows
  or stops it. This tries a few of each thing, and is not a proof. When there is too much to try, it says so.
- **In a browser alone it protects nothing,** because all of it is there. The TypeScript target has what a server needs: `me.as(id, shown)` is all there is for that person, and
  `me.as(id, () => sees(issues, 7))` whether 7 is there for them. Nothing here writes that server.
- **SQLite, Postgres, MySQL and Blood refuse** a program with these sentences, and name them.
- **An outside service** gets no field that is hidden from anyone, unless `@bank.charge may know the card of a charge.` It does get the rest of what it is asked about.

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
- **Dates are days**, written 2026-12-23. An empty one comes before nothing, and so does a day that can't be worked out.
- **There is one today**, that of the place in `Today is the day in "Europe/Amsterdam".` Midnight is a change like any other: a set gains and loses members, "whenever" acts on it, and nobody can stop it, so a sentence
  that would have to is one that breaks. The checker goes from one day on which something turns to the next. [design/days](https://github.com/vibesdotdev/given-lang/blob/main/design/days/README.md) has what was decided, and why.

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

## What a page says about itself

`The page is called "Members".`, `The page is about "…".`, `The page is at "https://…".` and `The page has the
picture "https://…" of "…".` become the title, which is also the page's heading, the description, the canonical address,
and the `og:` and `twitter:` tags that decide what a pasted link looks like. Each thing is said once and used wherever it
belongs, and what was not said is left out, never made up. Addresses have to be whole, because whoever is sent a link has only the link.

Most places that show a link don't run the page. The tags are in `<svelte:head>`, so they reach those places when
the page is made on a server, as SvelteKit does, or ahead of time, as `tests/page.ts` does.

## Pages

`given build app.given --to svelte --look` holds a page to the sentences in a real browser. It takes about 150 of
the changes the checker tries, some of every kind in every place they can be made. For each, it puts the page in that
situation and compares what can be seen: lists, their order, columns, counts, numbers, and boxes and buttons only for
those they are for. Then it does what a person would, by mouse and by keyboard in turn: press the button, fill in the
form, tick the box. What has no button, such as time going by, happens underneath, and the page has to follow. A refusal
has to be shown, in the right words.

- **What should be there comes from the sentences,** through the checker's own machine, and never from the generated code.
- **What matters to no sentence is still tried.** The checker leaves such a field empty, since nothing depends on it. Here
  it gets a value of its own in every row, or a page that showed the wrong field would look right.
- **It is an option, not a part of every build,** because a build can't need a browser. Playwright is used if it is
  there. The tests do this for every sample, and break pages in 67 ways to see that each is noticed: 32 in what they show and do, and
  35 in where things are.
- **It is for any page.** It looks for what a person or a screen reader finds: headings, lists, labels, buttons, links. So a list may be a table or a row of cards, and
  what the page is made of doesn't matter. `given look app.given DIR` holds a page you wrote yourself to the sentences. [design/targets/looking.md](design/targets/looking.md)
  says how a page is started and put in a situation, what is looked for, and what is not seen. The page made here in Svelte is started like any other. The tests do it for one
  app written by hand in five ways, from tables to `<div>`s with roles, and break those too.
- **What the page keeps has to be right too,** and not only what it shows, after everything that is done by hand.

The markup is plain HTML: a `section` with a heading for each list, a `ul` of what is in it, a `dl` for its columns, and a
label for every box. `page.css` is how that looks until you say otherwise: light and dark, on a phone or a wide screen.
Everything in it is in a layer, so any style of your own wins. Once you have changed it, it is never written over, and it
can be emptied, because `layout.css` keeps what the sentences and the next part promise. `page.ts` does three things that markup can't: it says a refusal
again when it is the same one, keeps the place of whoever uses a keyboard when the thing they were on goes away, and keeps what a link or
the Tab key goes to out from under a header that stays.

### Finding things

`Show a search box for issues by title and author.`, `Show a filter for issues by stage.`, `Show a way to sort issues by due.` and `Show 20 issues at a time.` say how one person looks at a list that is on the page.
They change nothing that is kept, so nothing else that is checked depends on them. [Their design](https://github.com/vibesdotdev/given-lang/blob/main/design/find/README.md) says what each promises.

### A form to change something

`Show a form to change an issue with title and due.` puts a "Change" button beside each issue in a list, which opens the form. "An open issue" is for those in open issues only.
[design/pages](design/pages/README.md) has the reasons, and `tests/edit.test.ts` tries each of these in a browser:

- **Save is one change,** which happens or doesn't, so a rule sees everything that was typed together. A refusal is shown in the form, and keeps what was typed.
- **Only what someone typed in is changed.** The other boxes follow what is so, also while the form is open. For one box that two people typed in, the last to save wins, and nobody is told.
- **Cancel and Escape change nothing.** Before the page is left with something typed and not saved, the browser asks.
- **What something belongs to can be changed there** if the form names it, as with an input. Otherwise it stays settled.
- **`--look` opens it, fills it in and saves it,** and looks at what is in its boxes before, and after a refusal. `tests/look-edit.test.ts` breaks the form in 12 ways, and each is noticed.
  It doesn't measure where things are inside the open form.

### Where things go

What is shown is in the order of the file, until "Put …" says otherwise. [design/layout](design/layout/README.md) has the reasons, and
[blood/layout.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/layout.blood) works out where everything goes. `--look` measures it at 360 by 640 and at 1280 by 800, with nothing on the page, with
the most the checker had, and with names of 62 letters without a space:

| Sentence | Promise |
|---|---|
| `Show a header at the top.` | There is one, with nothing above it, from side to side. What the page is called is in it, and everything that wasn't put in it starts below it. |
| `Show a header that stays at the top.` | It is also there after scrolling to the end, nothing shows through or over it, and it takes at most a third of a phone. A screen lower than 24 lines keeps nothing there. |
| `Show a "Help" link to "https://…".` | It goes there, or to a place on the same site, such as "/help". |
| `Show links to the sections.` | One for each, in order. Following it leaves the heading of that section where it can be seen. |
| `Put … in the header.`, `Put … in a section called "Shelf".` | Everything named is inside, in that order. The section is named by its heading. |
| `Put … beside each other.` | On a desktop, each to the right of the one before, with their tops in line. On a phone, one below the other in the same order. |
| `Put … below ….` | It starts below, on every screen. |
| any page | Nothing is cut off, wider than the screen, or on top of something else. The Tab key goes to everything that can be used in the order it is read, and back, and each can be seen then. One `main`, no level of heading left out. |

- **What can't be put somewhere is refused when it is read:** what the page doesn't show, or shows twice, a list in the header, two places for one thing, and
  one below another that is below it. The order of these sentences makes no difference, so neither does which is said first.
- **A header with nothing in it is not built.** It would be an empty bar, and Given makes up no words.
- **What is left to taste is not sayable:** colours, sizes, "modern". Neither is a footer.

### Several pages

[design/pages](https://github.com/vibesdotdev/given-lang/blob/main/design/pages/README.md) has the sentences and what they promise. They are read, said back, published and checked, in
[blood/pages.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/pages.blood). Svelte writes them. A target that was made for one page (`"form": 3`) names the sentences it can't follow, and writes nothing.

- **There is one file for each page,** and `pages.ts` for what goes from one to another: links, Back, where someone was on a page, where the keyboard goes on. It knows
  nothing about the app or Svelte. `addresses.ts` is the only one that has an address in it.
- **What was typed and not saved stays** when its page is left, for each issue by itself, until it is saved or let go of.
- **Before it asks, it tries.** A button can remove things in many ways, also through a rule. So what it would do is done with every rule, compared, and undone before
  anyone hears of it. If a rule refuses, that is said and nothing is asked.
- **`--look` can't try these pages yet,** nor a form behind a button or asking first, and says so. `tests/addresses.test.ts` has each of them in a browser, for one app.
- **An app with pages has to be at the start of its site,** and what isn't there yet, because it is still on its way from a server, is said to be gone.
- **Whatever is on no other page is on the first,** at "/", so a file without such a sentence means what it did.
- **Two things that could have the same address are refused** when they are read, and so is a page by a field that two could share.
- **What may be meant is only mentioned:** a page that no link leads to, a link inside the app to no page of it, and a page with nothing on it. `given check` says "careful".

## Targets from anywhere

Six targets live here: Blood, TypeScript, Svelte, SQLite, Postgres and MySQL. Any other is a program, or
[a folder that says what it is](design/targets/folder.md) and can come from elsewhere with `given add`: `given build app.given --to ./my-target`. The program reads one JSON
message from its input, writes one answer and stops, so it can be written in anything.

| Sent | Answered with |
|---|---|
| `{"ask":"generate","program":…}` | `{"files":[{"path","text"}]}`, or `{"cannot":[{"n","why"}]}` naming each sentence it has no way to do |
| `{"ask":"try","program":…,"dir":…,"cases":[{"world","me","change"}]}` | `{"results":[{"world","sets","numbers","refused"?}]}`, one for each case |

- **A target is not trusted.** It is accepted when it agrees with the checker on every change tried: the same
  things afterwards, the same numbers and sets, and a sentence that says no where one should. So a person or a model
  can write one. This is testing, as bounded as the rest, and says nothing about what a page looks like.
- **[examples/targets/python](https://github.com/vibesdotdev/given-lang/tree/main/examples/targets/python) is one,** in about 200 lines, and agrees on every sample. It is
  written against nothing but the message, which is how we know that the message says enough.
- The ones that live here go through the same comparison, but are given the middle form instead of the published one.
  Their code has to stay close to the wording, so that it reads well and can be lifted back into sentences.

### Asking `given`

`given` with nothing after it reads one JSON message and answers it, which is how another program can read sentences, check them, write code and
hold it to them, or work out what a change comes to. [blood/asks.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/asks.blood) lists the messages about sentences, and the table above has
those about a program. The tests here use nothing else. They may still change; the published form doesn't without its version going up.

### The published form

`given core app.given` prints it. The types are in [blood/core.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/core.blood), and `given` is its version. In version 2, a `set`
change has `with`, any number of fields that change at once, and what is settled is a guard like any other. In version 3, every guard, every limit in `refuses` and every `implied`
promise has `tells`, beside `says`, and `refused` in an answer has to be one of those: `says` is for a comment, and `tells` for whoever is refused. `n` is the statement.
A page has `header`, `link`, `links` and `put` too, which a target that makes no page needs nothing of.
In version 4, `page` has pages with addresses of their own, what goes on them, what opens with a button and what is asked first. It also has days: `today` is a thing there is one of, with one
field, `day`, and beside the things it says `"today": {"in": "Europe/Amsterdam"}`. An amount can be `later`, `first` or `days`. What a thing's own page shows (`facts`) can be how many of something it has, as in a list. A program without any of those is still published as version 3, so a target that knows only that can go on using it.
A target for version 2 answers with `says`, so it is no longer accepted, and has to use `tells` there and nothing else.

In version 4, a program can have `sees`, where `when` says who a thing or a `field` of it is shown to, and `known`, with what may be known all the same. Without
those it is still version 3. A target has to answer `"knows": 4` with its files, or nothing is written, and a result has `seen` too: `world`, `sets` and `numbers` as they are for `me`. A target made of patterns needs `"hiding"` under `"can"` in its `target.json`, and finds them in `logic.sees` and `logic.known`.

In version 5, people sign in, and `signing` says who, by which field, for how many days, and what is so for the first of them: `{"set": "people", "by": "email", "days": 30, "first": {"admin": true}, "asked": "invited"}`. What this asks of the rules is among the rules already: no two have the same, and the first can be added while there is nobody. `asked`, when it is there, is a flag that is set when someone asks for a link that lets this one in. Whatever makes the link turns it off again at once. Who signs in, and how, can't be seen from the rules, so a target that doesn't know this must not write anything. With `"only": {"n": "8", "tells": "…"}` nobody else is told anything, not what everyone may know either, and whatever they ask for is refused with those words, but to be the first. That is asked once, of whoever asks for a change, and not of what it sets off, of midnight, of `everys` or of an answer from outside: nobody asks for those. [Signing in](design/signing-in/README.md) says what it has to do.

- The middle form has a short way to say each common thing. This has one way for everything, so there is less to
  support: every condition is one expression, and every limit is a set of things that are `wrong`.
- `row` is the one a condition is about, `it` the one the sentence is about, and `me` whoever is asking.
- **Nothing** comes from following a link to something gone. Arithmetic with nothing is nothing, and comparing with it is
  never true, not even "is not". Setting a field to nothing leaves it as it was, and adding with nothing gives the blank.
- A change is followed by rounds. In each, find everyone who joined or left a rule's set since the last round, then
  do what those rules say, in order. Stop when nobody did. A rule's `if` is read as things are when its turn comes.
- `guards` are asked just before each single change, about the row as it is. Setting a field to what it is already changes nothing.
  When several change at once, every guard sees the row as it was before any of them. An id never changes.
- What takes the place of something is not the same thing. In one change, with all that it sets off, an id that was there when it began,
  or that came and went in it, is never given out again. So whoever removes a room and adds one has added a room and removed a room, and
  what follows from either follows.
- `refuses` are looked at once at the end. What was already wrong before the change doesn't count. A promise marked `implied` is
  one too: nothing may belong to something that isn't there.
- Everything in an effect is worked out before any of it happens.

## Ordinary sentences

`given`, the program written in Blood, also reads sentences that aren't in the clear form, such as "Deleting a user deletes
all of their notes". No model is part of it. The clear form goes first, so what it reads is read as it always was. Only what it
refuses is taken apart by what it is built from: groups, what words like "their" refer to, conditions, who may do what, and
what happens. Every way of doing that which leads to a meaning is said in the clear form, and has to be read back as the same.

- **One meaning** is taken, and `read` shows it in the clear form.
- **More than one** is refused, with a clear sentence for each. "Emails are unique" can be a rule that stops people or a promise
  that is only checked. "Users who aren't active can't add notes" can be about who is asking or about whose note it is.
- **None** is refused, with the one or two closest clear sentences, filled in with the words that were used.

In the clear form too, **"the member" is never all of them**. After an event about a booking it is that booking's member. If a
task belongs to two members, or a member can have many bookings, it is refused with the clear sentences to choose from. Removing,
marking or changing all of them needs the plural: "all members".

**What is done to others says whose they are.** "When a member is removed, delete the unpaid bookings" can be that member's or
everyone's, and the second can't be undone. So if an event about one thing removes or changes others that go with it, by a link or
by a link of a link, and nothing says which, it is asked. "Their" says it is their own, and "all" that it is all of them. Only a sentence
that is word for word in the clear form is taken as it stands: "Whenever a member is removed from members, remove bookings." This looks at the
meaning, in one place that every way of saying it goes through: [blood/whose.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/whose.blood).

**A number says whose it counts.** "Workshops where the number of signups is more than their places" can be about each workshop's own signups or about
all there are, and nobody would notice which before it refuses someone. So it is asked, in the clear form too, wherever a number can stand: "never", "only", "refuse",
"get", and what something is set to.

| Said about a workshop | Counts |
|---|---|
| the number of their signups, whose number of signups, with more than 3 signups, with more signups than their places | that workshop's own |
| the number of all signups | all there are |
| the number of signups | it is asked, with both to choose from |

- "Its", "my", "that workshop's" and "its workshop's" work like "their". If signups belong to a workshop in two ways, "their" isn't enough, and each way is offered.
- It is also asked when only the other side leads there: "Only add a signup when the number of signups is less than its workshop's places."
- Where it can be only one thing it is not asked. "Only add a signup when the number of signups is less than 100" is all of them, and in "Show workshops as a list with
  the number of signups" each line has its own.
- **"There are no signups"** and "there is a signup" are numbers too, and the same goes for them: "it has no signups" is its own, "there are no signups anywhere"
  is none at all, with conditions or without. In "when I am an admin or there are no admins", about a user, admins belong to nobody, so it is not asked.
- What is said back is "their" or "all", and "it has" or "anywhere". If a later sentence says that signups belong to a workshop, an earlier one that counted them has to say which.
- There is no such question about totals. "Get the total price of orders as …" is about all of those orders, and a condition can't have a total in it yet.

`readings` in [blood/readings.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/readings.blood) gives all of them, for something that wants to ask. One reading can
be more than one sentence. Something that can be said but changes nothing, such as "Admins can delete notes", is refused with the reason.
[tests/ways](https://github.com/vibesdotdev/given-lang/tree/main/tests/ways) has the lists of sentences this is measured with: `bun tests/ways/score.ts known show`.

## Loose English

`given fmt` makes what someone wrote clear, in this order, and stops at the first step that settles a line:

1. The fixed grammar reads it, ordinary sentences too. What it reads needs no model. What it reads as two sentences becomes two.
2. A model proposes readings, if there is one. It never decides: the grammar has to read each, and one that uses things nobody
   declared, or puts words on the page that the author didn't write, is thrown out. What is written down is what the grammar says back.
3. The checker runs the readings side by side, and finds the shortest situation in which they do or show something different.
   If there is none, there is nothing to ask: the first is taken, and the others are mentioned. Two readings of the grammar itself are
   always asked about. A few of each thing may be too few to tell them apart. The exception is when only looks are at stake: whether a header stays
   when someone scrolls is chosen, and it says so.
4. Otherwise somebody has to say. Nothing is written until every question has its answer.
5. The checker looks at the result, whatever the model thought, and asks if something is only promised, only looked at when it is
   added, a right that people can give themselves, never lets anything through, breaks a promise, or can be done by
   anyone while another sentence limits the like. And if what "Only add …" keeps out can still be brought about by changing something
   later: `slips.blood` looks for the shortest such change, and what is offered is "Never allow …", if that lets the same
   things be added. If it doesn't, what is offered is that the field can't be changed.
6. Every sentence is written in the clear form, which is what `read` says back, if the whole program still means the same.
   A reason, and which statement it replaces, stay.

- **"Not settled: …" is a sentence.** It does nothing, and is shown by `read`, `now` and `check`. `given build` stops at one unless told
  `--unsettled`. If any part of a line can't be said, the whole line stays so, because half of what someone asked for looks like all of it.
- **Formatting doesn't move a number** once Given knows the file, a sentence mentions a number, or the file was clear already. What a line
  needs besides its first sentence then goes to the end. If somebody else moved one, by putting a line above it, the numbers that
  sentences say are put right, and that is said.
- **`--add` keeps promises,** the implied ones too. If one would break that held before, nothing is written, and it says what would keep it.
  What was settled for the file as it was isn't worked out again, if what is added only says no or does nothing: whatever that stops, it stops
  altogether, so there are fewer situations and no new ones. The sentences may then only disagree where they didn't if "Only …" is added,
  which is asked halfway through a change, so that is looked at again.
- **It is stable.** Lines in the clear form don't change again, and one that a model could not settle is not asked about again without `--again`.
  With no model, that isn't recorded, so a later one gets its turn.
- **An answer goes with its question.** What the model said is kept, outside the folder, until the file is written. If it is
  gone, the question is asked again, instead of taking a letter for something it wasn't about.
- Your words, and what was filled in, are in the lock file under `words`.

`given fmt` is never part of reading, checking or building.

## Code back to sentences

Generated code comes back exactly. Ordinary code comes back as a draft, because it shows what a program
does and not what was meant. A "whenever" is only drafted when every function that makes the same change
also does the same follow-up. If they differ, both are named and nothing is assumed. Code that fits no
sentence is listed with its line number.

Where things are comes back too: a `header`, links, sections with more than one thing in them and a heading of their own, and the classes `beside` and `below` that
the Svelte made here uses. What someone else's CSS puts beside something isn't seen.

What a function asks before its change, `if (!title || hours > 40) return`, is drafted as "Only add a task when …", and `if (…) { … }` around
all of it is the same. The sentence has to stop exactly what the code stops: `tests/lift.test.ts` runs both on the same calls. So
`if (member?.banned) return` is listed as not understood until the code also says what happens when there is no member.

## What this does not do

- **Not everything is proved.** Without a solver, or where it says "so far", it covers every case up to N of each (2 unless you
  say otherwise), and the numbers and dates it lists. Most mistakes of this kind show up with two or three, but that is not a proof. See [what is proved](#what-is-proved).
- **A database in use can be told to skip its sentences.** The schemas take every row in turn, as the checker does. [What gets past that](#one-change-at-a-time)
  is short, and longer for MySQL.
- **Of things with very many fields, only every two changed together are tried,** and the check then says that it gave up.
- **It cannot tell whether a sentence says what you meant.** Saying it back is the only safeguard.
- **Of what generated programs are made of, only TypeScript reaches [a source](#sources).** A page needs a server between, and Blood
  doesn't do it yet. Every row is in memory, and a change waits for the source. Postgres and MySQL are targets: they apply the sentences
  themselves, for any program that uses them, and nobody wrote a source for them yet.
- **A page is only looked at when asked.** `given build` compares the logic under a page every time, and what is on the
  screen with `--look`, in Chromium and no other browser. That tries some of the changes, not all of them, and says
  nothing about whether a page is pleasant to use.
- **The Blood target reuses the lowest free id,** though never in the change that freed it. A real system should not do that at all.
- **Written by the Svelte target only:** pages with addresses of their own, a form behind a button, and asking before something is removed. `given lift` doesn't bring these back from code yet, nor a form to change something.
- **Not sayable yet:** menus and tabs, times of day, grids and turns, and numbered lists. `samples/` has one app for each,
  and `tests/samples.test.ts` lists which are waiting.
- **Lifting knows a handful of common patterns** and reads only TypeScript and Svelte.

## Written in Blood

### Not tied to Bun

Bun is where this was quickest to try out, not a decision. `given` is one program written in Blood, all of it in
[blood/](https://github.com/vibesdotdev/given-lang/tree/main/blood). How TypeScript and Svelte are written
is in `targets/`, and `blood/files` has the scripts that try code, pages and databases. It is part of the program, and Bun only runs the tests.

The first `given` was written in TypeScript, and both were kept until they said and wrote the same. That was worth a lot: it showed that the
TypeScript checker took one situation for several, and missed one way of saying a limit, and that a set could be named
after what it is made from, which nothing ever finished reading. With one program left, this is there instead:

- **What it answered then is kept,** in `tests/kept`: about 4,200 answers to samples, random programs, damaged texts, code to lift and a file that
  grows. A difference shows up as a difference in git, for someone to accept or not.
- **A second one that shares nothing with it.** `tests/second.py` works out what a program does from [the published form](#the-published-form) alone.
  It wanders through situations, and every change has to come to the same. What is said to hold may never break on the way.
- **What is generated is run,** in TypeScript, Blood, Python, SQLite, Postgres and MySQL, and has to agree on every change that is tried.

| Part | In Blood |
|---|---|
| What a program does | done: agrees on every sample, as any target has to |
| Finding what breaks, loops or disagrees | done, about 10 times as fast as it was |
| Proving promises for any number of things | done |
| Suggesting sentences, following examples, and warning about rights | done |
| Reading sentences, saying them back, and the published form | done |
| The `given` command | done. One file that needs nothing else, for Linux, macOS and Windows. Code it can't run where it is, it writes, calls untried, and ends with 2 |
| The lock file | done |
| Building Blood, TypeScript and Svelte, and building with any program as a target | done. TypeScript is run by whichever of Node, Bun and Deno is there |
| Building for SQLite, Postgres and MySQL | done, and tried on the real database with whatever is there to reach it |
| Looking at data files | done |
| Lifting | done. TypeScript and Svelte are read by the parsers of [blood-runes](https://github.com/aewing/blood-runes), which are built in |
| Trying a page in a real browser, with `--look` | done. What should be there is worked out in Blood. A script with Playwright, run by Node or Bun, does what it is told and says what it finds, on any page |
| Making loose English clear | done: `given fmt` |

## Open questions

- Numbers are whole, and 1.5 is refused with a hint to count in cents or grams. Every target agrees about whole numbers and
  few agree about the rest. Exact decimals would need the same rounding in all of them.

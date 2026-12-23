# Things that are kept elsewhere

`Given users from @crm.users.` says that users are not made up here. This is about where they can come from, what can be said for
sure about them, and how anyone can add a place we never heard of.

## What a source is

A **source** keeps things that Given doesn't own, under a name such as `@crm`: a JSON service, a folder of CSV files, somebody's database, a document store. It has
**tables**, as in `@crm.users`, and a table has rows with an id.

What is there already, and stays:

| | |
|---|---|
| `Given users from @crm.users.` | where things are kept. Nothing about how to reach it is said, and nothing has to be added to that sentence |
| `Each charge is answered by @bank.charge …` | a question to something that keeps nothing here, answered once. That is not a source |
| Targets | a program of anyone's own that reads one JSON message and answers it. A source is the same idea |
| `connect('db', sqlite(file))` | SQLite, within the program that runs. It stays the fastest way for a file of your own |

## What is said where

- **The sentences** say what a user is and that users come from `@crm`. They read the same when the CRM is replaced.
- **`app.sources.json`**, beside `app.given`, says how to reach it: which program to run, the address, what a field is called there. It has no meaning in it, so changing it never voids
  a check. It can be committed.
- **The environment** has the secrets. The file names the variable, as `{"env": "CRM_KEY"}`. A setting called something like key, token, secret or
  password that has text in it is refused, and so is an address with a name or password in it. A secret under another name isn't recognised. The source reads the variable itself. `given` and the
  program that is made look it up only to take it out of whatever the source says when something goes wrong.

```json
{ "crm": { "run": "./sources/http-json", "with": { "address": "https://crm.example/api", "key": { "env": "CRM_KEY" } } } }
```

`run` is a program, or a list with what goes after it. A path is from where the file is. It is started directly, and no shell looks at it.

**What runs it:** the program that is made, once it is told to connect, and `given data`, which first says what it is about to run. `given read`, `check`, `fmt`, `build` and the rest never do. So
`given data` on somebody else's folder runs what that folder says, like `npm install` or `make` would.

## What it can keep

What a source can do is up to the source, so it says it and is held to it. It says one of three things:

| `writes` | What it promises | What a change here may do |
|---|---|---|
| nothing | it can only be read | nothing there. A change that would is undone, and `given data` names each sentence that tries |
| `"one"` | one row at a time, and only if that row is still as it was | write one row there. A change that needs two is undone before anything is sent |
| `"together"` | all of a change or none of it, and only if nothing there changed since it was last read | anything |

There is no fourth, for a place that can only overwrite. It would lose what others wrote, and nobody would hear of it.

### Ids

- **Elsewhere they are often words,** and here they are numbers. The number is made from the word: 52 bits of its SHA-256, above every id that is a number. So it is the same after a restart, on every machine and in
  the database next to it, and there is no list to keep or lose. Two words could get the same number. For a million rows the chance is about 1 in 9,000, and then that reading is
  turned away with both ids named, never mixed up.
- **A new row gets its id from the source, always,** in the answer to the write. Until then it has one below 0, and once the answer is there everything that change made has the real one: what belongs to it, what "whenever" added, and what is
  kept in another place. That is all done before the change returns. For this a source that gives new ids is written to first.

### An answer that gets lost

A write was sent, and no answer came. Was it kept?

| | |
|---|---|
| Something was changed or removed | The source is read again. If it is there as it should be, it was kept. Otherwise the change is undone here, and whoever asked is told that it may still be kept there |
| Something was added, and the source says it `repeats` | It is asked again with the same key. It isn't added twice, and the same id comes back |
| Something was added, and it doesn't | **That can't be known.** A new row there can be ours or somebody else's. It isn't asked again, so `given` never adds it twice. The change is undone here, and whoever asked is told to look first. If it was kept it arrives later, as if somebody else had added it, without what else that change did here. A person who then does it again without looking does add it twice |

## Someone else changes it

That can't be stopped, so it is noticed. A source is read when the program starts, every so many seconds, and again whenever a write is turned down. What is
different then **arrives** as one change:

- **"Whenever" acts on it,** because it is about the data. A user who disappears from the CRM takes their sessions along.
- **"Only" is not asked.** It is about what someone does here. What happened elsewhere has happened, and between two readings steps are missed: an order that comes in paid was open once.
- **Every promise and every "Refuse anything that leaves …" is looked at,** after all that it set off. If one breaks, what came is not taken: the program goes on with what it had, and says so.
  If all of it can't be taken together, each row is tried by itself, so one bad row doesn't keep the rest out.
- **What is wrong from the start is taken,** and told. Not starting at all would help nobody. Only what gets worse is turned away, as with any other change.

So a program holds what it last could take, which can differ from what is there. A row that differs can't be changed from here until it is taken.

**What happens while no program is running sets nothing off.** It is there at the next start, and that is all that is known. If a promise is broken by it, that is told.

If two copies of a program follow the same source, both see a user disappear and both act on it. Removing sessions twice does no harm. Adding a note twice does. We can't tell that apart from
here, so one of them has to be told to act, and the others not to: `"acts": false`.

## Slow, down or wrong

| What happens | What is done |
|---|---|
| It doesn't answer in time (10 seconds, or what the file says) | It is stopped, and counts as down |
| Down when it is read | The program goes on with what it had, and can tell since when. At the start there is nothing to go on with, so it doesn't start |
| Down when something is written | The change is undone and says so. Whether it was still kept there is not known, so the source is read again, and what is found is what counts |
| A row of the wrong shape: a field missing, 1.5, a day that doesn't exist, a choice nobody named, the same id twice | Nothing of that reading is taken, and it says which row and field. Leaving out only that row would look as if it was removed, and "whenever" would act on it |
| A table that had rows is suddenly empty | Taken only when the next reading says the same. An empty answer is the most common wrong one, and could take everything here along |

A change waits for a write, and so does everything else that program does, as a change here is over when it returns. A question to a slow service belongs in "is answered by", which nothing waits for.

**Whoever runs the program can see it.** `troubles` in the generated `sources.ts` lists each source that is behind, since when, and why, in words, and also each sentence that something here breaks already. It can be
followed like everything else, for a page or an alarm. A line goes to standard error too. When the source is put right it catches up by itself, at the next reading.

## Large ones

Every row of a table is in memory, as with SQLite in generated TypeScript today. One reading is one answer. A source can say that nothing changed since the last one, which is cheap to send, and it can leave out rows that nobody
here needs. Sets too big for memory are out of reach. A database that applies the sentences itself, as Postgres and MySQL do, is the way for those.

## What can be promised

`given check` proves things about what the sentences do, starting from nothing. Rows that came from elsewhere may be in a state no sentence leads to, so for these a proof isn't enough:

| | |
|---|---|
| **Proved, or tried, as ever** | that the sentences break no promise by themselves |
| **Checked as it runs** | that what the program holds keeps every promise. With a source connected, promises are looked at after every change, and one that would break is undone |
| **Kept at a source that writes together** | the same there, as far as only programs with these sentences write to it |
| **Kept at one that writes one at a time** | only what is about one row, such as a price that is never less than 0. Two programs that each add the last allowed session both succeed, as neither touches the other's row. It is noticed at the next reading |
| **Not kept** | what others do there. A change that writes to two sources: one is written after the other, and if the second fails the first is put back. If the program stops in between, or that fails too, half of it stays, and unless the program stopped it says where. What was removed at a source can't be put back, as it would get another id, so that is written last |
| **Not known** | anything newer than the last reading. A decision can rest on a row that is that old |

## A source of your own

A source is any program. It reads one message, writes one answer and stops, so it can be written in anything and never shares a crash with what uses it. `source` is the version, 1 for now, and goes
up when a source that was right would no longer be. Every message has `with`, the settings as they are in the file, and `tables`, with the fields and types that the sentences give them.

| Sent | Answered with |
|---|---|
| `{"source":1,"ask":"about","with","tables"}` | `{"source":1,"writes"?,"repeats"?}`, and `"lacks":[{"table","field"?,"why"}]` for what it doesn't have |
| `{"source":1,"ask":"read","with","tables","since"?}` | `{"version"?,"rows":{"users":[{"id":1,"name":"Ada"}]}}`, or `{"same":true}` if that is still the version. One that writes together always has a version |
| `{"source":1,"ask":"write","with","tables","since"?,"key","writes":[…]}` | `{"kept":true,"version"?,"ids"?}`, `{"stale":true}` if something is no longer as it was, or `{"cannot":"why"}` for whoever asked |

A write is one of `{"table","new":1,"put"}`, `{"table","put","was"}` or `{"table","drop":id,"was"}`.


- An id is a text, or a whole number from 1 up to 4503599627370495, and always the same for the same row. A link is the id of what it is to, or 0.
- `was` is the row as it was last read, and `put` all of what it should be. A new one has no id. `"new"` counts them within the message, `"ids":{"1":"8f3a"}` says which each got, and a link to one that is new too is `{"new":1}`.
- `key` is another one for every write. With `"repeats":true` a source says that for the same key it does nothing twice and answers the same.
- `version` after a write says how everything is now, for one that writes together. For the others there may be more that is new, so it is read again.
- Anything else than an answer is trouble: it goes to standard error, and the program ends with a code other than 0.

**It is not trusted.** `given data app.given --try` holds it to what it says, in a place that is empty: every kind of value comes back exactly as it was put there, an old version is turned down and changes nothing, of
two rows where one is old neither is written, and of eight programs that write at the same moment one wins. After that it takes out what it put in. If the place isn't empty only reading is tried. This is testing, and it can't
show what happens when a machine stops halfway.

`given data app.given` reads every source and says what is missing, what has the wrong shape, which sentences want to change what can't be, and which rows break a promise, as it does for a SQLite file.

## Built to prove it

Two, neither known to `given` in any way: `examples/sources/files` in Python, for CSV and JSON files, which writes together, and `examples/sources/http-json` in JavaScript, for a service that has
`ETag` and gives out UUIDs, which writes one at a time. It sends its key only to the address itself, over https or within this machine, and leaves it behind when it is sent on to somewhere else. If either needed something that isn't in the table above, the table would be wrong.

## Not now

- **A page by itself can't use a source.** It can't run a program, and a secret in a page isn't one. It needs a server between, which generated Svelte doesn't have.
- **Only generated TypeScript reads sources as it runs.** Blood could, in the same way.
- **Postgres and MySQL as a source,** instead of as a target. Someone can write that now. It would be slower than what we could build in.
- **Being told of a change** instead of asking every so often.

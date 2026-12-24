# Several languages in one app

`examples/mix` is a repair shop with its page in Svelte, its server in Blood, the section "People" of the page in Blood too, and the "Collected" button of the server in
TypeScript. All of it is written from [the sentences](../../examples/mix/desk.given) and [seven lines](../../examples/mix/app.build.given) that say which part is in what.

```
bun examples/mix/start.ts                                  builds it and opens it on http://127.0.0.1:4173
bun test examples/mix/mix.test.ts                          two people in two browsers, and TypeScript that cheats
bun examples/mix/hold.ts samples/stock.given               every change the checker tried, by way of the page, HTTP and SQLite
bun examples/mix/hold.ts --in-browser samples/stock.given  the same, decided by Blood in Chromium
bun examples/mix/measure.ts                                the numbers below
```

It is a prototype beside Given, and not a part of it: `write.ts` does what `given build` would. Given doesn't read `app.build.given` yet.

## What doesn't work

- **A number that is too big stops the server for everyone.** With `stock.given`, someone who orders 9007199254740991 of something that costs as much makes a sum that doesn't
  fit. Blood then ends the whole program. Nothing that was kept is lost, and nobody can do anything until it is started again. The TypeScript that Given writes refuses such a
  change. The Blood it writes has to do the same before a server like this is for anyone else. The repair shop has no numbers to fill in.
- **It only answers this machine.** Nobody signs in, and everyone would see everything. Started with `--host` it stops and says why. Behind it lies more than signing in: Blood's
  TLS calls itself unaudited and not for production, so something else has to do TLS in front of it.
- **It is slow with a lot.** Every change copies all there is in memory, and every page is sent all it shows, each time. With 10,000 repairs that is 692 KB for each page
  and about 45 changes a second. For a shop it is plenty, and for more it is not.
- **Blood on a page costs more than it saves.** The section "People" is 47 KB zipped, and the whole page in Svelte is 32 KB, with or without it. It is worth it for something
  that Blood does better, or to have the same logic in both places, and not for a list and a form.
- **Blood 0.0.19 needs Clang 19 for this.** Its README says 16. With Clang 18 the build stops at `getelementptr nuw`. A server alone needs nothing more.
- **Not tried:** Postgres, a phone, Safari and Firefox, a page that is written first on the server, a section in Blood with cards, tabs or a table in it, a file made by an older
  version of the sentences (one with other fields is refused at the start, and not brought over), and what happens when the disk is full.

## What works, and how that is known

| | |
| --- | --- |
| Changes asked for with the page's own code, over HTTP, from the server in Blood, kept in SQLite and read back | all come out as the sentences say: repairs 2847, stock 4000, booking 4000 |
| The same changes decided by Blood in Chromium, without a server | the same 2847, 4000 and 4000 |
| The same with one sentence taken out of the generated Blood | found out, and it says which change is wrong |
| Two people at two pages | each sees what the other does, keeps what they were typing, and is refused in the words of the sentences |
| Another app, `todo.given`, with nothing said but the sentences: a form, boxes to tick, a number and a button | works in two browsers, with the page as Given writes it |
| Forty people who each start a repair at once, where two may be in progress | two are started and 38 are told why not |
| The server killed in the middle of changes | all that anyone was told is done is in the file, and SQLite itself finds nothing wrong with it |
| TypeScript that removes the wrong repair, adds something to what it was asked, asks for something else, asks twice, makes up a ticket, lies, stops, or never answers | no sentence is broken in any of the eleven, and nobody else waits |

Asking for more changes than 4000 is up to the checker: it stops there for each target.

One mistake was only found by all of it together. What does "Collected" was sent what the page may see. The page never shows the stage of a repair, so that code found nothing
to collect, and did nothing. Each part has a seam of its own.

### How big and how fast

Measured on a shared machine with 4 cores that was busy with other things (a load of about 25), so these are more likely too high than too low.

| | 10 repairs | 1000 | 10,000 |
| --- | --- | --- | --- |
| What a page is sent | 1 KB | 67 KB | 692 KB |
| A change, until the answer (middle) | 0.6 ms | 2 ms | 24 ms |
| "Collected", by way of TypeScript | | 10 ms | 23 ms |
| Until another page has it | 1.3 ms | 4 ms | 29 ms |
| Changes a second, 50 people at once | 614 | 264 | 44 |

The server is one file of 7.3 MB and used 21 MB of memory after that. Building it took from 40 seconds to 6 minutes, by how busy the machine was, and with `--dev` 30 seconds to 4 minutes.

| Blood on a page | |
| --- | --- |
| The section "People" | 133 KB, 47 KB zipped, built in 3 to 13 s |
| The logic of a sample, with all its rules | 190 to 232 KB, 63 to 74 KB zipped |
| Making it ready | 1.1 ms |
| One change decided, from JSON to JSON | 0.04 to 0.06 ms, with a few things there |
| The list of customers as HTML | 0.1 ms for 10, 34 ms for 1000 |
| From opening the page until it is there | 213 ms |

Blood's std has no HTTP, no SQLite and no TLS. Its own packages do: `http` and `bsqlite` are what is used here. `bsqlite` isn't SQLite but the same thing written in Blood,
so its files are read by SQLite in the test. `http` passes on at most 256 KB from another program at once, so a bigger answer says "look" and the page looks.

## The seam

Everything between the parts is worked out from the sentences, by `examples/mix/seam.ts`. It is in Given's own words and names no language:

- **What is read:** which things, with which fields. A page is sent only what is on it. The stage of a repair isn't, so it never leaves the server.
- **Sets and numbers,** worked out where everything is known, and sent as ids and numbers.
- **What may be asked for,** with which fields: one for each form, box and button. What isn't on the page is not a question that the server knows.
- **What each can be refused for:** the words, and which statement they come from.

A page asks with `POST /given/ask`, and hears of others from `GET /given/changes`, which stays open. Every answer has the whole view, and a number that says which of two is later,
so nobody has to put together what changed. Asking again after a lost answer has the same `once`, and does nothing twice.

The section in Blood is a function from that view to HTML, and what can be asked for is written in the HTML. The page around it knows nothing else about it, and it knows nothing about the page.

**A part of the server in another language decides nothing.** It is sent a ticket that works once, and what its own sentence reads. It says which changes it wants. The server asks
whether that button may do such a thing, whether it is still there to press, and then every rule, as for anyone. The page is told what the server says, never what that part says. The
TypeScript for the button is what Given writes today, to the letter. Only what it stands on is another, of 44 lines.

What this can't stop is a part that does less, or picks another thing that it is allowed to do: a "Collected" that removes another repair that is ready breaks no sentence.
The checker finds that, as such a part can be held to the sentences like the rest. That isn't built here.

**Who may see what** has one place, `seen` in `targets/blood/asks.blood`. Everything that leaves the server goes through it, also what is sent to a part in another language.
For now it leaves nothing out. What lane `maysee` found fits in it: one view for one person, the same in every answer, and something that they can't see gets the very words of
something that isn't there, which the test holds it to. Two things have to come with it: news goes to each person and not to all at once, and Blood has to know version 4 of the
published form. Until then a program that needs version 4 is refused here, and so is one that asks something outside.

## The smallest set of changes to Given

1. **The seam in the published form.** `seam.ts` is 127 lines, and belongs in Given in Blood, so that every target gets it. It needs one thing that the form leaves out now: the boxes
   in a list. `write.ts` takes those from what was read.
2. **Sums that don't fit are refused in generated Blood,** as in TypeScript.
3. **A server never uses an id twice.** Generated Blood gives a new thing the lowest id that is free. That is what the checker wants, and on a server an old page would then
   press a button on something else. `write.ts` changes it in three places.
4. **Forms wait for the answer.** `await` in the form that Svelte is given, and nothing else in its components. For a page that keeps
   things in the browser nothing should change, which isn't tried.
5. **A form of names for patterns, `snake`,** as Blood and SQL need it. That is done here, in `blood/pattern.blood`.
6. **What a target says it can do** needs three more words: a section in somebody else's page, a button on somebody else's server, and which places it can keep things in.
7. **Words for what a server adds:** "That is no longer there.", and that it can't be reached. They are in English in the code now, and no sentence can change them.

The rest is patterns: 822 lines for the Blood side, of which 313 are the server, and 190 for the page's.

With this, a server in another language is those same patterns once more, and no other language has to hear of it.

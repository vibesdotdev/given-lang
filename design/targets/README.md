# Design: no language is built in

**The criticism.** Given said a program can become anything, yet six targets were part of it: Blood, TypeScript, Svelte, SQLite, Postgres and MySQL.
Everyone got all six, whichever they used. They also had a way in that nobody else has. TypeScript, Svelte, SQLite and Postgres have left since. A target of your own gets a JSON message
and has to work out the rest. It can write logic, but it can't have its page looked at, its database checked, or its code read back.

**The idea.** Given knows what an app is, and no language. A target says how each part of an app is written in its language. Given does
everything else, for every target alike, and none is part of the program.

## Where we are

| Part | Today | Lines of Blood |
|---|---|---|
| Writing code | one writer inside, for Blood. TypeScript, Svelte, SQLite, Postgres and MySQL are [folders](https://github.com/vibesdotdev/given-lang/tree/main/targets) that nobody has before asking for them | 620 |
| Looking at a page | inside, for [any page that can be started](looking.md) | 1,300 |
| Reading code back | inside, for TypeScript and Svelte | 1,780 |
| Looking at data | inside, for SQLite, with the SQL that asks for it | 590 |

That is about a seventh of the 28,900 lines in `blood/`. What a target would need is there already in one case:
[examples/targets/python](https://github.com/vibesdotdev/given-lang/tree/main/examples/targets/python) is a target from outside, in 191 lines, and agrees with the checker on every sample.

## Who does what

| Given does | A target says |
|---|---|
| reads, checks and proves the sentences | |
| works out names, and what each file needs from the others | how names look (`waitingRepairs`, `waiting_repairs`), and how a file asks for another |
| works out every condition and sum: brackets, and what happens when something is gone | how "and", "equals", "how many" are written |
| works out what is on a page, in which order, what it is called and what goes with what | what a list, a form, a button and a header look like |
| writes the files, leaves alone what someone edited, removes what is no longer needed | which files there are |
| holds the result to the sentences | how to start it |

## What a target can do

[folder.md](folder.md) has what is in its folder, how it gets to an app, and what someone could do with one that means harm.

A target does any of these, and says which. It can build on another: Svelte brings pages, and needs TypeScript for the logic.

| It can | Given holds it to |
|---|---|
| **apply rules** | the same outcome as the checker for every change tried, as today |
| **keep things** | the same, with others changing things at the same moment |
| **show pages** | what the sentences say is on the screen, found by what a person or a screen reader finds: headings, lists, labels and buttons. Never by how one target writes them |
| **run** | it starts, and says where |
| **read code back** | what comes back means the same |

## How a target is written

**As patterns.** One small file for each part, in the target's own language, with gaps that Given fills. For a list in Svelte:

```
<section aria-labelledby="«id»">
  <h«level» id="«id»">«title»</h«level»>
  <ul role="list">
    {#each «rows» as «it» («it».id)}
    <li>«each part»«part»«end»</li>
    {:else}
    <li>Nothing here.</li>
    {/each}
  </ul>
</section>
```

- **Patterns decide little.** They can repeat, leave out, and choose by kind. Anything more is worked out by Given, once, for everyone.
- **They are text, not a program.** They need nothing installed, and getting one from somebody else doesn't run their code when files are written.
- **People choose the names, and a target's own give way.** Somebody may call a sum "total", and so may a file that the target copies. A target says which names are its own,
  in `ours`, and which words its language keeps, in `reserved`. `«safe camel name»` is then `total_`, only where the two would meet, and everybody else still finds it as `total`.
- **Files that never change** go beside them, such as what generated TypeScript needs to run.

**Or as a program,** for what isn't a matter of wording, by the message there is today. No target that is here needed that. A target can use patterns for most parts and a program for one.

## Getting one

```
given add svelte
given add ./my-target
given run app.given
```

`given add` writes in `app.build.lock` which target it is, which version and its hash. Nothing is fetched unless someone asks. Something that is run, and not only filled in, is named before the first time.

**Blood is one of them.** Given being written in it means nothing to someone who wants a Svelte app. If one target had its own way in, we also wouldn't
notice what the others are missing.

## Different languages in one app

What an app is made of has names already: its page, a section, a button, where things are kept. So which language a part is in can be said in sentences too. They are in
a file of their own, `app.build.given`, because what an app does isn't changed by what it is made of:

```
Build the page with Svelte.
Build the server with Blood.
Build the section "Prices" with Blood.
Build the "Send invoice" button on the server with TypeScript.
Keep everything in Postgres.
```

- **The smaller part wins.** The section "Prices" is on the page, and in Blood all the same. Whatever isn't mentioned goes with what it is in.
- **A part that isn't there is refused,** and so is one its target can't do, before anything is written.
- **With one target there is nothing to say.** `given add svelte` is enough.

`given build` and `given run` read this file and refuse what is wrong in it, and `given read app.build.given` and `given fmt app.build.given` work as for any other. A page
in one target with a server in another works: [server.md](server.md). A section, or a button of the server, in a target of its own is only read and refused so far, before anything is written.

**The glue comes from the sentences.** They say what goes from one part to another: which lists it reads, which changes it may ask for, with which fields, and the reasons it can be
refused for. Given works out that seam, and both sides are written from it, so neither has to know what the other is written in. Between a page and a server it is JSON over
HTTP. Inside one program it is a call, and for Blood on a page that means WebAssembly.

**Every change is decided in one place.** A part can ask for a change. Only the part that keeps the data makes it, after asking every rule. So an endpoint in another language
can't get around a rule, whatever is wrong with it.

**What is tried is the app as it was put together.** Each target is held to the seam by itself, so not every pair has to be tried, and then the parts someone chose are started
together and go through the same changes as always.

A server written from the sentences and Blood on a page have both been tried, in [a repair shop](../mix/README.md) with all of the above in it. They work. Of those, Given has the page beside a server, and TypeScript is the only server.

## Looks are the same thing

This is also how an app gets a design of its own. A pattern in your project goes before the one in the target:

```
Show waiting repairs as cards.
```

Given knows that this is a list, shown in a way called "cards". What cards look like is a pattern, from the target or from you. So your own component
is held to the sentences like any other: it can look like anything, as long as what should be there is there and works.
[What an app looks like](../looks/README.md) has the sentences. [A first try](looks/README.md) has a list as cards that aren't the target's, and the same page in React.

## In which order

Each step leaves everything working, and from step 3 on ends with [an app](../apps/README.md) that couldn't be made before.

1. **Patterns, with TypeScript and Svelte.** What they write has to stay the same to the letter, which `tests/kept` shows.
2. **Pages are looked at by what a person finds,** and no longer by how our Svelte is laid out. Done: [looking.md](looking.md).
3. **`given add` and `given run`.** TypeScript and Svelte leave the program. Done: they come from the release.
4. **A server, and different languages in one app:** a page in Svelte and a server in Blood first, then one endpoint in TypeScript, then a section in Blood.
5. **Looks and your own components,** then several pages.
6. **SQLite, Postgres, MySQL, Blood, and reading code back** leave too. A test says that the program names no language. The databases have left, and [the others have a plan](#what-the-others-take).
7. **A page target that isn't Svelte,** written with nothing but this document. If Given has to change for it, this was only made for Svelte.

## What the first step showed, for logic

TypeScript is written from [targets/typescript](https://github.com/vibesdotdev/given-lang/tree/main/targets/typescript): `target.json` says which files there are, and `patterns/` what is in them. 379 lines of Blood
that knew TypeScript became about 200 lines of patterns, and 260 lines that know what a condition, a change or a rule is and no language
([facts_logic.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/facts_logic.blood)). What is written stayed the same to the letter.

**It was enough for everything that is written.** No part of the logic needs a program. Four things were missing in patterns, and are in now:

- **Brackets.** A target says in one line what binds looser than what (`binds = and | compare | plus minus | times`), and Given puts them where they are needed.
- **Words a language keeps for itself,** as a list. Without it, a program about a class or a package made TypeScript that doesn't run.
- **Showing something in a second way,** so that a part of a sum can be what it always is, with something around it.
- **Noting what a file needs** without writing it there.

**A second language needs no change to the facts.** [python-patterns](https://github.com/vibesdotdev/given-lang/tree/main/examples/targets/python-patterns) is 176 lines of patterns, beside 86 of Python that never change. It does
what the sentences say for every sample that can be read, by the same changes that TypeScript is tried with. Python has `None` where TypeScript has `NaN`
and `?.`, other brackets, and no way to say `me.is(…)`. The facts say `gone` and `sure` for the first, and Python writes them its own way.

What isn't as good as it should be:

- **Trying it knew TypeScript.** How a generated program is started and what is called what in it was in `build.blood`. It comes from the target now: `try.mjs`, and `tell` in its `target.json`.
- **Two names in the facts were made for code:** a rule is called "s006", and a button that stands alone "press new note".
- **A pattern can't ask for one of two kinds** (`«else if kind is "never"»` has to be there twice), nor count. Python writes three lists out of one list of rules and shows it.
- **Lines get long.** What is recursive has to fit on one line of `small.txt`, and `effect.up` is harder to read there than it was in Blood. The patterns for whole files read better.
- **Writing takes longer:** about 10 ms for a program like `samples/stock.given`, where it was 2 or 3.

## What SQLite showed

SQLite is written from [targets/sqlite](https://github.com/vibesdotdev/given-lang/tree/main/targets/sqlite): 400 lines of patterns, 90 of JavaScript that try the result in a real SQLite, and 111 of SQL that do the same where there is only `sqlite3`. That took the place of
445 lines of Blood that wrote and tried it, and of 97 in the part that finds a SQLite for `given data`.

**A language of rules, and not of steps, needs no program either.** SQLite has no variables, so a rule is one condition inside a trigger. Patterns do that. What was missing:

- **`«know at "OLD."»`,** a name for something from here on. In a trigger the same row is `OLD` before the change and `NEW` after it, and every pattern for a condition has to know which.
- **Facts that code never asked for.** The table a list comes from, what a thing decides on, what a new row has where nobody said, whether a rule looks at anything
  but the row itself, whether anything happens by itself at all, and whether a value has to be worked out or is simply there.
- **The rules in the order of a database.** Code asks the rules one after another. In a database they are there already, so what refuses comes first (`logic.held`), and what
  happens at a time is apart (`logic.timed`), as something else has to run that.

**What is written stayed the same to the letter,** for every sample and example, and for more than a thousand other programs, most of them made at random. A round, in which every list is brought
up to date before anything acts, is one trigger with a line or two from each rule: `joined`, `acted`, `broken` and `refused` say what each kind of rule puts there, and most put nothing.

**Two programs for one thing are two to keep the same.** Node, Bun and Deno run `try.mjs`, and `try.sh` is for a computer with only `sqlite3`, which takes about half as long again. A target can say
that with [`otherwise`](folder.md). Both were asked the same for every sample, and answered the same.

**An app without a page now has two targets that fit,** SQLite and TypeScript. Before either is added, `given build` names both and picks neither. With one added it takes that one.

## What Postgres showed

Postgres is written from [targets/postgres](https://github.com/vibesdotdev/given-lang/tree/main/targets/postgres): 868 lines of patterns, and 125 of shell and SQL that try the result in a real Postgres. That took the place of
398 lines of Blood for Postgres alone, and of its side of what it shared with MySQL.

**What a change waits for is a fact.** Two changes at once can each be fine and be wrong together, so a change has to wait for some of the others. Which ones takes working out what every rule looks
at, and no pattern can. `logic.turns` says it for each list and each kind of change: which rows to hold, which numbers to wait for, and in which order. It is made in 257 lines that know no
database. The patterns say how Postgres holds and waits.

**So is which rows to look at again.** A rule about bookings and their rooms has to look at the bookings of a room that changed. `watch` of a rule says how to get from what changed to what that can
have moved, as steps from one list to the next, and nothing when it could be any row.

**One row, five ways to write its fields:** `NEW."open"`, `it."open"`, `"rooms"."open"`, `x."open"`, and `(e.was->>'open')::boolean` for a row as it was. `«know at …»` was made for two, and
does for five.

**What is written stayed the same to the letter,** for every sample and example, and for more than a thousand other programs, most of them made at random.

## What MySQL showed

MySQL is written from [targets/mysql](https://github.com/vibesdotdev/given-lang/tree/main/targets/mysql): 1,228 lines of patterns, and 177 of shell and SQL that try the result in a real MySQL. That took the place of
about 1,450 lines of Blood, as nothing was left that needed what the databases had shared.

**Looking before doing is a fact as well.** MySQL can't change a table while it looks at it, and locks whatever an `IF` or a `DELETE` looks at. So what takes looking is worked out first and put
aside. That was found by reading the SQL that had just been written, line by line. Now a condition says that it `asks`: that it takes other rows, or who is asking. The pattern then writes it as two steps.

**Waiting is said twice.** Postgres and MySQL wait at other moments. In Postgres each statement is judged as it ends. In MySQL that happens when the whole change ends, so some of what has to be
waited for is only known then. `logic.turns.whole` says it for a database like that. Both come from what the rules look at, which is worked out once.

**A name for a variable is no name with something before it.** `it_open` is one word, in quotes of its own, so `«at»` is `it` there, and one pattern asks for that.

**What is written stayed the same to the letter,** for every sample and example, and for more than a thousand other programs, most of them made at random. Every sample and example was then tried in a real MySQL.

## What the others take

Lines are of Blood. This is a plan, and none of it has been tried.

| | What it is made of | Becomes | What is hard |
|---|---|---|---|
| **Blood** | 608 | patterns, together with [the server](../mix/README.md) | a type for each kind of field, and finding a row before it is used. It is compiled once, with every change in it |
| **Reading code back** | 1,780 | not looked into | the parsers are made for one language each |
| **`given data`** | 269, 226 in `to_sql.blood`, and 96 that reach SQLite | stays for now | it reads somebody else's file, before there is an app |

Blood goes by itself, with the server.

## What could be wrong with this

- **Patterns may not be enough.** Step 1 shows it early. If TypeScript or Svelte needs a program for more than a few parts, targets should be programs, and Given should
  only send them more that is worked out.
- **More steps before the first app.** `given add svelte` comes before anything can be seen, so `given run` offers it when nothing was added.
- **Files read less well** if everything is worked out for everyone. Today's writers stay close to the wording, and that has to survive.
- **A seam costs something.** What was a call becomes a request that can be slow or fail, and the page has to show that. Given has no sentence about waiting yet.
- **Versions.** A target has to say which form of the program it was made for, as they do today.

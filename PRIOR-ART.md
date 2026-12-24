# Isn't this just…?

Alloy, TLA+, Dafny, Inform, Gherkin, Prolog, SQL triggers, or asking a model? Partly, yes. No single idea in Given is
new. This page says what each of those does better, what Given takes from it, and what is left that is different.

What is said about Given here was found by reading the code or running it, and some of it is not flattering. Where a
source could not be opened, [it says so](#what-could-not-be-checked).

## The short answer

- **As a checker, Given is weaker** than any of the tools it is compared with below. On our own sample, Dafny and Ivy
  prove for any number of bookings what Given tries for two, in about the same time or a few seconds. (Since this was written Given
  proves it too, with z3 or cvc5 beside it. It still doesn't prove the code it makes: see [what is proved](DESIGN.md#what-is-proved).)
- **As a language, it says less.** There is no recursion, no "eventually", no division and no way to add your own words.
- **What is different is the join.** The sentences people read are the rules that run, the promises that are checked, and
  what the code for a page or a database is made from and compared with. Every other tool here covers part of that, and
  leaves a gap that someone has to keep closed by hand. That is only worth something if the join is sound, and
  [today it has holes](#where-given-is-wrong-today).

## The closest rivals, tried

[samples/booking.given](samples/booking.given), no two bookings of a room at the same time, was written again in four
tools. The files are in [examples/rivals](https://github.com/vibesdotdev/given-lang/tree/main/examples/rivals). All four agree
with Given that the promise holds. With the "Never allow" sentence taken out, all five say it no longer does.

| | Lines | Words | Time | What "holds" covers |
|---|---|---|---|---|
| Given, `./given check` | 6 | 66 | 0.3 s | 2 rooms, 2 bookings, 4 days; any number of changes |
| Given, `--upto 3` | 6 | 66 | 5.2 s | gave up after 60,000 situations |
| Alloy 6.2 | 22 | 271 | 1.7 s | 2 rooms, 2 bookings, 4 days; stories of up to 6 steps |
| Alloy 6.2, larger | 22 | 271 | 2.9 s | 3 rooms, 3 bookings, 6 days; stories of up to 8 steps |
| TLA+ (TLC) | 30 | 272 | 1.8 s | 2 rooms, 2 bookings, 4 days; any number of changes |
| TLA+ (TLC), 3 bookings | 30 | 272 | 11.6 s | 2 rooms, 3 bookings, 4 days; any number of changes |
| Ivy 1.8.26 | 47 | 202 | 0.3 s | **any number of all of them** |
| Dafny 4.9 | 18 long | 232 | 2.5 s | **any number of all of them** |

Times are the middle one of three runs, start-up included, on a shared 4-core machine; the 3 bookings in TLC were run once.
Lines leave out comments and blanks. TLA+'s include its settings file.

- **TLC finds 1,524 different situations, and so does Given.** They were written separately, so this is good evidence that
  Given's checker looks where it says it does, on this sample.
- **Given is much the shortest**, but it has a sentence built in for exactly this ("two bookings of the same room that
  overlap"). The others say it from nothing, and could as easily say something Given has no sentence for.
- **The sample is easy.** Its promise says the same as its refusal, so what is proved is only that nothing gets around the
  refusal. None of the four needed a hint.
- **Failing looks different.** Given tells a story in English and offers the missing sentence. TLC and Alloy show the states
  in their own notation. Ivy says which rule failed and, asked with `trace=true`, one bad step. Dafny points at the line it couldn't prove.
- **Only Given made an application out of it.** Dafny compiles to several languages, but not to a page or a database.

[samples/stock.given](samples/stock.given), with prices, stock and spending limits, was also written in Dafny.
Given: 18 lines, 256 words. It settles the two promises about links, then runs out of room on whether the sentences
finish and agree, after 2.2 s. Dafny: 41 long lines, 486 words, and 2.8 s to prove for any number of customers, products and
orders, and any whole numbers, that links lead somewhere, stock is never below nothing and nobody overspends. It
also proves that an order can't take stock below nothing even without the refusal. Taking out the refusal or the guard
that matters makes it fail, as it should. It does not cover whether the order of rules matters, which Given does look at.

And Postgres does the whole of booking.given in two tables, with one constraint: `EXCLUDE USING gist (room WITH =,
daterange(start, "end") WITH &&)`. We ran that too. The schema Given makes for the same thing is 132 lines, and lets one
change through at a time.

<details><summary>How to run these</summary>

```sh
curl -LO https://repo1.maven.org/maven2/org/alloytools/org.alloytools.alloy.dist/6.2.0/org.alloytools.alloy.dist-6.2.0.jar
java -jar org.alloytools.alloy.dist-6.2.0.jar exec -f -c 0 -o /tmp/alloy examples/rivals/booking.als   # UNSAT: no story breaks it. -c 1 for the larger one
curl -LO https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar
java -cp tla2tools.jar tlc2.TLC -config examples/rivals/booking.cfg examples/rivals/booking.tla
uv venv -p 3.10 ivy && uv pip install -p ivy/bin/python ms-ivy setuptools && ivy/bin/ivy_check examples/rivals/booking.ivy
# Dafny is a zip at https://github.com/dafny-lang/dafny/releases/tag/v4.9.0
dafny verify examples/rivals/booking.dfy examples/rivals/stock.dfy
```
</details>

## Where Given is wrong today

Trying the rivals on the same questions showed five places where Given says "holds" and shouldn't. In both the TypeScript
and the Blood program, `check` ends with success on all of them.

1. **Only a few numbers are tried, and it doesn't say so.** [`There are never items whose width plus height is more than
   9`](examples/rivals/sum.given) "holds" with nothing said about limits, because a width is only ever 0, 1 or 2 plus whatever the
   sentences compare it with. A width and a height of 5 break it. [Alloy finds that](examples/rivals/sum.als) in 1.3 s.
   "Up to 2 of each thing" is not the only limit.
2. **What is built allows changes that were never tried.** The checker never moves a link and changes one field at a time.
   Generated code allows both. The promise in our own README, [never a session whose user is not
   active](examples/rivals/moved.given), "holds", and is then broken by one line of the generated TypeScript,
   `sessions.set(() => true, { user: 2 })`, or by `UPDATE sessions SET "user" = 2` in Postgres or SQLite. "Only change left
   when right is false" and the same the other way round are both got past by setting the two at once.
3. **A program that never stops is said to finish.** [`Whenever a note is added, add a note`](examples/rivals/endless.given)
   gives "holds. The sentences finish", with "ran out of room for some" after it. Building it then reports that it "behaves as
   the sentences say in all 0 changes tried", and adding a note fails with an error.
4. **What is said about a tree's links is not checked.** When a thing belongs to another of its own kind, the first one has
   nothing to belong to, so a check that looks at the link never adds any. [`There are never parts whose parent is in big
   parts`](examples/rivals/tree.given) "holds" after 1 situation, and two lines of the generated TypeScript break it.
5. **"Ran out of room" is still called "holds".** A check that gave up and one that finished end the same way.

## One at a time

### Alloy and TLA+: trying everything that is small

*Better:* Decades of use, a language that can say nearly anything about sets, relations and time, and, in TLA+, "this
eventually happens", which Given can't say. Alloy hands the search to a SAT solver. AWS engineers have used TLA+
[since 2011](https://cacm.acm.org/magazines/2015/4/184701-how-amazon-web-services-uses-formal-methods/fulltext) on
real designs, though many [struggled to learn it](https://queue.acm.org/detail.cfm?id=3712057).

*Borrowed:* The whole idea of `given check`, small numbers of each thing and the shortest story that breaks a promise, is
theirs. So is its excuse, the "small scope hypothesis": most mistakes show up in small cases. That has
[some evidence](https://publications.csail.mit.edu/abstracts/abstracts05/gdennis/gdennis.html) for it, from other
kinds of program. We have none of our own. Alloy's manual is plain that finding nothing
[is not a proof](https://alloytools.org/spec.html), and Alloy makes you write the size next to each check.

*Different:* Those check a design, and a person then writes the program. Given makes the program from what was checked, and
replays a sample of the checked changes through it. That closes a real gap, but not all of it: see 2 above.

### Dafny, Ivy and Lean: proof

*Better:* "Always", not "up to 2". Dafny proves the program that runs. Lean goes further still, for whoever will write the proof.
[Ivy](https://github.com/kenmcmil/ivy/blob/master/doc/decidability.md) matters most here: it keeps what you say inside a part of
logic where the solver can always answer yes or no, and tells you when you step outside. Given's promises are mostly
of that kind: links, sets, flags, and an order of days. Amounts are not, and neither is counting beyond a fixed limit.
[Cedar](https://arxiv.org/pdf/2403.04651), a language for who may do what, did this on purpose: it was kept small enough for a
solver to answer exactly, and its design is proved in Lean.

*Should borrow:* A promise that holds after any one change from any situation where it held is true for any number of
things. That is what the Ivy and Dafny files here show, and what Given's published form has enough in it to ask.

*Different:* For harder programs proof needs hints, called invariants, and someone who can find them. Here a failed proof
can fall back on trying small cases, which gives a story anyone can read.

### Attempto, Inform 7 and SBVR: English that a machine reads

These are the closest in looks, and the warning.

- **[Attempto Controlled English](https://github.com/Attempto/APE)** reads a far larger part of English than Given and turns it into
  logic. In [an experiment with 64 people](https://arxiv.org/pdf/0907.1251) it was understood better, and learnt faster, than
  a formal notation. It is one of [a hundred such languages](https://arxiv.org/pdf/1507.01701) since 1930. We know of none that
  became a common way to write software. Attempto itself stops at the logic: something else has to act on it.
- **[Inform 7](https://github.com/ganelson/inform)** is the one that lasted, for writing interactive fiction, which people
  already wrote in sentences. Its rulebooks, tables and extensions let writers add words of their own. Its own manual warns that
  the text looks like English, but "[many things which seem reasonable to the human reader are not
  understood](https://ganelson.github.io/inform-website/book/WI_2_16.html)".
- **[SBVR](https://omg.org/spec/SBVR/1.0/Beta1/PDF)**, a standard for business rules in structured English from 2008, was taken up
  "[much slower than originally anticipated](https://journals.sagepub.com/doi/abs/10.3233/AO-160162)", and others call it large
  and complicated. It describes rules. Running them was left to other tools.

*What went wrong, as we read it:* such text is easy to read and hard to write, because nothing about it shows where English
stops. Given has that fault too. "Bookings must not overlap" and "When a user is deleted, delete their sessions" are both
refused, the first by printing every sentence it knows, and the second with "I lost the thread where it says 'sessions'".

*Different:* Given says back what it understood, in one standard wording, so there is something definite to correct. `given
draft` has a model turn loose English into sentences that the grammar still has to accept. That help with writing did not
exist for the others. Whether it is enough has not been measured with people.

Dijkstra's [objection](https://www.cs.utexas.edu/~EWD/transcriptions/EWD06xx/EWD667.html) is that formal notation is useful
because it makes nonsense hard to write. Given is a formal notation that looks like English, so it keeps that use, and pays by
looking as if it understands more than it does.

COBOL is the older form of the same hope, that managers could read the program. (This is from general knowledge, not looked up.) Its
sentences are still steps, one after another, so reading one doesn't tell you what is always true. Given's sentences are rules and
promises. English words alone would be COBOL again.

### Gherkin and Cucumber

*Better:* It works with any language and any program that already exists, and its authors call it [a way for people to agree on what they
want](https://cucumber.io/blog/the-worlds-most-misunderstood-collaboration-tool) before it is a way to test.

*Different:* A Gherkin sentence means whatever the code someone wrote for it does, and that code can be wrong or out of date.
A Given sentence has one meaning and no code behind it. Gherkin gives examples; Given has those ("For example, …") and
also rules, tried on every small case.

*Warning:* In [a survey of 75 people who use such files](https://lepebina.github.io/maintaining.pdf), size and repetition were what hurt.
A Given file can be edited like any other. One that keeps its history, with "Instead of statement 4, …", is more exposed to this, and `given now` shows only what is in force.

### Datalog, Prolog and Eve

*Better:* Recursion. "Everyone who can be reached through friends of friends" is one line of Datalog and can't be said in
Given: a set can't be made from itself. Plain Datalog always finishes and gives the same answer whatever order its rules go in.
Given has to go looking for loops and disagreements because its "whenever" sentences change things, as triggers do. Good Datalog engines also
update only what a change affects. Given's generated TypeScript works each set out again whenever it is asked for.

*Borrowed:* Named sets that are always up to date are Datalog's rules and the database's views.

*[Eve](https://github.com/witheve/eve)* had the same hope, programming for everyone on top of a live database, with money and four
years. It [wound down](https://groups.google.com/g/eve-talk/c/YFguOGkNrBo) in January 2018, by one account
[after finding nobody to buy it](https://futureofcoding.org/essays/eve). Our own reading, not theirs: a
language for everyone and everything has no first users. The lesson for us is to have one kind of program that Given is clearly best for.

### SQL constraints, triggers and row security

*Better:* They are there already, run at full speed, and hold for everyone who uses the database. `FOREIGN KEY`, `CHECK`, `UNIQUE` and
`EXCLUDE` are not tested up to 2: the database makes them always true, with many people writing at once. [Row
security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) also limits what can be *seen*, which Given can't
do at all.

*Borrowed:* Statements about data rather than about functions, so that no path can skip them. `--to postgres` is made of triggers.

*Different:* Nothing in SQL says whether your triggers loop, disagree, or together let anyone become an admin. Given looks for
all three, though it misses loops that keep adding. The price now is high: every change waits for the one before, and most sentences become triggers even where a
constraint would do.

### Wasp, Convex, Django and Rails

*Better:* You can build a real product with them today: signing in, mail, jobs, files, hosting, and a whole
language for whatever doesn't fit. [Convex](https://github.com/get-convex/convex-backend/blob/main/npm-packages/docs/docs/database/advanced/occ.mdx)
makes changes behave as if one at a time without making them wait, by running a change again when another got in first.

*Warning:* Wasp had its own language, and [gave it up for TypeScript](https://wasp.sh/blog/2026/06/15/wasp-typescript-spec). Among the
reasons: editors needed a special extension, the JavaScript world couldn't be used inside it, and it was
[one more thing to learn](https://wasp.sh/blog/2025/12/30/wasp-2025-year-in-review) without enough in return.

*Different:* In these the rules live in ordinary code, spread over handlers, and are tested as far as someone wrote tests. A language of
one's own has to earn its place, and for Given only checking can do that. Saving typing can't.

### Asking a model to write it

*Better:* Any English at all, any program, any language, now. For most small apps this is what Given is up against.

*Different:* The same request can give two different programs, and what was asked for is not kept in a form that can be checked
against the result. In Given a model is only used by `draft`, and never to read, check or build.

*The harder rival* is a model writing Dafny. In [one benchmark](https://arxiv.org/pdf/2509.22908), models wrote a Dafny
program that is proved to do what it was specified to do 82% of the time, and 27% in Lean. The part left for people is
knowing that the specification says what they meant. That is the part Given is about, so
that is where it has to be clearly better than reading Dafny.

## What we should take from them

In order. The first two are about being right, and nothing after them matters until they are done.

1. **Try every change that what we build allows, or don't build it** (from TLA+). Moving a link and changing several fields together
   have to be tried by the checker or refused by generated code. Until then "holds" is not true of the program people run.
2. **Never say "holds" about something that wasn't settled** (from Alloy). Three answers: *always*, *in every case up to these
   sizes*, and *gave up*. Name the numbers and dates tried as well as how many things. Treat a "whenever" that keeps adding as the loop it is, and say so when a check
   only ever saw an empty world.
3. **Prove what can be proved** (from Ivy and Dafny). *Done, for the sentences.* Ask a solver whether each promise holds after any one change from any
   situation where all the promises held. If so, say "always". If not, look for a story in small cases as now. The two files here took no
   hints, and links, sets, flags and dates cover most of what the samples promise. Where a sum is involved, let the solver choose the numbers, which also
   mends "sum.given".
4. **Use the database's own constraints** (from Postgres). `FOREIGN KEY`, `CHECK`, `UNIQUE` and `EXCLUDE` where a sentence means exactly
   that, and triggers for the rest. It is faster, shorter to read, and closes part of 1 by itself.
5. **Say who may see something** (from row security). `Only show a note when its author is me.` should become a policy in Postgres and a
   filter on the server. Without it, "who may do what" is half an answer.
6. **Help with the sentence that is nearly right** (from what happened to Attempto and Inform). When one isn't understood, offer the one
   or two closest that are, filled in with the words that were used. Then measure it: can someone who has never seen Given write a rule?
7. **Let people add words** (from Inform). "A booking clashes with another when …", used from then on, in place of a fixed sentence for overlapping.
   It is how a small grammar stays small without staying narrow.
8. **Let changes go side by side** (from Convex and Postgres). Run at the strictest isolation and try again on a clash, not one lock for everything.
9. **Sets that are made from themselves** (from Datalog), as long as nothing is taken away along the way, so they always finish. Folders in folders and who reports to whom need it.
10. **Show only what is in force** (from Gherkin's trouble with size). The file can keep growing if nobody has to read all of it.

"Eventually" (from TLA+) is worth having once questions to the outside are common: "every charge is answered in the end". Not before the rest.

## What could not be checked

Most web pages were out of reach from the machine this was written on. Read in full or in the part used: Ivy's page on what it can
decide, the Postgres manual's source, Convex's page on conflicts, and the front pages of Eve, Inform, Attempto and Wasp. Everything else linked here
was seen only as a search result with a summary and short quotes: check it before leaning on it. That goes for the numbers of people in
the two studies, the benchmark of models, and why Eve and Wasp's language ended. Lean, Inform, Attempto, Eve, Wasp, Convex and Cucumber were
not run.

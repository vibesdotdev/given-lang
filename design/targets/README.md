# Design: no language is built in

**The criticism.** Given says a program can become anything, yet six targets are part of it: Blood, TypeScript, Svelte, SQLite, Postgres and MySQL.
Everyone gets all six, whichever they use. They also have a way in that nobody else has. A target of your own gets a JSON message
and has to work out the rest. It can write logic, but it can't have its page looked at, its database checked, or its code read back.

**The idea.** Given knows what an app is, and no language. A target says how each part of an app is written in its language. Given does
everything else, for every target alike, and none is part of the program.

## Where we are

| Part | Today | Lines of Blood |
|---|---|---|
| Writing code | six writers inside, which read a form of the program that no outside target is given | 3,383 |
| Trying it on databases | inside, for SQLite, Postgres and MySQL | 340 |
| Looking at a page | inside, for pages laid out as our Svelte is | 873 |
| Reading code back | inside, for TypeScript and Svelte | 1,769 |
| Looking at data | inside, for SQLite | 461 |

That is about a quarter of the 24,400 lines in `blood/`. `blood/files` has about 1,500 more, in the languages themselves. What a target would need is there already in one case:
[examples/targets/python](../../examples/targets/python) is a target from outside, in 191 lines, and agrees with the checker on every sample.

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
- **Files that never change** go beside them, such as what generated TypeScript needs to run.

**Or as a program,** for what isn't a matter of wording, by the message there is today. Taking turns in MySQL is probably one. A target can use patterns for most parts and a program for one.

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

`given build` and `given run` read this file and refuse what is wrong in it, and `given read app.build.given` and `given fmt app.build.given` work as for any other. Several
targets in one app are only read and refused so far: that they can't be put together yet is said before anything is written.

**The glue comes from the sentences.** They say what goes from one part to another: which lists it reads, which changes it may ask for, with which fields, and the reasons it can be
refused for. Given works out that seam, and both sides are written from it, so neither has to know what the other is written in. Between a page and a server it is JSON over
HTTP. Inside one program it is a call, and for Blood on a page that means WebAssembly.

**Every change is decided in one place.** A part can ask for a change. Only the part that keeps the data makes it, after asking every rule. So an endpoint in another language
can't get around a rule, whatever is wrong with it.

**What is tried is the app as it was put together.** Each target is held to the seam by itself, so not every pair has to be tried, and then the parts someone chose are started
together and go through the same changes as always.

Two things here don't exist yet in any form: a server that Given writes, and Blood on a page. The second should be tried early, as nobody has shown that it works here.

## Looks are the same thing

This is also how an app gets a design of its own. A pattern in your project goes before the one in the target:

```
Show waiting repairs as cards.
```

Given knows that this is a list, shown in a way called "cards". What cards look like is a pattern, from the target or from you. So your own component
is held to the sentences like any other: it can look like anything, as long as what should be there is there and works. Colours and spacing stay in a stylesheet.
[A first try](looks/README.md) has the list as cards, the same page in React, and what the sentence needs.

## In which order

Each step leaves everything working, and from step 3 on ends with [an app](../apps/README.md) that couldn't be made before.

1. **Patterns, with TypeScript and Svelte.** What they write has to stay the same to the letter, which `tests/kept` shows.
2. **Pages are looked at by what a person finds,** and no longer by how our Svelte is laid out.
3. **`given add` and `given run`.** TypeScript and Svelte leave the program.
4. **A server, and different languages in one app:** a page in Svelte and a server in Blood first, then one endpoint in TypeScript, then a section in Blood.
5. **Looks and your own components,** then several pages.
6. **SQLite, Postgres, MySQL, Blood, and reading code back** leave too. A test says that the program names no language.
7. **A page target that isn't Svelte,** written with nothing but this document. If Given has to change for it, this was only made for Svelte.

## What could be wrong with this

- **Patterns may not be enough.** Step 1 shows it early. If TypeScript or Svelte needs a program for more than a few parts, targets should be programs, and Given should
  only send them more that is worked out.
- **More steps before the first app.** `given add svelte` comes before anything can be seen, so `given run` offers it when nothing was added.
- **Files read less well** if everything is worked out for everyone. Today's writers stay close to the wording, and that has to survive.
- **A seam costs something.** What was a call becomes a request that can be slow or fail, and the page has to show that. Given has no sentence about waiting yet.
- **Versions.** A target has to say which form of the program it was made for, as they do today.

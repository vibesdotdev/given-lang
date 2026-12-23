# Design: write it your way, and have it made clear

**The criticism.** "It says English. It knows 64 sentences." Of 25 ordinary sentences, such as "Emails are unique" and
"Only the author can delete a note", Given reads **one**.

**The idea.** Write what you mean. Formatting the file turns it into clear English that says exactly what will run, the way a
code formatter settles spacing. The clear English is the program: it is what gets read, checked, kept and built.

**Agreed, and being built.** The questions at the end are answered.

## What it is like

You write:

```
When a user is deleted, delete their notes.
Inactive users can't add notes.
It should show a header bar at the top of the screen.
```

`given fmt notes.given` leaves:

```
Whenever a user is removed, remove that user's notes.
Only add a note when I am active.
Not settled: it should show a header bar at the top of the screen.
```

after asking one thing:

```
"Inactive users can't add notes" could mean two things. They differ here:
  1. user 1 is added (active)
  2. user 1, who isn't signed in as anyone, gets a note
  a. It depends on who is asking:      that is refused.   Only add a note when I am active.
  b. It depends on whose note it is:   that is allowed.   Only add a note when its author is active.
Which one? [a/b, or say it another way]
```

## Four things can happen to a sentence

| | |
|---|---|
| **Clear** | It is replaced by what it means. |
| **Clear, with something filled in** | The same, and what was filled in is in the sentence itself, where it can be seen and changed: "Show notes as a list with title and body, newest first." |
| **It asks** | More than one meaning is left, and the checker found a situation in which they differ. If there is none, there is nothing to ask. |
| **Not settled** | It can't be said exactly. It stays, in your words, marked, with what is missing. It is never bent into something else and never dropped. |

## Something open-ended: the header bar

"It should show a header bar at the top of the screen" says that there is one, and not what is in it, on which pages, or whether
it stays when you scroll. Today it can't be settled, because Given has no sentence about how a page is laid out. That is ours to mend, by adding some:

```
Show a header bar at the top of every page with the page's name.
```

Those sentences are there now, in [design/layout](../layout/README.md), a little different from this one: it becomes "Show a header at the top."

It is then *clear, with something filled in*: "every page" and "the page's name" were chosen, are written out, and can be edited.
It asks only when a choice changes what someone can do or see, not how it looks. "Make it feel fast and friendly" stays not settled, because nothing could check it.

## Who decides what

1. **The fixed grammar goes first**, and it will know far more ways to say the same thing ("When … is deleted", "can have at most", "must have").
   No model is asked, and it always gives the same answer.
2. **A model proposes readings** for what is left. It may be any model, or none: without one, the rest is not settled.
3. **The grammar has to read every proposal**, or it is thrown out. A model never decides what a sentence means, only suggests a clear one.
4. **The checker compares the readings**, and asks with the shortest situation in which they differ.
5. **The checker looks at the result**, whatever the model thought. Things worth asking must not depend on a model noticing them:
   - anyone may do this, while other sentences limit who may change the same thing;
   - this is only promised, and nothing stops it ("never more than 5" against "refuse anything that leaves more than 5");
   - this can never happen, or breaks a promise.
6. **You see the difference** before the file changes, as with any formatter, and can take your own words back.

What a sentence was before is kept in the lock file, so `given why 12` can show it. Formatting again changes nothing: what is already clear is left alone and
no model is asked. Building and checking never ask one.

## Other languages

A sentence's meaning has no language. The reader and the sayer do. So:

- Writing in Spanish works through step 2 right away, and is made clear in the file's own language, English to begin with.
- Clear Spanish needs a sayer and a reader for Spanish: about the 64 forms again, tested by saying every meaning in it and reading it back.
  `given now --in Spanish` could then show an English program to a Spanish reader, exactly.

## Evidence

A trial gave 30 lines, the 25 above and 5 harder ones, to a model, and did steps 3 and 4 for real. [evals/fmt.ts](https://github.com/vibesdotdev/given-lang/blob/main/evals/fmt.ts) now does the same with `given fmt`. In three runs:

| | Before | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|
| Clear | 1 | 20 | 22 | 25 |
| Asks, with a situation | – | 4 | 4 | 1 |
| Partly | – | – | – | 1 |
| Not settled | 29 | 6 | 4 | 3 |

One run takes 17 seconds. In all three, both Spanish lines were made clear and the header bar was left not settled, as it should be.

**What went wrong, and what the design does about it:**

- **It isn't the same each time.** "There should be a button to delete a note" led to a question in one run ("anyone, or only the author?") and was decided
  without a word in another. Hence step 5, and why an answer is written down once and never asked for again.
- **It chose the weaker sentence.** "Nobody may have more than five notes" became "There are never more than 5 notes", which only promises it and stops nobody. The checker knows the difference; step 5 has to use it.
- **It missed what can be said**: one run called "Titles can't be empty" impossible, though "Only add a note when its title is not empty" is a sentence. Hence step 1.
- **The lines are ours.** The real test is people who have never seen Given.

## Lanes

1. **More ways to say the 64 things**, without a model: at least 15 of the 25 plain sentences. In both programs.
2. **`given fmt`**: readings, questions, "Not settled", the lock file. It replaces `draft`.
3. **Questions the checker asks by itself** (step 5).
4. **Sentences about how a page is laid out**: header, sections, more than one page, moving between them.
5. **A second language**, after 1 and 2.
6. **A test with sentences we did not write**, for example from public issue trackers and requirement lists, scored by behaviour.

## Questions, all answered as recommended

1. **May `given build` go on while something is not settled?** Recommended: no, unless told to (`--unsettled`). "Only admins can see salaries" is not something to find out about after it is live.
2. **Where should your own words be kept?** Recommended: in the lock file, so the program stays clean. The other way is a comment above each sentence.
3. **Should it ask, or choose and show, when only looks are at stake?** Recommended: choose and show.
4. **Formatting changes your file. All at once, or line by line?** Recommended: show all of it, ask only what has to be asked, then write once.

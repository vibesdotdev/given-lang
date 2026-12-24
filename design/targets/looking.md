# Looking at a page

`given look app.given DIR` opens any page in a browser and holds it to the sentences. `given build … --look` does the same with what was just written. It
doesn't matter who made the page or in what: Given looks for what a person or a screen reader finds. So a page has two things to do: **be started**, and **let itself be
put in a situation**.

## How a page is started

If the folder has an `index.html` and no `look.json`, nothing has to be started: Given hands out the files. Otherwise `look.json` says how. A
target says the same under `look` in its [target.json](folder.md):

```json
{ "start": ["node", "serve.mjs", "«port»"], "address": "http://127.0.0.1:«port»/" }
```

- `start` is run in that folder, without a shell. `«port»` is a port that is free, and the program may be in any language.
- The page is ready as soon as something answers at `address`. It is opened there with `?given-look` after it, so that a page can leave out the next part for everybody else.
- That program can do anything you can, so read `look.json` before looking at somebody else's page.
- When Given is done it stops the program, whose input ends then too.

## How a page is put in a situation

The page sets `window.given`, with three functions, or four. Each may give a promise, and has 10 seconds.

| | |
|---|---|
| `be(world, me)` | This is everything there is, and this is who is asking (0 is nobody). Nothing was refused yet. |
| `now()` | Gives `{ world }`: everything there is, as the page or its server keeps it. It answers **after** the page has done and drawn whatever was asked before. |
| `change(what)` | Makes a change that nobody can make by hand on this page: a row that comes from elsewhere, or time going by. The page has to follow. |
| `again()` | Every form is as if the page was just opened. Without it the page is loaded again, which takes longer. |

`world` and `what` are in Given's own words, the ones in the sentences, and are the same as for any [target](https://github.com/vibesdotdev/given-lang/blob/main/blood/build.blood):

```js
be({ users: [{ id: 1, 'last-name': 'Lovelace', admin: false }] }, 1)
change({ do: 'set', set: 'users', id: 1, with: { admin: true } }) // or add, remove, answer, press, tick
```

A row that comes from elsewhere may bring its own `id`. Any other gets the lowest that is free. Time stands still but for a `tick`.

That is all of it. The page Given writes in Svelte is started and asked like this too, by [look.mjs](https://github.com/vibesdotdev/given-lang/blob/main/targets/svelte/look.mjs) in its target, and has no other way in.
[tests/pages](https://github.com/vibesdotdev/given-lang/tree/main/tests/pages) has five more, written by hand, and `tests/seen.test.ts` breaks those in more than 40 ways.

Two pages that the patterns in [looks](looks) make were tried once, and are not in the tests: the cards for `samples/repairs.given`, which passed as they are, and the same page in
React. That one was refused for what its patterns leave out (a header that doesn't stay, and hides what a link goes to), and
passed with that and the keeping of one's place for the keyboard added. For React, `now()` has to wait until it has drawn.

## What is looked for

| A sentence has | A page has | Also fine |
|---|---|---|
| what the page is called | a heading of level 1 | `role="heading"` with `aria-level` |
| a list | `<ul>`, `<ol>` with its `<li>`, a heading before it or a name of its own | a `<table>` with a caption, an `<article>` for each, `role="list"`, `feed` or `grid` |
| a field of a line, or a number | its label and its value, next to each other | the value first, the head of a table's column, a label only a screen reader finds |
| a box | a box with a label: around it, beside it with `for`, or `aria-label` | `role="checkbox"` or `"switch"`, radio buttons for a choice, a box that is only drawn |
| something to look for in a list | `<div role="search" aria-label="Find issues">` with the boxes, before the list, and how many were found in `role="status"` | a `<search>` or a `<form>` of that name |
| a form | a `<form>` with that name, or with a button of that name | boxes and a button that are kept together, `role="form"`, an open dialog |
| a form to change one | a button in its line, that opens a `<dialog>` with a name, the boxes and "Save" | `role="dialog"`, any name, a button of another name if it is the only one that doesn't close it |
| a button | a `<button>` that says so | `role="button"`, a picture with a name, "Remove Ada" for "Remove" |
| a section | a `<section>` named by its heading | any region or group with that name |
| the header, the main part | `<header>`, `<main>` | `role="banner"`, `role="main"` |
| a refusal | `role="alert"`, with the words of the sentence somewhere in it | any live region |

- **What is not there for the eye is not there:** hidden, without a size, cut to nothing or off the page. A label may be there for screen readers only. A value may too, if something is drawn in its place.
- **In order:** the parts of the page, and the lines of a list. Within a line or a form the order is free.
- **Everything that can be used has to come from a sentence.** One button or box more is wrong, as nobody knows what it may do. A link more is fine.
- **Other words are fine as long as they stay the same.** "Nobody here yet" is. "3 people", where no sentence says to show that, is not: nothing holds it to anything. The same goes for words from a row.
- **Numbers and dates as people write them.** 1234 may be 1,234, 1.234 or 1 234. A date is as it is kept, or in a `<time datetime="2026-02-27">27 February 2026</time>`, and anything else in `<data value="…">`. That is only believed if the text has the same day or the same digits.
- **After each thing done by hand, `now()` has to agree as well.** So a field that is saved wrong is noticed even where nothing shows it.

## A form that opens

`Show a form to change an issue with title and due.` puts a button in each line, "Change", or "Change title and due" when there are several. It is pressed, with the mouse and with the keyboard, and then:

- The form is open, has a name, and the keyboard is in it. Nothing in it is cut off, on a phone or on a desktop, and all of it can be read.
- Its boxes have what is so. Changing one of them leaves the others as they are, and changing all of them is one change.
- When that is refused, the form stays open, says why itself, and still has what was typed. "Cancel" then changes nothing. Where nothing is called that, it is Escape.
- When it is saved, the form is gone, and the keyboard is somewhere sensible.

A form to add something behind a button is looked at in the same way. What was typed in it is still there when it is opened again after Escape, and gone after "Cancel".

## Several pages

Each kind of page is opened by its address, and by the links that lead to it from the first one. For the page of each issue, that is the issue with the most to see.

- Every page has its own first heading, its own title in the tab, and only what the sentences put on it. The links to the pages are there, and the one someone is on has `aria-current="page"`.
- Whatever has a page of its own is a link to it, in every list and wherever something belongs to it.
- A link changes the address, starts the page at its top, and the keyboard goes on from its heading. Back leads to where they were, on the link they had followed.
- Loaded again, or opened from a link that someone sent, it is the same page. For an issue that isn't there, and for an address that nothing is at, the page says so and has a link to go on from.
- What was typed and not sent is still there after leaving the page and Back. What was refused is no longer said on the next page.
- Everything done by hand is done on the page where it is, and measured there. Whoever removes the issue whose page they are on gets to the page that lists it, and is told, with `role="status"`.

## Asking first

With `Ask before removing an issue.`, each button that would remove one is pressed, and the question has to be there, name what would go, and have the keyboard in it.
It is answered with no first: Enter pressed twice, Escape, or "Cancel". Nothing may have changed, and the keyboard is back on the button. Then it is pressed again, and "Remove" has to do it.

## Whether it can be read

What nobody can read isn't shown. So the colours on the screen are measured, in the light and in the dark, on a phone and on a desktop, and once while something is being refused.
The numbers are those of WCAG 2, level AA, and [colour.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/colour.blood) works them out:

| | Contrast it needs |
|---|---|
| Words, and what is typed or chosen in a box | 4.5 to 1 with what is behind them, or 3 for large ones: 24 pixels, or 18.66 in bold |
| A box to type in or to choose from | 3 to 1, for its edge, its own colour or its shadow. One of those is enough |
| A button that is only a picture | 3 to 1, for the picture |
| What the keyboard is on | something that is different then, and 3 to 1 if that is a colour. A box to type in has a caret, which is enough |

- **What is behind it is what is really there,** at that spot on the screen: everything below it, through what is see-through, down to the colour the browser itself has.
- **A picture or a gradient has no one colour.** Words on one aren't refused. `given look` says "careful" and which words those are, for a person to look at.
- **What can't be used now may be pale.**
- Not measured: a box to tick that is drawn by hand, what a mouse on it changes, words in a picture, and shadows behind words.

## What is taken for granted

- **What opens is known from a sentence:** a form to change something, a form to add something behind a button, a question. A menu, a tab or anything else that opens after a click isn't found.
- **A list shows all its lines,** or as many as "Show 20 issues at a time." says, with a button "Show 20 more". Pages of ten that no sentence asked for, or lines that are only made when they are scrolled to, count as missing.
- **A line is found by its place,** once all lines were compared, so two can have the same name. They are the list's own: a form for a new one that is itself a line of the list counts as one line too many.
- **A box in a list counts as soon as it is left, or on Enter.** One with a "Save" beside it has a button that no sentence knows.
- **A list and its heading, or a value and its label, are neighbours.** A label that is a picture without a name is none, and neither is a placeholder.
- **yes and no are said as "yes" and "no",** to the eye or to a screen reader, or with a box that can't be changed.
- **`window.given` tells the truth.** If `now()` answers before the page has drawn, the page looks wrong. If `be` does more than it is asked, what is seen isn't what people get.

## What it can't see

- What happens to a form that is open while someone else changes or removes the same thing, or opens a second one.
- The page of every single thing: only the one with the most on it is looked at for each kind, and those where something is done by hand.
- Where someone goes who removes something after a link had led them to its page. It is tried for those who came straight there.
- Whether a page that waits for its data says so in the meantime.
- Whether a page is pleasant, or clear to someone who doesn't know it. Boxes that are too small to press aren't measured.
- What is drawn: on a `<canvas>`, in a picture, or by a stylesheet (`content: "…"`). Inside an `<iframe>` or a closed shadow root there is nothing to find.
- A list that opens on a click and is made of something else than `<select>` or radio buttons. It is found as a box to choose from without anything in it, and so refused.
- Other browsers. It is Chromium, at 360 by 640 and at 1280 by 800, for someone who asked for less movement.
- Changes it didn't try. It is about 150 of them, some of every kind in every place.

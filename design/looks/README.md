# Design: what an app looks like, said in English

**The criticism.** An app made of sentences looks like every other one. To change that you write a stylesheet or the page itself, which is what someone who came for
sentences can't do or doesn't want to.

**The idea.** Say it, in the words you would use to somebody who makes it for you: *dark green on cream, with round corners*. Given knows what that is, sees to it that it can
be read, and each target writes it in its own way.

## Two files, and which sentence goes where

**Would someone who can't see it miss something?** Then it is part of what the app does.

| | `repairs.given` | `repairs.build.given` |
|---|---|---|
| Says | what the app does and shows | what it is made of, and what that looks like |
| Such as | `Show waiting repairs as cards with bike and problem.` | `The page is dark green on cream, with round corners.` |
| | `Overdue repairs are red.` | `Show waiting repairs as a table.` |
| | | `Build the section "Bench" with Bench.svelte.` |
| When it changes | what the app does may change | only what it looks like does |

- **A colour that means something is in the app,** because it tells people something. So it is never only a colour: every line that is red also says "Overdue", for who can't tell red
  from green or has it read aloud. `--look` holds the page to that word like to any other.
- **How a list is shown can be said in both.** It is natural to say it with what is shown. A look can say otherwise, so that one app can have several looks without being copied.

**What a colour means.** There are seven that everybody has a name for: red, orange, yellow, green, blue, purple and grey. The word comes from what these are called: "Overdue" for overdue
repairs, "To collect" for repairs to collect. With several on one line all the words are there, and its name has the colour that was said first. `Repairs are red.` is refused, as a colour that all of them have says nothing.

**What a page does by itself,** so that nobody has to say it:

- A form says what it adds, "Add a repair", above its boxes and to who has the page read aloud. Not when it has one box and is the only form, or is all there is in a section.
- A day is written as whoever reads the page writes one, in the page's language: 2 Mar 2026 in Britain, and Mar 2, 2026 in America.
- A button that would change nothing for this one is off: "Packed" on an order that is packed. It stays where it was, so that nothing moves under a finger, and it keeps the keyboard.
  Only where all it does is set a flag or a choice of that one. "Missed" sets the level of a card to 0, and who misses one at 0 still wants to press it. What the button means is as it was.
  And only where the page shows that flag or choice anyway. A server sends what the sentences show, and nothing else, so where it isn't sent the button stays on.

**And what has a sentence:** `The list of boards is called "My boards".` and `The notes of a card can be several lines.`

## 1. Ways to show a list

```
Show waiting repairs as cards.
Show waiting repairs as cards with problem as the title, bike and customer.
Show customers as a table with name, phone and the number of repairs, sorted by name.
```

- **"As" and a word.** "As a list" was always one way of many. Which others there are depends on the target, so reading keeps the word, and building refuses one that nobody has,
  before anything is written: *Statement 26 shows customers as tiles, and nothing here can. What there is: a list, cards and a table.*
- **The title** says which one a line or a card is about. It is the first thing after "with", if that can tell one from another, unless a sentence says `as the title`.
  A picture is to be said in the same way, once there are pictures: `with photo as the picture`.
- **A target says which ways it has** in target.json, and has a pattern for each: `"ways": { "component.list": ["cards", "table"] }`, for component.list.cards.svelte. That is held to be so when
  the target is read. One without `ways` has lists only.
- **All else stays the same:** what is in it, its order, its buttons and who has them, "Nothing here." So a way can't leave something out: `--look` finds what a person finds.

## 2. Your own

**A way of your own** is a pattern in `patterns/` beside the app. With `patterns/tickets.svelte` there, this works, and is refused without it:

```
Show repairs as tickets.
```

A pattern is Svelte with gaps, and gets the same facts as the target's own. It goes before the target's, so `cards.svelte` changes what cards are.

**A component of your own** takes the place of a section, a list or a form:

```
Build the section "Bench" with Bench.svelte.
Build waiting repairs with Tickets.svelte.
```

That is about what the app is made of, so it is in the build file, where the sentence was already. The file is beside the app and is copied to the page as it is. It gets its
data and its buttons from `./logic/index`, as Given's own components do, so it can't get around a rule. It is held to the sentences like the rest: it can look like anything, as long as what
should be there is there and works.

## 3. The look as a whole

```
The page is dark green on cream, with round corners.
The page is always dark.
At night, the page is cream on dark green.
Buttons are orange.
The header is dark green.
The page has serif headings, large type and a lot of space.
```

| Said | What can be said | Unless said |
|---|---|---|
| colours | words on paper: `dark green on cream`. 40 names, with `very dark`, `dark`, `light`, `pale`, or a colour of your own as `#1f3a2d` | near black on white |
| one colour apart | `Buttons are …`, `The header is …`, `Headings are …` | the words' colour, if it is one, or blue |
| light and dark | `always light`, `always dark`, `At night, the page is … on …` | follows the reader, with the night made from the day |
| corners | `square`, `slightly round`, `round`, `very round` | slightly round |
| space | `little`, `a lot of` | normal |
| type | `serif`, `plain`, `typewriter`, `rounded`; `small`, `large`; all of it or `headings` | plain, normal |
| edges | `shadows` or `no shadows`, `lines` or `no lines` | lines, and no shadows |

**What it takes to be read.** Words need a contrast of 4.5 to 1 with what is behind them, and the edge of a box 3 to 1 (WCAG AA).

- **What someone said is never quietly changed.** `The page is yellow on white` is refused: *Yellow can't be read on white: the contrast is 1.6 to 1, and words need 4.5. Very dark yellow on white can.* The colour it offers was tried first.
- **What nobody said is made to fit.** Given works out the rest from it: quiet words, lines, edges, what is written on a button, a link, and the whole of the night. Each of them is moved until it
  can be read, and that is tested for every pair of colours that can be said.
- **What can't be undone looks like it,** without a sentence: a button that removes has a picture of a bin, and where the page asks first, Remove is filled, red and bold and Cancel is an outline.
- **A colour that means something has a meaning and no shade.** "Red" is the red that can be read on this paper, by day and by night. So it is never refused.

**What a target gets** is what a look is, in no words of CSS: which colour each part has by day and by night, and `round`, `serif` or `large` as they are. A target says what `round`
comes to. In Svelte that is one more file, `look.css`, which only says what `--paper`, `--ink` and `--corner` are. It comes after `page.css` and is in the same layer, so a stylesheet of your own still wins.

## One app in three looks

The [repair shop](https://github.com/vibesdotdev/given-lang/blob/main/samples/repairs.given) in three looks, each made only of the sentences beside it:
[workshop](workshop/repairs.build.given), [night](night/repairs.build.given) and [ledger](ledger/repairs.build.given). To see one, put it beside a copy of repairs.given and say `given run`.

## What was decided against

- **Names of whole looks,** `The page looks modern.` Nobody could say what that means, or what is wrong with it when it isn't what they meant.
- **Sizes and distances in numbers.** That is a stylesheet in longer words. There is one already, for who wants it.
- **A third file for looks.** Each file has to be explained, and what an app is made of and what that looks like are chosen by the same person, on the same day.
- **A picture of a page that is copied.** What it means would depend on who looks.

## What it can't do yet

Parts 1 and 3 and a way of your own from part 2 are built. The rest above is what is meant to come.

- A component of your own can't be named in a sentence.
- A colour that means something is on the lines of a list and in the heading on the page of each, and not on an item that a form or a sentence names.
- Only the Svelte target has looks. A target without them refuses a sentence about them.
- The type is one that the reader's device has, so serif is not the same serif everywhere.
- There are no pictures, so a card has none.

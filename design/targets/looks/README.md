# Design: looks of your own

Pages in Svelte are written by the patterns in [targets/svelte](https://github.com/vibesdotdev/given-lang/tree/main/targets/svelte). A pattern in your own project goes before the
target's. This folder has two things that try how far that goes. `tests/looks.test.ts` keeps both working.

**There is no sentence for it yet.** For now the lists to show another way are said in the message that asks for the files:

```
{"ask": "write", "to": "svelte", "own": [the files in cards/], "ways": {"waiting repairs": "cards"}, …}
```

## The same list as cards

[cards/component.list.cards.svelte](https://github.com/vibesdotdev/given-lang/blob/main/design/targets/looks/cards/component.list.cards.svelte) writes the list "waiting repairs" of `samples/repairs.given`:

![Waiting repairs as cards, beside two lists as they were](cards.png)

One file of the app is different, `WaitingRepairs.svelte`. The pattern says what a card looks like, and has its own style. What goes in it
(which column says which one it is, the other ones, the buttons and who those are for) comes from the sentences, and so do the sentences at the top.
Small patterns such as `cell` and `control` are still the target's.

## What the sentence needs

```
Show waiting repairs as cards.
Show waiting repairs as cards with bike and problem, sorted by bike.
```

1. **Reading.** "as a list" is one way of many. The word after "as" is kept as it was written, as reading a file can't depend on which
   targets somebody has. `Meaning.Show` gets `way`, which is "list" unless said, and it is in the published form and in how the sentence is said back.
2. **By sentence, and not by set.** `ways` above goes by the name of the set, so a page with the same list twice shows both the same way. With `way` in the
   sentence that is gone.
3. **Refusing.** Whether there are any cards is asked before anything is written. Today it stops with "The pattern component shows component.list.tiles, and there is no
   such pattern", which has to say it in the words of the sentence: "Statement 26 shows customers as tiles. There is no pattern for that: svelte has list, and yours are cards."
4. **Where yours are.** `patterns/` beside the program, or `patterns/svelte/` for one target only. `made_from` takes them as `own`, and nothing reads them from disk yet.
5. **Being held to the sentences.** `--look` accepted these cards after all 151 changes when the name of a card was a `<span>`, and refused them with `<strong>`,
   because it finds a name by our markup. It has to go by what a person finds, which is a change of its own.
6. **Reading back.** `given lift` reads the markup of our lists, and doesn't know what somebody else's cards are. It should say so and keep the sentence.

Forms can have ways too ("as a dialog"). A way is part of the kind, `list.cards`, so that the cards of a list and of a form are not mixed up.

## The same page in React

[react](https://github.com/vibesdotdev/given-lang/tree/main/design/targets/looks/react) has patterns for the same facts, written to find out which of them were made for Svelte. It makes an app that compiles with strict types,
opens, adds a repair by the form, moves it along, and says why a third repair is refused. That was tried by hand in a browser with `samples/repairs.given`; the page
with everything on it was only compiled. Positions (`below`, a header that stays) and keeping one's place with the keyboard are left out, so it is not a target yet.

What it showed, and what changed:

| Was made for Svelte | Now |
|---|---|
| `$people` in the middle of a line follows a list. React has to say at the top what it follows, and could not know | `reads`: every list and number a part of the page is read from |
| "Add repair", "Nothing here.", "Choose one", "yes" and "Last name" were made up by the patterns, though Given looks for just those words on a page | `label` on everything a person reads, and `page.words` |
| How `<` and `{` are written in HTML was in Given | a target says so itself: `form.html = {"<":"&#60;"}` |
| "a file for each list and form" | `page.pieces` has them all, `page.parts` has them in their place, and target.json says which files there are |

Still not neutral: `id` is written as it is in an address on the web, and `level` is the number of a heading. Both can be ignored by something that isn't a web page.
Nobody has written a page for a phone or a terminal with these facts yet.

## What could not be a pattern

- **Names that nothing else has,** such as `People2` for a second list of people. That is counting, and every target needs it, so it is Given's.
- **What a file needs from others,** once each and in order. Patterns say `«bring …»` where something is used, and Given puts it together.
- **Moving lines in** where something is inside something else. Patterns are written as if they start at the left.

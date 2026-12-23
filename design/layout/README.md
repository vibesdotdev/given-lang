# Design: say where things go

**The criticism.** "What if the user writes something open ended, like 'it should show a header bar at the top of the screen'?" Today that is
*not settled*: it stays in the file in their words, and is never built, because Given has no sentence about where anything goes.

**The idea.** What a page shows is said already. A few more sentences say where that goes. Each promises something that a browser can be asked,
at the width of a phone and of a desktop. If nothing could tell whether a sentence is kept, it isn't one.

## The sentences

```
Show a header at the top.
Show a header that stays at the top.

Show a "Help" link to "https://example.com/help".
Show links to the sections.

Put items left, the links to the sections and the "Help" link in the header.
Put products and the form to add a product in a section called "Shelf".
Put waiting cards, cards in progress and finished cards beside each other.
Put loans below readers.
```

`Show` says what there is, as it did, and `Put` says where. So a program is still understood without its `Put` sentences, and none of them can change
what someone may do. Everything keeps its place in the order of the file until a `Put` moves it.

What `Put` can move is called what the page shows:

| Said | Is |
|---|---|
| `loans` | the list of loans |
| `items left`, `the count of the counter` | that number, or that field |
| `"Welcome"` | those words |
| `the "Clear done" button`, `the "Help" link` | that button or link |
| `the form to add a loan` | that form |
| `the links to the sections` | those |
| `the section "Shelf"` | that section, with all that is in it |

It has to be on the page exactly once. Otherwise the sentence is refused, and says why: "the page doesn't show loans", or "loans are on the page twice, so I don't know which".

## What each promises

"A phone" is 360 by 640, "a desktop" is 1280 by 800.

| Sentence | Promise |
|---|---|
| **Show a header at the top** | There is one header. Nothing is above it, it goes from one side of the screen to the other, and everything else starts below it. What the page is called is in it, as the page's first heading. |
| **… that stays at the top** | It is still there, and nothing covers it, after scrolling to the end. It takes a third of a phone's screen at most, so there is room for the rest. Whatever is reached with the keyboard comes out from under it. |
| **Show a "…" link to "…"** | A link with those words goes to that address. |
| **Show links to the sections** | There is a link for each section, in their order. After following one, the section's heading is on the screen and not under the header. |
| **Put … in the header** | They are in it, in that order, and nowhere else. |
| **Put … in a section called "…"** | There is a heading with that name, and those are under it, in that order, and nowhere else. Two sentences about one name add to the same section. |
| **Put … beside each other** | On a desktop, each is to the right of the one before, and they start at the same height. Where there is no room for that, they are below each other, in the same order. |
| **Put … below …** | They come after it, and start below where it ends, at every width. |

And for every page, whether or not it has any of these:

- Nothing is cut off, at either width, and the page doesn't scroll sideways. That goes for a long name without spaces too.
- Nothing is on top of something else: whatever can be read or pressed is what is there at that spot.
- The Tab key goes to everything that can be used, in the order it is read, and Shift and Tab go back. Each is on the screen, and not covered, when it is reached.
- There is one `main`, one `h1` at most and before other headings, no level of heading is skipped, and every section is named by its heading.

`--look` works out what to expect from the sentences, as it does for the rest, and never from the code that was made.

## Choices

- **A header has room for little:** words, numbers, fields, links and buttons. A list or a form in it is refused.
- **What the page is called goes in the header without being put there.** If nothing says what the page is called, and nothing was put in the header, there would be
  an empty bar. We don't make up words, so the page isn't built then, and it says what is missing.
- **A very low screen** (24 lines of text, or a phone on its side) keeps nothing at the top, as that would leave too little room to read.
- **Four beside each other is the most.** More don't fit on a desktop. And what stands beside something can't have things beside each other inside it.
- **The promises are kept by a file of their own,** `layout.css`. `page.css` says how it looks, and can still be changed or emptied without breaking a sentence.
- **Two sentences that can't both be so** are refused when they are read: loans below readers, and readers below loans.
- **"A header bar" means the first of these.** Whether it stays when scrolling changes nothing that someone can do, so `given fmt` chooses, writes down which it chose, and doesn't ask.

## What stays not settled

- **Taste.** "Make it feel friendly", "a nice blue header", "more space here". Colours, sizes and distances have no sentence. They are in `page.css`, which is yours.
- **Pages with addresses of their own.** That needs what an address means, what is shown when it names something that is gone, what the Back button undoes, and who may open it. Those are
  sentences about more than layout, and half of them would be worse than none. Sections with links to them cover a way around one page.
- **Things that open and close:** menus, dialogs and tabs. What is hidden can't be read, so each needs a promise about how it is found again.
- **A footer, a sidebar, a grid of cards.** Each could be another place for `Put`, when it is clear what it promises.

## In the published form

`page` has a few more kinds: `header`, `link`, `links` and `put`. What was there is as it was. A target that leaves out `put` still shows everything,
only not in its place, so the version stays 3.

# Design: finding things

**The criticism.** An app made by Given shows all there is, in the order its sentence says. With thirty issues that is a list. With three thousand nobody finds anything in it, and the page is slow.

**The idea.** Four sentences, each about a list that is on the page. They change nothing for anyone else and nothing that is kept: only what one person is looking at.
```
Show a search box for issues by title and author.
Show a filter for issues by stage, urgent and author.
Show a way to sort issues by title and due.
Show 20 issues at a time.
```

People also say "Let people search issues by title", "Issues can be filtered by stage", "Show issues with a choice of stage", "Issues can be sorted by title or due" and "Show issues 20 at a time". Those are read, and said back as above.

## What each promises

| | Promise |
|---|---|
| **Exactly what matches** | Every one of the list for which everything that was asked is so, and no other. What someone changes meanwhile comes and goes with it. |
| **In the order that was said** | That of the list, until someone chooses another. Whatever is equal in it is oldest first. |
| **Searching** | What is typed is taken as words. Each has to be in one of the fields that were said, anywhere in it: "ana link" finds "Broken link" by Ana. What something belongs to is searched by the name the page shows for it. |
| **A filter** | One choice for each field that was said, starting with "Any". Two filters are both so. |
| **Another order** | The list's own order is first. Then each field, both ways: "Title, A to Z", "Highest price first", "Earliest due first" (without a date comes last), "Stage, open to closed", as the options were said. |
| **Some at a time** | The first 20 of what was found, in that order. "Show 20 more" adds the next, and the keyboard goes on from the first of those. |
| **Nothing there** | "Nothing here." is for a list that is empty. When something was asked, it is "Nothing matches." with a "Clear" button, as then there may be something. |
| **What was typed stays** | Nobody else's change touches it, whatever it does to the list. |

All of it is the same for cards and tables. A search box is part of its list, and goes where the list is put.

## Which letters are the same

Capitals and accents don't count, on either side. "cafe" finds "Café", "CAFÉ" finds "cafe", "strasse" finds "Straße", "lodz" finds "Łódź". In full: both are taken apart as Unicode's NFKD does, the marks from U+0300 to U+036F
are left out, ø ł đ ħ ŧ æ œ are o l d h t ae oe, and then all are capitals. Everything else counts, so marks that make another letter in Hindi, Thai or Japanese do. Spaces only part the words.

## For everyone

- Each box has a name to go by: "Search issues by title and author", "Stage", "Sort by". They are one search landmark, "Find issues".
- **How many there are is on the page:** "3 issues found", "Showing 20 of 312 issues". A screen reader hears it when someone has stopped typing for half a second, and not at every letter.
- "Clear" and "Show 20 more" can go away when they are pressed. The keyboard goes to the first box, and to the first new line.

## In the address

`/issues?issues.search=broken&issues.stage=open&issues.sort=-due&issues.shown=40`

- **What someone looks for is in the address of the page they are on,** so it can be sent to somebody, kept as a bookmark, and is there after a reload. The names are the list and the field, as the sentences call them, and
  only what was asked is there. The path is [what the sentence about the page says](../pages/README.md#addresses), and nothing here changes it. After the page of one issue, Back brings back what was looked for, as many as were shown, and where the keyboard was.
- **Back undoes one step of looking.** A choice is a step. Typing in the box is one step, however long it took. "Show 20 more" is none, but it is kept.
- What isn't so in an address is as if it weren't there: a stage that doesn't exist, or an order nobody said. A person who is gone stays chosen, as "person 7", and nothing matches. A field that is itself called search, sort or shown is `by.sort` there. What is typed is also in the browser's history, and in what a server writes down.

## What someone may not see

A search never finds by something that is hidden from whoever searches. All of it is worked out from what they may see: the lines, how many, and the people a filter offers. A field hidden from them is as if it were empty: no word finds
it, only "Any" has it, and in an order it comes last, both ways. Somebody hidden in an address looks the same as somebody who is gone. A field that nobody may see can't be searched, filtered or sorted by at all. With a server the same goes for which part of a long list something is in: what is hidden takes no place there.

## What is refused

A list that the page doesn't show; twice the same for one list; a field that isn't there; a filter by a text, a number or a date ("search" or "sort" is meant); a search by a flag; an order by a flag; and 0 at a time. Each says what to say instead.

## How long 10,000 take

In Chromium, with 10,000 issues and 100 people, from what is done until the page is drawn. The middle one of five, on a machine that was busy with other work, so they are for comparing.

| milliseconds | without these sentences | with search, filters and orders | and 20 at a time |
|---|---|---|---|
| add all of them, and show them | 2689 | 2547 | 1233 |
| somebody changes one | 170 | 141 | 13 |
| type a letter, more of the word, and empty the box | | 188, 32 to 98, 1406 | 28, 18 to 26, 21 |
| filter by stage, and by none again | | 211, 734 | 21, 20 |
| another order | | 1266 to 1489 | 29 to 39 |

So looking through 10,000 is quick, and drawing them is what takes time. A list that can get long needs "Show 20 issues at a time."

## When a server keeps the data

A list with "… at a time" is then looked through by [the server](../targets/server.md#long-lists), which sends only what is on the screen and how many match. Without that sentence the whole list is on the screen, so the page has it and looks for itself.

**It is the same sentence either way.** Both use one file, `match.ts`. 500 questions made at random, about texts with é in one and in two parts, ß, İ, ı, ligatures, capitals, `%`, `_` and quotes, gave the same ones in the same order in Chromium and on the server. The page says which language it sorts texts by.

An issue has a title, a note, a person and two comments. In Chromium beside a server on the same busy computer, the middle of three:

| issues | | sent when opened | until the first is there | sent for a letter | a letter |
|---|---|---|---|---|---|
| 10 | whole list | 11 kB | 334 ms | nothing | 23 ms |
| | on the screen | 11 kB | 362 ms | 5 kB | 39 ms |
| 10,000 | whole list | 4.8 MB | 1268 ms | nothing | 135 ms |
| | on the screen | 13 kB | 348 ms | 7 kB | 144 ms |
| 100,000 | whole list | 49 MB | 7587 ms | nothing | 2022 ms |
| | on the screen | 14 kB | 348 ms | 7 kB | 883 ms |

The server has since come to remember how each text is looked in. After that a letter with 100,000 took 414 to 608 ms in another run, on its own and not beside the others. All of this is to be measured again when the computer has less to do.

**SQLite isn't asked.** Its `LIKE` takes é and É for two letters, and all there is is in the server's memory anyway. A folded copy of 100,000 texts in SQLite was looked through in 35 to 200 ms, and in memory in 140 to 200 ms. Its index for parts of words (FTS5, trigram) took 59 ms for a word that is in
many and 0.1 ms for one in two of them, but knows nothing shorter than three letters, took four seconds to fill, and counts before anyone can say who may see what. So nothing is won by it yet. For Postgres and MySQL nothing was tried.

## The facts for patterns

A list has `find`, or nothing. In it: `search` (its label and the fields), `filters` (fields, with the options there are), `sorts` (each with its label, its field, and whether it goes down), `own` (what the list's own order is called), `step`, what one and several
are called, and `at`, which is what its parts of an address start with. How an app that isn't in a browser keeps them is its own matter.

## What stays not settled

Several options at once ("open or waiting"), from one date to another, and more than so much (a filter by a date or a number is refused until there is a sentence for it). An order by how many comments something has. The best match first,
and words that are nearly right. One search box for several lists.

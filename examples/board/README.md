# Board

Boards of cards that move from left to right, kept in the browser. All of it is sentences: what it does is in [board.given](board.given), and what it looks like in [board.build.given](board.build.given).
There is no stylesheet and no component beside them.

![A board by day: three columns of cards, and two cards that say Overdue](day.png)

[The same by night](night.png), and [on a phone](phone.png).

```
given add svelte board.given
given build board.given --even-if-unsure
```

- Several boards, each with a page of its own and three columns. A card has a page too, with notes and steps.
- No more than three cards of a board are in progress. The page says why it refuses a fourth.
- A card that is late is red, and says "Overdue". Nothing sets that: it follows from its date and from today.
- All cards can be searched, and filtered by board and stage. What was looked for is in the address.
- Removing asks first. A board takes its cards with it, and a card its steps.

## Take a rule out

Without `Whenever a board is removed from boards, remove cards with board equals that board.`, `given check board.given` says what goes wrong before anybody sees it:

```
BREAKS Every card belongs to a board that still exists.
       1. board 1 is added (name "x")
       2. card 1 is added (title "x", stage "waiting", belongs to board 1)
       3. board 1 is removed
       4. Now there is card 1 (title "x", stage "waiting", belongs to board 1), which must never happen.
```

## What isn't as it should be yet

- **One promise is not tried to the end:** "The sentences finish, and never disagree with each other." With three cards in progress, dates and titles, there are more than the 60,000 situations there is room for.
  So `given run` doesn't start it, and building takes `--even-if-unsure`.
- **`given build --look` can't look at it,** as it has several pages. `tests/board.test.ts` uses it in a browser in its place, which tries one story and not every one.
- **It asks where today is,** though it only keeps things in this browser. Change "Europe/Amsterdam" to where you are.

What should have been said, and can't be yet:

| Wanted | What happens now |
|---|---|
| `Put the form to change a board behind a "Rename" button.` | the form is always open, above the columns |
| Remove a card only on its own page | each card in each list has the button |
| `Show cards to do as cards with title and due, earliest due first.` | they are in the order they were added |
| Columns that people make themselves | the three are fixed in the sentences |
| Dragging a card to another column | a button moves it |
| A date as "19 December" | it is written 2026-12-19 |
| What a list is called on the page | "Boards" is there twice, as the page and the list have the same name |
| Notes of several lines | the box has one line |

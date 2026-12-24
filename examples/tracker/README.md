# Tracker

Habits by day, and how many days in a row. It is kept in the browser, and goes on without a connection. All of it is sentences: [tracker.given](tracker.given). There is no stylesheet and no component beside it.
[Use it here](https://given.vibes.dev/tracker.html), with its sentences beside it.

![Two habits to do today and one that is done, each with its streak](day.png)

[The same by night](night.png), and [a habit on a phone](phone.png).

```
given add svelte
given run tracker.given
```

It needs a Given that is newer than 0.0.3.

- What is left today is on the first page, and one press marks it as done. At midnight all of it is to do again, also on a page that is open.
- A streak is the days in a row up to today or yesterday: a day isn't missed until it is over.
- Each habit has a page, with its days and why you do it. A day that was forgotten can be added, one that is done or still has to come can't.
- A habit can be paused. Removing one asks first, and takes its days with it.

## Without a connection

No sentence asks for it. An app that keeps everything in the browser needs nothing from anyone, so it is simply so for each of them, once it is built: `npm run build` in out/tracker makes `dist`, for any host of files.
Whoever has opened it once can open it again without a connection, at any of its addresses, and a new version is there the time after they open it with one. Browsers want `https:` for this, or your own computer.
What is kept stays in that one browser: another computer doesn't have it.

## Take a rule out

Without `Whenever a habit is removed from habits, remove checks with habit equals that habit.`, `given check tracker.given` says what goes wrong before anybody sees it:

```
BREAKS Every check belongs to a habit that still exists.
       1. habit 1 is added (name "x", not paused)
       2. someone presses "Done" for habit 1
       3. habit 1 is removed
       4. Now there is check 1 (belongs to habit 1, day 2028-02-27), which must never happen.
```

Without the rule that a habit has one check a day, there is no streak to count, and it says that too:

```
tracker.given:23 statement 15: nothing says that a habit has at most one check a day, and with two on one day the days can't be counted.
Append: Refuse anything that leaves more than 1 check per habit and day.
```

## What should have been said, and can't be yet

| Wanted | What happens now |
|---|---|
| What it looks like: colours, corners, large type | it looks as every app does until a sentence can say that |
| `Show checks as a list with day, latest day first.` | the last one added is first, also when it is for a day long ago |
| `Show current habits as a list with name and streak, longest streak first.` | they are in the order they were added |
| Pause and remove a habit only on its own page | each habit in each list has those buttons, also on "Today" |
| `Put the form to change a habit behind a "Change" button.` | the form is always open |
| A calendar of the days, or a row of seven for this week | a list of days, and how many there are this week |
| Habits for some days of the week, or three times a week | each habit is for every day |
| The day where this browser is | "Europe/Amsterdam" has to be changed by hand |
| A day as "24 December" | it is written 2026-12-24 |

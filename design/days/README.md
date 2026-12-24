# Design: days

**What was missing.** A date could be kept and compared with a date that is written down. Nothing could say "today", so nothing could be overdue, and
an app that counts by day couldn't be written. Two of [the five apps](../apps/README.md) waited for it. [samples/tracker.given](https://github.com/vibesdotdev/given-lang/blob/main/samples/tracker.given) is what it makes possible.

## What can be said

| Said | Means |
|---|---|
| `today`, `tomorrow`, `yesterday` | a day |
| `3 days after today`, `2 weeks before its start`, `1 month after its due` | a day. So are `in 3 days` and `3 days ago` |
| `its due is before today`, `its due equals tomorrow` | as with any other date |
| `its due is in this week`, `last month`, `next year` | the same week, month or year as that day |
| `its day is within the last 30 days` | from 30 days ago up to and with today. `within the next 7 days` is from today |
| `the number of days from its start to its end` | a number: 0 if they are the same day, and less than 0 if the end comes first |
| `Today is the day in "Europe/Amsterdam".` | whose today it is |

**What is said another way is refused with what to write.** `24/12/2026` and `24 December 2026` can only be `2026-12-24`; `03/04/2026` can be two days, so both are given to choose from; of
`2026-02-30` it says that February 2026 has 28 days. "Overdue" is `whose due is before today`. For "next Tuesday" there is `within the next 7 days`, and for "at 5 pm" nothing yet. A word that
the program uses itself, such as a set called "overdue loans", means that.

**"A book can only be read twice a day"** is `Refuse anything that leaves more than 2 readings per book and day.` when there are readings with one date. With two dates it asks which.
"Twice a week" is asked about: each week by itself, from Monday, or any 7 days in a row. A Sunday and the Monday after it are too much for one and not for the other. A month and a year are asked about in
the same way, and an hour is refused, as there are no times of day yet.

## What was decided

1. **There is one today in a program, and it belongs to a place.** Things are shared, so whether an issue is overdue can't depend on who looks, for the same reason that "never" can't mention
   "me". The place is said by its name in the time zone database, never as "+01:00", which is wrong for half of the year. Given has the list, so a misspelt one is refused with the one that was meant.
2. **Without that sentence it is the day where the page is open.** That is right for a page that keeps its own things, and only there. Anything that keeps
   things for more than one page (a source, Blood, a database) isn't built until a sentence says where. It is never the clock of whichever machine it happens to run on.
3. **A day going by is a change, like any other.** `today` is kept, and midnight sets it to the next day. So a named set gains and loses members at midnight, "whenever" acts on it, and it
   all happens or none of it. Everything looks at the day that is kept, so nothing is ever half in the new day.
4. **Days go by one at a time.** An app that was closed for a week goes through seven midnights when it opens, so what happens doesn't depend on
   whether anyone was looking. Between two midnights at which nothing turns, there is nothing to do.
5. **Nobody can stop midnight.** `Refuse anything that leaves issues with due before today.` would have to refuse a day, so the check says it breaks, with the story, and says to use
   `Only add an issue when its due is on or after today.` in its place.
6. **Today never goes back,** as what was done can't be undone. Whoever flies west with the page open has the same day for longer. A clock that was wrong and is put right is for a person to repair, in the one row that says what day it is.
7. **An empty date comes before nothing.** An issue without a due date isn't overdue. Until now it was, for `before 2027-01-01` too, so a set, a rule or a list that compares dates that way now leaves empty ones out. It is still equal or not equal to empty.
8. **What can't be worked out is nothing,** and comparing with nothing is never true: 3 days after an empty date, or a day outside the years 1 to 9999.
9. **A month after 31 January is the last day of February,** in every target, and a year after 29 February is the 28th. **A week starts on Monday.** Another first day isn't sayable yet.

10. **With a server there is one clock, the server's.** Midnight reaches every open page without asking, a page has no clock of its own, and a server that was off goes through the days it missed before it
    answers anyone, once. A clock that was put back brings nothing back.
11. **What someone may not see is not late for them, and is in no streak of theirs.** Both are named sets, and those are worked out from what each may see. Whoever sees nothing change by midnight isn't told
    anything. "Whenever" goes by all there is, as always. See [who may see what](../seeing/README.md).

**How it is held to that.** `blood test` asks the calendar itself, on random days, and `tests/days.test.ts` counts more than 2000 dates in every target, among them all of 1900, 2000, 2026, 2027, 2028 and 2100, both ends of the calendar and what is no date, and compares each with a calendar that is
walked one day at a time.

**Summer time** changes nothing about a day but how long it is. No target ever adds 24 hours: each asks for the date in that place, and days are counted on the calendar.

## In the published form

`today` is a thing there is one of, with one field, so whatever reads the form already knows how to look at it. New are:

- `"today": {"in": "Europe/Amsterdam"}` beside the things. No `in` means where the page is open.
- `later` (`unit` day, month; `by`; `of`), `days` (`from`, `to`) and `first` (`unit` week, month, year; `of`). "This week" is "has the same first day of the week as today".
- Midnight is no kind of its own. It is a `set` of `today`, to the next day, and `asks` and `cases` have it as that.

This is version 4. A program without days stays version 3.

## How it is checked

Midnight is one more thing that can happen between any two others. There is no end to days, so:

- **Which dates are tried** comes from the sentences, as with numbers: each side of every place where a comparison turns. They lie around 29 February 2028, which is a leap day, a month end and in the week after a Sunday at once.
- **Days at which nothing can turn are gone through in one go.** From the dates that are kept and the distances in the sentences ("30 days") follows when something can next be different. "Within the last 30 days" takes 3 more
  days to try and not 30. Where that can't be told, every day is tried.
- **It ends** a little after the last of those. The answer doesn't say yet which days were tried.
- **At midnight several things can happen at once,** and nobody chose the order. Two outcomes that differ only in which new thing got which id count as the same.

## Streaks

```
The streak of a habit is the number of days in a row with a check, up to today or yesterday.
Show habits as a list with name and streak.
```

**A day isn't missed until it is over,** so a streak that ends yesterday still counts, and one that is done today counts today too. The sentence says so when it is said back, also to whoever left it out.

- **It is a set like any other,** "streak checks": a check is in it if there are as many checks from its day up to today, without today, as there are days. No target, database or checker knows what a streak is.
- **Nothing is guessed.** With two dates it has to say which (`by its due`). A rule has to say that there is at most one a day (`Refuse anything that leaves more than 1 check per habit and day.`), or it is refused with that rule as the hint.
- **What counts can be a named set:** `Get checks that are done as done checks.` and then `with a done check`. More words than that name are refused.
- **The number can be shown and compared** (`habits whose streak is at least 7`), and not changed. A list can't be put in its order yet. It is about one thing's days: weeks in a row can't be said.

## Each target

| Target | Who knows what day it is | At midnight |
|---|---|---|
| TypeScript, Svelte | the clock, asked for the date in that place | `startClock`, coming back to a page that was asleep, and before any change. What is kept in the browser or in a SQLite file has its day beside it, so a week away is seven midnights, once for everyone who uses it. `given data` makes the table for that. A source doesn't: there, it starts at the day it is |
| Blood | whoever calls it: `world.day_is("2026-12-24")` | the same call, which goes through the days between |
| Postgres | itself: `SELECT given_new_day();` | something with a clock runs that, such as pg_cron |
| MySQL | itself, once its time zones are loaded, and it says so if they aren't | `CALL given_new_day();`, which the event in `clock/given_new_day.sql` runs |
| SQLite | whoever uses it, as SQLite knows no places | `changes/today.sql`, once for each day |

## Not in this step

- **Times of day.** Clinic can do without at first: `two appointments of the same doctor and day that overlap` works with a start and an end in minutes. A field that is a time, `09:30`, is the
  next step, and only then does it matter that 02:30 doesn't exist one night a year.
- Today for each person of an app that is used in several places. Weeks from Sunday. Dates written the way the reader is used to.

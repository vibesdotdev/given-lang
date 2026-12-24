# Design: days

**What is missing.** A date can be kept and compared with a date that is written down. Nothing can say "today", so nothing can be overdue, and
an app that counts by day can't be written. Two of [the five apps](../apps/README.md) wait for it.

## What can be said

| Said | Means |
|---|---|
| `today`, `tomorrow`, `yesterday` | a day |
| `3 days after today`, `2 weeks before its start`, `1 month after its due` | a day. So are `in 3 days` and `3 days ago` |
| `its due is before today`, `its due equals tomorrow` | as with any other date |
| `its due is in this week`, `last month`, `next year` | the same week, month or year as that day |
| `its day is within the last 30 days` | from 30 days ago up to and with today. `within the next 7 days` is from today |
| `the number of days from its start to its end` | a number: 0 if they are the same day, and less than 0 if the end comes first |
| `Get checks that are in a streak as current checks.` | those with no day missing since: see below |
| `Today is the day in "Europe/Amsterdam".` | whose today it is |

## What was decided

1. **There is one today in a program, and it belongs to a place.** Things are shared, so whether an issue is overdue can't depend on who looks, for the same reason that "never" can't mention
   "me". The place is said by its name in the time zone database, never as "+01:00", which is wrong for half of the year.
2. **Without that sentence it is the day where the page is open.** That is right for a page that keeps its own things, and only there. Anything that keeps
   things for more than one page (a source, Blood, a database) isn't built until a sentence says where. It is never the clock of whichever machine it happens to run on.
3. **A day going by is a change, like any other.** `today` is kept, and midnight sets it to the next day. So a named set gains and loses members at midnight, "whenever" acts on it, and it
   all happens or none of it. Everything looks at the day that is kept, so nothing is ever half in the new day.
4. **Days go by one at a time.** An app that was closed for a week goes through seven midnights when it opens, so what happens doesn't depend on
   whether anyone was looking. Between two midnights at which nothing turns, there is nothing to do.
5. **Nobody can stop midnight.** `Refuse anything that leaves issues with due before today.` would have to refuse a day, so the check says it breaks, with the story, and says to use
   `Only add an issue when its due is on or after today.` in its place.
6. **Today never goes back,** as what was done can't be undone. Whoever flies west with the page open has the same day for longer. A clock that was wrong and is put right is for a person to repair, in the one row that says what day it is.
7. **An empty date comes before nothing.** An issue without a due date isn't overdue. Until now it was, for `before 2027-01-01` too. It is still equal or not equal to empty.
8. **What can't be worked out is nothing,** and comparing with nothing is never true: 3 days after an empty date, or a day outside the years 1 to 9999.
9. **A month after 31 January is the last day of February,** in every target, and a year after 29 February is the 28th. **A week starts on Monday.** Another first day isn't sayable yet.

**Summer time** changes nothing about a day but how long it is. No target ever adds 24 hours: each asks for the date in that place, and days are counted on the calendar.

## In the published form

`today` is a thing there is one of, with one field, so whatever reads the form already knows how to look at it. New are:

- `"today": {"in": "Europe/Amsterdam"}` beside the things. No `in` means where the page is open.
- `later` (`unit` day, month; `by`; `of`), `days` (`from`, `to`) and `first` (`unit` week, month, year; `of`). "This week" is "has the same first day of the week as today".
- An `every` with `"turns": true`, which is midnight.

This is version 4. A program without days stays version 3.

## How it is checked

Midnight is one more thing that can happen between any two others. There is no end to days, so:

- **Which dates are tried** comes from the sentences, as with numbers: each side of every place where a comparison turns. They lie around 29 February 2028, which is a leap day, a month end and in the week after a Sunday at once.
- **Days at which nothing can turn are gone through in one go.** From the dates that are kept and the distances in the sentences ("30 days") follows when something can next be different. "Within the last 30 days" takes 3 more
  days to try and not 30. Where that can't be told, every day is tried.
- **It ends** a little after the last of those, and the answer says up to which day.

## Streaks

A streak needs no counting of its own: a check is in the streak if there is one for every day from its own up to yesterday. So today not being done yet doesn't end it.
`Get checks that are in a streak as current checks.` is a named set, and `Show habits as a list with name and the number of current checks.` shows how long each one's is. "Whenever" can act on it, and every target already knows how to look at it.
It needs at most one check per habit and day, and says so if no sentence promises that.

## Each target

| Target | Who knows what day it is | At midnight |
|---|---|---|
| TypeScript, Svelte | the clock, asked for the date in that place | `startClock`, coming back to a page that was asleep, and before any change |
| Blood | whoever calls it: `world.day_is("2026-12-24")` | the same call, which goes through the days between |
| Postgres | itself: `SELECT given_new_day();` | something with a clock runs that, such as pg_cron |
| MySQL | itself, once its time zones are loaded, and it says so if they aren't | an event, and `given_start` |
| SQLite | whoever uses it, as SQLite knows no places | `changes/today.sql`, once for each day |

## Not in this step

- **Times of day.** Clinic can do without at first: `two appointments of the same doctor and day that overlap` works with a start and an end in minutes. A field that is a time, `09:30`, is the
  next step, and only then does it matter that 02:30 doesn't exist one night a year.
- Today for each person of an app that is used in several places. Weeks from Sunday. Dates written the way the reader is used to.

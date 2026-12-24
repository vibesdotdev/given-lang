# Design: real apps, as examples and as the way to tell what is missing

**The criticism.** `samples/` has 25 programs, and each shows one thing. None is an app. Someone who wonders whether Given can do what they need finds a to-do list.

**The idea.** A few whole apps, of the kind developers are paid to make. Each can be used on the site, with its sentences beside it. They also decide what is built next:
[a step of the plan](../targets/README.md#in-which-order) isn't done when its code is, but when the app that needs it works.

## The apps

| App | What it is | Made of | Needs step |
|---|---|---|---|
| **Board** | Cards that move between columns, in the browser only, in a design of its own | Svelte | 5 |
| **Tracker** | Habits by day, with streaks, that works without a connection | Svelte | 5 |
| **Clinic** | Appointments without double booking, reminders, and staff who see more than patients | Svelte, Blood, Postgres | 5 |
| **Shop** | Catalogue, cart, payment, stock, and a page for whoever runs it | Svelte, Blood, Postgres, and one endpoint in TypeScript for payment | 5 |
| **Issues** | Teams, invitations, roles, comments, search, and changes by others that appear at once | Svelte, Blood, MySQL, and one section in Blood | 5 |

**Shop** is first of the full ones, because its rules are where money is lost: stock that is sold twice, an order that is paid twice, a price that changes on the way to paying.

## What developers need, and where it is shown

"Yes" was tried with `given` 0.0.2 and the sentence it shows. "No" means that nothing says it yet, or that nothing generated does it.

| Need | Today | Shown in |
|---|---|---|
| Lists, sorting, counting, totals | yes: `Show issues as a list with title, sorted by title.` | all |
| Adding, and changing in place | yes: `Each issue has an input for title.` | all |
| Rules about what may happen, and reasons people are told | yes | all |
| Who may change something | yes: `Only remove an issue when I am its author or I am an admin.` | Clinic, Issues |
| Something from outside that can fail, such as a payment | yes: `Each charge is answered by @bank.charge with paid or declined after 30 seconds.` | Shop |
| Something every so often | yes: `Every minute, remove …` | Clinic |
| A design of its own | only in a stylesheet, or by writing the page | Board |
| Dates counted from today | yes: `Get issues whose due is before today as late issues.` Times of day: no | Tracker, Clinic |
| Days in a row | yes: `The streak of a habit is the number of days in a row with a check, up to today or yesterday.` | Tracker |
| Several pages, one for each thing, with an address | yes, in Svelte: `Each issue has a page at "/issues/" followed by its id.` | Shop, Issues |
| A form to change something | yes: `Show a form to change an issue with title and due.` | Shop, Clinic |
| A form that opens with a button, asking first | yes, in Svelte: `Ask before removing an issue.` | Shop, Clinic |
| Search, filters, another order, and long lists in parts | yes: `Show a search box for issues by title and author.` Not yet by asking a server, see [finding things](../find/README.md) | Shop, Issues |
| Pictures and files | no | Shop |
| Data that people share, through a server | no | Clinic, Shop, Issues |
| Signing in | no. Given is told who is asking, and nothing asks | Clinic, Shop, Issues |
| Who may see something | yes: `Only show an issue when its author is me.` A page shows only that, and TypeScript has what a server needs to send only that. No server is written yet, and databases refuse | Clinic, Issues |
| What others change appears at once | no | Issues |
| Sending mail | no | Clinic, Issues |
| Working without a connection | yes, for an app that keeps everything in the browser, once it is built. No sentence asks for it, as there is nothing to choose. With a server: no | Tracker |
| Other programs asking for things | no | Shop |
| Changing an app that has data already | SQLite only, with `given data` | Issues |
| Putting it online | no | all |

[Tracker](https://github.com/vibesdotdev/given-lang/tree/main/examples/tracker) is there, [on the site](https://given.vibes.dev/tracker.html) too, and its README says what it still lacks. So is [Issues](https://github.com/vibesdotdev/given-lang/tree/main/examples/issues), with [its page](https://given.vibes.dev/issues.html), without signing in, invitations and roles. The others can't be made whole today. That is what this table is for.

**Who may see something comes before signing in.** An app with a server that hides nothing would send everything to everyone, whatever the page shows. How is in [seeing](../seeing/README.md), and what comes next in [signing in](../signing-in/README.md).

## What counts as done

- **Everything the app does is in its sentences.** What is written by hand is only what the design allows: patterns, a stylesheet, and what an outside service needs.
- **It is held to them** in a real browser, against the real database, with several people at once.
- **It can be used on the site,** and one command makes the same app on someone's own computer.
- **It breaks in public.** Each has a page that takes a rule out, and shows what goes wrong without it.
- **A developer who hasn't seen Given can add a field and a rule** by reading only the app.

## The guide goes with them

One page for each row above: the sentences, what they become, and the app where it is used. A row that says "no" has a page too, which says so, and what to do until then.
Pages are made from the apps themselves, so they can't say something that no longer works.

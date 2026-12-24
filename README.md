# Given

**Write the rules in English. Find the one you forgot.**

Given is a programming language made of English sentences. You say what there is, what may happen, and what must never happen.
Given looks for ways around your rules, shows you the shortest one, and only then writes the code: TypeScript, Svelte, SQLite,
Postgres, MySQL, [Blood](https://blood-lang.org), or anything else you write a target for.

```
A tool has a name.
A neighbour has a name.
A loan belongs to a tool and belongs to a neighbour.
Get tools that have no loans as tools at home.

There is never more than 1 loan per tool.

Only add a loan when its tool is in tools at home.
Whenever a tool is removed, remove that tool's loans.
Only remove a neighbour when they have no loans.
```

[See it find a hole in a program](https://given.vibes.dev/), [take the tour](https://given.vibes.dev/tour.html), or
[try six small apps](https://given.vibes.dev/examples.html) next to the sentences they were made from.

**This is an early version, an experiment that works on small programs.** [DESIGN.md](DESIGN.md) says what is proved, what is only
tested and what is missing. [PRIOR-ART.md](PRIOR-ART.md) compares it with Alloy, TLA+, Dafny, Inform, Gherkin, Datalog, SQL and
asking a model, including where it is worse.

## Your first program

`given` is one file, a 3 MB download, that needs nothing else.

```sh
curl -fsSL https://given.vibes.dev/install.sh | sh     # into ~/.local/bin

cat > team.given <<'END'
A user has a name and an active flag.
A session belongs to a user.
Get users with active equals true as active users.
Whenever a user is removed from active users, remove that user's sessions.
There are never sessions whose user is not in active users.
END
given read team.given     # what it understood
given check team.given    # two promises break
```

For each broken promise, `given check` shows the steps that break it and a sentence that would prevent it. Add both and build:

```sh
cat >> team.given <<'END'
Only add a session when its user is in active users.
Whenever a user is removed from users, remove sessions with user equals that user.
END
given build team.given --to typescript    # or svelte, sqlite, postgres, mysql, blood
```

### Where it runs

It runs on Linux (x86-64 and arm64), on macOS 15 or later on Apple silicon, and on 64-bit Windows. On Windows, unpack
`given-windows-x64.zip` from the [releases page](https://github.com/vibesdotdev/given-lang/releases) by hand. Blood, which Given
is written in, is still experimental there.

The programs aren't signed yet, so macOS and Windows may warn you about one you downloaded with a browser.
[install.sh](install.sh) compares what it downloads with the checksum it was released with.

### What you need to run what it writes

Reading, checking and writing code need nothing more. Given also tries the code it wrote, and for that it has to run it:

| Made for | Tried with |
|---|---|
| TypeScript, Svelte | Node 22.18 or later, Bun or Deno |
| SQLite, and `given data` | Node 22.13 or later, Bun, Deno or `sqlite3` |
| Postgres, MySQL | `psql` or `mysql`, on a server where you may make a database |
| Blood | [Blood](https://blood-lang.org) |

Without those you still get the files. `given` then says they weren't tried and ends with 2 instead of 0, so a script won't mistake
them for tested.

## Write it your way

Given reads many ordinary ways of saying the same thing, without an AI model. "Deleting a user deletes all of their notes" is
read as "Whenever a user is removed from users, remove notes with author equals that user." When a sentence could mean two
things, Given [asks which](DESIGN.md#ordinary-sentences).

For looser notes, or another language, there is `given fmt`. It rewrites them as sentences that say exactly what will run:

```
- When a user is deleted, delete their notes          Whenever a user is removed from users, remove notes with author equals that user.
- Nadie puede tener más de cinco notas                Never allow more than 5 notes per author.
- It should show a header bar at the top              Show a header at the top.
- It should feel fast and friendly                    Not settled: it should feel fast and friendly. # Missing: what would make it so
```

- **It asks when the difference matters.** You get the question with the shortest situation in which the two meanings differ, and
  answer it in the terminal or with `--answer 12=a`. When they only look different, like a header that stays and one that
  scrolls away, it chooses and says which.
- **It doesn't guess the rest.** What can't be said exactly stays in your words, and nothing is built until you settle it or say
  `--unsettled`.
- **It keeps your words.** `given why FILE.given 12` shows what you wrote for sentence 12.

| | |
|---|---|
| `--add "…"` | adds something and shows the difference it makes, unless it would break a promise |
| `--show` | shows the result and writes nothing |
| `--check` | tells CI whether anything would change |

What Given can read already is formatted without a model. For the rest, `fmt` runs `claude -p`, or the command that
`GIVEN_COMMAND` names. Set that to nothing to go without: sentences it can't read are then marked as not settled. Nothing else in
Given uses a model.

## Know what was checked

`given check` tries everything that can happen with a few of each thing, two unless you ask for more. With a solver installed,
[z3](https://github.com/Z3Prover/z3) or [cvc5](https://cvc5.github.io), it also proves what it can for any number of things:

```
always  There is never more than 1 loan per book. proved for any number of things by z3 5.5.0, rests on 9
so far  There are never visits whose door is in open doors. 22 situations: up to 2 doors and 2 visits
        Not proved for more than that: adding a visit could break it, as far as I can tell.
BREAKS  There are never sessions whose user is not in active users.
        1. user 1 is added …
careful Nobody can ever remove a booking: statement 5 always refuses it.
```

Given uses the solver it finds on your `PATH`, or the one that `GIVEN_SOLVER` names (`none` for neither). With `--proved` it stops
when a promise only holds "so far". Proofs are kept in the lock file, so people without a solver have them too, until a sentence
they rest on changes.

The proof is about the sentences. The code made from them is tested against them, change by change, and not proved.
[What is proved](DESIGN.md#what-is-proved) says exactly what that leaves out.

## Choose what people are told

Someone who runs into "Never allow more than 2 cards in progress." is told "There can't be more than 2 cards in
progress." To put it your own way, add `When statement 6 refuses, say "Finish something first."`
[More about it](DESIGN.md#what-someone-is-told).

## Change your mind

Edit the file: change a line, delete one, or put one in the middle. The next `given build` or `given run` says what is different before it does anything:

```
Line 4 changed. It was: Never allow more than 4 guests. Now: Never allow more than 6 guests.
Line 7 is new: A guest has a phone.
```

Only what that affects is checked and written again, and a file that you edited by hand stays with its sentence. If a sentence says "statement 4" and
that one is in line 5 now, the build puts the number right in your file, if you are at a terminal, and otherwise `given fmt` does. Keep `app.given.lock` in git: it is what
Given knows this by. [How it works](design/editing/README.md).

What people filled in under a name that is gone stays in the database, but isn't shown. The build says so. It can't be carried over to a new name yet.

## Say who may see what

```
Given the signed-in user as me.
Only show an issue when its author is me or I am an admin.
Only show the email of a user when it is me.
Never show the password of a user.
```

For anyone else that issue isn't there: not in a list, a count, or a link to it. `given check` then looks for what gets out some other way, such as a refusal that tells
whether an email is taken, and shows the shortest example, with the sentence that allows it or stops it.

A page in the browser shows only what it should, but protects nothing, because everything is in that browser. Only a server can do that, and Given doesn't write one yet. The database
targets and Blood refuse a program that hides something. [The design](design/seeing/README.md) says what was decided, and why.

## Arrange the page

Things appear in the order you show them, until a sentence puts them elsewhere:

```
Show a header that stays at the top.
Show links to the sections.
Show a "Help" link to "https://example.com/help".
Put the links to the sections and the "Help" link in the header.
Put the form to add a loan and loans in a section called "Shelf".
Put waiting repairs, repairs in progress and repairs to collect beside each other.
Put members below loans.
```

`given build --look` opens the page in a browser, at the size of a phone and of a desktop, and checks that it does what these say,
that nothing is cut off or covered, and that the Tab key reaches everything. Colours, sizes and taste have no sentences. They're
yours, in `page.css`. [samples/repairs.given](samples/repairs.given) uses all of this, and
[From sentence to screen](https://given.vibes.dev/screen.html) shows what each part of it becomes, in three looks.
[The design](DESIGN.md#where-things-go) says what each one promises.

### Several pages

```
Show a page called "People" at "/people".
Each issue has a page at "/issues/" followed by its id.
Put people on the page "People".
Show the status and due of each issue on its page.
Put its comments and the form to add a comment on the page of each issue.
Show links to the pages.
Put the form to add an issue behind a "New issue" button.
Ask before removing an issue.
```

`given check` says if no link leads to a page, or a link goes nowhere. `given run` and `given build --to svelte` write an app where every page has its
address, Back and reload work, and an issue that is gone says so. Whoever puts the app on a server has to have it answer every address with the app.
[The design](https://github.com/vibesdotdev/given-lang/blob/main/design/pages/README.md) says what each sentence promises, and
[issues.given](https://github.com/vibesdotdev/given-lang/tree/main/design/pages/issues) has all of them. `--look` can't try several pages yet, and says so.
`Show a form to change an issue with title and due.` opens from a "Change" button on each issue in a list, or is on the issue's own page if it has one.

### Finding things

```
Show a search box for issues by title and author.
Show a filter for issues by stage, urgent and author.
Show a way to sort issues by title and due.
Show 20 issues at a time.
```

Each is about a list on the page, and works in the browser. A search takes what is typed as words, and shows whatever has all of them, without looking at
capitals and accents: "cafe" finds "Café". What someone looks for is in the address, so it can be sent to somebody, and Back undoes it. Others also say
"Let people search issues by title" or "Issues can be filtered by stage".
[The design](https://github.com/vibesdotdev/given-lang/blob/main/design/find/README.md) says what each promises, and how long 10,000 issues take.

## Use data from somewhere else

`Given users from @crm.users.` says that users come from outside. How to get there is in `app.sources.json`, beside `app.given`:

```json
{ "crm": { "run": "./sources/files", "with": { "folder": "./data" } } }
```

A source is any program that reads a JSON message and answers it. There is one for [CSV and JSON files](examples/sources/files) and one
for [JSON over HTTP](examples/sources/http-json), and yours can do everything they do.

```sh
given data app.given          # does what is there fit, and does it break a promise?
given data app.given --try    # does the source do what it says? For one that is empty
```

**`given data` runs the programs that `app.sources.json` names, so read that file before using it on somebody else's folder.** It
says which ones before it runs them, and no other command does, but for `given look` with the one that a `look.json` names.

Generated TypeScript can use the same sources, with `sources('app.sources.json')`. Changes go out, changes from elsewhere come in,
and a change that would break a promise isn't taken. A Svelte page can't use sources yet.
[What is promised and what isn't](DESIGN.md#sources).

## More commands

```sh
given add svelte                                 # a target for the app in this folder. What it will run is listed, and nothing is run
given run app.given                              # the app in your browser, and again whenever a sentence changes
given build samples/todo.given --to examples/targets/python    # a target of your own
given build samples/todo.given --to svelte --look    # and tries the page in a browser, with Playwright
given look app.given ./my-page                   # the same for a page you wrote yourself, in anything: design/targets/looking.md
given now examples/workshop.given                # a long file as it is now, without what was replaced
given why examples/workshop.given 101            # how a sentence came to be, and what rests on it
given data samples/todo.given --db todo.db       # what a database needs, and what in it breaks a promise
given data app.given                             # the same for a service or files, by running what app.sources.json names
given lift examples/lift/Members.svelte          # code to sentences
given fmt samples/todo.given --show --add "never more than two things on the go"   # loose English to sentences
```

## Programs to read

- [samples/](https://github.com/vibesdotdev/given-lang/tree/main/samples) has the apps every framework gets tried on: hello world, to-do, cart, kanban, and
  [a clinic](https://github.com/vibesdotdev/given-lang/tree/main/samples/clinic) made of three files that use each other. The ones that can't be said yet are
  there too, so what is missing stays visible.
- [samples/team.given](samples/team.given) says who may do what. Checking it is what showed that anyone could
  have made themselves an admin.
- [samples/stock.given](samples/stock.given) and [samples/booking.given](samples/booking.given) work things
  out from other things: prices, stock, spending limits, and bookings that must not overlap.
- [samples/payment.given](samples/payment.given) asks a bank for money. Checking it showed that an order could be
  paid for twice. [samples/weather.given](samples/weather.given) asks for a number every hour.
- [examples/targets/python](https://github.com/vibesdotdev/given-lang/tree/main/examples/targets/python) is a target from outside, in [a folder that says what it is](design/targets/folder.md): 190 lines of Python that turn any
  of these into Python, and are accepted because what they make agrees with the checker.
- [examples/sources](https://github.com/vibesdotdev/given-lang/tree/main/examples/sources) has two sources from outside, for files and for a service. `given` knows neither of them.
- [examples/users.given](examples/users.given) grows the way a real file would: a rule, a promise that
  exposes a hole in it, and the sentences appended to fix it.
- [examples/repair-shop](https://github.com/vibesdotdev/given-lang/tree/main/examples/repair-shop) is a page and a server that everyone at the shop uses at once, with everything kept in SQLite. In that folder:
  `given add svelte`, `given add typescript`, `given run`. [How that works](design/targets/server.md). Nobody signs in to this one. An app [can say that people do](design/signing-in/README.md).
- [examples/workshop.given](examples/workshop.given) is a file after a year: 115 sentences, 44 of which replace or take out an earlier one.
  `given now` shows the 63 that are left as one document.
- [examples/lift/Members.svelte](examples/lift/Members.svelte) is ordinary Svelte with a bug.
  [examples/members.given](examples/members.given) is what it was lifted to, plus the promise that
  found the bug and the sentence that fixed it.

## Build it yourself

`given` is written in [Blood](https://blood-lang.org), in [blood/](https://github.com/vibesdotdev/given-lang/tree/main/blood). With Blood 0.0.19 and Clang 16 or later:

```sh
cd blood && blood pkg fetch && blood build given.main -o=../given && cd ..
./given check samples/todo.given
```

The tests ask `given` itself, and are run by [Bun](https://bun.sh). They need Blood, or `GIVEN_PROGRAM` to say where a built one is,
and Python for a second opinion on what a program does:

```sh
bun install
bun test tests                       # tests/databases.sh bun test tests, with Postgres and MySQL
bun site/make.ts                     # the pages of given.vibes.dev, from site/pages/ and what given answers
```

[Every push](https://github.com/vibesdotdev/given-lang/actions) is tested, on real databases too. It also builds the programs above
and tries each one on an empty machine.

## License

[MIT](LICENSE)

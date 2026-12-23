# Given

A language where the program is a list of English sentences. The sentences are the logic and also the
promises that get checked. They compile to Blood, TypeScript, Svelte, SQLite, Postgres, MySQL, or anything else you write a
target for, and existing TypeScript, Svelte and SQLite databases can be turned back into sentences.

**[See it work](https://given.vibes.dev/)**: take a rule out of a small program, and see what goes wrong.

**Status: an experiment.** The ideas work on small programs. See [DESIGN.md](DESIGN.md) for what is
proved, what is only tested, and what is missing, and [PRIOR-ART.md](PRIOR-ART.md) for how it compares with Alloy, TLA+, Dafny,
Inform, Gherkin, Datalog, SQL and asking a model, including where it is worse.

```
Given user with ID equals 4 as user A, and user array from @db.users,
get users with active equals true as active users.

Whenever a user is removed from active users, remove that user's sessions.
Only add a session when its user is in active users.
There are never sessions whose user is not in active users.
```

## Try it

`given` is one file of about 2 MB that needs nothing else. **Nothing is released yet**, so the first line below says so and
stops, until there is a version on the [releases page](https://github.com/vibesdotdev/given-lang/releases). Until then,
[build it](#build-it-yourself).

```sh
curl -fsSL https://raw.githubusercontent.com/vibesdotdev/given-lang/main/install.sh | sh     # into ~/.local/bin

cat > team.given <<'END'
A user has a name and an active flag.
A session belongs to a user.
Get users with active equals true as active users.
Whenever a user is removed from active users, remove that user's sessions.
There are never sessions whose user is not in active users.
END
given read team.given     # what it understood
given check team.given    # two promises break: it tells how, and gives a sentence to append for each

cat >> team.given <<'END'
Only add a session when its user is in active users.
Whenever a user is removed from users, remove sessions with user equals that user.
END
given build team.given --to typescript    # or svelte, sqlite, postgres, mysql, blood, or a target of your own by its path
```

It runs on any Linux (x86-64 or arm64), on macOS 15 or later on Apple silicon, and on 64-bit Windows, where Blood itself is still
experimental: there, unpack `given-windows-x64.zip` by hand. [install.sh](install.sh) holds what it downloads to the checksum
it was released with.

Reading, checking, writing code and lifting need nothing more. To *try* the code it wrote, `given` has to run it:

| Made for | Tried with |
|---|---|
| TypeScript, Svelte | Node 22.18 or later, Bun or Deno |
| SQLite, and `given data` | Node 22.13 or later, Bun, Deno or `sqlite3` |
| Postgres, MySQL | `psql` or `mysql`, on a server where you may make a database |
| Blood | [Blood](https://blood-lang.org) |

Without those the files are there, `given` says they are not tried, and it ends with 2 and not 0, so that a script
doesn't take them for tested.

### What people are told

A sentence is for the program. Whoever is refused by "Refuse anything that leaves more than 2 cards in progress." is told "There can't be more than 2 cards in
progress.", in every target, and without a model. To say it yourself, add `When statement 6 refuses, say "Finish something first."`. [More about it](DESIGN.md#what-someone-is-told).

### Where things go

Things are on a page in the order you show them, until a sentence puts them elsewhere:

```
Show a header that stays at the top.
Show links to the sections.
Show a "Help" link to "https://example.com/help".
Put the links to the sections and the "Help" link in the header.
Put the form to add a loan and loans in a section called "Shelf".
Put waiting repairs, repairs in progress and repairs to collect beside each other.
Put members below loans.
```

`given build --look` holds a page to these too, in a browser, on a phone and on a desktop: nothing cut off, nothing on top of something else, and
all of it within reach of the Tab key. [samples/repairs.given](samples/repairs.given) uses them. Colours, sizes and taste have no sentences: they are
yours, in `page.css`. [What each one promises](DESIGN.md#where-things-go).

### Data that is somewhere else

`Given users from @crm.users.` says that users come from somewhere, and not from where. `app.sources.json`, beside `app.given`, says how to get there: with any program that reads
one JSON message and answers it. There is one for [CSV and JSON files](examples/sources/files) and one for [JSON over HTTP](examples/sources/http-json), and yours can do all that these do.

```json
{ "crm": { "run": "./sources/files", "with": { "folder": "./data" } } }
```

```sh
given data app.given          # does what is there fit, and does it break a promise?
given data app.given --try    # does the source do what it says? For one that is empty
```

`given data` runs the programs that this file names, and says which before it does. **So on somebody else's folder it runs what they put there: look at that file first.** Nothing else in `given` runs them.
Generated TypeScript does, once it says `sources('app.sources.json')`: changes go there, what others change there arrives, and what would break a promise isn't taken. A Svelte page
can't use one yet. [What is promised and what isn't](DESIGN.md#sources).

### Build it yourself

`given` is written in [Blood](https://blood-lang.org), in [blood/](https://github.com/vibesdotdev/given-lang/tree/main/blood). With Blood 0.0.19 and Clang 16 or later:

```sh
cd blood && blood pkg fetch && blood build given.main -o=../given && cd ..
./given check samples/todo.given
```

### The rest of it

```sh
given build samples/todo.given --to examples/targets/python    # a target of your own
given build samples/todo.given --to svelte --look    # and tries the page in a browser, with Playwright
given now examples/workshop.given                # a long file as it is now, without what was replaced
given why examples/workshop.given 101            # how a sentence came to be, and what rests on it
given data samples/todo.given --db todo.db       # what a database needs, and what in it breaks a promise
given data app.given                             # the same for a service or files, by running what app.sources.json names
given lift examples/lift/Members.svelte          # code to sentences
given fmt samples/todo.given --show --add "never more than two things on the go"   # loose English to sentences
```

`given` also reads many ordinary ways of saying the same, without a model: "Deleting a user deletes all of their notes" is shown back as
"Whenever a user is removed from users, remove notes with author equals that user." When a sentence could mean two things, it
[asks instead of picking one](DESIGN.md#ordinary-sentences).

### Always, and not just up to 2

`given check` tries everything that can happen with a few of each thing. With a solver beside it,
[z3](https://github.com/Z3Prover/z3) or [cvc5](https://cvc5.github.io), it also proves what it can for any number of things:

```
always  There is never more than 1 loan per book. proved for any number of things by z3 5.5.0, rests on 9
so far  There are never visits whose door is in open doors. 22 situations: up to 2 doors and 2 visits
        Not proved for more than that: adding a visit could break it, as far as I can tell.
BREAKS  There are never sessions whose user is not in active users.
        1. user 1 is added …
careful Nobody can ever remove a booking: statement 5 always refuses it.
```

It uses whichever of the two is on the `PATH`, or the one that `GIVEN_SOLVER` names (`none` for neither). `--proved` stops when a promise is
only so far. Proofs are kept in the lock file, so whoever has no solver has them too, until a sentence they rest on changes.

What is proved is the sentences: starting from nothing, one change after another, each with everything it sets off. The code made from
them is not proved but tried, change by change. [DESIGN.md](DESIGN.md#what-is-proved) says exactly what that leaves out.

### Write it your way

`given fmt` turns what you wrote into clear English that says exactly what will run:

```
- When a user is deleted, delete their notes          Whenever a user is removed from users, remove notes with author equals that user.
- Nadie puede tener más de cinco notas                Refuse anything that leaves more than 5 notes per author.
- It should show a header bar at the top              Show a header at the top.
- It should feel fast and friendly                    Not settled: it should feel fast and friendly. # Missing: what would make it so
```

There are many ways to say something, and one way it is written down: what `given read` says back. So a sentence that Given reads already
is written that way too, without a model, and means exactly what it did. What can mean two things leads to a question, with the shortest situation in which they differ, in a terminal or as
`--answer 12=a`. If they only look different, as a header that stays and one that scrolls away do, it chooses and says which. What can't be said exactly stays in your words, and nothing is built until it is settled, or you say `--unsettled`.
`--add "…"` adds something and shows the difference it makes. It writes nothing if that would break a promise, and says what would keep it. `--show` writes nothing, and `--check` tells CI whether anything would change.
Your own words are kept in the lock file: `given why FILE.given 12` shows them.

`fmt` runs `claude -p`, unless `GIVEN_COMMAND` names another command. If it is empty, there is no model, and what the
grammar can't read is marked as not settled. Nothing else uses a model.

### Test it

The tests ask `given` itself, and are run by [Bun](https://bun.sh). They need Blood to build it, or `GIVEN_PROGRAM` to say where one is,
and Python for a second opinion on what a program does:

```sh
bun install
bun test tests                       # tests/databases.sh bun test tests, with Postgres and MySQL
```

[Every push](https://github.com/vibesdotdev/given-lang/actions) is tested, on real databases too, and builds the programs above and tries each in an empty place.

## What to look at

- [samples/](https://github.com/vibesdotdev/given-lang/tree/main/samples) has the apps every framework gets tried on: hello world, to-do, cart, kanban, and
  [a clinic](https://github.com/vibesdotdev/given-lang/tree/main/samples/clinic) made of three files that use each other. The ones that can't be said yet are
  there too, so what is missing stays visible.
- [samples/team.given](samples/team.given) says who may do what. Checking it is what showed that anyone could
  have made themselves an admin.
- [samples/stock.given](samples/stock.given) and [samples/booking.given](samples/booking.given) work things
  out from other things: prices, stock, spending limits, and bookings that must not overlap.
- [samples/payment.given](samples/payment.given) asks a bank for money. Checking it showed that an order could be
  paid for twice. [samples/weather.given](samples/weather.given) asks for a number every hour.
- [examples/targets/python](examples/targets/python) is a target from outside: 190 lines of Python that turn any
  of these into Python, and are accepted because what they make agrees with the checker.
- [examples/sources](https://github.com/vibesdotdev/given-lang/tree/main/examples/sources) has two sources from outside, for files and for a service. `given` knows neither of them.
- [examples/users.given](examples/users.given) grows the way a real file would: a rule, a promise that
  exposes a hole in it, and the sentences appended to fix it.
- [examples/workshop.given](examples/workshop.given) is a file after a year: 115 sentences, 44 of which replace or take out an earlier one.
  `given now` shows the 63 that are left as one document.
- [examples/lift/Members.svelte](examples/lift/Members.svelte) is ordinary Svelte with a bug.
  [examples/members.given](examples/members.given) is what it was lifted to, plus the promise that
  found the bug and the sentence that fixed it.

## License

[MIT](LICENSE)

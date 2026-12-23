# Given

A language where the program is a list of English sentences. The sentences are the logic and also the
promises that get checked. They compile to Blood, TypeScript, Svelte, SQLite, Postgres, MySQL, or anything else you write a
target for, and existing TypeScript, Svelte and SQLite databases can be turned back into sentences.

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
given build team.given --to typescript    # or svelte, blood, or a target of your own by its path
```

It runs on any Linux (x86-64 or arm64), on macOS 15 or later on Apple silicon, and on 64-bit Windows, where Blood itself is still
experimental: there, unpack `given-windows-x64.zip` by hand. [install.sh](install.sh) holds what it downloads to the checksum
it was released with.

Reading, checking and writing code need nothing more. To *try* the code it wrote, `given` has to run it, with
Node 22.18 or later, Bun or Deno for TypeScript and Svelte, and with [Blood](https://blood-lang.org) for Blood. Without those the files are there, `given` says
they are not tried, and it ends with 2 and not 0, so that a script doesn't take them for tested.

### Build it yourself

`given` is written in [Blood](https://blood-lang.org), in [blood/](https://github.com/vibesdotdev/given-lang/tree/main/blood). With Blood 0.0.19 and Clang 16 or later:

```sh
cd blood && blood build given.main -o=../given && cd ..
./given check samples/todo.given
```

### The rest of it

Databases, `data`, `draft` and `lift` are [on their way](DESIGN.md#not-tied-to-bun) to that program. Until then they are in the
one written in TypeScript, which says the same as the other, word for word, but for proofs, and keeps the same lock file. It needs [Bun](https://bun.sh):

```sh
bun install
bun src/cli.ts now examples/workshop.given                # a long file as it is now, without what was replaced
bun src/cli.ts why examples/workshop.given 101            # how a sentence came to be, and what rests on it
bun src/cli.ts check examples/users.given                 # read, check, build, core and forms, as above
bun src/cli.ts build examples/users.given --to sqlite     # or postgres, mysql, and all of the above
bun src/cli.ts build samples/todo.given --to examples/targets/python             # or a target of your own
bun src/cli.ts build samples/todo.given --to svelte --look                       # and try the page in a browser, with Playwright
bun src/cli.ts data samples/todo.given --db todo.db       # what a database needs, and what in it breaks a promise
bun src/cli.ts draft samples/todo.given "never more than two things on the go"   # loose English to sentences
bun src/cli.ts lift examples/lift/Members.svelte          # code to sentences
bun test tests                                            # tests/databases.sh bun test tests, with Postgres and MySQL
```

[Every push](https://github.com/vibesdotdev/given-lang/actions) is tested, on real databases too, and builds the programs above and tries each in an empty place.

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

`given fmt`, which only the Blood program has, turns what you wrote into clear English that says exactly what will run:

```
- When a user is deleted, delete their notes          Whenever a user is removed from users, remove notes with author equals that user.
- Nadie puede tener más de cinco notas                Refuse anything that leaves more than 5 notes per author.
- It should show a header bar at the top              Not settled: it should show a header bar at the top. # Missing: where something goes on a page
```

There are many ways to say something, and one way it is written down: what `given read` says back. So a sentence that Given reads already
is written that way too, without a model, and means exactly what it did. What can mean two things leads to a question, with the shortest situation in which they differ, in a terminal or as
`--answer 12=a`. What can't be said exactly stays in your words, and nothing is built until it is settled, or you say `--unsettled`.
`--add "…"` adds something and shows the difference it makes. It writes nothing if that would break a promise, and says what would keep it. `--show` writes nothing, and `--check` tells CI whether anything would change.
Your own words are kept in the lock file: `given why FILE.given 12` shows them.

`fmt` and `draft` run `claude -p`, unless `GIVEN_COMMAND` names another command. If it is empty, there is no model, and what the
grammar can't read is marked as not settled. Nothing else uses a model.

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
- [examples/users.given](examples/users.given) grows the way a real file would: a rule, a promise that
  exposes a hole in it, and the sentences appended to fix it.
- [examples/workshop.given](examples/workshop.given) is a file after a year: 115 sentences, 44 of which replace or take out an earlier one.
  `given now` shows the 63 that are left as one document.
- [examples/lift/Members.svelte](examples/lift/Members.svelte) is ordinary Svelte with a bug.
  [examples/members.given](examples/members.given) is what it was lifted to, plus the promise that
  found the bug and the sentence that fixed it.

## License

[MIT](LICENSE)

# Given

A language where the program is a list of English sentences. The sentences are the logic and also the
promises that get checked. They compile to Blood, TypeScript, Svelte, SQLite, Postgres, MySQL, or anything else you write a
target for, and existing TypeScript, Svelte and SQLite databases can be turned back into sentences.

**Status: an experiment.** The ideas work on small programs. See [DESIGN.md](DESIGN.md) for what is
proved, what is only tested, and what is missing.

```
Given user with ID equals 4 as user A, and user array from @db.users,
get users with active equals true as active users.

Whenever a user is removed from active users, remove that user's sessions.
Only add a session when its user is in active users.
There are never sessions whose user is not in active users.
```

## Try it

Needs [Bun](https://bun.sh), and [Blood](https://blood-lang.org) for the Blood target.

```sh
bun install
bun src/cli.ts read examples/users.given                  # what it understood
bun src/cli.ts now examples/workshop.given                # a long file as it is now, without what was replaced
bun src/cli.ts why examples/workshop.given 101            # how a sentence came to be, and what rests on it
bun src/cli.ts check examples/users.given                 # what breaks, fights or loops
bun src/cli.ts build examples/users.given --to blood      # or typescript, svelte, sqlite, postgres, mysql
bun src/cli.ts build samples/todo.given --to examples/targets/python             # or a target of your own
bun src/cli.ts data samples/todo.given --db todo.db       # what a database needs, and what in it breaks a promise
bun src/cli.ts draft samples/todo.given "never more than two things on the go"   # loose English to sentences
bun src/cli.ts lift examples/lift/Members.svelte          # code to sentences
bun src/cli.ts forms                                      # the sentences it knows
bun test tests
```

Going from sentences to a tested program doesn't need Bun. `given` is also one program written in Blood:

```sh
cd blood && blood build given.main -o=../given && cd ..
./given check samples/todo.given                  # also read, now, why, core and forms
./given fmt notes.given                           # makes what you wrote in your own words clear
./given build samples/todo.given --to svelte      # or typescript, blood, or a target of your own by its path
```

It says the same as the one above, word for word, keeps the same lock file, and checks faster. What it makes in TypeScript is
tried with Node, Bun or Deno, whichever is there. Databases, `data`, `draft` and `lift` are
[on their way](DESIGN.md#not-tied-to-bun).

### Write it your way

`given fmt`, which only the Blood program has, turns what you wrote into clear English that says exactly what will run:

```
- When a user is deleted, delete their notes          Whenever a user is removed, remove that user's notes.
- Nadie puede tener más de cinco notas                Refuse anything that leaves more than 5 notes per author.
- It should show a header bar at the top              Not settled: it should show a header bar at the top. # Missing: where something goes on a page
```

What can mean two things leads to a question, with the shortest situation in which they differ, in a terminal or as
`--answer 12=a`. What can't be said exactly stays in your words, and nothing is built until it is settled, or you say `--unsettled`.
`--add "…"` adds something and shows the difference it makes, `--show` writes nothing, and `--check` tells CI whether anything would change.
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

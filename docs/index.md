# Getting started

You write what you want in plain words, in ordinary files. An AI builds it, and Given checks that it does what you said. This page gets you from nothing to an app that runs.

## What you need

- Linux, a Mac with macOS 15 or later, or Windows with [Git for Windows](https://gitforwindows.org).
- An AI that you can use from the command line, such as Claude Code. It may charge you for the questions it gets.

## Install it

```Terminal
curl -fsSL https://given.vibes.dev/install.sh | sh
```

On Windows, in PowerShell:

```PowerShell
irm https://given.vibes.dev/install.ps1 | iex
```

Then say which AI to ask. It can be any command that reads a question and writes an answer. With Claude Code:

```Terminal
given ai 'claude -p --tools ""'
```

## Your first app

Make an empty folder, and in it a file called `main.given`:

```main.given
# Dinner

A page with the guest list for my dinner on Friday.
Friends open it, write their name, and are on the list.
Everybody sees who is coming.

The table seats four.
When it is full, say "Sorry, the table is full."
```

Then, in that folder:

```Terminal
given build
```

A small app like this one takes about 15 minutes. On the way, Given can ask you two kinds of things:

- **What you mean**, when a sentence isn't clear enough. It shows how it would say it, and you say yes or no.
- **If it may run something.** An AI writes the code, and it runs on your computer as you. You see the commands first. If you want it all in a container, say so in your file.

At the end it says what was checked, what wasn't, and what the AI chose for you.

## Use it, and change it

```Terminal
given run
given change 'the table seats six now, not four'
```

The first one starts your app and says where it is. The second shows which of your lines would change, and builds it again when you say yes. You can also edit `main.given` yourself, and run `given build`.

## Where things are

| | |
|---|---|
| `main.given`, and the files it links to | what you wrote |
| `out/` | the code. It's an ordinary project |
| `checks/` | what is checked, and the program that tries it |
| `given.spec.json` | everything the app has to do, and which of your lines it comes from |

Keep all of it in git, with `.given/`. Given sorts out by itself what doesn't belong there.

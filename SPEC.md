# What Given is

You write what you want in plain English, or any other language. `given build` turns that into a spec, AI writes the code, and Given doesn't stop until the code does what the spec says or it can tell you why it doesn't.

This is the whole plan. Work that isn't in it isn't done, and code that doesn't serve it is taken out. When this file and the code disagree, one of them gets fixed the same day.

**Given itself never writes application code. AI does.** The core doesn't know any programming language, framework or database by name.

## 1. You write Given

- An app starts at `main.given`. It links to a file for every piece: a page, a component, an endpoint, a feature. Those can link to more.
- The sentences are ordinary. There is no list of allowed ones to learn.
- The files also say what the app is made with and what it runs on: languages, tools, containers, and which secrets it needs. That can be in `main.given` for everything, or in the file of one piece for only that piece. The nearest file wins.
- "For example, …" says what has to happen in one case.
- A sketch, a screenshot, an example or your own code can be linked like any other file.

`examples/todo` is what this looks like.

## 2. `given build` makes the spec

The spec is structured data, in `given.spec.json`. It has:

- every piece, what kind of thing it is, and which pieces it uses
- what the app remembers, and what must always be true about it
- what each piece takes, gives back, and says when it refuses, exactly enough that two pieces can be built at the same time and fit together
- the examples
- languages, tools, infrastructure, and the names of secrets, never what is in them

AI reads the files and fills this in. Given checks it without AI: every sentence has to be used, every item has to point to its sentence, every link has to lead somewhere, and nothing that a piece needs may be missing.

When that fails, AI rewrites the Given so that it does make a spec. You see what it changed, and it is your file, so you can say no. When only you can know the answer, it asks you.

The same words always make the same spec. It is kept, so what didn't change isn't read again.

## 3. AI builds every piece at the same time

- Each piece goes to an AI of its own, with the whole spec and what it has to build.
- You choose which AI. Claude Code is what it uses if you don't.
- The code goes in `out/`, in ordinary files that a programmer would be happy to get.

## 4. Given checks the code against the spec

- The checks come from the spec, and are made before the code. Whoever writes the code can't change them, and whoever writes them doesn't see the code.
- A check has to be able to fail. Each one is tried on something that is wrong before it counts.
- The app is really started, in a closed-off place, and used from outside the way it will be used: in a browser, over HTTP, at a command line. So a check doesn't care what language something is in.
- First each piece, then the pieces together.
- What fails goes back to the AI with what went wrong, and this goes round until it passes. After a few tries without getting closer it stops, and shows you what it can't get right.
- What can't be checked, like "calm and roomy", is listed for you to look at. Given never says something was checked when it wasn't.

## 5. You get something that runs

A build makes what the spec asks for: a website, a Docker image, a program, or several of those. `given run` starts it on your computer with everything it needs.

## 6. You steer

- **Given Studio** opens the app that was built. You click something, write a comment, and the comment becomes a change in the Given. You see that change, and then it builds again.
- You can always edit the Given yourself, or the code. Code you changed is yours: it is checked like any other, and AI leaves it alone until you say otherwise.
- You can link your own code as a piece from the start.
- What you approved is kept for each piece, with its old versions, and you can go back. A piece is only built again when something it depends on changed.
- Code that already exists can be turned into Given, by AI and checked the same way.

## 7. What a target is

A target is something Given hands to the AI, so that it starts from good work and not from nothing. It never makes code by itself. It has up to three things in it:

| | What it is | For example |
|---|---|---|
| **Starter** | a small project, set up well, that the AI builds on | SvelteKit, React, TypeScript, Python, Blood |
| **Instructions** | how to use it well, what to stay away from, and commands that have to pass | all of them |
| **Settings** | what your Given can say about it, and what that becomes in the spec | Postgres: which version, a container in development, a secret in production |

A language or a framework usually has a starter.

**Open: data.** A database isn't a target like the others, and may need a kind of integration of its own. What that looks like is still to be talked about, and nothing is built for it until then. The row about Postgres above is a first idea and not a decision. What is decided: Given doesn't write tables, triggers or queries itself.

- Targets are apart from the core, and the core doesn't know any of them by name. Anybody can make one, change one and share it.
- Without a target it works too. "The server is written in Go" is enough, and the AI does its best with that.
- Your own way of doing things goes in a Given file that you link: "The front end is written in Svelte, the way ./our-svelte.given says." That wins over the target.
- A target has to earn its place: apps built with it have to come out better than apps built without it.

**This comes later.** The core comes first, and is made without any target.

What the core does have to know is how to use a finished thing from outside, to check it. Today's list is: a web page, an HTTP address, a command. That says nothing about what it was made with.

## 8. How it is worked on

- Given is written in Blood and is one program to install.
- Everything a person reads is simple, practical and human, also in the terminal.
- What is thin, missing or not checked is said plainly.
- Everything is tried before a pull request, not by it.

## 9. What is built first

The to-do app in `examples/todo`, all the way round:

1. Read the files and make the spec, and rewrite what doesn't make one.
2. Make the checks, build all pieces at once, and go round until they pass, with a real Postgres in Docker. How data is connected is talked about first (see 7).
3. Start it, and use it.
4. Studio: click, comment, and see the Given and then the app change.

Next to that, mistakes are put in the code on purpose, to see that the checks find them. After that a second app that is nothing like it, so that nothing is made to fit the first. Then the first targets.

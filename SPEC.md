# What Given is

You write what you want in plain English, or any other language. `given build` turns that into a spec, AI writes the code, and Given doesn't stop until the code does what the spec says or it can tell you why it doesn't.

This is the whole plan. Work that isn't in it isn't done, and code that doesn't serve it is taken out. When this file and the code disagree, one of them gets fixed the same day.

## The rule

**Given stands on its own. Everything else that an application comes from is one of three things:**

1. **A configuration**: you said it in your Given, or in your own settings. "Postgres runs in Docker." "Pages are tried in Blood Browser." "Ask this AI."
2. **A plugin**: something ready-made that you can add, such as a theme, a framework set up well, or signing in.
3. **A decision of the AI**, when you said nothing. You get to see it, and you can say otherwise in your Given.

So in Given itself:

- No language, framework, database, container, browser, test tool, AI or service is needed, preferred, or known by name. Nothing is "the default".
- Given never writes application code, and never does something with an app that would need to know what it is made of. It starts, tries and stops an app only with commands that came from one of the three.
- The only programs that Given starts by itself are the shell of the computer, and itself.
- When one tool seems to be needed for everybody, that is a sign that a contract is missing: a few plain words on what goes in and what comes out, so that anything can do it. Given has the contract, and the tool stays outside.

Before anything is added, the first question is which of the three it is. If it is none of them, it has to be about reading Given, the spec, asking an AI, comparing, or showing something to you. Otherwise it doesn't belong here. `blood test` holds the code to this.

### What is in Given

| | |
|---|---|
| Reading | the Given files and their links |
| The spec | its shape, and that it says what the files say |
| Asking | many questions at once, to the AI you named, with the answers kept |
| The loop | build, try, put right, until it is right or says why not |
| Remembering | whose code is whose, what was approved, old versions |
| Four contracts | how an app is started, how it is tried, how it is published, how an AI is asked |

## 1. You write Given

- An app starts at `main.given`. It links to a file for every piece: a page, a component, an endpoint, a feature. Those can link to more.
- `given init` starts a new app with you: if no AI is set up yet, it asks how your AI connects (an ACP agent or a command) and saves it; then it asks you to describe the app in your own words, asks a few design questions with choices to pick from, shows the `.given` files it would write, and writes them once you say yes. It works with `--json` as well, so a studio or another program can run the same flow.
- The sentences are ordinary. There is no list of allowed ones to learn.
- The files also say what the app is made with and what it runs on: languages, tools, how it runs, how it is tried, and which secrets it needs. That can be in `main.given` for everything, or in the file of one piece for only that piece. The nearest file wins.
- "For example, …" says what has to happen in one case.
- A sketch, a screenshot, a style sheet, an example, your own code, or a whole folder of those is linked the same way: "It looks like `./sketch.png`."
  - What is in it counts like what the files say. It goes to the AI that makes the spec, to the one that lays out the project, and to those that build the pieces it is for.
  - What the app itself needs, such as a logo or your own style sheet, is copied into it. No AI writes it out again.
  - When it changes, what rests on it is built again, and nothing else.
  - For a picture you need an AI that can look at one. When yours can't, Given says so, and the AI is told not to guess.
  - What looks like a secret goes to no AI, also when you link to it.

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

If you want that, Given asks before it builds. With `given build --ask`, or `ask = true` in the settings, an AI says what it would otherwise have to guess, at most five things that make a different app. You answer in your own words, or leave it empty, and then it chooses. Your answers become sentences in your files, and you see them first. So the app is still made from the files alone, and nobody is asked the same thing twice. Given can also stop to show you the spec, or the layout of the project, and go on when you say yes.

The same words always make the same spec. It is kept, so what didn't change isn't read again.

## 3. AI builds every piece at the same time

- Each piece goes to an AI of its own, with the whole spec and what it has to build.
- You choose which AI: any command that reads a question and writes an answer. `given ai 'the command'` remembers it. The code can go to one AI, the checks to another, and several can share the work: see [What can be set](#what-can-be-set).
- The code goes in `out/`, in ordinary files that a programmer would be happy to get.

### A large app

When the files say more than 12,000 letters, or the spec is longer than 60,000, nobody reads or writes all of it at once:

- First an AI settles what all files have to agree on: the pieces and what they use, what is remembered, and the rules for everything. Then several fill in the parts, each from a few of the files.
- Each piece says what it is `about`: which of the things that the app remembers. A thing says what it is `made_by`: the piece with which somebody makes one. So a change reaches the pieces that it is about, and a check knows how to make what it needs.
- Whoever works on a piece sees that one whole, how the closest others are used, and a line about each of the rest. Who has to know more answers with `{ "need": ["an id, or the path of a file"] }`, gets it, and is asked again.
- Whoever changes a piece sees whole what rests on it, because that can have taken an hour or a name from the old sentence.
- What goes wrong is put right by several at once, each for a few pieces.

### Several people

Each works on a branch and builds there, and git puts it together. Then `given build` once. What Given made and git can't put together, it sorts out itself: what only one of you changed is taken as it is, and what both changed is asked for again from the Given files. It stops, and says where, for the two things that only you can decide: a sentence that both of you changed, and code that one of you changed by hand.

## 4. Given checks the code against the spec

- The checks come from the spec, and not from the code. Whoever writes the code can't change them, and whoever writes them doesn't see the code.
- A check has to be able to fail. Each one is first tried on an app that says yes to everything and does nothing. One that passes there doesn't count. That is shown again whenever the check, or what tries it, is different. A tester that goes wrong itself shows nothing. And a check that can't be understood says nothing about the app: it is written again by somebody who has only the spec, and whoever writes the code never hears of it.
- Checks run side by side on one app, and each makes what it needs. A check that is only right on an app that nobody has used gets one of its own, with nothing saved in it: when a table has four seats, or the first who signs up decides something. Given sees to that, and the tester doesn't have to know.
- What nobody checks is said: a sentence without a check is in the list of what wasn't checked. So is a check that failed once and was right the second time.
- Checks stay. When your Given changes, only what it makes wrong is written again, so a colleague can read what is different.
- The app is really started and used from outside, the way it will be used. So a check doesn't care what something is made with.
- What uses it is a small program, the tester. An AI writes it, with the tools that your Given names, or with what is on your computer. One that tried another app of yours, used in the same way, is taken again. It doesn't see the code either. It gets the checks as data and answers with what it found, so one tester can be swapped for another.
- The code itself can have to pass something too: a type check, a linter, tests that somebody wrote. You say it in your Given, the layout has a command for it, and Given only looks at whether that ended well. Without you saying so, there is none.
- A library, a framework or a language that your files name is held to in the same way: a command shows that the code really uses it. That command is also tried in an empty folder, and when it says yes there, you are told that it shows nothing.
- The commands that start and try the app run on your computer. You see them first and say yes, and again when they change. They only see ordinary variables such as `PATH`, and not your keys. If you want everything in a container, say so in your Given.
- What fails goes back to the AI with what went wrong, and this goes round until it passes. After a few tries without getting closer it stops, and shows you what it can't get right.
- What can't be checked, like "calm and roomy", is listed for you to look at. Where there is something to see, you get a picture of it, in `.given/looks`. What is exact about how it looks, such as a colour, is checked like everything else. Given never says something was checked when it wasn't.

## 5. You get something that runs

A build makes what the spec asks for: a website, a program, an image for a server, or several of those. `given run` starts it on your computer with everything it needs.

### Publishing it

You say in your Given where the app goes: "It runs on our server, behind nginx." "It is a page on GitHub Pages." "It is a package that people install." Then `given publish` gets it there. Given knows no host and no service. An AI writes the commands from what your files say, once, and they are kept in `.given/publish.json`, for your colleagues as well. When the files don't say something that only you can know, such as an address, it asks you.

**The contract.** What is published has a version, such as `7-3fa9c1d2ab77c0`: a number, one more than any that is there, and a mark of the code and of the commands that make it and get it there. There are six kinds of commands:

| | What it does | What has to hold |
|---|---|---|
| `make` | makes what goes out | from a fresh copy of the code, with nothing that lies around on your computer. The version goes with it |
| `send` | gets it there, next to what is there now | nobody who uses the app notices. It can be stopped in the middle and done again |
| `switch` | from then on people get the new one | short, and whole or not at all |
| `answers` | says which version people get now | it finds out the way people reach the app. It isn't told what to say |
| `kept` | says which versions are still there | |
| `back` | gives people an older one again | or a sentence says why this place has no way back |

This is the same for a website, a server, a package, a program or a game. A place where sending something is what gives it to people, such as a registry, has that under `switch`.

**What Given sees to itself**, whatever the commands are:

- You see all of them first and say yes, and again when one of them is different, with what is new marked. The files in the code that no AI wrote are shown too, because they could get to people.
- Only what is right goes out. All checks are tried first, on the code as it is now. An app that is older than your Given, that has no checks, or whose code changes in the meantime isn't published.
- It says "published" only after `answers` gave the new version three times in a row. Before that, `answers` was seen to give something else. When the new version doesn't answer, Given says what does, and offers to go back.
- The way back is tried once, to the version that is there anyway: after the first time that you publish, and when its commands are different. When it doesn't work, that is put right then, and not on the day that you need it.
- Secrets are named, with what each is for, and come from variables in the terminal where you publish. When one isn't set, nothing runs. Only the commands that need one see it, and the program of your AI doesn't, once your files or the commands name it. What such a command says never goes to an AI, and is kept or shown only after the secret was taken out of it, also in base64 and as part of an address. A secret of six signs or more that stands as it is in a file that would go out stops it.
- When a command goes wrong, the AI puts it right, and you see the new one first. When it is something that only you can do, such as making an account, it tells you.
- When it is interrupted before `switch`, people still have the one before. `switch` itself isn't ended in the middle. The next `given publish` says that this happened, looks at what is there, and does it again.
- A colleague can publish too. `.given/right`, which goes in git, has a mark of every build that was seen to be right. When the version that is there isn't known in your copy, it has work in it that you don't have, and Given asks before yours takes its place. The same goes for something that Given didn't put there. Before `switch` it looks once more, and stops when somebody else published in between.

`given publish back` shows the versions that are there, and `given publish back 6` goes back to one. That changes nothing in your files, and needs no AI unless a command goes wrong.

**What people saved.** Given does nothing with it: the commands may not touch it, no copy is made, and the new version isn't tried on it. When there is a version already, and the new one doesn't keep the same things, or Given can't tell, it says that and asks.

**On a build server**, `given publish --yes` needs no AI as long as the commands are there and still fit. `--yes` is a yes to the commands, and to going back when the new version doesn't answer. It is no yes to replacing what your copy doesn't know, or to other things being kept than before: for those somebody has to publish once without it.

What was checked is the code as it runs on your computer. Of what runs at the other place, Given only knows that it answers, and with which version.

### On Windows

Given is a program of Windows itself there, and does the same as elsewhere. What is different:

- The commands of an app are run with `sh` there too, so that one project works for people on different computers. Windows brings none, so Given takes the one it finds in the PATH, or in a folder `bin` next to one that is there: Git for Windows has it. Without one, Given says so and starts nothing.
- Whoever lays out a project is told what a command has to do to work there, such as a `.cmd` file next to a script.
- Windows can't end a group of programs by its number. So each command that stays running has a second Given that stays with it, and when that one ends, Windows ends everything it started. Another one waits for a `given build` that is interrupted, and ends the app that was being checked.
- A line end of Windows in a file is no change to it.

## 6. You steer

- **Given Studio** opens the app that was built. You click something, write a comment, and the comment becomes a change in the Given. You see that change, and then it builds again.
  - The studio is a plugin, in `plugins/studio`, because Given doesn't know what a browser is. `given studio` starts it (launching `given-studio` with the current `given` program): with no argument it lets you choose or create a project; with a folder or `.given` file (`given studio ~/dinner` or `given studio ~/dinner/main.given`) it opens it directly. If no AI is configured yet, the studio sets that up first; if the folder has no `main.given`, the studio runs the interactive `given init` design flow. It opens in Vibes Desktop as a Vessel plugin, or in an ordinary browser with `--browser`.
  - It uses Given the way any program can, with `--json`, which is described below. What it knows about pointing at things stays in the studio.
- You can always edit the Given yourself, or the code. Code you changed is yours: it is checked like any other, and AI leaves it alone until you say otherwise with `given take`.
- You can link your own code as a piece from the start.
- What you approved is kept for each piece, with its old versions, and you can go back. A piece is only built again when something it depends on changed.

### An app that is there already

`given read`, in the folder of an app that somebody made without Given, writes down what it does: a `main.given`, and a file for each piece.

- The person first sees which files the AI would read, and says yes or no. What git ignores, what is no text, and what looks like a secret never goes there. A single line that looks like a secret is hidden, and the rest of its file is read. `given read src` reads only that part.
- A large app is read in parts, and what the AI noted about them is put together.
- The files say what somebody who uses the app sees and what has to hold, and not how the code does it.
- What looks like a mistake in the code is told, and not written down as if it were wanted. When the app itself says what was meant, such as in its explanations, the Given says that. What the code can't tell is asked. Neither is ever made up.
- Nothing is written before the person has seen it and said yes, and no Given file that is there is written over.

The code stays where it is, and stays the person's. It is code by hand like any other, only all of it. So there is no `out/`: the app is the project itself. `given build` makes a spec, a layout and checks for it, and writes no code. Then the checks are tried, and that shows if the Given is true. Where a check fails, either the code is wrong or the Given is, and only the person can say which. They see how the AI would put the code right, and take it with `given take`, or they change the sentence.

Checking is done on a copy of the project, so that a check never touches what somebody saved in it. `given run` starts the project itself.

### What can be set

There are three places, and each has its own kind of thing in it.

| Where | What | Who it is for |
|---|---|---|
| the Given files | what the app is, and what it is made with | the app |
| `given.config.toml`, next to `main.given`, in git | how it is built | everyone who builds this app |
| `~/.config/given/config.toml` | your AIs, your limits, which of your variables an app may see | you, for all you build |

```toml
[ai.main]
command = 'some-ai --print'     # reads a question, writes an answer
pictures = "--image {}"         # what it needs to see a picture; true when it opens files that a question names
at_once = 6                     # so many questions at the same time; 16 when you don't say it

[ai.quick]
acp = "some-agent --acp"        # an agent that speaks ACP
model = "small"                 # one of those that the agent offers

[pool.builders]
use = ["quick", "main"]
order = "spread"                # share the work; "first" asks the next one only when this one is busy or gives no answer

[roles]
default = "main"
code = "builders"

[build]
ask = true                      # questions before a build
approve = ["spec", "layout"]    # show me these, and wait for my yes
questions = 200                 # stop before asking the AI more than this in one build; more limits are under "What a build costs"
tries = 8                       # how often to put things right before giving up
pass = ["MY_TOKEN"]             # variables of mine that an app may see, only in your own settings
```

- An AI is a `command`, or an agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com). It gets pictures in the way the protocol has for it. Every question gets an agent of its own, in an empty folder, with no files and no terminal from Given, and when it asks to do something the answer is no. It runs on your computer as you, and its own settings say what it may do without asking. So set it to ask first.
- The roles are `spec`, `layout`, `code`, `checks`, `tester`, `fix`, `change` and `read`. One that nothing is said about goes to `default`.
- When an AI in a pool gives no answer, for example because its quota is used up, another one takes over. When what it wrote is wrong, that goes the usual way: it is checked, and put right.
- Asking another AI from now on builds nothing again. What is there stays until something makes it wrong.
- `[plugins]` has `from`, a list of places where `given add NAME` looks. `[plugin.NAME]` in a project is written by `given add`, and says where that one came from.
- `given ai 'the command'` is the short way when there is only one AI; `given ai --acp 'the command'` (with optional `--model 'name'`) saves an ACP agent to your settings. `given ai` shows who is asked for what. `GIVEN_AI` is for one time, and for everything.
- What the project says counts more than your own settings, but an AI that you named is yours, and a project can't put another in its place. It can't raise your limits on questions, time and money, or take away a stop that you want either. When a project names a command, you see it and say yes before it runs.
- What you said yes to is kept in your own folder and not in the project, so a project that you got from somebody can't bring a yes with it.
- `--yes` is for when nobody is there: no questions, and no stops.

Some things can't be set, because without them "done" means nothing: a check is first seen to fail, whoever writes the checks doesn't see the code, and nobody writes over your files without asking.

### What a build costs

Before it asks an AI anything, `given build` says about how many questions it will take and how long, from how much your files say and from what was built here before. The first time in a folder that is a rough guess, and wide. When the layout is there, it says how much is left. Afterwards it says how it was. What each answer took is in `.given/times`, which isn't in git.

```toml
[build]
questions = 200                 # stop before asking more than this in one build
minutes = 30                    # stop when a build has worked for so long; the time in which it waits for you doesn't count
answer_minutes = 10             # stop one answer that takes longer; 30 when you don't say it
spend = "5 USD"                 # stop asking once your AI says that it used this much
reuse_tester = false            # write a new tester for every app, and keep none
```

- Of your limits and those of the project, the lower one counts. What was answered before the stop is kept, so building again goes on from there.
- Given knows no prices. An AI that is a command can say what an answer cost, with a line such as `used: 0.045 USD` where a command writes its errors. An agent says it over ACP, with `usage_update`. When yours says nothing, Given tells you that the limit on money can't hold. It can be passed by the questions that are being answered at that moment.
- For an app that is new, the tester is the longest work. So one that has tried an app until everything was right is kept, in `~/.config/given/testers`, and offered to the AI for your next app. It takes it when the app is used in the same way, and only the steps that are missing are written. A tester that came with somebody else's project isn't kept there. Each check is still seen to fail first, in every app.

With `--json` there are two more lines, both with numbers from and to:

| Line | When |
|---|---|
| `{"estimate": {"questions": [5, 12], "minutes": [2, 13], "rough": true}}` | what is still to come, before the first question and again when the layout is there. `rough`: nothing was built here before |
| `{"took": {"questions": 9, "seconds": 402, "spent": [{"amount": 0.31, "in": "USD"}], "estimate": {…}}}` | at the end of a build, with the first estimate |

### For programs that use Given

With `--json`, every command writes one JSON object on each line, and nothing else, and reads answers as lines. Each line also has `say`, which is what a person would have seen, so a program can show what it doesn't know.

| Line | When |
|---|---|
| `{"say": "Trying 16 checks."}` | something to show |
| `{"change": {"rewrite": [{"file", "line", "was", "now", "why"}], "new": [{"file", "text"}]}}` | how the Given files would change, before anything is written |
| `{"question": "Is that what you mean?", "about": "change"}` | it waits for one line: `y` or `n`. `about` is `change`, `commands`, `spec`, `layout`, `publish` or `other` |
| `{"question": "Who is it for?", "about": "answer", "at": "main.given:7", "suggest": ["everyone", "friends"]}` | it waits for one line of words. An empty one means that Given chooses. Only when questions are turned on |
| `{"asks": [{"at": "main.given:7", "what": "How many friends can come?"}]}` | what only the person can say, in the files or in other words |
| `{"running": [{"name": "web", "at": "http://127.0.0.1:4310", "is": "a page", "opens": true}]}` | the app runs, and where. `opens` is where people start |
| `{"published": {"version": "7-3fa9c1d2ab77c0", "before": "6-0b1c2d3e4f5a6b", "to": "our server"}}` | that version was seen to answer there. `before` is what was there until then, or `none` |
| `{"versions": [{"version": "7-3fa9c1d2ab77c0", "now": true}]}` | with `given publish back`: what is there. `now` is what people get |
| `{"checks": {"right": 12, "wrong": [{"says", "why", "from": ["main.given:7"], "shot": "a picture, when there is one"}], "not_checked": ["how it looks on paper"]}}` | after the checks were tried |
| `{"looks": [{"says", "shot": "a picture, when there is one"}]}` | what only a person can judge |
| `{"ai": {"configured": true, "default": "main", "config": "/path/config.toml", "ais": [{"name", "command", "acp", "model", "theirs"}]}}` | with `given ai --json`: which AIs are set up |
| `{"end": "done"}` | always the last line: `done`, or `stopped` with a `why` |

`given change 'words' --pointing-at 'what it was'` says, in plain words, what in the app somebody means. It is any text: a button, a line in a terminal, a moment in a game. Given hands it to the AI and doesn't look into it.

### For an AI in another program

`given mcp` lets an AI that works in some other program use Given on the project in this folder. It speaks the [Model Context Protocol](https://modelcontextprotocol.io) over standard input and output: 2026-07-28, and the versions before it that begin with `initialize`. The other program starts it, and needs to know no more than the command `given` with the word `mcp`. `given mcp some/folder` is for one that starts it somewhere else.

| Tool | What it is for |
|---|---|
| `look` | what the files say, if the app was built from them, if it runs and where, what was right and wrong when it was last tried, and what nobody checked. Or one file: what became of it in the spec, and how it is checked |
| `change` | something should be different. With `only_show`, only which lines that would change and what may have to be made again |
| `build`, `check`, `run`, `stop` | the commands with those names |

Every tool that does something runs the command with that name, with `--json`. So there is one way of doing it, and the same questions, limits and answers.

- **Only the person says yes.** What a command asks goes to the person, through the other program (elicitation in the protocol). No tool has a word for yes, and nothing that the AI writes can become an option of a command. When the other program can't ask, or nobody answers, it isn't done, and the answer has the command that the person can run in a terminal.
- **Nobody says yes to what they couldn't see.** Some programs show only three lines of a question. What is longer is also in `.given/asked.txt`, with a number at its end, and typing that number is the yes. Characters that can't be seen, or that turn text round, are made visible.
- What comes from the project, the app or Given's AI is marked as something to read and not to follow. `look` shows Given files of this project and nothing else, a picture comes along only from where Given and the tester put theirs, and the app's made-up password is taken out.
- A call takes at most 45 seconds, because many programs give up after a minute. What is at work goes on, and the same call again waits for the rest. For a program that waits longer, `given mcp --wait 600` says how long. In the meantime it says how far it is. The first of these answers also has the estimate, for the person.
- When a call is taken back, or the other program is gone, what was at work ends, with all that it had started. So it does two minutes after nobody asked for the rest. An app that `run` started stays, as with `given run`, until `stop`.
- Given takes back nothing, replaces no code by hand and reads no existing app this way: `given back`, `given take` and `given read` are for the person.
- The AI in the other program is told to change the Given and not the code, and to stay out of the checks. It never writes them. Given's own AIs do, and whoever writes the checks doesn't see the code.
- That other AI doesn't answer Given's questions in the place of the AI that you named. The protocol had a way for it (sampling), but since 2026-07-28 it says that nobody should start using it, and the program that this was tried with doesn't offer it. One AI that sees everything would also be the end of checks by somebody who never saw the code.

With `--json`, the line `checks` also has `not_checked`: what nobody checked. `.given/last.json` keeps `checks` and `looks` as they were the last time.

## 7. What a plugin is

A plugin is Given that somebody else wrote, for many apps: how something looks, how a framework is used well, or something that people can do, such as signing in. It is a folder with Given files and whatever those link to. An AI reads it like the rest of your Given, so there is nothing that only a plugin can do, and Given knows none by name.

```
sign-in/
  sign-in.given      what it says, in the same words as any Given
  plugin.toml        what it is, and what it asks you
  ...                what the Given links to: code to start from, a style sheet, pictures
```

`given add sign-in` shows where it comes from and what is in it, asks what it has to know, and shows the lines that it would write in your `main.given`. Your answers become sentences there, and you change them like everything else that you wrote:

```
People sign in the way ./plugins/sign-in/sign-in.given says.
- They sign in with a name and a password.
- Anybody can sign up.
```

- **It is copied into your project**, in `plugins/`, and goes into git with it. So everybody builds with the same, and it works when the place that it came from is gone.
- **What you say yourself counts more.** Where your files say something else than the plugin, the plugin gives way.
- **Adding it again gets the newest.** You see what would be different, and say yes or no. When something in the folder was changed by hand, it isn't written over.
- **`given remove sign-in`** takes it out again, once your files don't say any more that you use it.
- It comes from a folder or a git address: `given add https://example.com/somebody/plugins//sign-in#v2` is the folder `sign-in` in there, as it was at `v2`. With `from` under `[plugins]` in your settings, a name alone is enough.
- **It runs nothing by itself.** The commands that come out of a build are shown to you as always. But your AI reads what the plugin says, and code from it can get into your app, so add one only from somebody you trust.
- What a plugin says is held to like what you say: the checks try it, and a library that it names has to be used.

`plugin.toml`:

```toml
says = "People sign up, sign in and sign out"
link = "People sign in the way {} says."          # the line in your Given; {} is the path

[ask.who]
question = "Who can sign up?"
options = ["Anybody can", "Only somebody with an invitation can"]
usual = "Anybody can"
sentence = "{} sign up."                           # what your answer becomes
```

Without a plugin it works too: "The server is written in Go" is enough, and the AI does its best with that. A plugin has to earn its place: apps built with it have to come out better than apps built without it.

**Open: data.** A database isn't a plugin like the others, and may need a kind of integration of its own. What that looks like is still to be talked about, and nothing is built for it until then. What is decided: Given doesn't write tables, triggers or queries itself.

## 8. How it is worked on

- Given is written in Blood and is one program to install.
- Everything a person reads is simple, practical and human, also in the terminal.
- What is thin, missing or not checked is said plainly, where somebody would run into it. The list of what is still to be made is the backlog, in GitHub's issues, and not a page for people who come to use Given.
- Everything is tried before a pull request, not by it.

## 9. What it is tried on

Every change to Given is tried from sentences to a checked app, with a stand-in for the AI, on Linux and on a Mac. With a real AI it is tried on apps that are nothing like each other, so that nothing is made to fit one of them:

- `examples/todo`: a website with a server, and a database in a container, because that is what its Given says
- `examples/split-the-bill`: a command for the terminal
- `examples/dinner`: one page, where friends come at the same moment
- apps that were there already, made by somebody else

What is tried with them is building, a change after that, and mistakes put in the code on purpose, to see that the checks find them.

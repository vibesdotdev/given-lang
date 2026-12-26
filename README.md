# Given

You write what you want in plain words. An AI builds it, and Given checks that it does what you said, and sends it back until it does.

```
# split settle

`split settle` says who gives how much to whom, so that everyone has paid the same for what was for them.
Each on a line of its own, like "Ben gives Ana 10.00".

When nobody owes anything, it says "Nobody owes anything."

For example, when Ana paid 10 for Ana, Ben and Cleo, then Ben gives Ana 3.33 and Cleo gives Ana 3.33.
```

That is a whole file of a real app, `examples/split-the-bill`.

The largest app we made with it comes from 111 files: a command for the office of a harbour. [SPEC.md](SPEC.md) is the plan, and what comes next is in the [backlog](https://github.com/vibesdotdev/given-lang/issues).

## How it works

1. **You write `.given` files.** An app starts at `main.given`, which links to a file for each piece: a page, a command, an endpoint. There are no special words to learn.
2. **`given build` makes a spec of them**, in `given.spec.json`: every piece, what it has to do, and which of your sentences that comes from. When your files aren't clear enough, it shows you how it would say it, or asks you.
3. **An AI writes each piece**, all at the same time. The code goes in `out/`.
4. **Another AI, that never sees the code, writes the checks**, in `checks/`. Given starts the app and tries them. What fails goes back to be put right, until everything passes or Given tells you what it can't get right.
5. **You use it**, with `given run`, and say what should be different.

## Try it

It runs on Linux, on a Mac with macOS 15 or later, and on Windows with [Git for Windows](https://gitforwindows.org). You need an AI that can be used from the command line.

```sh
curl -fsSL https://given.vibes.dev/install.sh | sh
# or on Windows, in PowerShell:  irm https://given.vibes.dev/install.ps1 | iex

# Which AI you use: any command that reads a question and writes an answer. With Claude Code, for example:
given ai 'claude -p --tools ""'

git clone https://github.com/vibesdotdev/given-lang
cp -r given-lang/examples/split-the-bill ~/split && cd ~/split
given build
```

For an app of your own, start with a `main.given` in an empty folder.

This example takes a few minutes. Your AI may charge you for the questions it gets. Before anything runs on your computer you see the commands, and say yes or no.

To build Given itself you need [Blood](https://blood-lang.org) 0.0.23: `cd given-lang/blood && blood build given.main -o=../given`.

## The commands

| | |
|---|---|
| `given build` | make the app that your files describe |
| `given run`, `given stop` | start and stop it on this computer. What you save in it is kept |
| `given check` | try it again, without changing anything. `given check server/add-todo.given` tries only what that file says |
| `given change 'done to-dos go to the bottom'` | say what should be different. You see how your files would change, and then it is built |
| `given read` | in the folder of an app that is there already: write down what it does. See [below](#an-app-that-you-have-already) |
| `given take out/server.ts` | take what the AI wants for a file that you changed by hand |
| `given back` | the builds that came out right, and going back to one |
| `given publish` | get it to where your files say it goes. `given publish back` shows what is there, and goes back to an older one. See [below](#give-it-to-people) |
| `given build --ask` | first ask me what only I can decide, and put my answers in my files |
| `given ai 'the command'` | which AI to use. `given ai` shows who is asked for what |

`--yes` answers yes to everything it would ask, except when publishing would replace what somebody else put there, or when the app saves other things than before. With `--json`, other programs can use Given: see [SPEC.md](SPEC.md#for-programs-that-use-given).

## More than one AI, and other settings

`~/.config/given/config.toml` has what you want for everything you build:

```toml
[ai.main]
command = 'claude -p --tools ""'

[ai.other]
acp = "some-agent --acp"     # an agent that speaks the Agent Client Protocol
at_once = 4

[pool.both]
use = ["main", "other"]

[roles]
default = "main"
code = "both"      # they share the work, and when one gives no answer, the other takes over
checks = "other"

[build]
ask = true         # ask me before building
```

A `given.config.toml` next to `main.given` is for everyone who builds that app. If somebody else's project says which command to use, you see it first and say yes or no. [All settings](SPEC.md#what-can-be-set). Set your agent to ask before it does something, and Given says no to it. What it may do without asking is up to its own settings.

## Given Studio

See your app, click on something in it, and write what should be different. You see how your Given would change, and when you say yes it is built.

```sh
npm install -g https://github.com/vibesdotdev/given-lang/releases/latest/download/given-studio.tgz
given-studio ~/split
```

It opens in a window of [Vibes](https://vibes.dev) Desktop, or in your browser with `--browser`. It needs Node 22 or later. [More about it](plugins/studio/README.md).

## From Claude and other AI programs

An AI in another program can use Given on your project, over the [Model Context Protocol](https://modelcontextprotocol.io). It can look at your app, change it, build, check, start and stop it. You are still the one who says yes: that program asks you, and the AI can't answer for you.

The command is `given mcp`, in the folder of your project. In Claude Code, for example:

```
claude mcp add given -- given mcp
```

[More about it](SPEC.md#for-an-ai-in-another-program).

## Show it what you mean

Link to a sketch, a screenshot, a style sheet, your own code or a folder, and it counts like what you write:

```
The page looks like ./sketch.png.
It uses ./brand/colours.css as it is, and ./brand/logo.png.
```

What the app needs as it is, such as the logo, is copied into it. When you change a linked file, what rests on it is built again.

To look at pictures, your AI has to be able to. An agent over ACP gets them if it can take them. For a command, say how in your settings: `pictures = "--image {}"` when it wants the path like that, or `pictures = true` when it opens files that a question names. When it can't see them, Given tells you.

## Put in what others made

A theme, a framework set up well, or signing in can come from somebody else:

```
given add https://github.com/vibesdotdev/given-lang//plugins/sign-in
```

There are three of ours: `sign-in` for signing up, in and out, `calm`, a quiet look in light and dark, and `blood-browser`, for trying pages in [Blood Browser](https://github.com/context-dot-dev/blood-browser), a small browser that starts at once. It asks what it has to know, and your answers become sentences in your `main.given`. The rest is copied into `plugins/`. What you write yourself counts more than what it says. To get the newest version, add it again: you see what would change first. [How to make one](SPEC.md#7-what-a-plugin-is).

## You choose everything else

Given doesn't come with a language, a framework, a database or a test tool, and has no favourite. You say it in your files:

```
The server is written in TypeScript and runs on Bun.
In development, Postgres runs in a Docker container, made from the image postgres:17.
The pages are tried in Blood Browser, with Playwright.
The code passes `tsc --noEmit` with "strict" on.
```

What you don't say, the AI decides, and tells you what it chose.

## Give it to people

Say in your files where the app goes:

```
It runs on our server, shop.example, in /srv/shop. I get there with ssh.
```

Or that it's a web page in a certain git repository, or a package that people install. Then `given publish`. The first time, your AI works out the commands for that, and you see them before anything runs. After that no AI is needed, so it can be done on a build server too.

- All checks are tried first. When one fails, nothing goes out.
- It says "Published" once it has seen the new version answer there. When something else answers, it offers to go back to the one before.
- Passwords and keys come from the variables in your terminal, such as `DEPLOY_TOKEN`. You see which command gets which one. They aren't shown, saved or given to an AI.
- What people saved stays as it is. When a new version saves other things than the one before, it asks you first, because it doesn't change what is there to fit.

## Your code

- `out/` is an ordinary project. Read it, change it, and keep it in git, with `checks/`, `given.spec.json` and `.given/`.
- A file that you changed by hand is yours. It is checked like the rest, and no AI writes over it. When an AI would have changed it, you are told, and can look at the difference and take it.
- When you change your Given, only the pieces that it matters for are looked at again, and the checks that are still right stay as they are.
- When two people changed the app, git puts their work together like any other. Then `given build` once, for what both of them touched. When both changed the same sentence, it names the file and the line, and you choose. Code that one of them changed by hand is never written over.
- For a build server: `given check --yes` needs no AI. It ends with an error when a check fails, and when your Given says something newer than the app.

## An app that you have already

`given read`, in its folder, has your AI read the code and write down what the app does, in `.given` files. First you see which files it would read, and say yes or no. What git ignores is never among them. What looks like a secret, by its name or its form, is left out too. If you see another one in the list, say no and take it out of there first. You see what it wrote before it is saved, with what looks like a mistake in the code, and what only you can know.

Then `given build` makes checks from those files and tries them on a copy of your project, so you find out if they are true. Your code stays where it is, and nobody writes over it. Where a check fails, you see how the AI would change the code, and `given take` takes that. If the code is right, change the sentence.

For example, [Watson](https://github.com/jazzband/Watson) is a time tracker for the terminal, with 300 KB of code and explanations. Reading it took 3 minutes. The first build took 31, and tried 249 checks. They found mistakes, such as two versions of an entry that were put together wrong. The AI's changes put most of that right. Then it got something new, said in one sentence. That took 17 minutes, and all 253 checks were right.

What git ignores, such as a `.env`, isn't in the copy, and your keys aren't passed on. When an app saves things in your home folder, its command gets another folder for that while it is checked. You see that in the commands, before you say yes.

## Safety

The code and the commands are written by an AI and run on your computer after you said yes. They run as you, so they can reach the files that you can. Of your variables they only see ordinary ones such as `PATH`, and not your keys. To keep them apart from everything else, say in your Given that everything runs in a container, or use a computer that is only for this.

## License

[MIT](LICENSE)

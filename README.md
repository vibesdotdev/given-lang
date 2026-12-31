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
| `given init` | start a new app: set up AI/ACP, describe what you want, answer design questions, and write `.given` files |
| `given build` | make the app that your files describe |
| `given run`, `given stop` | start and stop it on this computer. What you save in it is kept |
| `given check` | try it again, without changing anything. `given check server/add-todo.given` tries only what that file says |
| `given change 'done to-dos go to the bottom'` | say what should be different. You see how your files would change, and then it is built |
| `given read` | in the folder of an app that is there already: write down what it does. See [Your code](docs/your-code.md#an-app-that-you-have-already) |
| `given take out/server.ts` | take what the AI wants for a file that you changed by hand |
| `given back` | the builds that came out right, and going back to one |
| `given publish` | get it to where your files say it goes. `given publish back` shows what is there, and goes back to an older one. See [Give it to people](docs/publishing.md) |
| `given build --ask` | first ask me what only I can decide, and put my answers in my files |
| `given studio [folder\|file]` | open Given Studio to pick/create a project, design a new app, or steer an existing one |
| `given ai 'the command'` | which AI to use (`given ai --acp 'cmd'` for an ACP agent). `given ai` shows who is asked for what |

`--yes` answers yes to everything it would ask, except when publishing would replace what somebody else put there, or when the app saves other things than before. With `--json`, other programs can use Given: see [SPEC.md](SPEC.md#for-programs-that-use-given).

## Given Studio

See your app, click on something in it, and write what should be different. You see how your Given would change, and when you say yes it is built.

```sh
npm install -g https://github.com/vibesdotdev/given-lang/releases/latest/download/given-studio.tgz
given studio           # choose or create a project
given studio ~/split   # open a folder or a .given file
```

It opens in a window of [Vibes](https://vibes.dev) Desktop, or in your browser with `--browser`. It needs Node 22 or later. [More about it](plugins/studio/README.md).

## From Claude and other AI programs

An AI in another program can use Given on your project, over the [Model Context Protocol](https://modelcontextprotocol.io). You are still the one who says yes. In Claude Code, in the folder of your project:

```
claude mcp add given -- given mcp
```

[Other programs, and what it can do](docs/mcp.md).

## You choose everything else

Given doesn't come with a language, a framework, a database or a test tool, and has no favourite. You say it in your files:

```
The server is written in TypeScript and runs on Bun.
In development, Postgres runs in a Docker container, made from the image postgres:17.
The pages are tried in Blood Browser, with Playwright.
The code passes `tsc --noEmit` with "strict" on.
```

What you don't say, the AI decides, and tells you what it chose.

## More

- [Writing Given files](docs/writing.md), with examples, pictures and code that you have
- [What is checked](docs/checks.md), and what isn't
- [Your code](docs/your-code.md): changing it by hand, working with others, and an app that you have already
- [Settings](docs/settings.md): more than one AI, limits, and when it asks you
- [Plugins](docs/plugins.md): put in what others made, such as signing in or a theme
- [Give it to people](docs/publishing.md)

The same is on [given.vibes.dev/docs](https://given.vibes.dev/docs/).

## Safety

The code and the commands are written by an AI and run on your computer after you said yes. They run as you, so they can reach the files that you can. Of your variables they only see ordinary ones such as `PATH`, and not your keys. To keep them apart from everything else, say in your Given that everything runs in a container, or use a computer that is only for this.

## License

[MIT](LICENSE)

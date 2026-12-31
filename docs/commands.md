# The commands

All of them work on the app in the folder you are in.

| Command | What it does |
|---|---|
| `given init` | sets up your AI/ACP integration (if needed), asks you to describe the app, walks through design choices, and writes your `.given` files |
| `given build` | makes the app that your files describe, or brings it up to date with them |
| `given run` | starts it on this computer, and says where it is. What you save in it is kept |
| `given stop` | stops it |
| `given check` | tries it again, without changing anything and without an AI. `given check server/add-todo.given` tries only what that file says |
| `given change 'done to-dos go to the bottom'` | changes your files to say that. You see how first, and then it is built |
| `given back` | shows the builds that came out right. `given back 2` goes back to the second one |
| `given add` and `given remove` | put in [what others made](./plugins.md), and take it out again |
| `given take out/server.ts` | takes what the AI wants for a file that you changed by hand |
| `given read` | writes down what [an app that you have already](./your-code.md#an-app-that-you-have-already) does |
| `given publish` | [gets it to people](./publishing.md) |
| `given studio [folder\|file]` | opens [Given Studio](./studio.md): pick or create a project, or open a folder or `.given` file directly |
| `given ai 'the command'` | says which AI to use (`given ai --acp 'cmd'` for an ACP agent). `given ai` alone shows who is asked for what |
| `given mcp` | lets [an AI in another program](./mcp.md) use Given |

## Options

| Option | What it does |
|---|---|
| `--yes` | answers yes to what it would ask. When publishing, it is no yes to replacing what somebody else put there, or to an app that saves other things than before |
| `--ask` | with `build`: asks you first about what only you can decide |
| `--json` | for programs: every line that comes out is a JSON object. [What is in them](https://github.com/vibesdotdev/given-lang/blob/main/SPEC.md#for-programs-that-use-given) |

## On a build server

`given check --yes` needs no AI. It ends with an error when a check fails, and also when your files say something newer than the app does.

## When something stops it

Press Ctrl-C whenever you like. Every answer that the AI gave is kept, so `given build` goes on from there. The app that was being checked is stopped.

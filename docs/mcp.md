# Use Given from your AI program

`given mcp` lets the AI in another program use Given on your project: Claude Code, Codex, Gemini CLI, OpenCode, or any other that speaks the [Model Context Protocol](https://modelcontextprotocol.io). You talk to it as always, and it looks at your app, changes it, builds it and checks it with Given.

You are still the one who says yes. The program asks you, and the AI can't answer for you.

## Set it up

First [install Given and say which AI it asks](./index.md#install-it). Then go to the folder of your app, and add it to your program.

**Claude Code**

```Terminal
claude mcp add given -- given mcp
```

**Codex**

```Terminal
codex mcp add given -- given mcp
```

**Gemini CLI**

```Terminal
gemini mcp add --scope user given given mcp
```

**OpenCode**, in `opencode.json`:

```opencode.json
{
  "mcp": {
    "given": { "type": "local", "command": ["given", "mcp"] }
  }
}
```

**Another program** asks for a command and its words: the command is `given`, and the word is `mcp`. Many have a file for it that looks like this:

```mcp.json
{
  "mcpServers": {
    "given": { "command": "given", "args": ["mcp"] }
  }
}
```

If your program doesn't start it in the folder of your app, add the folder: `given mcp /home/ana/dinner`.

## Try it

Ask something like "What in this app did nobody check? Use Given." In Claude Code, about the guest list for a dinner, the answer began like this:

```Claude Code
Given lists six things it couldn't try, so none of them is known to work or to fail.
The app matches the current main.given, and its last run had 19 checks right and 0 wrong.
```

Then ask for a change: "The table seats six now, not four." This is what you are asked before anything happens:

```What you see
Is that what you mean? main.given, line 7: six seats instead of four
  - The table seats four.
  + The table seats six.
```

## What the AI can do with it

| Tool | What it does |
|---|---|
| `look` | says what your files say, if the app runs, what was right and wrong when it was last tried, and what nobody checked. Changes nothing |
| `change` | changes your files to say something else, then builds and checks |
| `build` | makes the app do what your files say now |
| `check` | tries the app again as it is |
| `run`, `stop` | starts the app, and stops it |

It can't go back to an older build, take code over yours, read an app that you have already, or publish. Those are for you, in a terminal.

## Good to know

- **When your program can't ask you,** Given doesn't do it. The answer has the command that you can run in a terminal instead.
- **When a question is long,** some programs show only the beginning. Then all of it is in `.given/asked.txt`, with a number at its end. Typing that number is your yes.
- **A build takes minutes,** and many programs give up on a tool after one. So `given mcp` answers after 45 seconds at most, says how far it is, and goes on. The AI asks again for the rest.
- **When you close the program,** what was being built ends too. An app that was started stays, until `given stop`.
- **Two AIs are at work:** the one you talk to, and the one that Given asks to write the code and the checks. The first is told to change your files and not the code.

We have used it for real work with Claude Code on Linux. With Codex, Gemini CLI and OpenCode we tried that they take the setup above; Gemini CLI and OpenCode also connected.

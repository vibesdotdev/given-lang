# Settings

You need none to begin, besides which AI to ask. There are two files, and both look the same:

| File | Who it is for |
|---|---|
| `~/.config/given/config.toml` | you, for everything you build |
| `given.config.toml`, next to `main.given` | everybody who builds this app. Keep it in git |

What the app *is* doesn't go here, and neither does what it's made with. That belongs in your Given files.

## Which AI

For one, `given ai 'the command'` is enough. For more than one:

```config.toml
[ai.main]
command = 'claude -p --tools ""'

[ai.other]
acp = "some-agent --acp"     # an agent that speaks the Agent Client Protocol
at_once = 4                  # so many questions at the same time

# They share the work. When one gives no answer, the other takes over.
[pool.both]
use = ["main", "other"]

[roles]
default = "main"
code = "both"
checks = "other"
```

The roles are `spec`, `layout`, `code`, `checks`, `tester`, `fix`, `change` and `read`. One that you say nothing about goes to `default`.

An agent runs on your computer as you. Given gives it no files and no terminal, and says no when it asks to do something. What it does without asking is up to its own settings, so set it to ask first.

## Pictures

An agent over ACP gets pictures if it can take them. For a command, say how:

```config.toml
[ai.main]
command = 'some-ai --print'
pictures = "--image {}"
```

`{}` is the path of the picture. When your AI opens files that a question names, `pictures = true` is enough.

## When it asks you

```config.toml
[build]
ask = true                      # ask me what only I can decide, before building
approve = ["spec", "layout"]    # show me these, and wait for my yes
```

## Limits

```config.toml
[build]
questions = 200    # stop before asking more than this
minutes = 30       # stop when it has worked for so long
spend = "5 USD"    # stop once your AI says that it used this much
tries = 8          # how often to put things right before giving up
```

What was answered before the stop is kept, so building again goes on from there. The limit on money only works when your AI says what an answer cost. When it doesn't, Given tells you.

## Your variables

An app only sees ordinary variables such as `PATH`. To let it see one of yours, name it in your own settings:

```config.toml
[build]
pass = ["MY_TOKEN"]
```

## Somebody else's project

When its settings name a command to run as the AI, you see it first, and say yes or no. A project can't raise your limits, or put another AI in the place of yours.

[Everything that can be set](https://github.com/vibesdotdev/given-lang/blob/main/SPEC.md#what-can-be-set) is in the plan.

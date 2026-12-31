# Given Studio

See your app, click on something in it, and write what should be different. You see how your Given files would change, and when you say yes it is built.

```Terminal
npm install -g https://github.com/vibesdotdev/given-lang/releases/latest/download/given-studio.tgz
given studio              # pick or create a project
given studio ~/dinner     # open a folder or a specific .given file
```

If no AI is set up yet, the studio guides you through configuring your AI/ACP integration first. If the folder has no `main.given`, the studio starts the interactive design flow to create one. Add `--browser` to open it in your browser instead of Vibes Desktop. It needs Node 22 or later.

It says an address, and you open that in your browser. Whoever has the whole address can use the studio, so keep it to yourself.

## In a window of its own

Without `--browser` it opens in a window of [Vibes](https://vibes.dev) Desktop.

## Good to know

- While something is built, you can write the next comment. It waits in a list.
- For an app without a page, such as a command, you write your comment and paste what you saw.
- When you close the studio, your app goes on running. `given stop` stops it.

[More about it](https://github.com/vibesdotdev/given-lang/blob/main/plugins/studio/README.md), with how it keeps your app apart from the studio.

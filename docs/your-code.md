# Your code

`out/` is an ordinary project. Read it, change it, and keep it in git, with `checks/`, `given.spec.json` and `.given/`.

## Code that you change by hand

A file that you changed is yours. It is checked like the rest, and no AI writes over it. When an AI would have changed it, Given says so. You can look at the difference, and take it:

```Terminal
diff out/server.ts .given/wanted/server.ts
given take out/server.ts
```

## Working with others

Everybody works on a branch and builds there, and git puts it together. Then run `given build` once, for what more than one of you touched.

When two of you changed the same sentence, it names the file and the line, and you choose.

## An app that you have already

Run this in its folder:

```Terminal
given read
```

Your AI reads the code and writes down what the app does, in `.given` files. First you see which files it would read, and say yes or no. What git ignores is never among them, and what looks like a secret is left out too. If you see another one in the list, say no, and take it out of there first.

Then `given build` makes checks from those files, and tries them on a copy of your project. So you find out if they are true. Your code stays where it is, and nobody writes over it. Where a check fails, either the code is wrong or the sentence is. `given take` takes the AI's change to the code. If the code is right, change the sentence.

We tried it with [Watson](https://github.com/jazzband/Watson), a time tracker for the terminal with 300 KB of code and explanations. Reading it took 3 minutes, and the first build 31. Its 249 checks found real mistakes.

## Safety

The code and the commands are written by an AI, and run on your computer after you said yes. They run as you, so they can reach the files that you can. Of your variables they only see ordinary ones such as `PATH`, and not your keys.

To keep them apart from everything else, say in your files that everything runs in a container, or use a computer that is only for this.

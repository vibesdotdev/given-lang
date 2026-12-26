# Writing Given files

A Given file is plain text. There are no special words to learn, and no order to keep to. Write it the way you would explain the app to somebody who is going to build it for you.

## One file for each piece

An app starts at `main.given`. When it gets bigger, give each piece a file of its own: a page, a command, an endpoint. Link to it with its path, starting with `./` or `../`:

```main.given
# split: who owes whom after a trip together

This app is called "split". It is a command for the terminal, written in Python.
Everything is kept in one file, split.json, in the folder where it is used.

- `split paid`, for when somebody paid, is in ./paid.given.
- `split settle`, for who gives how much to whom, is in ./settle.given.
```

The pieces are built at the same time, and when you change one file, only what it matters for is looked at again.

## Say what somebody would notice

Given checks your app from the outside, the way people use it. So the best sentences say what somebody sees, and what happens when something goes wrong:

```settle.given
# split settle

`split settle` says who gives how much to whom, so that everyone has paid the same for what was for them.
Each on a line of its own, like "Ben gives Ana 10.00".

When nobody owes anything, it says "Nobody owes anything."

For example, when Ana paid 10 for Ana, Ben and Cleo, then Ben gives Ana 3.33 and Cleo gives Ana 3.33.
```

- Words in quotes are taken exactly as they are.
- An example settles what a rule leaves open. Here it says what happens to the last cent.
- Say the limits: how many, how long, who may do it.

What only a person can judge, such as "calm and roomy", you can write too. Given shows you a picture of it, and you decide.

## Choose what it's made with

Given has no favourite language, framework or database. If you have, say so:

```main.given
The server is written in TypeScript and runs on Bun.
In development, Postgres runs in a Docker container, made from the image postgres:17.
The pages are tried in Blood Browser, with Playwright.
The code passes `tsc --noEmit` with "strict" on.
```

What you don't say, the AI decides, and tells you what it chose.

## Show it what you mean

Link to a sketch, a screenshot, a style sheet, your own code or a folder, and it counts like what you write:

```main.given
The page looks like ./sketch.png.
It uses ./brand/colours.css as it is, and ./brand/logo.png.
```

What the app needs as it is, such as the logo, is copied into it. When you change a linked file, what rests on it is built again.

To look at pictures, your AI has to be able to, and Given has to know how to show them. [How to set that](./settings.md#pictures). When it can't see them, Given tells you.

## When it isn't clear enough

Given needs every sentence to lead to something it can build. When one doesn't, it shows how it would say it, and changes your file only after your yes. When only you can know the answer, it asks, and tells you the file and the line.

With `given build --ask` it asks first about everything that only you can decide, and puts your answers in your files.

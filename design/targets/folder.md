# A target is a folder

A folder with a `target.json` that says what it is, and its files. Given reads it, holds it to what is below, and refuses the whole of it when something is wrong.
A key that means nothing is refused too, as a misspelt one would otherwise do nothing without a word.

[targets/svelte](https://github.com/vibesdotdev/given-lang/tree/main/targets/svelte), [targets/typescript](https://github.com/vibesdotdev/given-lang/tree/main/targets/typescript), [examples/targets/python](https://github.com/vibesdotdev/given-lang/tree/main/examples/targets/python) and
[looks/react](https://github.com/vibesdotdev/given-lang/tree/main/design/targets/looks/react) are four of them.

```json
{
  "name": "svelte",
  "version": "0.1.0",
  "form": 3,
  "can": ["rules", "pages", "running"],
  "on": { "typescript": { "version": "0.1", "at": "logic" } },
  "patterns": "patterns",
  "files": [
    { "write": "«safe pascal x.called».svelte", "by": "component", "each": "x in page.pieces" },
    { "write": "page.css", "copy": "files/page.css" }
  ],
  "needs": [{ "program": "node", "name": "Node", "least": "22.18", "from": "https://nodejs.org" }]
}
```

| Key | What it says |
|---|---|
| `name` | small letters, numbers and `-` |
| `version` | three numbers |
| `form` | which form of a published program it was made for. This is `"given"` in what `given core` prints: 4 for an app with several pages, a form behind a button, asking first or days, and otherwise 3. One made for 3 is told of no such app, and one made for 4 can write both |
| `can` | what it can do, below |
| `keeps` | what a server can keep things in: `["sqlite"]`. Has to be there with `serving` |
| `on` | what it builds on, from which version, and in which folder that is written |
| `patterns` | `"patterns"`: the folder its patterns are in |
| `ways` | how it can show a list besides as a list: `{ "component.list": ["cards", "table"] }`, which the patterns component.list.cards and component.list.table then write. A sentence that asks for another is refused, unless whoever makes the app has a pattern for it: see [looks](../looks/README.md) |
| `files` | what it writes. `write` is the name, which can have gaps. `by` is the pattern that writes it, or `copy` the file that it is. `each`: one for each of a list. `if`: only when there is such a thing |
| `program` | what is asked `"generate"` when there are no patterns, and `"try"` always, as [DESIGN.md](../../DESIGN.md#targets-from-anywhere) says. It starts with something installed: `["node", "./try.mjs"]` |
| `tell` | a pattern whose text goes to the program as `"told"` with every `"try"`, such as what the written code calls things |
| `needs` | what has to be installed: a `program`, others that do as well (`or`), the `least` version, its `name` for people, and where it is `from` |
| `run` | how to start what it wrote, below |
| `asking` | what it writes in place of `files` when a server has the rules. Only with `asking` in `can`. What builds on it gets this too |
| `serve` | how it is a server, below. Has to be there with `serving` |
| `sections` | what it writes for a section on somebody else's page, below |
| `look` | how a page is opened to be looked at. `true`: as it is run. `{"start", "address"}`: another way. `{}`: Given hands out the files itself. `given build --look` uses the last two. The first can't be used yet |
| `inside` | Given's own writer still does the rules, and as a server the patterns do what goes around them. Only for names that Given knows |

It `can` do any of: `rules` (apply them), `keeping` (keep things), `pages`, `finding` (search, filter and sort a list, and show some of it at a time; a server that says it does that for the page, see [long lists](server.md#long-lists)), `hiding` (keep from someone what they may not see), `sections` (have a section of another target on its pages, and with `sections` below write one for somebody else's), `serving` (be a server), `services` (as a server, wait for what a service such as `@bank.charge` answers), `asking` (have a button on somebody
else's server, by asking that for changes), `running`, and `reading` (read code back). What the targets it builds on can do, it can too.

## How it is run

```json
"run": {
  "files": [{ "write": "package.json", "copy": "run/package.json" }],
  "install": ["npm", "install", "--ignore-scripts"],
  "installs": "node_modules",
  "compiles": ["node", "./compiles.mjs", "«built»"],
  "start": ["node", "./start.mjs", "«port»"],
  "address": "http://127.0.0.1:«port»/",
  "reloads": true
}
```

- `files` go around what was written, in `out/NAME`, and what was written is in `out/NAME/TARGET`. They are written once. A file that was there already, or that somebody changed, stays as it is, and `given run` says so.
- `install` runs when it never did, when one of those files changed, or when the folder `installs` is gone.
- `compiles` says whether what is in a folder can be made into an app: it ends with 0, or says why not. A page that somebody edited can do what the sentences say and still have a bracket too few.
- `start` keeps running. Its input ends when `given run` does, however that ended, and then it **has to stop by itself**.
- In `look`, `«told»` is a file with what `tell` wrote, and `«from»` the folder that Given was asked from.
- `«port»` is one that was free, `«app»` the name of the app and `«built»` the folder. The address is always on this computer. It is said once a page that is asked for there is answered with less than 500.
- `reloads`: it notices new files by itself. Otherwise it is stopped and started again.

## How it writes a section of somebody else's page

```json
"sections": {
  "files": [{ "write": "section.blood", "by": "section-file" }, { "write": "section.js", "copy": "files/section.js" }],
  "makes": ["sh", "./section.sh", "«made»"],
  "needs": [{ "program": "clang", "or": ["clang-19"], "least": "19", "from": "https://clang.llvm.org" }]
}
```

- `files` go in `sections/NAME/` of what the page's target writes. Their patterns know what those of a page know, and `sections`: the ones that are asked of this target, each with its `at`, `title` and `parts`.
- One of them has to be `section.js`, which exports `section(at, place, ask)`. It puts section `at` in the element `place`, with its heading, and gives back `seen(view)`, which is told all there is to see each time that is something else, and `end()`. `ask` takes a change, `{ do: 'press', button, id }`, `{ do: 'add', set, with }` or `{ do: 'set', set, id, with }`, and says whether it was made. It decides nothing: the server asks every rule.
- `makes`, if something has to be made of those files, is run in their folder and writes the file `«made»`. The page gets that as `made.js`, whose default export is all of it in base64. It is made again only when a file it is made of changes, so whoever has it needs nothing of `needs`.
- What a part or a box of a section has no pattern for, `part.…` or `control.…`, is refused with its sentence before anything is written. So is a list to look in, unless `finding` is in `can`.

The page's target has `sections` in `can`, and gets such a section as the part `section.elsewhere`, with the target it is `with` and its `at`. `page.elsewhere` has all of them, for each target.

## How it is a server

```json
"serve": {
  "files": [{ "write": "serve.ts", "copy": "files/serve.ts" }],
  "tries": ["node", "./try.mjs", "serve", "«dir»", "«port»", "«told»"],
  "run": { "files": [{ "write": "server.mjs", "by": "run-server" }], "start": ["node", "./server.mjs", "«port»", "«mode»", "--data", "«data»"] }
}
```

- `files` are written besides those in `files` above, in the same folder.
- `gets` and `makes` are for a language that has to be made into a program first. `gets` fetches what that needs, and `makes` puts the program at `«made»`, which `tries` and `start` can then begin with. Both run in the folder with what was written, and only when that has changed.
- `tries` starts what was written in `«dir»` so that it can be tried, with nothing kept. `«told»` is a file with what the pattern `tell` said.
- `run` is as above, without an address, as nobody opens it. `«mode»` is `making`: `given run` started it, so it ends when its input does. `«data»` is the folder to keep things in, which is there and is no part of what is built.
- A page gets the server's address as `«server»` in its `start`, which is empty when there is none, and hands on what is asked under `/given/`.

[server.md](server.md) says what a page and a server say to each other.

A change to a sentence is checked, written to a folder aside, tried and compiled there, and only then goes where the app is read from. When something is wrong the app stays as it was.

## How it gets to an app

```
given add svelte
given add ./my-target
given add https://example.com/my-target.target.json#sha256-…
given pack ./my-target
```

- **A name** is a file in the release of the same version of Given: `svelte.target.json` is beside the programs there. The program has no target in it. It has their names and the hash of each, and takes nothing else for them. There is no registry.
- **Without a network** it takes a folder, a file that `given pack` made, or what was got before on this computer: that is looked at first, so nothing is fetched twice.
- **`GIVEN_TARGETS`** names another folder or address to look names up in, and only there. The targets in such a folder are used as they are now, without being added, and building says so. The tests of Given, its website and its CI use [targets/](https://github.com/vibesdotdev/given-lang/tree/main/targets) this way.
- **An address** has one file, which `given pack` makes: all the texts, in JSON. The hash after `#sha256-` is optional, and is one that whoever made it gave you.
- **`app.build.lock`** gets the name, the version, where it came from, the hash of all its files, and what it runs. It belongs with the app.
- **The files** go to your own folder, `~/.given/targets` (`GIVEN_HOME` says another), and never beside the app.
- **`given add` with nothing after it** gets everything the lock names, at exactly those hashes. That is what someone does with an app from somebody else.
- **What it builds on** comes along: from beside it when it is a folder, and otherwise by name.
- **Building without a target** says in one line which one it takes, where that is, and how to get it. In a terminal it asks, and `y` adds it then and there.
- Nothing is ever fetched without one of these two. Nothing of a target is run by `given add`.

## What someone could do with a target

Someone who wants to harm you can write a target, change one that you use, or send you an app that names theirs.

| They could | What happens |
|---|---|
| have it run something while it is added | nothing is run then. Every command it has is listed first, and when it changes later, what is new is marked |
| send an app that brings its target, so that building runs it | the lock names targets and doesn't hold them. Building stops until you say `given add` yourself, which lists what will run |
| change it where it came from | the hash is another one. The same version with another hash is refused, unless you say `--changed`. Only by the name of one that is released with Given does it follow the program, which knows the hash |
| put something else where Given's own targets are released | the program was made with their hashes, and refuses it |
| change what was already added, on your computer | the files are hashed again every time they are used |
| write outside its folder: `..`, `/etc`, `C:\`, `aux`, `.git/hooks` | every name is held to the folder, when the target is read and again when it writes, by the rules of every system at once |
| have two names that are one file on a Mac or on Windows | refused |
| put a link in its folder that leads somewhere else | refused |
| send an app with a link in `out/NAME/TARGET`, so that building writes where it leads | refused, for every target. `out` itself may be a link, as people do that |
| send an address elsewhere, or to a file on your computer | only `https://`, also after being sent on. `http://` only for this computer |
| send something endless | at most 2000 files and 20 MB |
| have its name or version steer your terminal, or look like something Given says | characters that do that are refused, or shown as spaces |
| take the name of a target that yours builds on | a name is only looked for in one place, and beside a folder. An address can't bring what it builds on |
| have the app opened at their address | only this computer's own |
| write code that says other than the sentences | it is held to them for every change tried, as every target is |

**What is not kept out:**

- **A program of a target runs as you, with everything you may do.** So do installing and starting. Nothing holds them in. The list at `given add` is there to decide by, and after that it is trust.
- **Patterns run nothing, and what they write is code that runs.** It does what the sentences say in every change tried. That doesn't show what else it does.
- **`out/` that came with somebody else's app is used as it is,** where it was edited: that is how your own edits stay. `given run` says which files those are. Remove `out/` if you don't know who made it.
- **What `install` gets** is up to the target and its registry. Svelte's names every package with its hash, and runs none of their install scripts.
- **The first time, you trust where it came from.** A hash only shows that it is still the same.

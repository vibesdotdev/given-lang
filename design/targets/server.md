# A page and its server

```
Build the page with Svelte.
Build the server with TypeScript.
Keep everything in SQLite.
```

With these in `app.build.given`, `given run` starts a page and a server, and everyone who opens the page sees the same things. Neither target knows the other. What they say to each other is worked out from the sentences and is the same for every target, so a page in one language can have a server in any other that can `serving`.

## Who does what

**The server decides everything.** It has the rules, and keeps things. The page shows what the server says and asks it for changes. It has none of the rules, so nothing about them can go wrong there or be read there.

**What isn't on the page never leaves the server.** From the forms, lists, boxes and buttons on the page Given works out what is between the two. Patterns get it as `seam`, and what is in it stands at the top of [facts_seam.blood](https://github.com/vibesdotdev/given-lang/blob/main/blood/facts_seam.blood). A field that no list shows isn't sent, unless the page itself has to look for something in it (see [long lists](#long-lists)), and a field that no form or box has can't be asked for.

**They are tried together.** `given build` starts the server with nothing in it, and has the page's own code ask it for every change the checker tried, over HTTP and with the real database. What the page then has is compared with what the sentences say. When anything differs, neither of them is written.

**The server is also asked what no page would ask.** Where somebody may not see everything, each button, box and form is asked for with the id of something that is hidden from them, and again with an id that never was there, both to do it and with `dry`. The two answers have to be the same to the letter, but for `turn`, and nothing hidden may have changed. So an answer never says an id back.

## What goes between them

JSON over HTTP, under `/given/`. Names are Given's own, with their spaces: `"open repairs"`.

| | |
|---|---|
| `GET /given/view` | all that this person's page shows |
| `GET /given/changes` | the same, and again each time it changes, as server-sent events. An event `still` comes every 15 seconds, so that a page knows the server is there. `over` comes last, when this person was signed out or removed: the page then asks again, as whoever it is now |
| `POST /given/ask` | asks for one change, and answers with what there is after it |

```json
{ "ask": { "do": "add", "set": "repairs", "with": { "bike": "Red", "price": 5, "person": 1 } }, "once": "7f0c…" }
{ "ask": { "do": "set", "set": "repairs", "id": 1, "with": { "price": 6 } }, "once": "…" }
{ "ask": { "do": "press", "button": "finish repair", "id": 1 }, "once": "…" }
```

`once` is made up by the page for each change. When no answer comes, it asks again with the same one, and gets the answer it missed. So nothing is done twice.

A link on another site, or in a mail, may lead to any page of the app. That is all that is let in from elsewhere: a `GET` of the page or its files that a browser makes to open them (`Sec-Fetch-Mode: navigate`, `Sec-Fetch-Dest: document`). It changes nothing and is the same for everybody. Everything under `/given/` is refused, and so is the page in a frame of another site.

With `"dry": true` nothing is changed, and the answer is what would come of it. That is how a page asks before it removes something.

The answer has one of these, and always `run`, `turn` and `view`:

| | | |
|---|---|---|
| `done` | 200 | and `removed` when anything went away that this person could see: `[{"set": "issues", "id": 7}]` |
| `refused`, `statement` | 409 | the reason in the words of the sentences, and which one it was |
| `gone` | 409 | what it is about was removed, or was never there for this person. These are the same words, so nobody learns that something hidden is there |
| `over` | 409 | it is there, and not in the list that has this button or box any more: "This is not one of the waiting repairs any more. Somebody else may have been first." |
| `cannot` | 400 | the page has nothing that asks for this. Only somebody else's program sees it |
| `failed` | 500 | something is wrong with the server. What it is stands in the server's own output, and not in the answer |

`view` has `me`, `world` (the things, by what all of them are called, with the fields that are read), `sets` (who is in each list that a sentence makes) and `numbers`. All of it is as [this person may see it](../seeing/README.md): what is hidden from them isn't in it, and a hidden field isn't in its row. Where a sentence says that everyone may know how many issues there are, `counts` has that for each thing they belong to: `{"issues": {"author": {"1": 3}}}`. `run` is made up for each person each time the server starts, and `turn` goes up when what this person sees changes. So a page can tell which of two views is the later one: with the same `run` the one with the higher `turn`, and otherwise the one it asked for last. Without that, the page of someone who was removed would take the answer for nobody for old news, and go on showing what they saw.

### Long lists

"Show 20 issues at a time." makes a list that is not sent whole. The page says what is on its screen, as `?look=` for `view` and `changes`, and as `"look"` beside `"ask"`:

```json
{ "parts": { "issues": { "search": "café", "by": { "stage": "open" }, "sort": "-due", "shown": 40, "of": 7 } }, "ones": { "issues": "12" }, "in": "sv" }
```

| | |
|---|---|
| `parts` | what someone looks for in each of these lists, by its name. `shown` is how many they see, from the first. `of` is whose page the list is on |
| `ones` | the page of one that is open: what stands in its address |
| `in` | the language that texts are put in order by, which is the browser's |

`view` then has `parts` too: `{"issues": {"ids": [9, 4, …], "found": 63}}`, the ones on the screen, in order, and how many match. `world` has only those, what they belong to, what is counted beside them, and the lists that are shown whole or chosen from. A field that is only looked for isn't sent.

- **Who may see something comes first,** then what is looked for, then the count, then the order, then the first 20. All of it reads what `rows` in `who.ts` gives, so what is hidden can't be found, counted, or felt as a gap. In an order it comes last, both ways, by age. `given build` changes something hidden and looks again, and what is shown has to be the same.
- **Another question is another connection** to `changes`, and the old one is closed first. The server keeps nothing for a page that has gone. While someone types, the page asks at most once in 150 milliseconds. An answer to an older question is thrown away.
- **Not on the screen is not gone.** What is asked for something further down is done, and `removed` names it. Only `removed` says that something was removed.
- A question that no sentence has anything for is a 400.

**This part is optional.** It is used when page and server both say `"finding"` in `can`. Otherwise `parts`, `ones` and `near` in `seam` are empty, the lists are sent whole, and the page looks in them. A server that wants it has to take the same letters for the same as [match.ts](https://github.com/vibesdotdev/given-lang/blob/main/targets/typescript/files/match.ts) does.

**A page knows what its own person removed.** The answer says so. News of it can overtake the answer, so a page with an answer on its way waits with news in which something is missing.

**No page waits for ever.** After ten seconds without an answer it asks again, three times, and then says that the server can't be reached and that it can't tell whether it was done. When nothing at all is heard for 40 seconds it says that what is there may be old, and connects again.

## When people sign in

With `People sign in with their email.` there is this as well. [Signing in](../signing-in/README.md) says what it has to hold.

| | |
|---|---|
| `GET /given/enter#LINK` | a page of the server's own, with a button. What is after the `#` never goes to a server by itself |
| `POST /given/enter` | `{"link"}`, and for the first person `"with"`: makes the cookie. With `"look": true` it only says who the link is for |
| `POST /given/enter` | `{"who", "proof"}`, where there is a [way to say who you are](../signing-in/README.md#a-plugin-that-tells-who-someone-is): `{"who": "ada@example.com", "proof": {"way": "password", "password": …}}`. With `{"look": true}` and no link it says what to ask. A `"proof"` beside a link, or beside what someone who signs up says, is what they choose. Too many tries are answered with 429 and `retry-after` |
| `POST /given/another` | `{"old", "proof"}`: whoever is signed in chooses another one. Without `"old"` only where there was none |
| `POST /given/leave` | signs out, and with `"everywhere": true` everywhere |
| `POST /given/known` | `{"id"}`: this person has read that a link was made for them |

A `view` then has `signing`: `in`, `name`, `anyone` (is there anybody at all), `proves` (is there another way in than a link), `has` (has this person chosen what to come back with) and `notices`. The answer to a button that invites has `links`: `[{"id", "name", "link"}]`. That is the only time a link is ever said.

## What a target has to do

For a page, `asking` in `target.json` says what is written in place of `files`: something with the same shape as the rules, that asks the server. A target that builds on `typescript` gets that from it. A form then has to wait for its answer, which is the only thing that had to change in the Svelte ones: `«if seam»await «end»`.

For a server, `serve` has `files` (written besides `files`), `run` (how it is started, as for a page) and `tries` (the command that starts it to be tried). [folder.md](folder.md) has the keys. While it is tried, it also answers three things that a server people use must not have:

| | |
|---|---|
| `POST /given/situation` | `{"world", "next"}`: this is all there is now, and the ids go on from `next` |
| `POST /given/do` | `{"change", "me"}`: makes a change that no button asks for, such as a day that goes by |
| `POST /given/all` | everything there is, shown or not |
| `POST /given/cookies` | `{"me"}`: only when people sign in. Three cookies: `mine` for this person, one that `ended`, and one that was `made up`. Everything the page asks for is then asked with the first, and tried with the others, which have to be worth nothing |

And where no sentence says how people sign in, it believes who is asking: `?as=2` is the one with id 2, and `?as=0` is nobody.

## The one in TypeScript

`given run` keeps everything in `APP.data/APP.sqlite`, beside the sentences, and says so. `out/` can go at any time and be made again. To start the server by yourself after that: `node server.mjs 8080 --data ../../APP.data` in `out/APP`, and `--page FOLDER` to have it hand out a built page too. It needs Node 22.18 or Bun, and nothing else is installed.

- An id is never used again, also after everything was removed and the server was started anew.
- A new field gets its first value in what was there already. When a sentence makes another kind of something that was kept, the server says which one it is about, and doesn't start.
- A change that makes a number too big to be right is refused. Numbers are right up to 9,007,199,254,740,991.
- What someone may not see never leaves it, and is no news to them when it changes.
- `who.ts` is the only place that says what someone is sent, and `sign.ts` the only one that says who is asking.

## What isn't there

- **It only answers this computer.** It listens to 127.0.0.1 alone. What it takes to be reached from elsewhere is a later step of [signing in](../signing-in/README.md#in-this-order).
- **Without a sentence that says how people sign in, everybody is nobody.** Then only `given run` lets a page say who it is, to try things.
- **Only a page that builds on the one in TypeScript asks the server about what is hidden.** It is the page's target that tries both together. One with a try of its own can leave this out, and `given build` doesn't notice. Each way to ask is tried in up to 40 situations.
- **Things a sentence gets from somewhere else stay in that SQLite file.** `Given users from @db.users` isn't connected to anything in a server.
- **Ids tell how many there are.** They go up by one, so someone who gets number 40 knows about 39 others.
- **Only a list with "… at a time" is long.** Any other is sent whole, each time something in it changes, and so are the people that a form or a filter has to choose from. Ten thousand of those is about where that stops being pleasant.
- **It is for one server.** All there is is in its memory, and with 100,000 issues a change takes about a second, as every rule looks through all of them.
- **What it answered is remembered until it stops,** the last thousand times. A page that asks again after the server was started anew can have its change made twice.
- **A section or a button in another language** is read, and refused as something that isn't there yet.

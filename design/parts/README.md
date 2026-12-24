# Design: parts that your AI writes, and Given holds to the sentences

**The criticism.** `Show guests around a table, and let me drag them to a chair.` is a clear wish. Given knows guests and chairs, and has no idea how to draw a table. Today it refuses, and
someone has to write the page by hand.

**The idea.** Given says exactly what such a part has to do, your own AI draws it, Given tries it for real, and you say yes or no. What you said yes to is a file in your project, and no AI
is asked again. Nothing here is built yet, apart from [a first try](#what-a-first-try-showed).

## Which sentences

A sentence has words that Given holds the part to, and words that only the AI and you can judge. Given always shows which is which:

```
Show guests around a table with name, and let me drag them to a chair.
     ~~~~~~ ·············· ~~~~~~~~~             ~~~~        ~~~~~~~~
Held to:     every guest is there, with name. Putting one on a chair changes that guest's chair.
Only drawn:  "around a table"
```

| In the sentence | Has to be | Otherwise |
|---|---|---|
| what is shown: a list, a number, a field of something there is one of | known already. A part never makes a new thing or field | `Show guets around a table` is refused, with the names there are |
| `with name, chair` | fields of it. Left out, it is the first text, and Given says so | refused |
| `let me drag them to a …`, `let me press a … to add one` | a change that the program has. "Me" is anyone who uses the page, as in "let people" | *A guest has no chair yet, so nobody would know where they sit. Say it first, such as "A guest has a name and a chair number."* |
| `like table.png`, `like sketch.svelte` | a file beside the app | refused |
| anything else about how it looks | free, with the fence below | |

**Three fences against a misspelt sentence.** (1) Everything in the table has to be read completely, by the grammar and never by a model. (2) Among the free words there may be none that
is one slip away from a word Given knows there (`wiht`, `sorted buy`), and no name of the program that isn't understood in that place. That is a mistake, and gets the hint it
gets today. (3) Reading never leads to asking: an AI is asked only after `given make` has shown the reading above, and somebody said yes.

A way that no target has, as in `Show repairs as a kanban board`, goes the same way. If a target has it, the target writes it.

## The contract

In Given's words, and the same for every target. For the table:

```
gets     guests: each with id, name, chair          only what whoever looks may see
places   chair: 0, 1, 2, 3, 4, 5, 6                 all there are, from the sentences
hold     a guest
put      a held guest on a chair                    changes the chair of that guest
```

**Given has the hands, and the AI only draws.** The part marks what can be **held**, where it can be **put**, and what can be **pressed**, to do what. The target brings the code that moves,
follows a finger, lets the keyboard do the same (Enter on a guest, Enter on a chair), asks for the change, and says why not. It is written and tested once. So a part can't ask for anything else, and
can't forget the keyboard or a refusal. That is also why it isn't about tables: a calendar has days that can be pressed, and a thermometer has nothing to press.

Places are known when they are choices, things there are, yes and no, or whole numbers that "Refuse anything …" keeps between two limits. Otherwise, as with days, Given tries the ones it
finds, and says that it can't know which are missing.

## What it is held to

| Checked, in a real browser, in many situations | Can't be checked, so you are asked |
|---|---|
| each thing is there once, with every field, readable and not cut off; nothing that this person may not see | whether it looks like a table, or like your drawing |
| every place is there once, and says which it is | whether chair 2 is beside chair 1 |
| every move does exactly that: dragged, pressed, and by keyboard | whether dragging feels right |
| what is refused says why, and the picture is exactly as it was | whether a fixed text is true. All are listed for you, also those that come and go ("Over the budget") |
| after every change it looks the same as when drawn from the start, so it keeps nothing to itself | whether a level is drawn as high as the number says. Given checks that the number is there, and that the picture changes with it |
| it fits a phone and a wide screen | browsers other than Chromium, and situations that weren't tried |

When something is wrong the AI gets what was wrong, in the words you see, and tries again: three times in all. Then nothing is kept, and the app isn't built with it.

## What you see

```
$ given build dinner.given
Statement 9 needs a part that nobody has made yet: "around a table".       (ends with 1, and nothing is written)
To have your AI make it: given make dinner.given

$ given make dinner.given
Statement 9  Show guests around a table with name, and let me drag them to a chair.
  held to     every guest is there, with name; putting one on chair 0 to 6 changes its chair
  only drawn  "around a table"
  your AI gets this, sentences 1, 3 and 4, and no file or tool. It is asked with: claude
Ask it? [y/n] y
  try 1  There is a chair 7, and the sentences have 0 to 6.
  try 2  Does what the sentences say in all 160 moves tried.
Look at it: http://127.0.0.1:4310/  (empty, a few, full, long names, after a refusal)
Keep it? [y, n, or say what should be different] the table should be round
  try 1  Does what the sentences say in all 160 moves tried.
Keep it? [y/n/…] y
Kept as version 1: parts/dinner/guests-around-a-table.svelte
```

| Command | |
|---|---|
| `given make app.given [9]` | the above, for each part that needs it or for one. Without a terminal it asks nobody and stops, unless told `--ask` and later `--keep 9` |
| `given build`, `given run`, `given check` | never ask an AI. `given run` goes on with an ordinary list and boxes in that place, as that is how someone tries an app, and says that it does |
| `given versions app.given 9` | each version: when, by your AI or by hand, the sentence then, and what you asked to be different |
| `given back app.given 9 1` | version 1 is used again. Nothing is asked and nothing is lost: what was there stays a version |

## Where it is, and when it is made again

`parts/dinner/guests-around-a-table.svelte` is the one in use: an ordinary file, to read, edit and commit. Beside it, `versions/` has every one that was kept, and `parts.json` what each was
made from. All of it belongs with the app, so whoever gets the app needs no AI and no network.

**Made from** is: what the sentence means, its free words, the fields and places it gets, the hash of each reference, and which contract of the target. Not in it: the sentence's
number, other sentences, the version of Given or the target, and which AI it was.

| What changes | What happens |
|---|---|
| nothing of that | the file is used. If anything else in the app changed, it is tried again, as all that is built is |
| something of that: "a round table", a new field, another drawing | building stops and says what changed. `given make` asks the AI for a change to the file there is; `given make 9 --as-it-is` keeps the file if it still passes |
| back to what it was before | the version made from that is used, and nobody is asked |
| you edited the file | it is yours. It is held to the sentences at the next build, kept as a version "by hand", and never overwritten: `given make` starts from it, and asks first |
| the edit breaks something | building stops and says what, as for any other file edited by hand |

## What code from an AI could do

It is text until two things have looked at it. First the target reads it, without running it, and refuses what a drawing doesn't need. Then it runs in a closed browser. Only then do you see it.

| It could | |
|---|---|
| read your files, or use tools | the AI has none. It gets text, and gives text. A reference is only read as an example, and can't give it more |
| run something on this computer while it is tried | it isn't run by Node, only turned into a page. The page gets a fixed list of files, and no path of its choice |
| send something out, or fetch something | names such as `fetch`, `window` and `document`, addresses, pictures and frames are refused; and the browser of the try has no network and a policy that forbids it |
| read or change the rest of the page, or what is stored | it is given values and never an element, an event or the data itself. It can't draw outside its own box |
| get round a rule, or show what somebody may not see | it can only ask, and every rule is asked. It never gets what is hidden |

**What isn't prevented.** The reader is a list of what is allowed, and no proof: someone clever could find a way past it, and in the app itself there is no wall around a part. Things that are slow, or go wrong
only in a situation nobody tried, get through. So does something misleading that you say yes to. Whoever can write in your project can change the file and `parts.json` too, as with any code, and Given can't tell
whether a person or a program answered "y". What you edit by hand may use anything: Given then says what it uses, and doesn't stop you.

## Another target

A target can do parts when it has four things: the hands, a text that tells an AI how a part is written there, a program that reads a part and says what isn't allowed, and a page that lets itself
be looked at, with held things and places marked. The contract, the trying, the asking and the keeping are Given's, and don't know which target it is. The same sentence can have
a `.svelte` and a `.swift` file beside each other. A target for a screen that isn't a web page also needs another way of looking at it, which isn't there for anything yet.

## Compared

| | For | Against |
|---|---|---|
| **The AI writes a whole component,** with the data and the dragging | most freedom, and it is what [your own component](../looks/README.md#2-your-own) would be | each has its own dragging, keyboard and undoing to get wrong, and it can reach the whole page. The checks can only guess what is a chair |
| **The part lives in a frame of its own** (`iframe`) | a real wall, whatever is in it | its own fonts, size and focus, a copy of Svelte in each, and it exists only on the web. Right for parts by strangers, and possible later with the same contract |
| **More sentences and patterns, and no AI** | nothing to approve, the same for everyone | there is always one more way to show something. What many people ask for should still become this |
| **The AI draws, and Given has the hands** (chosen) | less to get wrong, checks that know what is what, the same for every target | only what can be held, put and pressed. Drawing with a pen, or resizing by an edge, needs a new hand first |

## What a first try showed

Outside the project, with hands of 40 lines and tries for the table only, written by hand. Three sentences were each sent once to a real AI: the table, money spent as a thermometer up to the budget,
and workouts on a calendar where pressing a day adds one. Answers took 19 to 31 seconds.

- **The table passed as it came:** 160 moves by dragging, pressing and keyboard, in 21 seconds. Four faults put in by us were all found: a seventh chair, a copy of the guests of its own, a long name cut off,
  and guests that a mouse can't reach.
- **The thermometer added "Over the budget" by itself.** That is true, and no sentence says it. Hence the list of fixed texts.
- **The calendar showed 5 June as "5 Jun",** so a date has to carry its exact value, as [elsewhere](../targets/looking.md#what-is-looked-for). Those two were only read, not tried.
- **A first reader of what is allowed had two holes** in ten tries at getting past it. It will need attacking like the logic of the proofs.
- **A picture as a reference reaches the AI** through Claude Code. A command of your own gets text only, so there it has to say that it takes pictures.

## First to build

The three sentences above, for Svelte: reading them, the contract, the hands, the reader, the tries, `make`, `versions` and `back`, files changed by hand, and a reference of each kind. Not in it:
dragging to change an order, resizing, a part in a line of a list, a part by a second target, and parts beside a server, which will be refused until they were tried.

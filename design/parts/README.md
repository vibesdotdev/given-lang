# Design: parts that your AI writes, and Given holds to the sentences

**The criticism.** `Show guests around a table, and let me drag them to a chair.` is a clear wish. Given knows guests and chairs, and has no idea how to draw a table. Without this it refuses, and
someone has to write the page by hand.

**The idea.** Given says exactly what such a part has to do, your own AI draws it, Given tries it for real, and you say yes or no. What you said yes to is a file in your project, and no AI
is asked again.

**Built**, for Svelte: all of this, but for parts beside a server, which are refused for now. What is missing is said where it is.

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
thing    a guest                                    can be held, as the sentence lets them be dragged
place    a chair                                    a held guest is put there, which changes the chair of that guest
```

**Given has the hands, and whoever draws only draws.** The part has two marks: *this element is that thing*, and *this element is that place*. What can be done with them comes from the
sentence, and never from the part. The target brings the code that moves,
follows a finger, lets the keyboard do the same (Enter on a guest, Enter on a chair), asks for the change, and says why not. It is written and tested once. So a part can't ask for anything else, and
can't forget the keyboard or a refusal. That is also why it isn't about tables: a calendar has days that can be pressed, and a thermometer has nothing to press.

Places are known when they are choices, things there are, yes and no, or whole numbers that "Never allow …" keeps between two limits. Otherwise, as with days, Given tries the ones it
finds, and says that it can't know which are missing.

## Writing one yourself

No AI is needed. `given make dinner.given 9 --by-hand` writes a file to start from. It draws everything with plain boxes, says at the top what it gets and which marks there are, and passes
as it is. Change it as you like; `given make dinner.given 9` tries it, and keeps it as a version "by hand". It is held to the same as what an AI draws, with one difference: when it uses something
that an AI may not, such as `fetch`, that is said and doesn't stop you.

This is also the answer to [a component of your own](../looks/README.md#2-your-own) that a sentence can ask for: you draw, and the moving, the keyboard and the refusals are there already.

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

With an answer that is wrong at first, it goes like this:

```
$ given build dinner.given
Nobody has made the part that statement 6 needs: Show guests around a table with name, and let me drag them to a chair.
  To have it made, or to write it yourself: given make dinner.given 6

$ given make dinner.given
Statement 6: Show guests around a table with name, and let me drag them to a chair.
  held to     every guest is there once, with name
              putting one on a chair changes its chair, and nothing else: there is 0 to 6
  only drawn  "around a table": whether it looks like that is for you to say
  your AI     gets this sentence and statements 1, 2, 3, 4 and 5. No other files, and no tools
Ask claude? [y/n] y
  try 1       there is no place for chair 6
  try 2       does what the sentence says
Everything is there and can be read, on a phone and on a desktop, also with very long names.
72 moves tried, by mouse and by keyboard: each does what the sentences say.
It also always says "Table"
Look at it: http://127.0.0.1:4310/
Keep it? [y, n, or say what should be different] the table should be round
  try 1       does what the sentence says
Keep it? [y, n, or say what should be different] y
kept  parts/dinner/guests.svelte, as version 1. It is a file of yours now.
```

At that address is the page that was tried, with buttons to fill it: nobody, a few, more, long names, as on a phone. It is there until you answer.

"Show guests as a seating plan." is a way to show a list, so it is looked for among the patterns. When there is none by that name, you are told the sentence that has it drawn:
`Show guests drawn as a seating plan, and let me drag them to a chair.`

| Command | |
|---|---|
| `given make app.given [6]` | the above. Without a terminal it asks nobody and stops |
| `… --ask` | asks your AI without asking you first. When nobody is there to say yes, what it drew is put by, and isn't in the app |
| `… --look`, `… --keep` | look at what was put by, and say yes to it. It is tried once more first |
| `… --but "the table should be round"` | what should be different from how it is now |
| `given build`, `given run`, `given check` | never ask an AI. `given run` goes on with an ordinary list in that place, as that is how someone tries an app, and says that it does |
| `given versions app.given [6]` | each version: by your AI or by hand, the sentence then if it was another, and what you asked to be different. When it was made is for Git to say |
| `given back app.given [6] 1` | version 1 is used again. Nobody is asked and nothing is lost: what was there stays a version, also when nobody had kept it |

## Where it is, and when it is made again

`parts/dinner/guests.svelte` is the one in use: an ordinary file, to read, edit and commit. Beside it, `versions/` has every one that was kept, and `parts.json` what each was
made from. All of it belongs with the app, so whoever gets the app needs no AI and no network.

**Made from** is: what the sentence means, its free words, the fields and places it gets, the hash of each reference, and which contract of the target. Not in it: the sentence's
number, other sentences, the version of Given or the target, and which AI it was.

| What changes | What happens |
|---|---|
| nothing of that | the file is used. If anything else in the app changed, it is tried again, as all that is built is |
| something of that: "a round table", a new field, another drawing | building stops and says what changed. `given make` asks the AI for a change to the file there is; `given make 9 --as-it-is` keeps the file if it still passes |
| back to what it was before | building stops, and names the version that was made from just that. `given make` uses it again, and nobody is asked |
| you edited the file | it is yours. It is held to the sentences at the next build, kept as a version "by hand", and never lost: `given make --but "…"` starts from it, and puts it by as a version before anything takes its place |
| the edit breaks something | building stops and says what, as for any other file edited by hand |

## What it should be like

`like table.png` and `like sketch.svelte` go with the question, and are named before you say yes to that. It can be a picture (png, jpg, gif, webp) or a file that draws something, such as svelte, html, css
or svg. Hidden files and everything else are refused, as a name in a sentence shouldn't be enough to send a password to an AI. The AI is told that nothing in such a file is something to do. It may
not hold to that, which is one more reason why what it answers is read and tried. `GIVEN_COMMAND` gets only text, so with a picture nothing is asked.

## What code from an AI could do

It is text until two things have looked at it. First the target reads it, without running it, and refuses what a drawing doesn't need. Then it runs in a closed browser. Only then do you see it.

| It could | |
|---|---|
| read your files, or use tools | the AI has none. It gets text, and gives text. A reference is only read as an example, and can't give it more |
| run something on this computer while it is tried | it isn't run by Node, only turned into a page. The page gets files of the app and of Svelte, and no others |
| send something out, or fetch something | names such as `fetch`, `window` and `document`, addresses, pictures and frames are refused; and the browser of the try reaches nothing but the page, and says what was asked for |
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
- **A first reader of what is allowed had two holes** in ten tries at getting past it, so it was written again as a list of what may be there.
  [parts-reader.test.ts](https://github.com/vibesdotdev/given-lang/tree/main/tests/parts-reader.test.ts) has every way past it that we could think of. The least obvious ones: a name that is only declared, so that the browser's own is used;
  a function that is rendered as if it was a snippet, which is handed an element; and an address inside a style that is worked out.
- **Putting faults into parts found faults in the tries**: money spent was always 0, and every workout was on a day that the calendar had. So each check is now asked for a fault in each of the three sentences.

## What a real AI made of it

Each sentence was asked for as `given make` asks it, with nothing done to what came. A calendar was asked for twice, before and after two lines were added to what the AI is told, as it had put
the same things in there twice that aren't allowed.

| | Tries | |
|---|---|---|
| guests around a table | 1 | all 72 moves right |
| guests drawn as a seating plan | 1 | all 72 moves right |
| the table, with "the table should be round, with the chairs in a circle around it" | 1 | all 72 moves right |
| around a table like `sketch.svelte` | 1 | took over its shapes. Its colours can't be: a part has those of the app, so that it fits by day and by night |
| around a table like `sketch.png`, a round table | 1 to 3 | the first time one thing in it wasn't allowed, and then Given found a fault that was its own: a guest who lies right over a chair couldn't be dragged back to it, as the mouse didn't move. That answer is now [one of the tests](https://github.com/vibesdotdev/given-lang/tree/main/tests/parts/round.svelte). The second time it was right at once |
| money spent as a thermometer | 1 | it added "Over budget" by itself, which is why texts that come and go are read out |
| workouts on a calendar | 2, then 1 | a pattern, `aria-live` and the way a button was written weren't allowed |

That is one or two answers for each, all by the same AI, so it says that this works and not how often. What we saw in them:

- **A calendar doesn't know what day it is.** Both began at December 2026 when there were no workouts, which the AI made up and wrote in the file. The next version needs to be handed the day, when the app says whose day it is.
- **On a phone, with numbers of 16 digits, the thermometer breaks "Budget" in the middle of the word.** Nothing is cut off, so no check says anything. It isn't good either, and is for you to see.

## Not in it

Dragging to change an order, resizing, a part in a line of a list, a part by a second target, and parts beside a server, which are refused until they were tried. A part doesn't know what day it is.

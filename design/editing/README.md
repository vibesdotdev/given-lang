# Editing a file that was built

People change a line, delete one, or put one in the middle, and build. That is all there is to it. This is how it stays safe.

## Why it wasn't so

A sentence was known by its place. "Statement 4" was the name of a generated file (`rules/s004.ts`), of a constraint in Postgres, of what refused something, and of what "Instead of statement 4" replaces.
So a place could never get another sentence, and files could only grow. That also kept a change of meaning from passing without anyone noticing. The last part was worth having, and is kept.

## Two things that were one

- **The number of a statement is its place in the file as it is now.** Everything a person reads or writes goes by it: `read`, `why`, `check`, its stories, and "When statement 5 refuses, say …".
- **The name of a statement stays with it for good.** It is `4` or `s004`, and everything that is built goes by it: files, functions, constraints, and `refusal.statement`. Code that says
  `if (refusal.statement === '4')` points at a sentence too, and must not come to point at another one.

They are the same until somebody edits in the middle. A new statement gets its number as its name if no statement ever had that, and otherwise the next one that was never used. A name is never given out again.
Where the two differ, `given read` shows both (`5  Never allow more than 6 guests.  [s004]`), and `given why app.given s004` finds it.

The lock file keeps the name, the meaning and the words of each statement as they were at the last build. One from an older Given has only the meanings, in order: there the name is the place.

**Finding a statement again:** (1) the same meaning, in the same order; (2) the same meaning somewhere else, which was moved; (3) of what is left between the same neighbours, the one with
most of the same words, or the only one that is left there, which was changed. Anything else is new, or gone. The meaning of a sentence that points at another goes by that one's name, so a new number alone changes nothing.

## What a person sees

The build goes on in each of these, unless it says otherwise. What is said comes first, before anything is checked.

| They | Given says |
|---|---|
| turn the 4 into a 6 | `Line 4 changed. It was: Never allow more than 4 guests. Now: Never allow more than 6 guests.` One file is written, `s004` |
| delete a line | `Gone, it was statement 3: …` |
| put a line in the middle, or at the top | `Line 2 is new: …` The others are not written again, and nothing about them is checked again that it can't affect |
| swap two lines | `Line 4 was further up: …` Said because order can matter: "whenever" is done in the order of the file, and so is the page |
| say the same in other words | nothing |
| put a line above one that others point at | `Line 9 said statement 4, which is statement 5 now.` and that the right one is written in the file |
| delete a line that others point at | It stops: `Line 9 is about a statement that is gone: "…" Take it away too, or say which one it is about.` For "Instead of statement 4, …" it offers what comes after the comma, as a sentence of its own |
| move a line below one that points at it | It stops, and says which line has to come first |
| edit `s004.ts` by hand, then put a line above its sentence | nothing about that file: it is still `s004.ts`, with the edit in it |
| edit `s004.ts` by hand, then change its sentence | The file is left alone, as always. If it doesn't do what the sentence says now, the build says so, and that removing the file gets a new one |
| edit `s004.ts` by hand, then delete its sentence | The file stays, is not used any more, and that is said |
| tighten a limit while there is data | Nothing in the database is lost. `given data` lists what already breaks it, as after "Instead of" |
| take away a field or a thing that has data | Its column or table stays where it is, and nothing uses it |

**A number in a sentence that nobody touched goes on meaning the sentence it meant.** The file has to say so as well, since someone could read it without the lock file. So `build`, `run` and `fmt` write the right number in it, and say so.
`check`, `read`, `now` and `why` only read: they go by the right number and say what it should be. A file is only written if it is still as it was when it was read. A number that somebody just wrote means what stands there now.

**Only a person's own build writes in their file.** `build` and `run` do that at a terminal. Without one, as in CI, in a script or for an AI, `build` stops with a code that isn't 0, says the right number, and says that `given fmt` puts it right.

**Other names for what is kept.** Turning "A guest has a name." into "A guest has a full name." leaves the old column where it is and makes a new one that is empty. To the person all names are gone from the screen. So before anything is done, the build says:
`A guest: full-name is new, and name is gone. What people filled in as name already stays in the database, but isn't shown. Say name again to have it back.` The same goes for a thing that is called something else, and for a field that became another kind.
When one field is gone from a line and one of the same kind is new in the same place, it may be a new name. Given never guesses that. Carrying it over, after asking at a terminal, is the next step.

**What counts as the last build.** `build` and `run` remember the statements. `check` says the same changes, and goes on saying them until something is built. In a folder where nothing is ever built, `check` remembers them.

**Several files.** What was said in a file that this one uses is compared too, and is said with its name: `accounts.given, line 4 changed.` This file's lock keeps its own copy of their names, so building one doesn't depend on whether the other was built since.
Numbers in a sentence such as "When statement 7 of lanes refuses" are followed in the same way.

**The history in the file.** "Instead of statement 4, …" and "Forget statement 4." do what they did. They are for whoever wants the old sentence to stay there to be read, with a reason after "because". Nobody has to.

**What was found out is kept** by name. A result that tells its story with numbers which have moved since is worked out again.

## What this gives up

- Without the lock file nothing is known about before. Numbers then mean what stands there, and nothing is said. The lock file belongs in git beside the sentences.
- A sentence that was changed beyond recognition, or changed and moved, is one that is gone and one that is new. What someone edited by hand for the old one is left behind, and that is said.
- A number in a note, after a `#`, isn't followed.
- After an edit in the middle, a number in what is built is a name and not a place.

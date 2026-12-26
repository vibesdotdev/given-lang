# What is checked

Given says "Done" when the app did everything that the checks say. Here is what that means, and what it doesn't.

## Where the checks come from

One AI writes the code. Another one writes the checks. It knows what you asked for and never sees the code, so it can't go easy on it. The one that writes the code can't change the checks.

Each check is a list of steps that somebody could do: open the page, write a name, press the button, look at the list. A small program does them, in the real app, from the outside.

## A check has to be able to fail

Before any check counts, it is tried on an app that says yes to everything and does nothing. A check that passes there shows nothing, so it is written again or left out.

A check that nobody can carry out, because a step in it makes no sense, says nothing about your app either. It is written again, and your code is left alone.

## When one fails

The code goes back to the AI with what went wrong, and everything is tried again, until it is all right. When it doesn't get any closer after a few tries, Given stops and shows you what it couldn't get right. It never says "Done" then.

Every build that came out right is kept, so you can go back to it with `given back`.

## What isn't checked

At the end, Given lists what nobody checked, such as "that the names are still there after the whole computer was restarted". Look through it. It is also in `.given/not-checked.txt`.

Checks try cases. They show that your app did the right thing in those, and not that it always will. When something matters a lot, write an example for it. It gets a check of its own.

We put 12 mistakes into a finished guest list on purpose, one at a time. The checks caught 9. Two of the others changed nothing that a guest could see. The last one was real: when you reloaded the page, your name was sent again. The check for it was there, but the browser that did the checking, Blood Browser 0.1.1, doesn't send a form again on reload, and other browsers do. Until that is fixed there, have such pages tried in another browser, by saying so in your files.

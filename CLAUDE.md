# Working on Given

Read `SPEC.md` first. It is the whole plan, and "The rule" in it comes before everything else:

> Given stands on its own. Everything else that an application comes from is a **configuration**, a **plugin**, or a **decision of the AI**.

Think before acting, every time something is added or changed:

1. Which of the three is it? Then it goes there and not in Given.
2. Is it none of them? Then it has to be about reading Given, the spec, asking an AI, comparing, or showing something to the person.
3. Does it work the same for an app that is nothing like the example? Think of a command-line tool, a game, a library and a server, not only of a website.
4. When something breaks the rule in one place, look for it everywhere, and fix all of it at once.

- Given is written in Blood, in `blood/`. `blood check` and `blood test` there.
- Everything a person reads is simple, practical and human.
- Say plainly what is thin, missing or not checked.
- Try everything before a pull request, not by it.

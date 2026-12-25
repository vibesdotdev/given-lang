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
- Say plainly what is thin, missing or not checked, where somebody would run into it. What is still to be made goes in GitHub's issues, and not on the site.
- Try everything before a pull request, not by it.

What we learned from people who tried it, and hold on to:

- The second day counts more than the first: a change, a colleague's copy, code by hand, an interruption. Try those before saying that something works.
- Never throw away what a command says. An app was never really stopped, through every build, because the error went to /dev/null.
- "Done" is only said about what was seen. A check that nobody saw fail, a program that answers in the app's place, or an AI that prints its own error is not that.
- What an AI made stays until something makes it wrong. Ask for what is different, never for everything again.
- `try/loop.sh` tries all of Given in under a minute, with `try/ai.py` as the AI. Every mistake that somebody finds gets a line there first.

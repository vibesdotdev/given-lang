# Working on Given

**A pull request is not where we find out that something isn't ready.** It is made when it is, and what GitHub tries then should tell nobody anything new.

1. While you work, run what your change touches: `tests/all.sh look find`. Say what you didn't run.
2. When you think it's done, bring in `main`, commit, and run all of it: `tests/all.sh`. It has the types, every test, Postgres and MySQL, a browser, a solver, and the website with its links. It writes down that this very code passed, and `tests/all.sh --passed` tells.
3. Then push it and make the pull request. Before that a branch can be pushed to keep it safe, with `[skip ci]` in the message and without a pull request.
4. If `main` moved in the meantime, bring it in and run all of it again. Two changes that each work can be wrong together.

A Mac and Windows are all that only GitHub can try. If something else fails there and passed here, that is a fault in `tests/all.sh`, or a test that doesn't say the same each time: find out why before anything else, and don't run it again until it's green.

A test that waits for something is not to depend on how busy the computer is. A record of what was written before, as in `tests/kept/`, is made anew by the change that alters it, after looking at what is different.

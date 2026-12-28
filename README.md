# What is left to do

This branch only carries work over to another session. It has nothing to do with Given's code, and goes when all of this is done.

## 1. Release Given 0.3.2

Everything is merged and its checks are green. Only the tag is missing:

```
gh api repos/vibesdotdev/given-lang/git/refs -f ref=refs/tags/v0.3.2 -f sha=303e2d2386fe2407ffb11d1e7bfdb3340598518f
```

That starts the release. Then see that the release is there with its files, and that `https://given.vibes.dev/install.sh` installs 0.3.2. Try that with `HOME` set to a throwaway folder.

## 2. Three pull requests to [Blood Browser](https://github.com/context-dot-dev/blood-browser), through a fork

Each `.patch` is one commit on Blood Browser's main at b5e5c00, for a branch of the same name (`git am`). The `.md` next to it is the text of its pull request.

| Branch | Title |
|---|---|
| `referrer-policy-navigations` | Go by a page's Referrer-Policy when it opens other pages |
| `show-pages-as-they-come` | Show a page that comes in parts as soon as its head is over |
| `reload-resends-post` | Send a form again when its answer is reloaded |

The first and the third touch the same lines of `pkg/app/cdp_nav.blood`, so whichever goes second needs a rebase.

**Tested:** all of it on main at 4d93131. After that they were moved to b5e5c00, with conflicts in the first and the third. The tests on b5e5c00 are running, and `TESTED.md` will be here when they are done. Don't open the pull requests before that, unless you built and tested them yourself.

## 3. Afterwards

Given's plugin for Blood Browser and `docs/checks.md` say that it doesn't send a form again on reload. Change that when a version with the fix is out. Given's own backlog is in the issues; #73 is to be talked about before anything is built.

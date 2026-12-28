Reloading a page that answered a POST asked for it with a GET. Browsers send the POST again, with the same body and content type.

The history entry now keeps what was sent, and `location.reload()`, `history.go(0)` and `Page.reload` send it again, in frames too. After a 302 or 303 a reload stays a GET.

Where it differs from Chromium:
- Going back to such a page still gets it with a GET, so nothing is sent twice unasked. Chromium shows it from its cache.
- `navigation.reload()` sends the POST again too. Chromium sends a GET.
- Without a DevTools client, a reload after a 307 is still a GET.

There is a new engine test, and a new case in `tests/cdp/cases-sync.mjs` that Chrome passes and release 0.1.1 fails. This touches the same lines of `pkg/app/cdp_nav.blood` as the pull request about `Referrer-Policy`; I will rebase whichever goes second.

Built as a release on Linux x64 from main at b5e5c00, together with two other changes that come as pull requests of their own. The smoke test (51), the CDP suite (394) and the engine tests next to the changes pass.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_016GbcisMtUeLJuoXySEeYcy

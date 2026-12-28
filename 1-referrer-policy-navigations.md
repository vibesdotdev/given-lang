A page's `Referrer-Policy` counted for its scripts, pictures and styles, but not when it opened another page. With `no-referrer`, a frame, link, form or script still sent the page's origin, in the `Referer` header and in `document.referrer`.

Now both go by the policy of the page that starts the navigation, or by `referrerpolicy` on the link or frame. The default stays the same. A frame that another page sends elsewhere now names that page, as in Chrome.

Not in here: `<meta name=referrer>`, and a policy on the redirect answer itself.

There are new engine tests, and a new case in `tests/cdp/cases-sync.mjs` that Chrome passes and release 0.1.1 fails.

Built as a release on Linux x64 from main at 4d93131, together with two other changes that come as pull requests of their own. The smoke test (49), the CDP suite (361) and the engine tests next to the changes pass.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_016GbcisMtUeLJuoXySEeYcy

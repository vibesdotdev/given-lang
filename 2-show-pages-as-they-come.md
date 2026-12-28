A page without a charset in its `Content-Type` header showed nothing until 1024 bytes or the end had come, because the parser waited to guess the encoding. A server that sends a short first part and the rest later left the page blank.

Now the parser starts once the head is over. A `<meta charset>` in the head still counts, and so does a later one while everything before it was ASCII.

For a page of `text/html` whose second part comes after 1.5 s, the first part now shows after about 20 ms, as in Chromium. Release 0.1.1 didn't show it within a second. A page with no `Content-Type` at all still waits.

The new test in `pkg/html/encoding_tests.blood` fails without the change.

Built as a release on Linux x64 from main at b5e5c00, together with two other changes that come as pull requests of their own. The smoke test (51), the CDP suite (394) and the engine tests next to the changes pass.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_016GbcisMtUeLJuoXySEeYcy

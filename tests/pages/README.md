# One app, written by hand in five ways

`club.given` says what the app is. Each folder here is a page for it that `given` had no part in, and they have as little in common as they can.
`tests/seen.test.ts` holds each to the sentences with `given look`, then breaks them one at a time to see that it is noticed.

| Folder | What it is |
|---|---|
| `cards` | Plain HTML and JavaScript. An `<article>` for each, dates and numbers as people write them, radio buttons |
| `table` | Plain HTML and JavaScript. Tables, with every label beside its box |
| `aria` | `<div>`s and nothing else, with roles and keys of their own |
| `svelte` | Svelte as a person writes it, with components in another shape than ours |
| `served` | A server that keeps everything, and a page that asks it. Started by its `look.json` |

`store.js` is the logic for all of them, also by hand. How a page can be looked at is in [design/targets/looking.md](../../design/targets/looking.md).

`notes.given` is a smaller app with a form to change something, and `opens` is a page for it: that form is a `<div role="dialog">` which opens over the rest. It keeps its own notes, without `store.js`.

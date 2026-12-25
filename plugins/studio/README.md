# Given Studio

You see the app that Given made. You click on something, write what should be different, and see how your Given files would change. When you say yes, it is built, and the app is there again with the change in it.

```sh
cd plugins/studio && npm install       # also makes dist/
node dist/given-studio.js ~/dinner     # a folder with a main.given, that was built once
```

It shows an address. Open it in your browser. `bun dist/given-studio.js` works too, and `npm link` makes it `given-studio`. It needs a `given` that knows `--json`, or `GIVEN_PROGRAM` with the path of one.

In Vibes Desktop it can be a window: [VESSEL.md](VESSEL.md) says how, and what the desktop needs for that.

## Good to know

- An app without a page, such as a command, can't be pointed at. You write your comment, and paste what you saw.
- While something is built, you can write the next comment. It waits in a list. The list is only there as long as the studio runs.
- When you close the studio, the app goes on running, as after `given run`. `given stop` stops it.
- Every tab with the address sees the same, and any of them can say yes.

## Who can use it

What you write in the studio becomes code that runs on your computer, so only you may write there.

- It only listens on this computer (127.0.0.1), and answers to no other name.
- The address has a secret in it that is new at every start. It isn't sent over the network as part of the address, and is out of the address bar and the history as soon as the page is open. **Whoever has the whole address can use the studio.**
- Your app is shown from another port, which makes it another website for the browser: its pages can't read the studio, nor ask it anything. What was clicked comes as a message, and is only ever shown and handed to the AI as words. You see it before you send it.
- An AI reads those words, and they can come from anybody who can write in your app. So look at the change before you say yes.
- Programs that run on your computer as you, and so also your app's server, could do what you can do. The studio doesn't protect against those, and neither does Given.

## What the app may notice

Everything goes through a small server between the app and the page. Redirects, cookies, websockets, compression, streams, and a strict content security policy go through. These don't, or not entirely:

- The app has another address in the studio (another port), so what it keeps in the browser itself (local storage) isn't what it has at its own address. Cookies are the same for both.
- A page that calls another part of the app by its full address, such as `http://127.0.0.1:4311`, comes from an address there that this part doesn't expect, and may be refused. The way an app is mostly made, with one address or with paths, is fine.
- Signing in with another service that sends people back to the app's own address ends outside the studio. Sign in there first: the cookie counts in the studio too.
- A page that puts itself in a `sandbox` with its content security policy can be seen, but not pointed at.
- Pointing doesn't look into a page within the page (an iframe), or into what is drawn on a canvas.
- "Load again" and the loading after a build keep the address of the page, and not what was typed in it.

## Working on it

| | |
|---|---|
| `host/` | the program: `work.ts` talks to Given, `proxy.ts` shows the app, `studio.ts` is the server and says who may ask |
| `point/` | the script in the app's pages, for pointing |
| `panel/` | what you see, in Svelte. The same in the browser and in the desktop |
| `vessel.plugin.ts` | the window in the desktop |

`npm test` tries all of it in a real browser, in about 30 seconds. It needs Playwright, which is not installed with it. `test/given.mjs` stands in for Given there. `npm run types` checks the types.

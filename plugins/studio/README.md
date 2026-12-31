# Given Studio

You see the app that Given made. You click on something, write what should be different, and see how your Given files would change. When you say yes, it is built, and the app is there again with the change in it.

```sh
npm install -g https://github.com/vibesdotdev/given-lang/releases/latest/download/given-studio.tgz
given studio                           # pick an existing project or create a new one
given studio ~/dinner                  # open a folder, or a specific .given file
```

If no AI is configured yet, Given Studio opens the AI / ACP setup screen first. If the chosen folder has no `main.given`, it starts the interactive design flow (`given init`) to describe your app and write your Given files.

It opens in a window of Vibes Desktop, with its own name and icon. When you have [Vibes](https://vibes.dev) and not the desktop, it installs the desktop. Without Vibes it says how to get it.

It always shows an address too, which you can open in your browser. With `given studio --browser` (or `given-studio --browser ~/dinner`) it only does that, and leaves the desktop alone.

It needs Node 22 or later, and [Given](https://given.vibes.dev). `GIVEN_PROGRAM` is the path of another `given` than the one that is installed.

## Good to know

- For an app without a page, such as a command, you write your comment and paste what you saw.
- While something is built, you can write the next comment. It waits in a list, which is still there when you close the studio and open it again.
- When you close the studio, the app goes on running, as after `given run`. `given stop` stops it.
- Every tab with the address sees the same, and any of them can say yes.

## Who can use it

What you write in the studio becomes code that runs on your computer, so only you may write there.

- It only listens on this computer (127.0.0.1), and answers to no other name.
- Besides its own page, only the desktop's page may ask it something, and that one has to know the secret too.
- The address has a secret in it that is new at every start. It isn't sent over the network as part of the address, and is out of the address bar and the history as soon as the page is open. **Whoever has the whole address can use the studio.**
- Your app is shown from another port, which makes it another website for the browser: its pages can't read the studio, nor ask it anything. What was clicked comes as a message, and is only ever shown and handed to the AI as words. You see it before you send it.
- An AI reads those words, and they can come from anybody who can write in your app. So look at the change before you say yes.
- Programs that run on your computer as you, and so also your app's server, could do what you can do. To keep the app apart, say in your Given that it runs in a container.

## How your app is shown

Everything goes through a small server between the app and the page: redirects, cookies, websockets, compression, streams, and a strict content security policy too.

- The app has an address of its own in the studio (another port). Cookies are the same at both addresses. What the app keeps in the browser itself (local storage) is separate for each.
- When you sign in with another service, do it at the app's own address, which that service sends you back to. The cookie counts in the studio too.
- When the app has a second server, which its pages call by the full address, such as `http://127.0.0.1:4311`, let that one accept requests from the studio's address, or put both behind one address.
- A page within the page (an iframe) and a drawing (a canvas) are pointed at as a whole, so write in your comment which part you mean. For a page with `sandbox` in its content security policy, write it all in your comment.
- After a build, or with "Load again", you are back at the same address, and forms are empty.

## Working on it

| | |
|---|---|
| `host/` | the program: `work.ts` talks to Given, `proxy.ts` shows the app, `studio.ts` is the server and says who may ask |
| `point/` | the script in the app's pages, for pointing |
| `panel/` | what you see, in Svelte. The same in the browser and in the desktop |
| `vessel/` | the window in the desktop: [VESSEL.md](VESSEL.md) says how that works |

`npm install && npm run build` makes `dist/`, and `node dist/given-studio.js ~/dinner` starts what you made.

`npm test` tries all of it in a real browser, in about 30 seconds. It needs Playwright, which is not installed with it. `test/given.mjs` stands in for Given there, and `test/vibes.mjs` for Vibes and its desktop. `npm run types` checks the types.

# The studio in Vibes Desktop

`vessel.plugin.ts` adds one app and one window (a `vessel/app` and a `vessel/surface`) to Vessel. The window has the same panel as the page in the browser, and talks to a `given-studio` that runs on the same computer. It asks for the address that `given-studio` shows, and keeps it nowhere.

```ts
import { givenStudioPlugin } from 'given-studio/vessel.plugin'   // next to the desktop's other plugins
```

## What the desktop needs

**1. The plugin in its list.** It is TypeScript and Svelte source, so it goes through the desktop's own build. It needs `@vibesdotdev/kernel`, `@vibesdotdev/vessel`, `svelte` and `zod`, which are there.

**2. One more address in `frame-src`.** The app is a page of a local program. The desktop's policy allows asking those something (`connect-src http://127.0.0.1:*`), but not showing one, so without this there is an empty space where the app should be. The safest rule is one address, and not `http://127.0.0.1:*`:

```
frame-src … http://127.0.0.1:4681
```

and the studio is started on the port before it: `given-studio --port 4680`. With a rule for every port, anything in the desktop could show any local program.

- Only `frame-src`. Nothing for `script-src`: no code of the app or of the studio's server runs in the desktop's own page.
- The panel puts the frame in a `sandbox`, so the app can't send the desktop's window somewhere else. It keeps its own origin, which it needs for its cookies and storage, and which is another one than the desktop's.
- **To look at in the desktop before this is allowed:** whatever the desktop gives its own page, such as a bridge to the computer, must be given to its own origin only, and never to frames. If it is put in every frame, the app would have it too. The same for permissions such as the camera: the answer for this origin is no.
- One port means one studio in the desktop at a time, so the app says `instances: single`. And apps that are shown there one after the other share what they keep in the browser. In a browser each folder has its own port, and this doesn't happen.

**3. Its own origin, said when the studio starts.** The studio only answers to its own page. The desktop's page is another one, so:

```sh
given-studio --port 4680 --also-from ORIGIN ~/dinner
```

`ORIGIN` is what `location.origin` says in the desktop's window. It has to be one that only the desktop can have. If it is `null` (a page from a file, or a sandbox), this doesn't work, and it shouldn't be made to: every sandboxed page is `null`.

**Later, and not needed for this:** a window can start programs through a terminal session (`runtime/execution`, id `runtime-execution-local`). So the window could ask for a folder, start `given-studio` with the two things above, and read the address from what it says. Then nobody has to copy it. That isn't made.

## What was tried

`test/vessel.test.mjs` puts a small desktop together from the public packages, in a page of its own at another origin, with a policy like the desktop's:

- the app and the window are accepted by the real schemas, and by a real runtime with the real Vessel plugin
- the Vessel client lists the app, `resolveAppSurface` finds the window, and the runtime loads the component, which is put in the page
- with today's policy the panel works and the app is refused, and with the one address in `frame-src` the whole round works: click, comment, yes, and the app with the change
- the secret isn't kept in the browser

## What wasn't

- Vibes Desktop itself: its list of plugins, its build, how its windows give the component a size (the panel fills what it is in, so the window has to have a height) and its colours (light or dark follows the `color-scheme` around it).
- Its origin, and if its browser engine shows a local page in a frame and asks for nothing more. The test is in Chromium.
- Signing in to an app inside the desktop. There the app is a guest in another website, and browsers then hold back cookies that don't say `SameSite=None`. In the studio's own page in a browser this isn't so. If it is a problem, "Open on its own" shows the app without the studio, but doesn't sign in the frame.

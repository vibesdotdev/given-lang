# The studio in Vibes Desktop

`given-studio ~/dinner` does this:

1. It starts its server, on this computer only, and shows the address.
2. It adds its plugin to your Vibes plugins, when it isn't there or is another version. You see it in `vibes plugins list --global`, and `vibes plugins remove given-studio --global` takes it out.
3. When there is no Vibes Desktop, it installs that.
4. It opens the desktop with the name and the icon of Given Studio, and gives the address to the window.

2 to 4 are done by `@vibesdotdev/desktop-launch` (in the registry packages.vibes.dev), which any program can use for its own plugins. It is built into `dist/given-studio.js`. When something goes wrong there, `given-studio` says what, and you use the address in your browser.

## The plugin

`vessel/plugin.ts` adds one app and one window to Vessel, the shell of the desktop. The window has the same panel as the page in the browser. `node build.mjs` makes one file of it, with everything that it needs, and packs that as `dist/plugin.tgz`. A hash of the file is part of the plugin's version, so a changed plugin always gets to the desktop.

- **The address** comes to the window as `launchInput`. It has the secret of one start in it, so the window keeps it nowhere. When the window is opened without `given-studio`, it asks for the address.
- **Which addresses the desktop shows.** A plugin has to list them, one by one, under `vibes.desktop.frameOrigins` in its `package.json`. That is why the studio uses the ports 4680 to 4711 for the desktop: 16 apps can be open at the same time. Each folder has its own two ports, unless another studio is there already. With more than 16 apps, two of them can get the same address after each other, and then share what they keep in the browser. In the browser, with `--browser`, that hardly ever happens.
- **Who may ask the studio something.** The desktop's page has another address at every start. The studio lets in a page on this computer that knows the secret, and never the app's own page.
- **Cookies.** Those of the desktop don't get to the app. A browser would send them along, because it doesn't look at the port. The app's own cookies work as always, so you can sign in.

## What was tried

`test/desktop.test.mjs` does all of this with stand-ins for Vibes and its desktop: adding, installing, opening, starting again, and what is said without Vibes or with an old desktop. It takes the plugin as it is packed, puts it in a page with a policy like the desktop's, and goes the whole round there: click, comment, yes, and the app with the change. With `VESSEL_PACKAGES`, it does that with a real runtime and the real Vessel.

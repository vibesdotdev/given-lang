# Given: product film, about 85 seconds

No voice. Sound is typing and clicks. Everything on screen is recorded from the real product and zoomed in so it reads on a phone. Waits are sped up with the real clock in view. One thing to read at a time, 3 seconds or more each. Captions (**bold**) sit in their own strip, never over text people have to read.

## 1. Two people, one time (0:00–0:10)
0:00 Two browser windows, same barbershop page, names already typed in, both cursors on "Book it". Friday 10:00 in both.
0:02 Both click. Ana: "See you Friday at 10:00, Ana." Ben: "Somebody just took 10:00. Pick another time."
**They both clicked at the same time. Only Ana got it.**
0:06 Cut to one line in a text file:
> Two people can never have the same time, even when they click at the same moment.

**Because I wrote this sentence. That's Given: you write what the app does, AI writes the code.**

## 2. What I wrote (0:10–0:21)
`main.given` whole, 4s. You see it link to the other files. Click a link.
`bookings.given` whole, 5s.
Kim's own page with Ana on the list, 2s, so you see it's an app and not one form.
**This is all I wrote. N lines.** (real count)

## 3. given build (0:21–0:36)
Terminal, `given build`, clock running.
- 5s: freeze and zoom on one real line from its list "You didn't say this, so I chose": "Nobody can cancel or move a booking in the app, not even Kim". **It tells you what you forgot to say.**
- 4s: the pieces being written at the same time. **The pieces get written at the same time.**
- 6s: "Making checks from the spec, by somebody who doesn't see the code", then "Trying N checks" and the result, final time left on screen. If some fail and get fixed in the real run, that's shown as it happened. **The AI that writes the tests never sees the code.**

## 4. Break it (0:36–0:54)
- 4s: open the server code it wrote. Delete what stops double bookings. **Now I break it on purpose.**
- 3s: `given check`. The check that fails fires both bookings at the same moment, and we show that check running.
- 5s: red. Which check failed, and the sentence in `bookings.given` it comes from. **It caught it, and it knows which sentence.**
- 6s: `given build`, then `given take`: it doesn't overwrite code you changed by hand, it shows its fix and you take it. Green. **I take its fix. Works again.**

## 5. Change it (0:54–1:09)
Given Studio with the app in it. Click the name field. Type: "Ask for a phone number too".
The change to the Given files as a diff, held 3s. Click yes. Build, sped up. Only the pieces that sentence touches get written again: show which files changed and how many didn't.
Then book as Cleo with a phone number, and end on Kim's page with the number next to Cleo's name.
**I want phone numbers too.** … **It's on Kim's list too.**

## 6. Another language (1:09–1:18)
In `built-with.given`, "The server is written in TypeScript and runs on Bun." gets changed to "The server is written in Go."
Build, sped up, real time on screen. The folder has `.go` files. Same page, all checks pass.
**Same app. Now the server is in Go.**

## 7. End (1:18–1:25)
Logo, **Given**. **You write what the app does. It writes the code and tests it.**
`curl -fsSL https://given.vibes.dev/install.sh | sh`
given.vibes.dev

# Design: signing in, without anyone writing it

**The criticism.** `Given the signed-in person as me.` says who is asking, and nothing asks. So the server takes everyone for nobody, and only answers its own computer. Whoever builds an app
would have to write that part, which is the part where mistakes cost the most.

**The idea.** The sentences say *that* people sign in, by what, and who may come in. How they prove who they are is a plugin, like a target. Everything around it, where most mistakes are
made, is in the server and is the same for every way: nobody has to know it, and no sentence and no plugin can leave it out.

Nothing of this is built.

## What a person writes

In the app:

```
A person has a name, an email and an admin flag.
Given the signed-in person as me.
People sign in with their email.
The first person to sign in is an admin.
Only add a person when I am an admin.
Each person has an "Invite" button to invite that person.
Only invite a person when I am an admin.
```

In `app.build.given`, beside what the page and the server are built with, after `given add password`:

```
People sign in with a password.
```

| Sentence | Promise |
|---|---|
| **People sign in with their email.** | This field says who someone is when they come back. So no two people may have the same, and nobody comes in with an empty one. It can be any text: a name, or a number at a club. |
| **The first person to sign in is an admin.** | While there is nobody at all, the server says one link, in its own window. Whoever opens it is added as the first person, with this so for them. After that it is only a flag like any other. |
| **… to invite that person** | Makes a link that lets someone in as that person, once, within 7 days, and shows it to whoever pressed the button. They hand it on themselves, so nothing has to be sent. It is also the way back in for someone who lost theirs. |
| **Only invite a person when …** | Whoever may do this can become anyone. So a button that invites, and no such sentence, is refused. |
| **Anyone may sign up.** | Without it, people come in by a link only. With it there is a form with the fields that `Show a form to add a person` has, and "Only add a person when …" is asked as for nobody. |
| **Signing in lasts 30 days.** | After that they sign in again. This is so if nobody says anything. |

**Before someone signs in,** `me` is nobody, as now: everything about me is not so. There is no sentence for "Only someone who is signed in may …" besides the ones there are, as they say it
about each thing: `Only add an issue when I am signed in.`, `Only show an issue when I am signed in.` For all of it at once: **`Only people who are signed in may use this.`** Then the page has only
the form to sign in for anyone else, the server sends them nothing, and nothing can be asked for.

**On the page** there is a form to sign in and a "Sign out" button, where `Show a form to sign in.` puts them, and otherwise at the top. "Sign out everywhere" is beside it.

## What is Given's, and what is a plugin

| | |
|---|---|
| **The sentences and the checker** | Given. They are the same for every way to sign in. |
| **Links, sessions, cookies, limits, the same answer for everyone** | The target that is the server. Tests that come with Given hold each server to them, whatever it is written in. |
| **How someone proves who they are** | A plugin that can `signing in`: a password, a passkey, a link by mail, a company's own sign-in. Several can be named: `People sign in with a password or a passkey.` |

Such a plugin says three things, and never sees a cookie, a session or who else there is:

1. what to ask for on the page,
2. from what was said, what to keep for this person, which is of no use to a thief,
3. whether what is said now goes with what was kept. For a passkey there is a question first, that is used once.

What it keeps is in a table of the server's own. It is not a field, so no sentence can show it, search it or send it anywhere, and it isn't in anything that a page is sent.

### Which one first

**The link, which needs no plugin, and then a password.** Both work on someone's own computer, with no account anywhere and nothing sent.

A passkey is the better way: there is nothing to steal, guess or tell to a wrong site. It isn't the first one for three reasons. Not every computer has one, and a browser without it would leave someone
outside of their own app. It belongs to an address, so one made at `localhost` is worth nothing once the app is at its own. And what checks it should be a library known for that, so it is the first thing here
that has to be installed. It comes second, and then an app can ask for it instead.

**`A user has a password.` stays a mistake to be warned about.** That is a field that people would read, and this is not.

## What is never made by ourselves

| | |
|---|---|
| **A password** is kept by scrypt in `node:crypto`, | with 16 random bytes of salt for each, N = 2¹⁷, r = 8, p = 1. What it cost is kept beside it, so it can go up, and one that was kept for less is made anew at the next sign-in. |
| **Comparing** | is `timingSafeEqual`. For an address that isn't known, one that nobody has is compared, so it takes as long. |
| **At most two at once,** | as each takes 128 MB for a moment. The others wait, and beyond a hundred they are told to come back. |
| **What a password may be** | At least 15 letters, any of them, and it can be pasted. No rules about digits and signs. Not one of a list of common ones, which is on the computer. |

**A session** is 32 random bytes in a cookie, and only the SHA-256 of it is kept, with who, since when and until when.

- The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, and has no `Domain`. It is `Secure`, with the name `__Host-given`, everywhere but on this computer, where there is no HTTPS.
- There is a new one at every sign-in. Signing out removes it at the server and ends what that page follows. So does being removed. "Sign out everywhere" and a new password do it for all of that person's.
- **A link** is kept the same way, and works once. It opens a page with a button, as programs that look at links would use it up. What is secret is behind the `#`, so it is in no log and is not told to another site.

**Guessing is slowed down** for each address that people sign in with, and for each place it comes from: five tries, then a wait that doubles, up to 15 minutes. Nobody is locked out for good, or anyone could lock
out anyone. A session that is there already goes on. The place is what the connection says; behind another server, that server has to be named, or everyone would be one place.

**The answer never tells** whether an address is known: "That isn't right." for both, just as fast, and the wait counts for one that isn't known as well. With `Anyone may sign up.` the rule that no two people have the same
email tells it anyway. `given check` finds that already, and says so.

**Another site can't press buttons.** The server refuses what comes from elsewhere, by what the browser says about where it is from, as it does now, and takes only JSON. `SameSite` is a second lock on the same door.

**Nothing secret is written down:** no link, cookie or password in a log, an error, or an answer that is remembered. The one link for the first person is the exception, and it is in the window of whoever started the server.

## What it is held to

1. **What works without me.** `given check` lists what someone who isn't signed in can do, in the words of the page: `careful Someone who isn't signed in can remove an issue.`, with the sentence that ends it. It can
   try this now, as nobody is one of the people it tries.
2. **By hand, too.** `given build` starts the server, and asks for every change it tries also without a cookie, with one that was made up, one that ended, and one of somebody else. Each has to be answered as the
   sentences say for nobody, or for that one. The page isn't used for this, as nobody who means harm would.
3. **One never gets another's.** Two people are signed in at once and ask in turn. What each is sent, at first, later and in every answer, has to be what [they may see](../seeing/README.md), and nothing else. tests/seeing-server.test.ts
   does this today, with who is asking said by the test.
4. **A plugin that is wrong is found out:** one that takes any password, one that takes yesterday's answer again, one that keeps what was typed. `given add` can't tell that of every plugin, so whoever adds one is told that it decides who gets in.

Where people try their app, `given run` offers to be each person there is, without proof. That works on this computer only, is said on the page, and isn't in what is put online.

## What we don't promise

- **A password can be guessed, told to a wrong site, or used elsewhere too.** Only a passkey, or a company's sign-in, helps against that.
- **Whoever has the link is that person,** until it was used. It is as safe as the way it is handed on.
- **Whoever sits at a computer where someone is signed in is that someone.** So is a program on it that can read what the browser keeps.
- **Whoever runs the server can be anyone,** and can read everything.
- **HTTPS isn't made by Given.** Without it, anyone on the way can take a cookie. So a server that is reached from elsewhere and isn't behind HTTPS doesn't start.
- **An email isn't checked to be theirs,** as nothing is sent. Someone who is let in by a link was known to whoever handed it to them. With `Anyone may sign up.` nobody was, and `given check` says so.
- **A second step after the password,** more than one kind of person, and one session list for people to look at: not yet.

## In this order

1. Sessions, the link, the first person, inviting and signing out, and points 1 to 3 above. Then an app can be used by several people.
2. The password.
3. A server that can be reached from other computers.
4. A passkey. Then a link by mail and a company's sign-in, which each need an account somewhere.

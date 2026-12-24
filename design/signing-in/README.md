# Design: signing in, without anyone writing it

**The criticism.** `Given the signed-in person as me.` says who is asking, and nothing asks. So the server takes everyone for nobody, and only answers its own computer. Whoever builds an app
would have to write that part, which is the part where mistakes cost the most.

**The idea.** The sentences say *that* people sign in, by what, and who may come in. How they prove who they are is a plugin, like a target. Everything around it, where most mistakes are
made, is in the server and is the same for every way: nobody has to know it, and no sentence and no plugin can leave it out.

**The first step below works,** with TypeScript as the server. And so do `Only people who are signed in may use this.`, `Anyone may sign up.` and `Show a form to sign in.` So does `People sign in with a password.` These are written here and aren't there yet: any other plugin, and being reached from other computers.

**Not true yet: whoever removes themselves is nobody from then on.** So what an "only" with me in it says of what that sets off is asked of nobody. An admin removes herself, `Whenever a person is removed,
remove tasks with owner equals that person.` wants to take her tasks along, and `Only remove a task when I am an admin.` refuses all of it: nothing is removed, and she is told that she has to be an admin. That lets
nobody do more than they may, but it is wrong. Until who asks is settled when they ask, she removes her tasks first, or another admin removes her. A sentence that lets tasks go whose owner isn't there is no way out: a file
from before tasks had owners has some like that, and then anyone could remove those. `Only people who are signed in may use this.` alone doesn't stand in her way.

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
| **People sign in with their email.** | This field says who someone is when they come back. So no two people may have [the same](#when-two-are-the-same), and nobody comes in with an empty one. It can be any text: a name, or a number at a club. |
| **The first person to sign in is an admin.** | While there is nobody at all, the server says [one link](#the-first-link), in its own window. Whoever opens it is added as the first person, with this so for them. After that it is only a flag like any other. |
| **… to invite that person** | Makes a link that lets someone in as that person, once, within 7 days, and shows it to whoever pressed the button. They hand it on themselves, so nothing has to be sent. It is also the way back in for someone who lost theirs. |
| **Only invite a person when …** | Whoever may do this can become anyone. So a button that invites, and no such sentence, is refused. With one, `given check` still says who that is: see [what it is held to](#what-it-is-held-to). |
| **Anyone may sign up.** | Without it, people come in by a link only. With it there is a form with the fields that `Show a form to add a person` has, and "Only add a person when …" is asked as for nobody. So one that lets only an admin add people is refused beside it, with what to say instead: `Only add a person when its admin equals false or I am an admin.` Someone is only asked for what they may say: what the first one gets by being the first, such as being an admin, isn't in the form. It goes before `Only people who are signed in may use this.`, for this one thing. While nobody is there, only the first link lets someone in. |
| **Signing in lasts 30 days.** | After that they sign in again. A page that is still open then shows it within 15 seconds. This is so if nobody says anything. |

**Before someone signs in,** `me` is nobody, as now: everything about me is not so. There is no sentence for "Only someone who is signed in may …" besides the ones there are, as they say it
about each thing: `Only add an issue when I am signed in.`, `Only show an issue when I am signed in.` For all of it at once: **`Only people who are signed in may use this.`** Then anyone else gets the page
with only the way in, the server sends them nothing, and nothing can be asked for. Who may see is said of every thing there is, as if each had a sentence. Who may ask is asked once, of whoever asks, whatever it is: what follows from that, midnight and `Every day, …` are asked for by nobody, so they aren't refused. It also goes before `Everyone may know …`: that is everyone who is
signed in. Two things are still there for anyone: whether there is anybody at all, as the first one has to come in somehow, and the page itself, with its title, its labels and the names of its buttons. What nobody else should read doesn't belong in a sentence.

**On the page** it says who is signed in, with "Sign out" and "Sign out everywhere", or how to come in. That is where `Show a form to sign in.` puts it, also in a header or on a page of its own, and otherwise at the top. With `Only people who are signed in may use this.` it is at the top until someone is in, as there is nothing else then.
Links that were made and what is said about them stay at the top, so that nobody misses them. There is nothing to fill in there: with a password there is a link to where that is asked for, which is a page of the server's own, and so is signing up, where anyone may.

### When two are the same

`Ada@Example.com`, ` ada@example.com ` and `ada@example.com` are one address, and so is one with an é made of one sign or of two (an e, and the accent after it). There is one rule for it, in one function, and it is used for *all* of these: that no two people have
the same, finding who signs in, and counting the tries. Spaces around it go, letters are put together (Unicode's NFC), and capitals don't count. It is shown as it was typed, without the spaces.

Nothing else is the same: `jose` isn't `josé`, `ada+shop@…` isn't `ada@…`, and an а from the Cyrillic letters isn't an a, though they look alike. When what is kept already has two that are the same, the server says which and doesn't start.

### The first link

A server's own window is a log on a computer that someone rents, and others may read that. So the link ends after an hour, and when the server is started again. Then there is a new one, and `given run` or `node server.mjs --first-link` says it.
It is worth nothing as soon as there is a person, whoever that is, also when it was never used. Two who open it at once are one first person and one who is told that it was used.

## What is Given's, and what is a plugin

| | |
|---|---|
| **The sentences and the checker** | Given. They are the same for every way to sign in. |
| **Links, sessions, cookies, limits, the same answer for everyone** | The target that is the server. Tests that come with Given hold each server to them, whatever it is written in. |
| **How someone proves who they are** | A plugin that can do `proving`: a password, a passkey, a link by mail, a company's own sign-in. Several can be named: `People sign in with a password or a passkey.` |

### A plugin that tells who someone is

It says three things, and is never given a cookie, a session or who else there is:

1. what to ask for on the page,
2. from what was said, what to keep for this person, which is of no use to a thief,
3. whether what is said now goes with what was kept. For a passkey there has to be a question first, that is used once. That isn't there yet.

It also says why something won't do, such as a password of five letters, and gives two examples that will. The server is tried with those when it is built. In the file it writes for a server in TypeScript this is one value, `proof`, and `sign-in.ts` beside it says what is in it.
What it writes is part of the server and could do anything there, so `given add` says that it decides who gets in.

Everyone chooses one when they come in for the first time, by the first link, by one they were given or by signing up. Whoever has one and comes in by a link is asked for none, and may choose another there, which is how to come back from having forgotten it.
Whoever is signed in and has one has to say it to get another.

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
| **What a password may be** | From 15 to 256 letters, any of them, and it can be pasted. No rules about digits and signs. Not one that is easy to guess: without rows of keys, the words that most people take, one piece over and over, and their own email, name and the name of the app, six letters have to be left. That is worked out on the computer, and is no list of a million that were stolen. A longer one is refused before anything is worked out from it, and never cut off. Letters are put together as above, and capitals and spaces do count. |

**A session** is 32 random bytes in a cookie, and only the SHA-256 of it is kept, with who, since when and until when.

- The cookie is `HttpOnly`, `SameSite=Strict`, `Path=/`, and has no `Domain`. It is `Secure`, with `__Host-` before its name, everywhere but on this computer, where there is no HTTPS.
- With `Strict`, a link from an email or a chat to a page of the app comes without the cookie. That is all right, as what comes is only the app itself, the same for everyone, and that asks the server once it is there, with the cookie. A test follows such a link from another site. So the server lets a page be opened from anywhere, and nothing be asked for from elsewhere.
- **Its name has something of the app's own,** as in `given-repairs-3f9a1c`: the app's name, and a few signs that are made up once and kept with its data. Cookies of `localhost` go to every port, so with one name for all, signing in to one app would sign you out of another.
  An app on this computer still gets to see the cookies of the others, as no name prevents that. So each looks only at its own, and never writes down any. What it is worth ends with the app that made it.
- There is a new one at every sign-in. Signing out removes it at the server and ends what that page follows. So does being removed. "Sign out everywhere" and a new password do it for all of that person's.
- **A link** is kept the same way, and works once. It opens a page with a button, as programs that look at links would use it up. What is secret is behind the `#`, so it is in no log and is not told to another site.

**Guessing is slowed down** for each person and for each place it comes from: five tries for one person, or 20 from one place, as several people can be there, and then a wait that doubles, from a second up to 15 minutes. A try counts from the moment it is asked for, so many at once are no way around it. The place is what the connection says. Behind another server, that one has to be named, or everyone
would be one place.

*A stranger can't keep somebody out.* The wait is only for typing a password. A session that is there goes on, a link works, and a browser that this person signed in with before has a mark of its own (a second cookie, worth nothing by itself), with a count of its own. So a stranger's
tries make only strangers wait. The mark is as secret as a session, and is kept the same way: only a hash of it, in a cookie that scripts can't read. It ends with "Sign out everywhere" and with a new password. The answer to a wrong
password is the same with it and without it, so nobody learns from it that an address is known. After a hundred wrong ones in a row from elsewhere, the password works only in browsers that have the mark, until the next right one or a link.

*It can't fill the memory.* What the waits go by, for people and for places, is in two tables of 100,000 at most, by a hash of 16 bytes made with a key that is new at each start. Each is forgotten after an hour, and when it is full
the oldest goes. An address longer than 320 letters is refused before anything else. Places are counted by the first 64 bits of an IPv6 address, as one person has all that come after. Links and sessions have a number each at most as well: one link for each person, where a new one ends the old, and
the 20 last sessions of each person.

Only the hundred in a row are counted beside the person, and that stays when the server starts again.

**The answer never tells** whether an address is known: "That isn't right." for both, just as fast, and the wait counts for one that isn't known as well. With `Anyone may sign up.` the rule that no two people have the same
email tells it anyway. `given check` finds that already, and says so.

**Another site can't press buttons.** The server refuses what comes from elsewhere, by what the browser says about where it is from, as it does now, and takes only JSON. `SameSite` is a second lock on the same door.

**Nothing secret is written down:** no link, cookie or password in a log, an error, or an answer that is remembered. The first link is the exception, which is why it ends so soon.

## What it is held to

1. **What works without me.** `given check` lists what someone who isn't signed in can do, in the words of the page: `careful Someone who isn't signed in can remove an issue.`, with the sentence that ends it. It can
   try this now, as nobody is one of the people it tries.
   **Who can invite can become anyone,** and that is said too, even when it is meant: `careful An admin can become anyone who signs in, other admins too: they can make a link for them and open it.` With a sentence such as `Only invite a person when I am an admin and that person is not an admin.` it names who is left.
   The one it is about hears of it: at their next visit the page says that a link for them was made, by whom, when, and whether it was used, until they press "I know". Signing in with a link doesn't press that for them, or whoever used it would.
2. **By hand, too.** `given build` starts the server, and asks for every change it tries also without a cookie, with one that was made up, one that ended, and one of somebody else. Each has to be answered as the
   sentences say for nobody, or for that one. The page isn't used for this, as nobody who means harm would.
3. **One never gets another's.** Two people are signed in at once and ask in turn. What each is sent, at first, later and in every answer, has to be what [they may see](../seeing/README.md), and nothing else. tests/seeing-server.test.ts
   does this today, with who is asking said by the test.
4. **A plugin that is wrong is found out** when the app is built: one that takes any password, or takes one for somebody who chose none, that keeps what was typed, or keeps the same for two who chose the same. That can't be told of every plugin, so whoever adds one is told that it decides who gets in.

**Two apps at once,** on two ports of one computer: signing in to one, or out of it, does nothing to the other, and the cookie of one is worth nothing at the other. A test does that.

**Trying it as somebody.** `given run` offers to be each person there is, without proof. The server knows nothing of that: `anyone.mjs`, which only `given run` starts and which is never in `out/`, puts a link for each of them in the file that everything is kept in, as whoever has that file can. So what is built has no way to be anyone, and no setting that turns one on.
A test looks through every file that was built for it, and starts the server from them, with every word that `given run` uses, and is taken for nobody.

## Who hears of a link

Whoever it is about hears that one was made, by whom, and whether it was used. Whoever made it hears that somebody came in by it, and when, as they know best whether that was the one they gave
it to. Each of them hears it until they say that they know, and neither can put it away for the other. The first link was made by nobody, and so nobody hears that it was used.

## What we don't promise

- **A password can be guessed, told to a wrong site, or used elsewhere too.** Only a passkey, or a company's sign-in, helps against that.
- **Whoever has the link is that person,** until it was used. It is as safe as the way it is handed on.
- **Whoever sits at a computer where someone is signed in is that someone.** So is a program on it that can read what the browser keeps.
- **Whoever runs the server can be anyone,** and can read everything.
- **HTTPS isn't made by Given.** Without it, anyone on the way can take a cookie. So a server that is reached from elsewhere doesn't start without the address it is reached at: `--at https://repairs.example.com`. It has to begin with https, only what is asked for at that name is answered, and only pages from there. Whether HTTPS really ends in front of it, the server can't see.
- **An email isn't checked to be theirs,** as nothing is sent. Someone who is let in by a link was known to whoever handed it to them. With `Anyone may sign up.` nobody was, and `given check` says so.
- **Nothing slows down signing up.** A program can add as many people as the disk holds. That is so for anything that someone who isn't signed in may add.
- **Whoever has left is not in the table any more, but their password's hash is** until the next one comes in, or the server is started again. Nobody can come in with it.
- **Whoever signed up has no way back** once their 30 days are over, or in another browser, in an app without a password: only a link from somebody who may invite. `given check` says so when nobody can.
- **A second step after the password,** more than one kind of person, and one session list for people to look at: not yet.

## In this order

1. Sessions, the link, the first person, inviting and signing out, and points 1 to 3 above. Then an app can be used by several people.
2. The password.
3. A server that can be reached from other computers.
4. A passkey. Then a link by mail and a company's sign-in, which each need an account somewhere.

## Where this comes from

| | |
|---|---|
| scrypt with N = 2¹⁷, r = 8, p = 1 as the least | OWASP, [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). It puts Argon2id first, and scrypt where there is none. The oldest Node that a server here runs on has none, so that can come later: what was used is kept beside each. |
| 15 letters for a password that stands alone, at least 64 allowed, no rules about kinds of letters, a list of common ones (we work out what is easy to guess instead), NFC | NIST, [SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver) |
| No more than a hundred wrong tries in a row, and waits that grow | The same, on [limiting tries](https://pages.nist.gov/800-63-4/sp800-63b.html#throttle). It says to turn the password off then. Here it stays on in browsers that the person used before, as a stranger could turn it off for anyone otherwise. That is a choice of ours. |
| At least 128 random bits for a session, only a hash of it kept, `__Host-`, `SameSite=Strict` | OWASP, [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) |
| Counting by person and not only by place, a wait that doubles, and no way for a stranger to lock someone out | OWASP, [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#account-lockout) |

The rest, such as 30 days, an hour, 7 days, 20 sessions and 256 letters, is our own and can change.

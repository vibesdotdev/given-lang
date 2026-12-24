# Design: signing in, without anyone writing it

**The criticism.** `Given the signed-in user as me.` says who is asking, and nothing asks. Whoever builds an app has to write that part, which is the part where mistakes cost the most.

**The idea.** An app says *that* people sign in and *how*, and the server does it. Given holds no passwords, and has no sentence that would make it: a password that was never there can't
be stolen, guessed, or used again somewhere else.

This is a design only. Nothing of it is built. It needs the server first.

## The sentences

```
Given the signed-in user as me.
People sign in with a passkey or a link to their email.
People sign in with @google.login.
Whoever signs in for the first time is added as a user.
Signing in lasts 30 days.
```

| Sentence | Promise |
|---|---|
| **… with a passkey** | Signing in takes a device that they have. What is kept is a public key, which is of no use to a thief. |
| **… with a link to their email** | A link that works once, for 15 minutes, and only in the browser that asked for it. |
| **… with @google.login** | An outside provider says who it is (OpenID Connect). It is reached like any other [source](../sources.md), and its key is never in the sentences. |
| **Whoever signs in for the first time is added as …** | Without it, only someone who is there already can sign in. It is a change like any other, asked for by nobody, so "Only add a user when …" is asked too, and can refuse. |
| **Signing in lasts 30 days** | After that, or when they sign out, what their browser has is worth nothing. 30 days if nobody says. |

- **`email` has to be a field of a user,** and no two users may have the same. If nothing says so, `given check` asks for `Refuse anything that leaves more than 1 user per email.`
- **Changing an email** counts only once the new address has answered, or changing it would be a way to take over an account.
- **A passkey alone can be lost.** If it is the only way in, `given check` says so, as nobody could get back in without someone who changes the database.
- **`A user has a password.`** gets a warning that says to leave it out, with these sentences to put instead. It isn't refused: a password can be something an app keeps for someone else.

## What a server has to do

None of this has a sentence, because nobody should have to know it, or be able to leave it out.

1. **Say nothing about who has an account.** Asking for a link gets the same answer, just as fast, whether that address is known or not.
2. **Keep what a browser has as a hash,** made of at least 128 random bits, in a cookie that scripts can't read, that is only sent over HTTPS and not with requests that another site makes.
3. **Give it a new one at every sign in,** and forget the old one on the server at sign out, not just in the browser.
4. **Refuse a change that comes from another site,** by looking at where a request says it is from.
5. **Limit how often** a link can be asked for and used, for each address and for each place it comes from.
6. **Have a link open a page with a button,** as mail programs follow links to look at them, and would use it up.
7. **Check all that a passkey or a provider says:** the challenge it was given, for which site, and that it wasn't used before. By a library that is known for it, and never written by a target.
8. **Work out who is asking once for each request,** and give the logic that and nothing else. No sentence is ever judged by an id that a browser sent.
9. **Never write down** a link, a cookie or a key: not in a log, not in an error, not in an address that another site gets to see.

These hold for any target that serves, so they are held to them by tests that come with Given: a used link, an old cookie, a request from another site, a known and an unknown address.

## Between what a server does and what a page knows

- A page is told who is signed in, as what is there for that person: their own row, with the fields [they may see](../seeing/README.md). Never the cookie, and nothing about how they signed in.
- Everything a page is sent goes through that same view, also in the answer to a change, in what is pushed later, and in a refusal.
- When someone signs out, or is removed, what a page has is dropped, and an open connection is closed.
- Trying a page without any of this is needed while building it. Signing in as anyone, without proof, works only on the machine it runs on, and is not in what is put online.

## What could be wrong with this

- **A link by mail needs mail,** which needs a sending service, a key and a domain. A passkey needs neither, so that is what an app starts with.
- **Some have to have passwords,** because their rules or their customers say so. An outside provider is the way, and one can be run by oneself.
- **More than one kind of person:** patients and staff may sign in differently. "Me" is one thing today. "Staff sign in with …" could come, when an app needs it.

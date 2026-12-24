# Design: say who may see what

**The criticism.** `Only remove an issue when I am its author or I am an admin.` says who may change something. Nothing said who may see it, and "Never show a password." was
refused. On a page of your own that is a nuisance. With a server it would mean that everything is sent to everyone, whatever the page shows.

**The idea.** A few sentences say what may be shown, and to whom. From them, Given works out what is there *for one person*: the things they may see, with the fields they may see.
Everything they are shown is worked out from that and from nothing else, so a count or an order can't tell what a list left out. What still gets out some other way is
looked for by the checker, and is allowed only by a sentence that says so.

## The sentences

```
Only show an issue when its author is me or I have a membership in its team.
Only show the email of a user when it is me.
Never show the password of a user.

Everyone may know places taken.
Everyone may know when statement 5 refuses.
@bank.charge may know the card of a charge.
```

| Sentence | Promise |
|---|---|
| **Only show an issue when …** | For anyone else that issue isn't there. All of these have to be so, as with "Only remove …". |
| **Only show the email of a user when …** | Others see the user, and for them there is nothing in that field. |
| **Never show the password of a user** | It can be filled in and changed, and gets out to nobody, admins too. `Never show a password.` means this for everything that has one. |
| **Everyone may know …** | A set, a number, a field or a refusal that is worked out from hidden things is told as it is. |
| **Everyone may know when comments come and go** | They can notice that something they can't see was added or removed, by what happens to what they can see. |
| **@bank.charge may know …** | That field is sent there, although not everyone may see it. |

"Everyone" includes someone who isn't signed in. For them everything about "me" is not so, as everywhere, so forgetting to sign someone in hides rather than shows.

## What counts as seeing

Whatever leaves the place where it is kept: a page, any answer of a server, what is sent to an outside service, a message about something that went wrong, and a log.
A page that hides something it was sent has shown it.

**What a program does is not changed by who looks.** "Whenever", "Refuse anything …" and the conditions of "Only …" go by all there is. So a rule can't be got round by hiding, and hiding
can't break a promise.

## What gets out, and what we do about it

| Way out | Decided |
|---|---|
| **A list** | Has what this person may see. |
| **A count or a total** | Counts what this person may see. "Items left" is mine for me, and everyone's for an admin. |
| **A named set** | The same: worked out from what they may see. "Users with salary more than 100" is empty for whoever may not see salaries. |
| **A set that would then be wrong**, such as "free workshops" for someone who can't see the signups | Nothing gets out, but they are told something that isn't so. `given check` shows an example, and `Everyone may know free workshops.` puts it right. |
| **A link to something hidden** | There is nothing in that field. Not the id either, or two issues could be seen to have the same hidden author. |
| **Order** | What isn't shown comes last, whichever way the order goes, and among themselves they stay as they were added. Its place would tell what it is. |
| **A search** | Looks only in what they may see. Searching for "Bo" doesn't find an issue whose author isn't shown, and finds no hidden issue. |
| **A filter** | Something hidden is only there under "Any". The choices are the ones they may see: a team they can't see isn't offered, and in an address it looks like one that is gone. |
| **How many, "Showing 20 of 45" and "Show 20 more"** | Count what they may see. |
| **Searching, filtering or sorting by what nobody may see** | Refused when read, whichever was said first. So is a list in such an order, and the page of each showing it. |
| **A hidden field that something is shown by** | `Only show a review when its paper is accepted.` tells whoever sees the review that the paper is. That is what the sentence says, so it is allowed. |
| **Asking for something hidden**: removing issue 7, or making something that belongs to it | The same as for something that isn't there, in the same words. So is a page at its address. |
| **A refusal**: "There can't be two users with the same email." | Allowed only when said, see below. |
| **"Whenever" that writes something hidden where it can be seen** | The same: found by the checker, and allowed only when said. |
| **An outside service** | Is not a person, so it gets no field that not everyone may see, unless a sentence says that it may know it. A sentence about whole things, such as `Only show a charge when its user is me.`, is about people: the service is asked about that charge, so it gets the rest of it. Where things are kept (`from @db.users`) is not outside: it has to have everything. |
| **What a page says about why there is nothing** | "Not shown", rather than an empty box that looks like there is no email. That someone may not see an email is no secret, as the sentence is the same for all. |
| **A form to change something** | A box for what someone may not see is empty and says "Not shown", and what is in there stays as it is until they put something in the box. So a password that nobody sees can still be changed. It can't be made empty there, as an empty box is how it starts. Whether they may is for "Only change …". |
| **The page of one thing** | "There is no issue 7.", with the same words for one that is hidden as for one that is gone. The same goes for its title in the tab. |
| **Being asked before something is removed** | The question names and counts only what they may see. What is hidden goes too, and the question doesn't say so: that would tell them it is there. |
| **An address made from a field**, as in `/people/` followed by its email | Refused when that field has a sentence hiding it: an address is in every link, and in whatever someone sends on. |
| **An id** | See "Not covered". |

**Why refusals are not made vague.** Nobody can have the same email twice, so whoever tries has to be stopped, and being stopped tells them. "That can't be done" would tell as much, and leave an
honest person without a way on. So the reason stays the sentence's own. It has never said who or what was in the way, and doesn't now. What is left is one yes or no for each try, and
whether that is fine depends on what it is about: an email at a shop, or at a clinic. That is for the author to say: `Everyone may know when statement 5 refuses.`

**Why counts are not refused.** For most lists "how many" means how many of mine. Where it means all, as in "3 places left", it is a leak that is meant, and takes a sentence.

## What the checker looks for

**Two worlds that are the same to someone, and don't stay the same.** It takes every situation it can reach, and works out what is there for each person. If two situations are the same to someone,
whatever that person does has to come out the same to them in both. If it doesn't, they have found something out, and the shortest such story is told:

```
careful Statement 4 lets someone who isn't signed in find out what they may not see. It refuses this, and says "There can't be two users with the same email.":
         user 1 (email "", not admin); then user 2 is added (email "", not admin)
       To them this looks the same as here, where that goes through:
         no users
       If that may be known, say:
         Everyone may know when statement 4 refuses.
```

| Found | Told |
|---|---|
| A refusal that depends on something hidden | what it says, and the sentence that allows it |
| Someone who can let themselves see: `Only show an issue when its team equals my team.` and anyone may change their team | how, and what to say: `Only change team of a user when …` Not told when only someone with a right can do it, as in `Only add a membership when I am an admin.`: they were trusted with it |
| "Whenever" that writes something hidden where it can be seen | from where to where, and the sentence that allows it |
| A named set that comes out wrong for someone | who is told what |

These are warnings, as with rights that can be handed out, because each can be meant. All of them are gone when each has been answered with a sentence. As with everything the checker tries, this is
about a few of each thing, and says nothing about more. When there was too much to try, it says so.

Also without trying anything:

- `Show users as a list with password.` and `Never show the password of a user.` can't both be so, and are refused when read.
- A field called password, passcode, pin, token or secret that nothing is said about: "Nothing says who may see the password of a user."
- Something that people can search, filter or sort by, and that nothing on the page shows. The page is sent it, to go by it, so whoever may see the thing can read it. Someone who may not see that field isn't sent it.
- A password that is kept at all, see [signing in](../signing-in/README.md).

## Who has to do it

**A target that doesn't know these sentences must not be given a program that has them.** Such a program is published in version 4 of the form, and one without them stays 3. A target
that was made for 3 stops there. One that doesn't look at the number is caught as well: what answers has to say that it knows version 4, or nothing is written.

| Target | |
|---|---|
| **A page in the browser alone** | Shows only what it should. **That protects nothing:** all of it is in that browser, and whoever sits there can look. The files say so, and so does `given build`. |
| **A server** | Is where this counts. It sends each person what is there for them and nothing else, and the page works the rest out from that. A page or a server that doesn't say `hiding` is refused. |
| **SQLite, Postgres, MySQL, Blood** | Refuse for now, and name the sentences. Postgres could do it with row security, and hidden fields with columns that can't be read. |

**On the server in TypeScript** this is so for the first answer, for each later change and for what is answered to a button or a form. Something that changes and is hidden from someone isn't even news
to them, as each person has a count of changes of their own. `given build` holds it to this in every change it tries, and tests/seeing-server.test.ts reads what goes over the connection. Until people
can sign in, it takes everyone for nobody.

`given build --look` opens the page as each person, and with nobody signed in, and holds it to what is there for them. A text that is hidden from them and on the page anyway is a mistake. A page from
elsewhere, with `given look`, may keep everything, or only what they may see. The form to change something is opened and filled in as well. Several pages can't be looked at yet: tests/seeing-pages.test.ts opens those.

## Not covered

- **Ids go up,** so 4 after 1 tells that there are two between. An id is a name and not a secret, but how many there are can be one. A server should give out names that say nothing.
- **What someone saw before** stays known to them. When they may no longer see something, a page has to drop it, and nobody can make them forget.
- **How long something takes.** A refusal that has to look through more can be slower.
- **Whoever runs the server, or can read the database,** sees everything. These sentences are about people who go through the app.
- **What a set tells in several steps,** when that is more than the checker tried.
- **What people write in a field that is shown.**

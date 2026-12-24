# Issues

What there is to do in each project, who does it, and what was said about it. Everybody who opens it sees the same things, and what one of them changes is there for the others at once.
All of it is sentences: [issues.given](issues.given). There is no stylesheet, no component and no query beside it. [Use it here](https://given.vibes.dev/issues.html), with its sentences beside it.

![The first page: a search box, four filters, an order, and the first 20 of 40 issues](day.png)

[The same by night](night.png), and [an issue on a phone](phone.png).

```
given add svelte
given add typescript
given run issues.given
```

It needs a Given that is newer than 0.0.3, and Node 22.18 or later. What people put in it is in `issues.data/issues.sqlite`, and still there after a restart.

- The first page has every issue, 20 at a time. The server looks for what somebody types, and sends only what is on their screen.
- What somebody looks for is in the address, so they can send it to someone else.
- Each project and each issue has a page. An issue can be given to somebody, moved on, closed and opened again.
- An issue is late when its day is over and it isn't closed. At midnight in Amsterdam the number at the top is right by itself.
- Removing a project takes its issues with it, and asks first: "Remove "Shop floor" and 17 issues?"

## Nobody can sign in yet

So `given run` takes everyone for nobody. Whoever adds an issue chooses who they are from a list, and could choose somebody else. What only an owner may do is refused, with the reason: making a project private, adding members, removing a project.
The rules for all of that are there already, and were tried as two people at once. Once people can sign in, these say that they can't speak for somebody else:

```
Only add a project when its owner equals me.
Only add an issue when its reporter equals me.
Only add a comment when its author equals me.
```

## Take a rule out

Without `Only remove a project when it has no issues and it has no memberships.`, `given check issues.given` says what goes wrong before anybody sees it:

```
BREAKS Every issue belongs to a project that still exists.
       1. person 1 is added (name "x")
       2. project 1 is added (name "x", not private, belongs to person 1)
       3. issue 1 is added (title "x", stage "open", belongs to project 1, belongs to person 1, belongs to person 1)
       4. person 1 signs in
       5. project 1 is removed
       6. Now there is issue 1 (title "x", stage "open", belongs to project 1, belongs to person 1, belongs to person 1), which must never happen.
       7. No statement says what to do about that last change.
```

Somebody who may not see a project can also learn that it is there by what they are refused. Without `Everyone may know when statement 23 refuses.`, it shows how:

```
careful Statement 23 lets someone who isn't signed in find out what they may not see. It refuses this, and says "There is still something with this name on it.":
         no comments; no issues; no memberships; person 1 (name "x"); project 1 (name "x", private, belongs to person 1); then person 1 is removed
       To them this looks the same as here, where that goes through:
         no comments; no issues; no memberships; person 1 (name "x"); no projects
       If that may be known, say:
         Everyone may know when statement 23 refuses.
```

Here it is harmless, and better than a person who can't be removed for no reason. So a sentence says that it may be known.

## What should have been said, and can't be yet

| Wanted | What happens now |
|---|---|
| `An issue may belong to a person as assignee.` | an issue always has somebody on it |
| `Only show an issue when I can see its project.` | who may see a project is said four times: for it, its members, its issues and their comments |
| `Whenever a project is removed, remove its issues.`, when only its owner may remove those | it is always refused, as the project is gone when its owner is asked about. The button removes the issues first |
| A new issue is of normal priority unless somebody says otherwise | the form starts with the first one, which is low |
| `Show late issues as a list with title and due, earliest due first.` | they are in the order they were added |
| The list of memberships called "Members" | it is called what the things are called |
| Remove a project only on its own page | the button is also on each card |
| A description of several lines | a box of one line |

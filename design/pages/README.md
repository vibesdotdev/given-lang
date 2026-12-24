# Design: several pages, and a form to change something

**The criticism.** An app made by Given is one page. A shop needs a page for each product, that someone can send to a friend. And an issue can only be changed
one box at a time, each saved as soon as it is left, so "move it to Friday and give it to Ana" is two changes, and a rule can refuse the first because the second isn't there yet.

**The idea.** A few more sentences, like those about [where things go](../layout/README.md). Each promises something that a browser can be asked. A file without them means what
it did: one page, with everything on it.

## The sentences

```
Show a page called "Issues" at "/issues".
Each issue has a page at "/issues/" followed by its id.

Put open issues and the form to add an issue on the page "Issues".
Show the status and due of each issue on its page.
Put its comments and the form to add a comment on the page of each issue.
Show links to the pages.

Show a form to change an issue with title and due.
Put the form to add an issue behind a "New issue" button.
Ask before removing an issue.
```

`Show` still says what there is, and `Put` says where. None of them changes what someone may do: a rule says that, on whichever page they are.

## A form to change something

`Show a form to change an issue with title and due.` An issue that has a page has this form there. Otherwise each issue in a list has a "Change" button, which opens it.
"Show a form to change an open issue with …" is for those in open issues only.

| | Promise |
|---|---|
| **It starts with what is so** | Each box has what the issue has now. A box nobody typed in follows when someone else changes it. |
| **Save is one change** | Everything that was typed is changed at once, or nothing is. Rules see all of it together. |
| **Only what was typed is changed** | Someone who moves the date doesn't put back the title that somebody else has just improved. For one box that two people typed in, the last to save wins. |
| **A refusal loses nothing** | It says why, in the words the sentence has, and what was typed stays, to be put right. |
| **Cancel lets go** | The boxes have what is so again. A form that was opened closes. |
| **It can be gone meanwhile** | If the issue is removed while its form is open, or is no longer one of those the form is for, the form closes with it. |

`Each issue has an input for title.` stays, and is for changing one thing at once, as a tick in a box is.

What something belongs to is settled when it is made. A form to change it says that it isn't, as an input for it does.

## Pages

**There is always a first page, at "/".** It is the one page there was before. Whatever isn't put on another page is on it, so nothing is ever on no page.
`Show a page called "Home" at "/".` gives it a name of its own. If everything was put elsewhere, "/" shows the first page that was said.

| Sentence | Promise |
|---|---|
| **Show a page called "…" at "…"** | Whoever opens that address sees that page, and what is on it, and nothing that is only on others. Its name is the only `h1`, and comes first in the title of the tab. |
| **Each issue has a page at "…" followed by its id** | The same, for each. It is named by what names an issue in a list: its first text. |
| **Show the … of each issue on its page** | They are there with their names, and are what is so now. |
| **Put … on the page "…"** | It is there and nowhere else. A section goes with all that is in it. |
| **Put its comments on the page of each issue** | Only those of that issue. "Its" has to be said, and there has to be one way that a comment belongs to an issue. |
| **Put the form to add a comment on the page of each issue** | What is added belongs to that issue, and the form doesn't ask which. |
| **Show links to the pages** | One for each page with one address, in their order. The one someone is on is marked, for a screen reader too. A first page without a name is only linked by what the app is called, or it would be there twice. |

These go without saying, because a page without them would be broken:

- **Every place that names an issue links to its page.** In a list, that is what names each; elsewhere, what something belongs to. If a list doesn't name them, "issue 7" is added.
  So nobody has to say "each issue in the list goes to its page", and nobody can forget to.
- **The buttons, checkboxes and inputs that each issue has are on its page** as well as in lists.
- **A header is on every page.** With links to the sections in it, those are the sections of the page someone is on.
- **`Put … beside`, `below` and `in a section`** are about things on one page. Across two pages they are refused.

## Addresses

- **An address stays the same,** so it is what someone wrote and never made from a name. "/issues" and "/issues/" are the same one. Capitals count.
- **Instead of its id, any field that no two share:** `followed by its slug`. That needs a sentence that keeps it so, `Refuse anything that leaves more than 1 product per slug.`
  Without it, the page is refused and that is the hint. When the slug changes, the old address is that of something gone. A product without a slug has no page, and no link to one.
- **Two things with the same address are refused when they are read:** two pages at "/issues", two kinds of thing after "/issues/", and "/issues/7" beside each issue's own. After a text
  no other address may follow, as someone could call a product "new".
- **What someone looks for in a list is in the address too,** as `?issues.search=…`: see [finding things](../find/README.md#in-the-address).
- **A link to an address of this app opens that page.** One such as "/help", which is no page of it, may be there all the same, on the same site. So it isn't refused, and `given check` mentions it.

## What someone sees when …

| | |
|---|---|
| **the thing is gone, or never was** | "There is no issue 7." The address stays as it was, and there is a link to the first page with a list of issues. That is also what is seen by whoever is looking when somebody else removes it. If it comes back, so does the page. |
| **they removed it themselves, on its page** | Where they came from in the app, or that page with the list when they came straight to the address. "“Broken link” was removed." is said there once, for a screen reader too. Back doesn't lead to what is gone. |
| **they may not see it** | The same words. A page that said "you may not see issue 7" would say that there is one. |
| **nothing is at that address** | "There is nothing at this address." With a link to "/". |
| **they follow a link** | The page starts at its top. The keyboard and a screen reader go on from its heading. What was refused before isn't shown any more. |
| **they press Back** | The page before, where they were on it. Back goes to where someone was, and never undoes a change. |
| **they leave with something typed and not saved** | It is still there when they come back, until they save, cancel or close the app. Before closing, the browser asks. |
| **they reload, or open the address elsewhere** | The same page. That needs a server that answers every address of the app with the app. |

## Things that open and close

Three sentences need one: the "Change" button, `behind a "…" button`, and `Ask before …`. They open the same way:

- It is closed when the page opens. The button says so to a screen reader.
- When it opens, the keyboard goes into it. Nothing behind it can be used until it closes.
- Escape closes it and changes nothing. The keyboard goes back to the button.

`Ask before removing an issue.` asks "Remove "Broken link"?" each time a button on any page would remove one. Until someone says yes, nothing has changed. What does nothing comes first, so that
pressing Enter twice removes nothing. For a button that removes several, it says how many. It is for people on a page, and no rule: what goes away by itself, and what another program removes, isn't asked about.

If nothing on any page removes an issue, the sentence is refused.

## What the page says about itself

`The page is called "Tracker".` was said about the one page there was. With several, it is what the app is called:

- The tab of a page says "Issues – Tracker", and that of an issue "Broken link – Tracker". The first page is called "Tracker", unless it has a name.
- In the header, "Tracker" is a link to "/". On the first page it is the `h1`, as it was, if that page has no other name.
- `The page is at "https://example.com".` is where the app is. Each page has its own whole address, made from it, as the canonical one.
- What it is about and its picture are the same on every page. Saying it for one page can come later.

A link pasted somewhere shows what the page says without being run. For the page of an issue only a server knows that.

## What is checked without a browser

- **Nothing is on no page,** by the rule about the first one.
- **Every page can be reached** from the first, by links: those to the pages, those someone made, and those from a list or from what something belongs to. If one can't be, `given check` says "careful", because
  someone may want a page that is only for who knows its address.
- **Every link inside the app goes somewhere,** as above.
- **A page with nothing on it** is "careful" too.

## In the published form

`page` has more kinds: `page` with a name and an address, `page of` with a thing, the start of its address and the field that follows, `change` for the form, `facts`, `ask`, and links to `pages`. `put` has `page`, `of` and
`behind`. Leaving `put` out used to show everything, only not in its place. Now it would show one issue's comments on another's page. So the version goes up to 4.

**A target that can't write these says so,** naming each sentence, and nothing is written. None is left out quietly. The `form` in its `target.json` says which version it knows: with less than 4, it is stopped before it starts.

## In the browser

[issues.given](https://github.com/vibesdotdev/given-lang/tree/main/design/pages/issues) is one sample. The Svelte target writes it, and tests/addresses.test.ts holds what it writes in a browser.

`pages.ts` knows nothing about the app, and is a file of the target as it is. The rest comes from patterns, with these facts, in Given's words:

| Fact | What it has |
|---|---|
| **each page** | what it is called, if anything; the start of its address and, for a page of each, the thing and the field that follows; its parts, as the one page has them now |
| **the first page** | which one "/" shows |
| **facts of a thing** | the thing, and its fields as a list has its columns |
| **a list on the page of each** | also the field by which it belongs to that thing |
| **a form there** | also the field that is filled in, which is not among those it asks |
| **what names one of a thing** | also the page to link to. Not the address: how that is made is up to the target |
| **a form behind a button** | also what the button says |
| **a button that removes** | also whether to ask, and of which thing |

How they go into the [patterns](../targets/README.md): each of `pages` has the shape that the one page has there now, and also `name`, `at`, `thing`, `by` and `first`, so an app with one page is the case of one.
A list or a form for one thing has `of`, with `list`, `by` and `thing`. In a row, `to` says which page what names it links to.

An app for a phone can do the same with these, where "/issues/7" is a link that opens the app.

What isn't done: an app that is not at the start of its site, and what is seen while things are still on their way from a server, when "There is no issue 7." would be said too soon.

## In which order

All four are there, in Svelte.

1. The form to change something, in lists.
2. Pages: read, said back, checked. A target that can't write them says so.
3. Pages in the browser, with a page for each thing.
4. Things that open and close, and asking first.

## What stays not settled

- **Going somewhere after a change,** such as to an issue that was just added.
- **An address inside another:** "/teams/3/issues/7", and what is there when issue 7 is of another team.
- **What else goes along** when something is removed. "Remove "Broken link" and its 4 comments?" can be worked out from the rules, and would be better.
- **One thing on two pages.** It can be shown twice, but then `Put` doesn't know which.
- **Telling two people that they typed in the same box.** The last to save wins, and the first isn't told.

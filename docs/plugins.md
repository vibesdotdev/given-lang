# Plugins

A plugin is Given that somebody else wrote: a theme, a framework set up well, or something that people can do, such as signing in. It says it in plain words, like your own files.

## Put one in

```Terminal
given add https://github.com/vibesdotdev/given-lang//plugins/sign-in
```

It asks what it has to know, and your answers become sentences in your `main.given`:

```main.given
People sign in the way ./plugins/sign-in/sign-in.given says.
- They sign in with a name and a password.
- Anybody can sign up.
```

The rest is copied into `plugins/`, and goes into git with your app.

- What you write yourself counts more than what a plugin says.
- To get the newest version, add it again. You see what would change first.
- To take it out, `given remove sign-in`.

Your AI reads what a plugin says, and code from it can get into your app. So add one only from somebody you trust.

## Ours

| Plugin | What it does |
|---|---|
| `sign-in` | signing up, in and out |
| `calm` | a quiet look, in light and dark |
| `blood-browser` | pages are tried in [Blood Browser](https://github.com/context-dot-dev/blood-browser), a small browser that starts at once |

## Make one

It's a folder with a Given file, whatever that links to, and a `plugin.toml`:

```plugin.toml
says = "People sign up, sign in and sign out"
link = "People sign in the way {} says."          # the line in main.given; {} is the path

[ask.who]
question = "Who can sign up?"
options = ["Anybody can", "Only somebody with an invitation can"]
usual = "Anybody can"
sentence = "{} sign up."                           # what the answer becomes
```

Try it from its folder, with `given add ../my-plugin`. When it's in a git repository, others can add it with the address of that, then `//` and the folder in it.

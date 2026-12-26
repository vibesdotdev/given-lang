# Give it to people

Say in your files where the app goes:

```main.given
It runs on our server, shop.example, in /srv/shop. I get there with ssh.
```

Or that it's a web page in a certain git repository, or a package that people install. Then:

```Terminal
given publish
```

The first time, your AI works out the commands for that place, and you see them before anything runs. They are kept in your project. After that no AI is needed, so it can be done on a build server too.

## What happens

1. All checks are tried. When one fails, nothing goes out.
2. The new version is made and sent there, next to the one that people use now.
3. People get the new one.
4. Given looks if the new version really answers there. Only then it says "Published". When something else answers, it offers to go back.

`given publish back` shows which versions are there, and `given publish back 6` goes back to one.

## Passwords and keys

They come from the variables in your terminal, such as `DEPLOY_TOKEN`. You see which command gets which one. They aren't shown, saved or given to an AI.

## What people saved

It stays as it is. Given makes no copy of it, and doesn't try the new version on it. When a new version saves other things than the one before, it asks you first.

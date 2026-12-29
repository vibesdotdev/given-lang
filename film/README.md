# The film

The film on [given.vibes.dev](https://given.vibes.dev), 57 seconds. The picture and the sound are both made by this code, with [Bloodshot](https://github.com/anomalyco/bloodshot).

What it shows is one real build of [the to-do example](../examples/todo): the 16 files, the code that came out, the 229 checks of which 6 were wrong at first, and the 22 minutes and 33 seconds. The app is cut from two pictures of it, one before a to-do is ticked and one after.

To make it, in a copy of Bloodshot that is set up:

```
cp -r GIVEN/film/. src/examples/flagship/given_announce
mkdir -p target/given
cp GIVEN/film/pictures/*.png target/given
python3 GIVEN/film/fonts.py GIVEN/site/fonts target/given
./scripts/bloodshot build given_announce
./target/given_announce --lint
./target/given_announce -o given.mp4
```

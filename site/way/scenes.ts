// The film on how.html. A page that says something, then examples of it, chapter by chapter. What is said about a thing stands above it, and comes when the thing does.
export type Card = 'words' | 'app' | 'long' | 'loose' | 'exact' | 'means' | 'code' | 'tested' | 'dish' | 'hole' | 'setting' | 'sees' | 'pieces' | 'note' | 'tries' | 'can' | 'cant'
/** `at`: the second it comes. */
export type Shown = { card: Card; at: number; says: string }
export type Scene = {
  id: string; say: string; /** Only on a page without anything to look at. */ more?: string; show: Shown[]
  /** The seconds at which something in it happens. */ beats: number[]; /** Long enough for whoever reads slowly. */ lasts: number; /** What isn't so yet, and what to do for now. */ soon?: string
}
const NOT_YET = 'We haven’t built this yet.'
export const CHAPTERS: { name: string; scenes: Scene[] }[] = [
  { name: 'What it is', scenes: [
    { id: 'what', say: 'Given is a programming language you write in plain English.', more: 'If you’ve ever used Cucumber to write tests, it’s like that, except what you write turns into the app.', show: [], beats: [], lasts: 22 },
    { id: 'dinner', say: 'Say you’re having people over for dinner.', show: [{ card: 'words', at: 1, says: 'You write this' }, { card: 'app', at: 8, says: 'And you get a guest list' }], beats: [], lasts: 35 },
    { id: 'limit', say: 'Your table only seats four.', show: [{ card: 'words', at: 0, says: 'That’s what the last line is for' }, { card: 'app', at: 4, says: 'Eva would be number five' }], beats: [7, 9], lasts: 22 },
  ] },
  { name: 'Why', scenes: [
    { id: 'why', say: 'Couldn’t I just ask ChatGPT to make this?', more: 'Sure. But if you want to know what the app really does, you’d have to read the code.', show: [], beats: [], lasts: 20 },
    { id: 'versus', say: 'Which one would you rather read?', show: [{ card: 'long', at: 1, says: 'The guest list as code' }, { card: 'words', at: 5, says: 'The guest list in Given' }], beats: [], lasts: 23 },
  ] },
  { name: 'How it works', scenes: [
    { id: 'how', say: 'So how does it work?', more: 'Let’s take the line about the table, and see what happens to it.', show: [], beats: [], lasts: 15 },
    { id: 'loose', say: 'First, you say it however you like.', show: [{ card: 'loose', at: 1, says: 'You write' }, { card: 'exact', at: 5, says: 'And an AI helps you make it exact' }], beats: [9], lasts: 26 },
    { id: 'means', say: 'Then Given reads it.', show: [{ card: 'exact', at: 0, says: 'Your line' }, { card: 'means', at: 2, says: 'What it understands, with no AI involved' }], beats: [4, 8, 12, 15], lasts: 38 },
    { id: 'code', say: 'It writes the code, and tries it out.', show: [{ card: 'code', at: 1, says: 'The code for your line' }, { card: 'tested', at: 7, says: 'What it tried' }], beats: [8, 10, 13], lasts: 35 },
    { id: 'hole', say: 'And it tells you what you forgot.', show: [{ card: 'dish', at: 1, says: 'Say everybody brings a dish, so you add this' }, { card: 'hole', at: 7, says: 'Given spots a problem' }], beats: [9, 11, 13, 17], lasts: 45 },
  ] },
  { name: 'The AI', scenes: [
    { id: 'where', say: 'Where’s the AI in all this?', more: 'Only at the start, where it helps you find the words. If you’d rather write every line yourself, you don’t need it.', show: [], beats: [], lasts: 21 },
    { id: 'which', say: 'You pick which AI it is.', show: [{ card: 'setting', at: 1, says: 'It uses Claude Code, but you can switch' }, { card: 'sees', at: 10, says: 'What Given sends it' }], beats: [], lasts: 44 },
  ] },
  { name: 'Changing it', scenes: [
    { id: 'change', say: 'You find a bigger table.', show: [{ card: 'words', at: 0, says: 'So you add a line that replaces number four' }, { card: 'app', at: 6, says: 'And now there’s room for Eva' }], beats: [3, 8, 10], lasts: 30 },
    { id: 'piece', say: 'The rest of the app stays the way it was.', show: [{ card: 'pieces', at: 1, says: 'Only {changed} of the app’s {count} files changed' }, { card: 'app', at: 7, says: 'Your guests are still there' }], beats: [4], lasts: 20 },
    { id: 'yours', say: 'You can change the code yourself, too.', show: [{ card: 'code', at: 1, says: 'Say you want a different heading' }, { card: 'app', at: 9, says: 'And there’s your new heading' }], beats: [6], lasts: 30 },
  ] },
  { name: 'Still to come', scenes: [
    { id: 'next', say: 'There’s more we want it to do.', more: 'We haven’t built the next three things yet.', show: [], beats: [], lasts: 12 },
    { id: 'tries', say: 'Your AI could write the parts Given can’t.', show: [{ card: 'words', at: 0, says: 'Say you want a seating plan, so you add a line' }, { card: 'tries', at: 7, says: 'Your AI makes it, and Given checks it' }], beats: [9, 13, 17, 20], lasts: 54, soon: NOT_YET },
    { id: 'show', say: 'You could draw what you mean.', show: [{ card: 'note', at: 1, says: 'A quick sketch is enough' }, { card: 'app', at: 5, says: 'Your AI makes the real one' }], beats: [5], lasts: 21, soon: NOT_YET },
    { id: 'tell', say: 'Or just say what’s bugging you.', show: [{ card: 'note', at: 1, says: 'You say' }, { card: 'words', at: 5, says: 'Your AI writes the line' }, { card: 'app', at: 10, says: 'And there’s your button. You can always go back' }], beats: [5.5, 11], lasts: 35, soon: NOT_YET },
  ] },
  { name: 'Try it', scenes: [
    { id: 'today', say: 'What can you do with it today?', show: [{ card: 'can', at: 1, says: 'This works' }, { card: 'cant', at: 9, says: 'This doesn’t, yet' }], beats: [], lasts: 38 },
    { id: 'end', say: 'Want to try it?', more: 'You can play with a small app right here. To make your own, install Given. It’s free, but it runs in a terminal, so for now it helps to know a bit about code.', show: [], beats: [], lasts: 29 },
  ] },
]
export const SCENES = CHAPTERS.flatMap((x) => x.scenes)
/** With the numbers that came out of the build, wherever something says `{count}`. */
export const filled = (says: string, from: object) => says.replace(/\{(\w+)\}/g, (_, x: string) => String((from as Record<string, unknown>)[x]))

// The film on how.html. A page that says something, then examples of it, chapter by chapter. What is said about a thing stands above it, and comes when the thing does.
export type Card = 'words' | 'code' | 'app' | 'note' | 'pieces' | 'tries' | 'window' | 'alone' | 'given' | 'loose' | 'exact' | 'means' | 'belongs' | 'hole' | 'tested' | 'setting' | 'sees' | 'begin' | 'without' | 'can' | 'cant'
/** `at`: the second it comes. `then`: what is said about it from a later second on. */
export type Shown = { card: Card; at: number; says: string; then?: [at: number, says: string] }
export type Scene = {
  id: string; say: string; /** Only on a page without anything to look at. */ more?: string; show: Shown[]
  /** The seconds at which something in it happens. */ beats: number[]; lasts: number; /** What Given can't do yet of what is shown, and what to do today. */ soon?: string
}
export const CHAPTERS: { name: string; scenes: Scene[] }[] = [
  { name: 'What it is', scenes: [
    { id: 'what', say: 'With Given, you write an app in plain sentences.', more: 'You write down what it should do, and Given builds the app from that. If you’re a programmer and know Cucumber, it’ll look familiar.', show: [], beats: [], lasts: 9 },
    { id: 'shop', say: 'Here’s one, for a bike shop.', show: [{ card: 'words', at: 1, says: 'Somebody wrote 20 sentences. These are three of them' }, { card: 'app', at: 5.5, says: 'And this is the app they got. Every list and button in it has its own sentence' }], beats: [], lasts: 14 },
    { id: 'limit', say: 'The app does what the sentences say.', show: [{ card: 'words', at: 0, says: 'Three of the 20 sentences', then: [6.5, 'This is the sentence that stops it'] }, { card: 'app', at: 0, says: 'Two bikes are being repaired, and somebody tries to start a third' }], beats: [4.8], lasts: 12 },
  ] },
  { name: 'Why', scenes: [
    { id: 'why', say: 'Why not just ask an AI to build it?', more: 'You can, and the first version comes quickly. It gets hard when you want to change something.', show: [], beats: [], lasts: 8 },
    { id: 'versus', say: 'With Given, you can read what your app does.', show: [{ card: 'alone', at: 1.2, says: 'If you only ask an AI' }, { card: 'given', at: 5.5, says: 'If you use Given' }], beats: [], lasts: 14 },
  ] },
  { name: 'How it works', scenes: [
    { id: 'how', say: 'So how do sentences become an app?', more: 'In four steps.', show: [], beats: [], lasts: 5.5 },
    { id: 'loose', say: '1. You say it your way.', show: [{ card: 'loose', at: 1.2, says: 'You write it in a file, the way you’d say it' }, { card: 'exact', at: 4.2, says: 'You type a short command, and an AI rewrites it so it can only mean one thing' }], beats: [7], lasts: 13 },
    { id: 'means', say: '2. Given works out what it means.', show: [{ card: 'exact', at: 0, says: 'The exact sentence' }, { card: 'means', at: 1.6, says: 'No AI does this part. If Given doesn’t understand a sentence, it tells you' }], beats: [3, 5, 7], lasts: 14 },
    { id: 'hole', say: '3. It looks for what you forgot.', show: [{ card: 'belongs', at: 1, says: 'Suppose this is all you wrote about customers' }, { card: 'hole', at: 4.4, says: 'Given tries things out, and finds a case you didn’t think of' }], beats: [5.8, 7.4, 9.4], lasts: 16 },
    { id: 'code', say: '4. It writes the code, and tests it.', show: [{ card: 'code', at: 1, says: 'The code for that sentence. No AI wrote it, and it’s all in your project' }, { card: 'tested', at: 5, says: 'Then it tries the app in thousands of ways, to see if it does what you wrote' }], beats: [6, 7, 8, 9.4], lasts: 15 },
  ] },
  { name: 'Your AI', scenes: [
    { id: 'where', say: 'Where does the AI come in?', more: 'It helps you find the exact words. If you write those yourself, you don’t need an AI at all.', show: [], beats: [], lasts: 8.5 },
    { id: 'which', say: 'You choose the AI. Given only sends it your sentences.', show: [{ card: 'setting', at: 1.2, says: 'Given uses Claude Code, unless you pick another AI like this' }, { card: 'sees', at: 6.5, says: 'What the AI gets when you ask it for help' }], beats: [], lasts: 15 },
  ] },
  { name: 'Changing it', scenes: [
    { id: 'unsure', say: 'What if something has to change?', more: 'You change that one thing, and the rest stays the same.', show: [], beats: [], lasts: 7 },
    { id: 'change', say: 'You change the sentence.', show: [{ card: 'words', at: 0, says: 'The shop hires somebody, so now it can repair three bikes at once' }, { card: 'app', at: 0, says: 'Two are being repaired', then: [6, 'Now a third one can start'] }], beats: [3, 6], lasts: 12 },
    { id: 'piece', say: 'Only that piece changes.', show: [{ card: 'pieces', at: 1, says: 'This app is 40 files. One of them changes, and the other 39 stay exactly as they are' }, { card: 'app', at: 0, says: 'Given checks the whole app again. What people saved is still there' }], beats: [3], lasts: 10 },
    { id: 'yours', say: 'If you write code, you can change any file yourself.', show: [{ card: 'code', at: 1.2, says: 'From then on the file is yours, and Given won’t write over it' }, { card: 'app', at: 0, says: 'Your app', then: [7, 'If it ever stops doing what your sentences say, Given tells you'] }], beats: [4.4], lasts: 13 },
  ] },
  { name: 'Still to come', scenes: [
    { id: 'next', say: 'What’s still to come?', more: 'You’re about to see three things that don’t work yet, but will.', show: [], beats: [], lasts: 8 },
    { id: 'tries', say: 'Your AI will write code too.', show: [{ card: 'words', at: 0, says: 'Suppose you want something Given can’t make by itself, such as a board with columns' }, { card: 'tries', at: 3.2, says: 'Your AI writes it, Given tests it, and you decide' }], beats: [5.2, 7.8, 10.4, 12.6], lasts: 17, soon: 'Not yet. For now, that takes a programmer.' },
    { id: 'show', say: 'You’ll be able to show it what you mean.', show: [{ card: 'note', at: 1.2, says: 'You make a quick drawing. A screenshot works too' }, { card: 'app', at: 4.8, says: 'Your AI makes it look like that' }], beats: [4.8], lasts: 11, soon: 'Not yet.' },
    { id: 'tell', say: 'And you’ll just say what’s wrong.', show: [{ card: 'note', at: 1.2, says: 'You say' }, { card: 'words', at: 4, says: 'Your AI turns that into an exact sentence' }, { card: 'app', at: 0, says: 'Your app', then: [7.5, 'The button changes. If you liked the old one better, you can have it back'] }], beats: [4.6, 7.5], lasts: 14.5, soon: 'Not yet. For now, a programmer has to change it.' },
  ] },
  { name: 'Starting', scenes: [
    { id: 'today', say: 'What can you make today?', show: [{ card: 'can', at: 1.2, says: 'This works' }, { card: 'cant', at: 6, says: 'This doesn’t work yet' }], beats: [], lasts: 16 },
    { id: 'start', say: 'Can you do this without a programmer?', show: [{ card: 'without', at: 1.2, says: 'To try it, yes' }, { card: 'begin', at: 5.5, says: 'To make your own app, it helps to have one nearby' }], beats: [], lasts: 16 },
    { id: 'end', say: 'You say what it does. Given makes sure it does.', more: 'Given is new, and it’s free.', show: [], beats: [], lasts: 7 },
  ] },
]
export const SCENES = CHAPTERS.flatMap((x) => x.scenes)

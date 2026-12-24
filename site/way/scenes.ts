// The short film on how.html. One idea at a time: what is said, what is on the screen, and when something in it happens.
export type Card = 'words' | 'code' | 'app' | 'note' | 'pieces' | 'tries' | 'window'
export type Scene = { say: string; more: string; show: Card[]; /** Seconds until each next thing in it, and until the next scene. */ beats: number[]; lasts: number; soon?: string }
export const SCENES: Scene[] = [
  { say: 'You say what your app should do.', more: 'If you’ve seen Cucumber, this looks familiar. But there, somebody still has to write the app.', show: ['words'], beats: [0.6, 1.8, 3], lasts: 7 },
  { say: 'Each sentence becomes a small piece of code.', more: 'Press a sentence to see its piece.', show: ['words', 'code'], beats: [2.6, 5.2], lasts: 8.5 },
  { say: 'Together, the pieces are your app.', more: 'This one is for a bike shop.', show: ['words', 'app'], beats: [1.2, 3.2], lasts: 6.5 },
  { say: 'The app keeps to what you said.', more: 'Two bikes are being repaired. Try to start a third.', show: ['words', 'app'], beats: [2.5], lasts: 8 },
  { say: 'For something unusual, your AI writes the piece.', more: 'Given tries it out. If it doesn’t do what you said, it goes back.', show: ['words', 'tries'], beats: [1.4, 3.4, 5.2, 6.8], lasts: 9.5, soon: 'Not built yet' },
  { say: 'You can show it what you mean.', more: 'With a drawing, a screenshot or a rough version you made.', show: ['note', 'app'], beats: [1.8], lasts: 6.5, soon: 'Not built yet' },
  { say: 'Not quite right? Say so.', more: 'Your AI adds a sentence, so it stays that way.', show: ['note', 'words', 'app'], beats: [1.8, 3.4], lasts: 7.5, soon: 'Not built yet' },
  { say: 'Only that piece changes.', more: 'The other 39 stay as they are. And you can always get the old one back.', show: ['pieces', 'app'], beats: [1.2, 3.8, 6], lasts: 8.5, soon: 'Getting the old one back isn’t built yet' },
  { say: 'If you write code, any piece can be yours.', more: 'Change it, and Given leaves it alone. It still checks that your sentences hold.', show: ['code', 'app'], beats: [1.8], lasts: 7.5 },
  { say: 'One project can be several apps.', more: 'They share your sentences, so they always agree.', show: ['words', 'app', 'window'], beats: [1.4], lasts: 7 },
]

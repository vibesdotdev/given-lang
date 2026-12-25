// What the script in the app tells the panel. It comes from the app's page, so the panel believes none of it: it is only shown,
// and only given to the AI as words.
export interface Thing { what: string; text: string }
export interface Pointed { things: Thing[]; where: string; page: string; path: string }
export type FromApp = { given: 'ready' } | { given: 'off' } | ({ given: 'pointed' } & Pointed)
export type ToApp = { given: 'point' } | { given: 'off' } | { given: 'mark'; which: number } | { given: 'again' }

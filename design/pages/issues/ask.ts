// Asking before something is done that can't be undone.
export type Question = { text: string; yes: string; run: () => void }

let hear: (q: Question) => void = (q) => q.run()
export const listens = (run: typeof hear) => { hear = run }
export const ask = (text: string, yes: string, run: () => void) => hear({ text, yes, run })
/** A dialog is open for as long as it is there. */
export const shows = (dialog: HTMLDialogElement) => dialog.showModal()

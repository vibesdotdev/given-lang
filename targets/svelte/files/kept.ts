// What someone typed and didn't save stays when its page is left or its form closed, until it is saved or let go of.

const typed = new Set<() => boolean>()
/** Before the app is closed, the browser asks if any of these has something typed that isn't saved. */
function unsaved(is: () => boolean) {
  if (!typed.size) addEventListener('beforeunload', (e) => { if ([...typed].some((x) => x())) e.preventDefault() })
  typed.add(is)
}
/** One for each thing that such a form is about. `there`: is it still? Nobody can save what is about something gone. */
export function keeps<T extends object>(blank: () => T, there: (about: number) => boolean = () => true) {
  const all = new Map<number, T>()
  if (typeof window !== 'undefined') unsaved(() => [...all].some(([about, x]) => JSON.stringify(x) !== JSON.stringify(blank()) && there(about)))
  return { at: (about: number): T => ({ ...(all.get(about) ?? blank()) }), note: (about: number, now: T) => void all.set(about, now) }
}
/** A dialog is open for as long as it is there. */
export const shows = (dialog: HTMLDialogElement) => dialog.showModal()

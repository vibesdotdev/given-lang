// What a form that opens does, whatever it changes.

/** Opens it over the page, and closes with it. The browser asks before the page is left with something typed that isn't saved. */
export const opens = (unsaved: () => boolean) => (dialog: HTMLDialogElement) => {
  const stay = (event: BeforeUnloadEvent) => { if (unsaved()) event.preventDefault() }
  addEventListener('beforeunload', stay)
  dialog.showModal()
  return () => removeEventListener('beforeunload', stay)
}

// What a form that opens does, whatever it changes.

/** Opens it over the page, and closes with it. The browser asks before the page is left with something typed that isn't saved. */
export function opens(dialog: HTMLDialogElement, unsaved: () => boolean) {
  const stay = (event: BeforeUnloadEvent) => { if (unsaved()) event.preventDefault() }
  addEventListener('beforeunload', stay)
  dialog.showModal()
  return { destroy: () => removeEventListener('beforeunload', stay) }
}

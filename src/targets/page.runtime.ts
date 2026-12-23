// What every page does, whatever it is about.

import { refusal } from './given.runtime'

/** Says why a change was refused. It is put in anew each time, or nobody would hear the same reason twice. */
export function why(place: HTMLElement) {
  return { destroy: refusal.subscribe((text) => place.replaceChildren(...(text ? [text] : []))) }
}

const CONTROLS = 'button, input, select'

/**
 * Pressing "Delete" takes the button away with what it deleted, and a line that moves in a sorted list is let go of.
 * Whoever uses a keyboard would then have to start from the top of the page, so they stay on what moved, and otherwise go
 * on from the same place in the list, or from its heading when it is empty.
 */
export function keepPlace(page: HTMLElement) {
  let was: { control: HTMLElement; item: Element; list: Element; at: number } | undefined
  const note = ({ target }: FocusEvent) => {
    const control = target as HTMLElement
    const item = control.closest('li')
    const list = item?.parentElement
    was = item && list ? { control, item, list, at: [...list.children].indexOf(item) } : undefined
  }
  const watch = new MutationObserver(() => {
    if (!was || document.activeElement !== document.body) return
    const { control, item, list, at } = was
    if (control.isConnected) return control.focus()
    const next = item.isConnected ? item : list.children[Math.min(at, list.children.length - 1)]
    const all = [...(next?.querySelectorAll<HTMLElement>(CONTROLS) ?? [])]
    const heading = list.parentElement?.querySelector<HTMLElement>('h2')
    if (heading) heading.tabIndex = -1
    ;(all.find((x) => x.textContent === control.textContent && x.tagName === control.tagName) ?? all[0] ?? heading)?.focus()
  })
  const leave = () => { was = undefined } // whoever presses somewhere else means to be there
  page.addEventListener('focusin', note)
  addEventListener('pointerdown', leave)
  watch.observe(page, { childList: true, subtree: true })
  return { destroy: () => { page.removeEventListener('focusin', note); removeEventListener('pointerdown', leave); watch.disconnect() } }
}

// What every page does, whatever it is about.

import { refusal } from './logic/given'

/** Says why a change was refused. It is put in anew each time, or nobody would hear the same reason twice. */
export function why(place: HTMLElement) {
  return refusal.subscribe((text) => place.replaceChildren(...(text ? [text] : [])))
}

let days: Intl.DateTimeFormat | undefined
/**
 * A day in the page's language, the way whoever reads it writes one there: 2026-03-02 is 2 Mar 2026 in Britain, and Mar 2, 2026 in America.
 * A server can't know who reads it, so what it writes stays 2026-03-02.
 */
export function inWords(day: string) {
  if (typeof document === 'undefined') return day
  const spoken = document.documentElement.lang || 'en'
  days ??= new Intl.DateTimeFormat(navigator.languages.find((x) => x.split('-')[0] === spoken.split('-')[0]) ?? spoken, { dateStyle: 'medium', timeZone: 'UTC' })
  const at = new Date(`${day}T00:00Z`)
  return Number.isNaN(at.getTime()) ? day : days.format(at)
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
    const item = control.closest('li, tr')
    const list = item?.parentElement
    was = item && list ? { control, item, list, at: [...list.children].indexOf(item) } : undefined
  }
  const watch = new MutationObserver(() => {
    if (!was || document.activeElement !== document.body) return
    const { control, item, list, at } = was
    if (control.isConnected) return control.focus()
    const next = item.isConnected ? item : list.children[Math.min(at, list.children.length - 1)]
    const all = [...(next?.querySelectorAll<HTMLElement>(CONTROLS) ?? [])]
    const heading = list.closest('section')?.querySelector<HTMLElement>('h2, h3')
    if (heading) heading.tabIndex = -1
    ;(all.find((x) => x.textContent === control.textContent && x.tagName === control.tagName) ?? all[0] ?? heading)?.focus()
  })
  const leave = () => { was = undefined } // whoever presses somewhere else means to be there
  page.addEventListener('focusin', note)
  addEventListener('pointerdown', leave)
  watch.observe(page, { childList: true, subtree: true })
  return () => { page.removeEventListener('focusin', note); removeEventListener('pointerdown', leave); watch.disconnect() }
}

/**
 * A header that stays at the top would cover what a link or the Tab key goes to there. How high it is depends on how much of it
 * fits on a line, so the browser is told each time that changes.
 */
export function keepClear(header: HTMLElement) {
  const page = document.documentElement
  const tell = () => { page.style.scrollPaddingTop = getComputedStyle(header).position === 'sticky' ? `${header.offsetHeight + 16}px` : '' }
  const watch = new ResizeObserver(tell)
  watch.observe(header)
  addEventListener('resize', tell)
  return () => { watch.disconnect(); removeEventListener('resize', tell); page.style.scrollPaddingTop = '' }
}

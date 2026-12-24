// What someone can hold, put and press in a part that somebody drew: the same with a mouse, a finger and a keyboard. A part only says which element
// is which thing, with {@attach thing(guest)}, and which is which place, with {@attach place({ chair: 3 })}. What may be done with them is said by
// what is around the part, and so is what then happens.

import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'

type Values = Record<string, any>
type Id = { id: number }
/** `puts`: the fields that change when a thing is put on a place. `adds`: the fields that pressing a place fills in for a new one. */
export type Asks = { puts: string[]; adds: string[]; put(id: number, to: Values): unknown; add(to: Values): unknown }
type Mark = { it: Id } | { to: Values }

const asked = new WeakMap<Element, Asks>()
const marks = new WeakMap<Element, Mark>()
let held: { e: HTMLElement; id: number } | undefined
/** Where a drag began. Kept here, as an element is marked anew each time that what is in it changes, also halfway. */
let drag: { e: HTMLElement; from: [number, number]; moved: boolean; over: boolean } | undefined

const boxOf = (e: Element) => e.closest<HTMLElement>('[data-given-part]')
const asksOf = (e: Element) => { const box = boxOf(e); return box ? asked.get(box) : undefined }
/** A thing that a place is about is given as a whole, and known by its id. */
const plain = (to: Values): Values => Object.fromEntries(Object.entries(to).map(([k, v]) => [k, v && typeof v === 'object' ? (v as Id).id : v]))
const some = (to: Values, fields: string[]): Values => Object.fromEntries(Object.entries(plain(to)).filter(([k]) => fields.includes(k)))

/** For the box around a part. */
export const hands = (asks: Asks): Attachment<HTMLElement> => (box) => { asked.set(box, asks); return () => { asked.delete(box); if (held && box.contains(held.e)) held = undefined } }

function letGo() {
  if (!held) return
  held.e.style.translate = held.e.style.zIndex = ''
  held.e.setAttribute('aria-pressed', 'false')
  boxOf(held.e)?.removeAttribute('data-given-holding')
  held = undefined
}
function pickUp(e: HTMLElement, id: number) {
  letGo()
  held = { e, id }
  e.setAttribute('aria-pressed', 'true')
  boxOf(e)?.setAttribute('data-given-holding', '')
}
/** The place that is under this point of the screen, also when a thing lies on it. */
function placeAt(x: number, y: number, box: Element | null) {
  for (const e of document.elementsFromPoint(x, y)) { const m = marks.get(e); if (m && 'to' in m && boxOf(e) === box) return m.to }
}
async function putOn(to: Values) {
  if (!held) return
  const { e, id } = held
  const box = boxOf(e)
  const asks = asksOf(e)
  const mine = box?.contains(document.activeElement) ?? false
  letGo()
  const what = asks ? some(to, asks.puts) : {}
  if (!asks || !Object.keys(what).length) return
  await asks.put(id, what)
  await tick()
  // It may be drawn anew where it is now, and whoever uses the keyboard goes along with it.
  if (mine && box) [...box.querySelectorAll<HTMLElement>('[data-given-thing]')].find((x) => x.dataset.givenThing === String(id))?.focus({ preventScroll: true })
}
const control = (e: HTMLElement) => { if (e.tabIndex < 0) e.tabIndex = 0; if (!/^(BUTTON|A|INPUT)$/.test(e.tagName) && !e.hasAttribute('role')) e.setAttribute('role', 'button') }
/** Enter and the space bar press what isn't a button by itself. */
const keys = (press: () => void) => (ev: KeyboardEvent) => {
  if (ev.key === 'Escape') return letGo()
  if ((ev.key !== 'Enter' && ev.key !== ' ') || (ev.currentTarget as Element).tagName === 'BUTTON') return
  ev.preventDefault()
  press()
}

/** This element is that thing: what is said in it is said of that one. If things can be put somewhere, it can be picked up. */
export const thing = (it: Id): Attachment<HTMLElement> => (e) => {
  marks.set(e, { it })
  e.dataset.givenThing = String(it.id)
  if (!asksOf(e)?.puts.length && !boxOf(e)?.dataset.givenPuts) return () => { marks.delete(e) }
  control(e)
  e.setAttribute('aria-pressed', String(held?.e === e))
  e.style.touchAction = 'none'
  e.style.cursor = 'grab'
  // Dragging a selected text is something a browser does by itself, and then nobody hears where it ended.
  e.style.userSelect = 'none'
  const theirs = (ev: Event) => ev.preventDefault()
  e.addEventListener('dragstart', theirs)
  const down = (ev: PointerEvent) => { if (ev.button) return; drag = { e, from: [ev.clientX, ev.clientY], moved: false, over: false }; e.setPointerCapture(ev.pointerId) }
  const move = (ev: PointerEvent) => {
    if (drag?.e !== e || drag.over) return
    const [x, y] = [ev.clientX - drag.from[0], ev.clientY - drag.from[1]]
    if (!drag.moved && Math.hypot(x, y) > 4) { drag.moved = true; pickUp(e, it.id) }
    if (drag.moved) { e.style.translate = `${x}px ${y}px`; e.style.zIndex = '9' }
  }
  const up = (ev: PointerEvent) => {
    if (drag?.e !== e || drag.over) return
    drag.over = true
    if (!drag.moved) return
    const to = placeAt(ev.clientX, ev.clientY, boxOf(e))
    if (to) void putOn(to); else letGo()
  }
  const lost = () => { if (drag?.e !== e) return; if (drag.moved && !drag.over) letGo(); drag = undefined }
  const press = () => {
    const was = drag
    drag = undefined
    if (was?.e === e && was.moved) return // that was the end of dragging it
    if (held?.e === e) return letGo()
    // With another one in hand, this is somewhere to put it: where this one is.
    if (held) { const r = e.getBoundingClientRect(); const to = placeAt(r.x + r.width / 2, r.y + r.height / 2, boxOf(e)); if (to) return void putOn(to) }
    pickUp(e, it.id)
  }
  const key = keys(press)
  e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', lost); e.addEventListener('click', press); e.addEventListener('keydown', key)
  return () => {
    marks.delete(e)
    queueMicrotask(() => { if (held?.e === e && !e.isConnected) letGo() })
    e.removeEventListener('dragstart', theirs); e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', lost); e.removeEventListener('click', press); e.removeEventListener('keydown', key)
  }
}

/** This element is that place: what is held is put there, and otherwise pressing it adds one there, as far as the sentences let anyone. */
export const place = (to: Values): Attachment<HTMLElement> => (e) => {
  marks.set(e, { to })
  e.dataset.givenPlace = JSON.stringify(plain(to))
  control(e)
  const press = () => {
    if (held && boxOf(held.e) === boxOf(e)) return void putOn(to)
    const asks = asksOf(e)
    const what = asks ? some(to, asks.adds) : {}
    if (asks && Object.keys(what).length) void asks.add(what)
  }
  const key = keys(press)
  e.addEventListener('click', press); e.addEventListener('keydown', key)
  return () => { marks.delete(e); e.removeEventListener('click', press); e.removeEventListener('keydown', key) }
}

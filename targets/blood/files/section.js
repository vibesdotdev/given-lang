// Puts a section that is written in Blood on a page, whatever that page is written in. The Blood is a function from what there is to see to
// HTML. What someone can do is in that HTML too, as data-, and is asked for here. So neither knows anything of the other.

import module from './made.js'

const language = new Intl.Collator()
let blood
const read = (from, length) => new TextDecoder().decode(new Uint8Array(blood.memory.buffer, from, length))
/** It is given one thing: how two texts come after each other for whoever is reading. */
const given = { env: { given_compare: (a, long, b, too) => language.compare(read(a, long), read(b, too)) } }
const ready = WebAssembly.instantiate(Uint8Array.from(atob(module), (c) => c.charCodeAt(0)), given).then(({ instance }) => { blood = instance.exports; blood.__wasm_call_ctors?.() })

/** The HTML of one of the sections, for all there is to see. */
function drawn(at, view) {
  const said = new TextEncoder().encode(JSON.stringify(view))
  const from = blood.blood_alloc(said.length, 16) >>> 0
  new Uint8Array(blood.memory.buffer, from, said.length).set(said)
  for (let room = 1 << 16; ; ) {
    const to = blood.blood_alloc(room, 16) >>> 0
    const length = blood.section(at, from, said.length, to, room) >>> 0
    const html = length <= room ? read(to, length) : undefined
    blood.blood_free(to, room)
    if (html !== undefined) { blood.blood_free(from, said.length); return html }
    room = length
  }
}

/** A box says again what is so. */
function reset(box) {
  if (box.type === 'checkbox') box.checked = box.defaultChecked
  else if (box.tagName === 'SELECT') box.selectedIndex = Math.max(0, [...box.options].findIndex((o) => o.defaultSelected))
  else box.value = box.defaultValue
}
/** Makes what is there into what should be, and leaves alone what stays the same: nobody loses their place, or what they were typing. */
function become(now, next) {
  const kept = new Map([...now.children].filter((x) => x.dataset.key).map((x) => [x.dataset.key, x]))
  let at = now.firstChild
  for (const y of [...next.childNodes]) {
    const key = y.dataset?.key
    const x = key ? kept.get(key) : at?.dataset?.key ? undefined : at
    if (!x || x.nodeName !== y.nodeName) { now.insertBefore(y, at); continue }
    if (x === at) at = at.nextSibling
    else now.insertBefore(x, at)
    if (x.nodeType !== 1) { if (x.data !== y.data) x.data = y.data; continue }
    if (x.isEqualNode(y)) continue // which the browser sees much sooner than we do, and most of a long list is as it was
    let other = false
    for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) { x.removeAttribute(name); other = true }
    for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) { x.setAttribute(name, value); other = true }
    const chosen = x.tagName === 'SELECT' ? x.value : undefined
    become(x, y)
    if (x.dataset.set && (other || x.tagName === 'SELECT')) reset(x)
    else if (chosen !== undefined && x.value !== chosen) x.value = chosen
  }
  while (at) { const gone = at; at = at.nextSibling; gone.remove() }
}
/** What someone put in a box, by what kind it is. A number that isn't there is nothing, and the browser says so. */
const said = (box) => {
  const { kind } = box.dataset
  return kind === 'flag' ? box.checked : kind === 'number' || kind === 'ref' ? (box.value === '' ? undefined : Number(box.value)) : box.value
}
const boxes = (form) => [...form.querySelectorAll('[data-field]')]
/** What was typed in a form is still there when someone comes back to its page. */
const typed = new Map()

/**
 * Puts section `at` in `place`. `ask` asks for a change and says whether it was made. What this gives back is told all there is to see,
 * each time that is something else, and when the section goes away.
 */
export function section(at, place, ask) {
  let view, last
  const show = () => {
    if (!blood || !view) return
    const html = drawn(at, view)
    if (html === last) return
    const first = last === undefined
    last = html
    const next = document.createElement('template')
    next.innerHTML = html
    become(place, next.content)
    if (first) for (const form of place.querySelectorAll('form[data-add]')) for (const box of boxes(form)) { const was = typed.get(`${at} ${form.dataset.add} ${box.dataset.field}`); if (was !== undefined) { if (box.type === 'checkbox') box.checked = was; else box.value = was } }
  }
  ready.then(show)
  const click = ({ target }) => {
    const button = target.closest?.('button[data-press]')
    if (button) void ask({ do: 'press', button: button.dataset.press, id: button.dataset.id && Number(button.dataset.id) })
  }
  const note = ({ target: box }) => { const form = box.closest('form[data-add]'); if (form) typed.set(`${at} ${form.dataset.add} ${box.dataset.field}`, box.type === 'checkbox' ? box.checked : box.value) }
  const submit = async (event) => {
    const form = event.target
    event.preventDefault()
    if (!(await ask({ do: 'add', set: form.dataset.add, with: Object.fromEntries(boxes(form).map((x) => [x.dataset.field, said(x)])) }))) return
    form.reset()
    for (const box of boxes(form)) typed.delete(`${at} ${form.dataset.add} ${box.dataset.field}`)
  }
  const change = async ({ target: box }) => {
    if (!box.dataset.set) return note({ target: box })
    if (box.reportValidity() && !(await ask({ do: 'set', set: box.dataset.set, id: Number(box.dataset.id), with: { [box.dataset.field]: said(box) } }))) reset(box)
  }
  const does = { click, submit, input: note, change }
  for (const [what, run] of Object.entries(does)) place.addEventListener(what, run)
  return {
    seen(now) { view = now; show() },
    end() { for (const [what, run] of Object.entries(does)) place.removeEventListener(what, run) },
  }
}

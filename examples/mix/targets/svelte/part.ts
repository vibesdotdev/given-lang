// Holds a part of the page that is written in another language. Such a part is a function from what is seen to HTML, and what can be asked for
// is in that HTML: data-ask on a button, a form, or a box. So it needs nothing from the page, and the page nothing from it.

import { ask, seen, type View } from './logic/given'

type Module = { memory: WebAssembly.Memory; blood_alloc(n: number, align: number): number; blood_free(p: number, n: number): void; part(at: number, view: number, viewLength: number, out: number, room: number): number; __wasm_call_ctors?(): void }
const read = (m: Module, from: number, length: number) => new TextDecoder().decode(new Uint8Array(m.memory.buffer, from, length))
let module: Module
const language = new Intl.Collator()
/** What the module is given: how two texts are sorted here, which is something only the browser knows. */
const given = { env: { given_compare: (a: number, al: number, b: number, bl: number) => language.compare(read(module, a, al), read(module, b, bl)) } }
export const loaded = (from: string | BufferSource = '/part.wasm') =>
  (typeof from === 'string' ? WebAssembly.instantiateStreaming(fetch(from), given) : WebAssembly.instantiate(from, given)).then(({ instance }: any) => { module = instance.exports; module.__wasm_call_ctors?.(); return module })
let ready: Promise<Module> | undefined

/** What this part of the page looks like now. */
export function draw(m: Module, at: number, view: Uint8Array): string {
  const from = m.blood_alloc(view.length || 1, 16) >>> 0
  new Uint8Array(m.memory.buffer, from, view.length).set(view)
  for (let room = 16384; ; ) {
    const out = m.blood_alloc(room, 16) >>> 0
    const length = m.part(at, from, view.length, out, room) >>> 0
    const html = length <= room ? read(m, out, length) : undefined
    m.blood_free(out, room)
    if (html !== undefined) { m.blood_free(from, view.length || 1); return html }
    room = length
  }
}

/** Makes one piece of the page into another while keeping what is the same, so that nobody loses their place or what they typed. */
function become(now: Node, next: Node) {
  const [a, b] = [[...now.childNodes], [...next.childNodes]]
  b.forEach((y, i) => {
    const x = a[i]
    if (!x) return now.appendChild(y)
    if (x.nodeName !== y.nodeName || x.nodeType !== 1) { if (!x.isEqualNode(y)) x.replaceWith(y); return }
    const [e, f] = [x as Element, y as Element]
    for (const { name } of [...e.attributes]) if (!f.hasAttribute(name)) e.removeAttribute(name)
    for (const { name, value } of [...f.attributes]) if (e.getAttribute(name) !== value) e.setAttribute(name, value)
    become(e, f)
  })
  a.slice(b.length).forEach((x) => x.remove())
}
/** What was put in, by what kind of thing it is. */
const said = (box: HTMLInputElement | HTMLSelectElement) => {
  const kind = box.dataset.kind
  return kind === 'flag' ? (box as HTMLInputElement).checked : kind === 'number' || kind === 'ref' ? (box.value === '' ? undefined : Number(box.value)) : box.value
}

export function part(place: HTMLElement, at: number) {
  let last = ''
  let stop = () => {}
  const show = (m: Module, view: View) => {
    const html = draw(m, at, new TextEncoder().encode(JSON.stringify(view)))
    if (html === last) return
    last = html
    const next = document.createElement('div')
    next.innerHTML = html
    become(place, next)
  }
  ;(ready ??= loaded()).then((m) => { stop = seen.subscribe((v) => show(m, v)) })
  const click = ({ target }: Event) => { const b = (target as Element).closest<HTMLElement>('button[data-ask]'); if (b) ask(JSON.parse(b.dataset.ask!)) }
  const submit = async (event: Event) => {
    event.preventDefault()
    const form = event.target as HTMLFormElement
    const values = Object.fromEntries([...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]')].map((x) => [x.dataset.field!, said(x)]))
    if ((await ask({ ...JSON.parse(form.dataset.ask!), with: values })).done) form.reset()
  }
  const change = async ({ target }: Event) => {
    const box = target as HTMLInputElement
    if (box.dataset.ask && !(await ask({ ...JSON.parse(box.dataset.ask), with: { [box.dataset.field!]: said(box) } })).done) box.checked = box.defaultChecked
  }
  place.addEventListener('click', click)
  place.addEventListener('submit', submit)
  place.addEventListener('change', change)
  return { destroy: () => stop() }
}

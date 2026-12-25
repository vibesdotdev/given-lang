// Runs in the app's own pages, first of all scripts. It does nothing until the studio asks: then it shows what is under the
// pointer, and tells the studio in plain words what was clicked. The app doesn't notice that click.
import type { FromApp, Pointed, Thing, ToApp } from './pointed.ts'
declare const givenStudio: string[]

const NAMES: Record<string, string> = {
  button: 'button', a: 'link', link: 'link', img: 'picture', svg: 'picture', picture: 'picture', video: 'video', audio: 'sound', canvas: 'drawing', iframe: 'page within the page',
  h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', heading: 'heading',
  textarea: 'field', input: 'field', textbox: 'field', searchbox: 'field', select: 'choice', combobox: 'choice', option: 'choice', checkbox: 'box to tick', switch: 'switch', radio: 'choice', slider: 'slider', progress: 'progress bar', label: 'words at a field',
  li: 'line of a list', listitem: 'line of a list', ul: 'list', ol: 'list', list: 'list', dl: 'list', table: 'table', tr: 'row of a table', row: 'row of a table', td: 'cell of a table', th: 'cell of a table',
  nav: 'menu', navigation: 'menu', menu: 'menu', menuitem: 'part of a menu', tab: 'tab', dialog: 'window', alertdialog: 'window', alert: 'message', status: 'message', form: 'form',
  header: 'top part', banner: 'top part', footer: 'bottom part', aside: 'side part', section: 'part', article: 'part', fieldset: 'part', region: 'part', details: 'part that opens', summary: 'part that opens',
  p: 'text', blockquote: 'text', pre: 'text', code: 'text', time: 'text', strong: 'text', em: 'text', b: 'text', i: 'text', small: 'text',
}
/** What somebody means when they click on a small part of it, such as the icon in a button. */
const WHOLE = 'button, a[href], select, textarea, input, summary, svg, [role=button], [role=link], [role=tab], [role=menuitem], [role=switch], [role=checkbox]'
const AROUND = 'li, tr, table, ul, ol, dl, form, fieldset, dialog, nav, header, footer, aside, section, article, details, [role]'

const short = (s: string | null | undefined, most = 90) => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t.length > most ? `${t.slice(0, most - 1).trim()}…` : t }
const wide = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null }
const parent = (el: Element): Element | null => el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null)

function kind(el: Element): string {
  const role = el.getAttribute('role')?.split(' ')[0] ?? ''
  if (NAMES[role]) return NAMES[role]
  if (el instanceof HTMLInputElement) return /^(button|submit|reset|image)$/.test(el.type) ? 'button' : el.type === 'range' ? 'slider' : (NAMES[el.type] ?? 'field')
  return NAMES[el.localName] ?? ''
}
/** What a person would call it by. Never what was typed in a field. */
function name(el: Element): string {
  const by = el.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' ')
  const said = short(el.getAttribute('aria-label') || by)
  if (said) return said
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    if (el instanceof HTMLInputElement && /^(button|submit|reset)$/.test(el.type)) return short(el.value) || 'Submit'
    return short(el.labels?.[0]?.childNodes.length ? [...el.labels[0].childNodes].filter((n) => !n.contains(el)).map((n) => n.textContent).join(' ') : '') || short(el.getAttribute('placeholder') || el.title)
  }
  if (el instanceof HTMLImageElement) return short(el.alt || el.title)
  if (el.localName === 'svg') return short(el.querySelector('title')?.textContent)
  if (/^(form|fieldset|dialog|section|article|nav|header|footer|aside|ul|ol|dl|table|main|body|div)$/.test(el.localName)) {
    return short(el.querySelector('h1, h2, h3, h4, h5, h6, legend, caption, summary')?.textContent)
  }
  return short((el as HTMLElement).innerText ?? el.textContent) || short((el as HTMLElement).title)
}
function thing(el: Element): Thing {
  const text = name(el) || (kind(el) ? '' : short((el as HTMLElement).innerText))
  return { what: kind(el) || (text && !el.querySelector(AROUND) ? 'text' : 'part'), text }
}

let on = false
let chain: Element[] = []
let marked: Element | null = null

// The mark is in a root of its own, so the app's looks don't get in it and its own don't get out.
let host: HTMLElement | null = null
const box = document.createElement('div'), label = document.createElement('div')
/** One by one and not as a style element, because a strict policy of the app would refuse that. */
const look = (el: HTMLElement, s: Record<string, string>) => { for (const k in s) el.style.setProperty(k, s[k], 'important') }
function mark(el: Element | null) {
  marked = el
  if (!el) { host?.remove(); return }
  if (!host) {
    host = document.createElement('div')
    host.setAttribute('popover', 'manual')
    look(host, { all: 'initial', position: 'fixed', inset: '0', width: '100%', height: '100%', 'pointer-events': 'none', background: 'none', border: '0', overflow: 'hidden', 'z-index': '2147483647' })
    look(box, { position: 'absolute', 'box-sizing': 'border-box', border: '2px solid #0a7a74', 'border-radius': '6px', background: 'rgb(10 122 116 / .1)', 'box-shadow': '0 0 0 2px rgb(255 255 255 / .85)' })
    look(label, { position: 'absolute', font: '500 13px/1.4 system-ui, sans-serif', color: '#fff', background: '#0a5c58', padding: '3px 9px', 'border-radius': '6px', 'max-width': '20rem', 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' })
    label.setAttribute('role', 'status')
    host.attachShadow({ mode: 'closed' }).append(box, label)
  }
  if (!host.isConnected) document.documentElement.append(host)
  // On top of everything, also of a window that the app opened after this.
  try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover() } catch { /* an old browser: then it is only high up */ }
  const t = thing(el)
  label.textContent = t.text ? `${t.what}: ${t.text}` : t.what
  follow()
}
function follow() {
  if (!marked) return
  if (!marked.isConnected) return mark(null)
  const r = marked.getBoundingClientRect()
  const x = Math.max(2, r.left - 4), y = Math.max(2, r.top - 4)
  look(box, { left: `${x}px`, top: `${y}px`, width: `${Math.min(innerWidth - 2, r.right + 4) - x}px`, height: `${Math.min(innerHeight - 2, r.bottom + 4) - y}px` })
  const above = y > 32
  look(label, { left: `${Math.max(2, Math.min(x, innerWidth - label.offsetWidth - 2))}px`, top: `${above ? y - 29 : Math.min(innerHeight - 30, r.bottom + 9)}px` })
}
addEventListener('scroll', follow, { capture: true, passive: true })
addEventListener('resize', follow)

const meant = (el: Element) => el.closest(WHOLE) ?? el
/** The thing itself, and up to three things that it is in. */
function around(el: Element): Element[] {
  const out = [el]
  for (let p = parent(el); p && out.length < 4; p = parent(p)) if (p !== document.body && p !== document.documentElement && p.matches(AROUND) && kind(p) && (name(p) || /^(form|nav|dialog|table)$/.test(p.localName))) out.push(p)
  return out
}
function where(el: Element): string {
  const r = el.getBoundingClientRect()
  const x = (r.left + r.right) / 2 / innerWidth, y = (r.top + r.bottom) / 2 / innerHeight
  const tall = y < 0.33 ? 'at the top' : y > 0.67 ? 'at the bottom' : 'in the middle'
  return r.width > innerWidth * 0.7 || (x >= 0.33 && x <= 0.67) ? tall : `${tall}, on the ${x < 0.33 ? 'left' : 'right'}`
}

const tell = (m: FromApp, to: string) => window.parent.postMessage(m, to)
let studio = ''
function pick(el: Element) {
  chain = around(el)
  stop()
  mark(el)
  tell({ given: 'pointed', things: chain.map(thing), where: where(el), page: short(document.title), path: location.pathname + location.search + location.hash } satisfies { given: 'pointed' } & Pointed, studio)
}

const target = (e: Event) => { const el = e.composedPath()[0]; return el instanceof Element && el !== document.documentElement ? meant(el) : null }
/** Nothing that happens while pointing reaches the app. Also what a browser still makes of the last press, such as the click. */
let quietUntil = 0
function press(e: Event) {
  if (!on && e.timeStamp > quietUntil) return
  e.preventDefault(); e.stopImmediatePropagation()
  if (!on) return
  const el = target(e)
  if (e.type === 'pointermove') { if (el && el !== marked) mark(el) }
  else if (e.type === 'pointerup' && el) { quietUntil = e.timeStamp + 400; pick(el) }
}
const EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu', 'mousemove', 'mouseover', 'mouseout', 'pointerover', 'pointerout', 'submit', 'dragstart']
for (const n of EVENTS) addEventListener(n, press, { capture: true, passive: false })

/** Everything that can be walked to with the keys: what does something, and what says something. */
function stops(): Element[] {
  const all = [...document.querySelectorAll(`${WHOLE}, h1, h2, h3, h4, h5, h6, p, li, img, label, td, th, summary, div, span`)]
  const modal = document.querySelector('dialog:modal')
  return all.filter((el) => (!modal || modal.contains(el)) && meant(el) === el && wide(el) && el.checkVisibility() && (!/^(div|span|li|td|th|label)$/.test(el.localName) || [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim())))
}
addEventListener('keydown', (e) => {
  if (!on) return
  const by = e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : /^Arrow(Down|Right)$/.test(e.key) ? 1 : /^Arrow(Up|Left)$/.test(e.key) ? -1 : 0
  if (!by && !/^(Enter| |Escape)$/.test(e.key)) return
  e.preventDefault(); e.stopImmediatePropagation()
  if (e.key === 'Escape') { stop(); mark(null); return tell({ given: 'off' }, studio) }
  if (!by) { if (marked) { quietUntil = e.timeStamp + 400; pick(marked) } return }
  const all = stops(), i = marked ? all.indexOf(marked) : -1
  const next = all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length]
  next?.scrollIntoView({ block: 'nearest' })
  mark(next ?? null)
}, true)
for (const n of ['keyup', 'keypress']) addEventListener(n, (e) => { if (on || e.timeStamp < quietUntil) { e.preventDefault(); e.stopImmediatePropagation() } }, true)

let cursor = ''
function start() { on = true; mark(null); cursor = document.documentElement.style.cursor; document.documentElement.style.cursor = 'crosshair'; window.focus() }
function stop() { if (on) document.documentElement.style.cursor = cursor; on = false }

if (window.parent !== window) addEventListener('message', (e: MessageEvent<ToApp>) => {
  if (e.source !== window.parent || !givenStudio.includes(e.origin) || typeof e.data?.given !== 'string') return
  e.stopImmediatePropagation()
  studio = e.origin
  if (e.data.given === 'point') start()
  if (e.data.given === 'off') { stop(); mark(null) }
  if (e.data.given === 'mark' && chain[e.data.which]) mark(chain[e.data.which])
  if (e.data.given === 'again') location.reload()
})

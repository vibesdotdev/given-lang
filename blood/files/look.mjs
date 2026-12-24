// Opens a page in a browser, does to it what it is told, and says what a person or a screen reader finds there. It knows nothing of any
// sentence, nor of what the page is made of: the `given` in Blood works out what to do and what should be there. See look.blood, and
// design/targets/looking.md for what a page has to offer. It is plain JavaScript for Node or Bun.

import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import * as module from 'node:module'
import { delimiter, dirname, extname, join, normalize } from 'node:path'

const NEEDS = 'Looking at a page needs Playwright and a browser: npm install playwright && npx playwright install chromium'

/** A package beside the page or wherever this was started, or else among those installed for everyone. */
function installed(name, dir) {
  for (const from of [dir, process.cwd()]) for (let at = from; ; at = dirname(at)) {
    if (existsSync(join(at, 'node_modules', name, 'package.json'))) return join(at, 'node_modules', name)
    if (at === dirname(at)) break
  }
  const shared = [...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p), join(dirname(process.execPath), '../lib/node_modules')]
  return shared.map((p) => join(p, name)).find((p) => existsSync(join(p, 'package.json')))
}

/**
 * Runs in the browser before the page does. What is found is a flat list, in the order it is read: `up` says which one each is in.
 *   text      some words, or a value. A tab is where one element ends and the next begins. `heard`: only a screen reader finds it
 *   heading   with its `level`
 *   list      with the `names` it can be found by: its own, its caption, and the heading before it, which is `by`
 *   row       a line of a list or a table, or an <article>
 *   form      what is filled in and sent together. `loose`: only boxes and buttons that are kept near each other. `open`: a dialog that is open, which comes last wherever it is on the page
 *   part      a named part of the page. header, main and nav are the parts that have a name of their own
 *   tick, choose, type   a box, by what one does with it, with its label in `names`
 *   press     a button. `off`: it can't be pressed now. `sends`: Enter in the form it is in presses it
 *   link      with where it goes in `to`
 *   alert     what is said to whoever is there. With `polite` it can wait, and may be a part of the page as well
 */
function looking() {
  const INPUTS = { checkbox: 'checkbox', radio: 'radio', button: 'button', submit: 'button', reset: 'button', image: 'button' }
  const TAGS = {
    A: (e) => (e.hasAttribute('href') ? 'link' : ''), BUTTON: 'button', SELECT: 'select', TEXTAREA: 'textbox', INPUT: (e) => (e.type === 'hidden' ? 'none' : INPUTS[e.type] ?? 'textbox'),
    H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', UL: 'list', OL: 'list', MENU: 'list', LI: 'listitem', TABLE: 'table', TR: 'row', TH: 'columnheader', TD: 'cell',
    FORM: 'form', NAV: 'navigation', MAIN: 'main', ARTICLE: 'article', ASIDE: 'complementary', DIALOG: 'dialog', SECTION: 'region', FIELDSET: 'group',
    HEADER: (e) => (outer(e, 'main, section, article, nav, aside') ? '' : 'banner'), IMG: 'img', OUTPUT: 'status', PROGRESS: 'meter', METER: 'meter',
  }
  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'OPTION', 'DATALIST', 'IFRAME', 'HEAD', 'TITLE'])
  const CONTROL = 'button, input:not([type=hidden]), select, textarea, a[href], [role=button], [role=checkbox], [role=switch], [role=radio], [role=textbox], [role=spinbutton], [role=combobox]'
  const role = (e) => { const said = e.getAttribute('role')?.trim().split(/\s+/)[0]; if (said) return said; const of = TAGS[e.tagName]; return (typeof of === 'function' ? of(e) : of) ?? '' }
  const parent = (e) => e.assignedSlot ?? e.parentElement ?? (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null)
  const outer = (e, css) => { for (let at = parent(e); at; at = parent(at)) if (at.matches(css)) return at }
  const children = (e) => (e.shadowRoot ? e.shadowRoot.childNodes : e.tagName === 'SLOT' && e.assignedNodes().length ? e.assignedNodes() : e.childNodes)
  /** Every element, also those inside components of the web's own kind. */
  const every = (from, css, out = []) => { for (const e of from.children) { if (e.matches(css)) out.push(e); if (e.shadowRoot) every(e.shadowRoot, css, out); every(e, css, out) } return out }
  const one = (text) => text.replace(/\s+/g, ' ').trim()

  // ---- can it be seen
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })
  const sized = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 }
  /** Kept from the eye, and there for a screen reader: a box of a pixel, something cut to nothing, or moved off the page. */
  function tucked(e) {
    const r = e.getBoundingClientRect()
    const how = getComputedStyle(e)
    if ((r.width <= 1 || r.height <= 1) && how.overflow !== 'visible') return true
    if (/^inset\((50|100)%/.test(how.clipPath) || (how.position === 'absolute' && /^rect\((0px,? ?|1px,? ?){4}\)$/.test(how.clip))) return true
    return r.width > 0 && r.right + scrollX <= 0 && (how.position === 'absolute' || how.position === 'fixed')
  }
  const hiddenFrom = (e) => e.getAttribute('aria-hidden') === 'true' || e.inert
  const seen = (e) => { if (!shown(e) || !sized(e)) return false; for (let at = e; at; at = parent(at)) if (hiddenFrom(at) || tucked(at)) return false; return true }
  /** What a person presses for a box: itself, or its label when the box is only drawn. */
  const pressed = (e) => (seen(e) ? e : [...(e.labels ?? [])].find(seen))

  // ---- what it says
  /** The words in it, `eye` for only those that can be seen. Not what is typed or chosen in a box inside it. */
  function words(e, eye) {
    let out = ''
    for (const n of children(e)) {
      if (n.nodeType === 3) out += n.data
      if (n.nodeType !== 1 || SKIPPED.has(n.tagName) || n.tagName === 'SELECT' || n.tagName === 'TEXTAREA' || hiddenFrom(n)) continue
      if (eye ? !shown(n) || tucked(n) : getComputedStyle(n).display === 'none') continue
      const block = !getComputedStyle(n).display.startsWith('inline')
      const own = role(n) === 'img' || n.tagName === 'svg' ? n.getAttribute('alt') ?? n.getAttribute('aria-label') ?? '' : n.tagName === 'BR' ? ' ' : words(n, eye)
      out += block ? ` ${own} ` : own
    }
    return out
  }
  const byId = (e, key) => (e.getAttribute(key) ?? '').split(/\s+/).map((id) => id && e.getRootNode().getElementById?.(id)).filter((x) => x)
  const clean = (label) => one(label).replace(/\s*\((required|optional)\)$/i, '').replace(/[\s:*]+$/, '')
  /** What a screen reader calls it. A placeholder is gone once someone types, so it is not a name. */
  function named(e) {
    const by = byId(e, 'aria-labelledby').map((x) => one(x.getAttribute('aria-label') ?? words(x))).join(' ').trim()
    return by || one(e.getAttribute('aria-label') ?? '') || one([...(e.labels ?? [])].map((l) => words(l)).join(' ')) || one(e.getAttribute('alt') ?? '')
      || one(words(e.querySelector(':scope > legend, :scope > caption') ?? document.createElement('i'))) || (/^(checkbox|switch|radio|button|link)$/.test(e.getAttribute('role') ?? '') ? one(words(e)) : '') || one(e.getAttribute('title') ?? '')
  }
  /** <time> and <data> say what they mean beside how they put it, as long as the two fit together. */
  function meant(e) {
    const text = one(words(e, true))
    const digits = text.match(/\d+/g) ?? []
    if (e.tagName === 'DATA') return e.value.replace(/\D/g, '') === digits.join('') ? e.value : undefined
    const day = /^(\d{4})-\d\d-(\d\d)$/.exec(e.dateTime)
    return day && digits.some((d) => +d === +day[2]) && !digits.some((d) => d.length === 4 && d !== day[1]) ? e.dateTime : undefined
  }

  /** Everything there is, and the element of each. */
  function read() {
    const all = []
    const elements = []
    const radios = new Set()
    const opened = new Set()
    const modal = over()
    const add = (what, e) => { elements.push(e); return all.push(what) - 1 }
    let title // the heading that is above what comes next
    let words_ // what is being read, until a block ends
    const flush = () => {
      if (!words_) return
      const { text, ...of } = words_
      words_ = undefined
      const said = text.replace(/[^\S\t]+/g, ' ').replace(/ ?\t[ \t]*/g, (x) => (x.includes(' ') ? ' ' : '\t')).replace(/^[ \t]+|[ \t]+$/g, '')
      if (said) add({ k: 'text', up: of.up, text: said, ...(of.heard ? { heard: true } : {}) }, of.nodes)
    }
    const say = (text, node, at) => { if (words_ && (words_.up !== at.up || words_.heard !== at.heard)) flush(); words_ ??= { text: '', up: at.up, heard: at.heard, nodes: [] }; words_.text += text; words_.nodes.push(node) }

    // What isn't in a form is one all the same, if it is boxes and a button that are kept together.
    const together = new Set()
    const inside = 'form, search, dialog, li, tr, article, [role=form], [role=search], [role=dialog], [role=listitem], [role=row], [role=article]'
    const loose = every(document.body, 'button, input, select, textarea, [role=button], [role=textbox], [role=checkbox], [role=switch]').filter((e) => !outer(e, inside) && pressed(e))
    const push = loose.filter((e) => role(e) === 'button')
    for (const box of loose) {
      if (role(box) === 'button') continue
      let at = parent(box)
      while (at && !push.some((b) => at.contains(b))) at = parent(at)
      if (at && !at.matches('body, main, [role=main]')) together.add(at)
    }

    const box = (k, e, up, more) => {
      const label = clean(named(e))
      const off = e.disabled || e.readOnly || e.getAttribute('aria-disabled') === 'true' || e.getAttribute('aria-readonly') === 'true'
      // What can't be changed is only a way to show something.
      if (off) { flush(); return add({ k: 'text', up, text: `${label}\t${k === 'tick' ? (more.on ? 'yes' : 'no') : more.value}` }, [e]) }
      return add({ k, up, names: [label], ...more, ...(e.validity?.valid === false || e.getAttribute('aria-invalid') === 'true' ? { bad: true } : {}) }, e)
    }
    const alike = (e) => (role(e.parentElement) === 'radiogroup' || outer(e, '[role=radiogroup]') || e.tagName !== 'INPUT'
      ? every(outer(e, '[role=radiogroup]') ?? e.parentElement, 'input[type=radio], [role=radio]')
      : e.name ? every(e.form ?? document.body, 'input[type=radio]').filter((x) => x.name === e.name && x.form === e.form) : [e])

    function go(e, at) {
      if (e.nodeType === 3) { if (at.mute) return; if (e.data.trim() ? shown(e.parentElement) : words_) say(e.data, e, at); return }
      if (e.nodeType !== 1 || SKIPPED.has(e.tagName) || hiddenFrom(e)) return
      const how = getComputedStyle(e)
      if (how.display === 'none' || how.opacity === '0' && !e.matches('input')) return
      const what = role(e)
      const { up } = at
      if ((what === 'dialog' || what === 'alertdialog') && !opened.has(e)) { if (shown(e)) opened.add(e); return }
      if (what === 'none' && e.tagName === 'INPUT') return
      // ---- boxes, buttons and what is said
      if (e.matches('input, select, textarea') || ['button', 'checkbox', 'switch', 'textbox', 'searchbox', 'spinbutton', 'radio', 'combobox', 'listbox'].includes(what)) {
        if (!pressed(e)) return
        flush()
        if (what === 'button') {
          const text = one(e.tagName === 'INPUT' ? e.value : words(e, true))
          return void add({ k: 'press', up, text, names: [one(e.getAttribute('aria-label') || byId(e, 'aria-labelledby').length ? named(e) : words(e)) || named(e)], ...(e.disabled || e.getAttribute('aria-disabled') === 'true' ? { off: true } : {}), ...(e.form && e.type === 'submit' ? { sends: true } : {}) }, e)
        }
        if (what === 'checkbox' || what === 'switch') return void box('tick', e, up, { on: e.tagName === 'INPUT' ? e.checked : e.getAttribute('aria-checked') === 'true' })
        if (what === 'radio') {
          if (radios.has(e)) return
          const group = alike(e)
          group.forEach((x) => radios.add(x))
          const on = group.find((x) => (x.tagName === 'INPUT' ? x.checked : x.getAttribute('aria-checked') === 'true'))
          const call = (x) => clean(named(x) || words(x))
          const holder = outer(e, '[role=radiogroup], fieldset')
          return void add({ k: 'choose', up, names: [holder ? clean(named(holder)) : ''], value: on ? call(on) : '', options: group.map(call) }, group)
        }
        if (e.tagName === 'SELECT') return void box('choose', e, up, { value: one(e.selectedOptions[0]?.label ?? ''), options: [...e.options].filter((o) => !o.hidden).map((o) => one(o.label)) })
        return void box(what === 'combobox' || what === 'listbox' ? 'choose' : 'type', e, up, { value: e.value ?? one(words(e)), ...(what === 'combobox' || what === 'listbox' ? { options: [] } : {}) })
      }
      // Nothing to choose from yet is still a box.
      if (what === 'radiogroup' && !every(e, 'input[type=radio], [role=radio]').length) { flush(); return void add({ k: 'choose', up, names: [clean(named(e))], value: '', options: [] }, []) }
      const live = e.getAttribute('aria-live')
      if (what === 'alert' || live === 'assertive') {
        flush()
        const text = one(words(e, true))
        // What is said behind something that has to be closed first reaches nobody.
        if (text && (!modal || holds(modal, e)) && (seen(e) || every(e, '*').some(seen))) add({ k: 'alert', up, text }, e)
        return
      }
      if (what === 'img' || e.tagName === 'svg' || what === 'meter') {
        const text = what === 'meter' ? e.getAttribute('aria-valuetext') ?? e.getAttribute('aria-valuenow') ?? String(e.value ?? '') : named(e)
        if (text && seen(e)) say(`\t${text}\t`, e, at)
        return
      }
      if (e.matches('time[datetime], data[value]') && shown(e)) { const text = meant(e); if (text !== undefined) return say(`\t${text}\t`, e, at) }
      if (e.tagName === 'BR') return void (words_ && say(' ', e, at))
      // The label of a box is said with the box.
      const label = e.tagName === 'LABEL' && e.control && pressed(e.control)

      // ---- what has other things in it
      const next = { ...at, mute: at.mute || !!label }
      if (!at.heard && how.display !== 'contents' && tucked(e)) {
        // Something drawn beside it that a screen reader is not told of, such as a tick beside the word "yes", is seen in its place.
        const drawn = [...(e.parentElement?.children ?? [])].some((x) => x !== e && shown(x) && sized(x) && !tucked(x) && (hiddenFrom(x) || x.tagName === 'svg' || (x.tagName === 'IMG' && !x.alt)))
        if (!drawn) next.heard = true
      }
      const block = !how.display.startsWith('inline') && how.display !== 'contents'
      const into = (k, more = {}) => { flush(); next.up = add({ k, up, ...more }, e) }
      const inner = () => { for (const n of children(e)) go(n, next); if (block || next.up !== up || next.heard !== at.heard) flush(); else if (words_) words_.text += '\t' }
      /** What comes after a line or a part of the page isn't under a heading that is in it. */
      const apart = () => { const was = title; inner(); title = was }
      const names = () => { const own = clean(named(e)); return { names: [...new Set([own, title?.text].filter((x) => x))], ...(title?.at === undefined ? {} : { by: title.at }) } }
      if (block || next.heard !== at.heard) flush()
      else if (words_) words_.text += '\t'

      if (what === 'heading') {
        const text = one(words(e))
        if (!text || !shown(e)) return inner()
        into('heading', { level: +(e.getAttribute('aria-level') ?? (/^H\d$/.test(e.tagName) ? e.tagName[1] : 2)), text, ...(next.heard ? { heard: true } : {}) })
        title = { text, at: next.up }
        return inner()
      }
      // What changes while someone listens, such as a number, is on the page like anything else.
      if (what === 'status' || live === 'polite') { const text = one(words(e, true)); if (text) into('alert', { text, polite: true }); inner(); return flush() }
      if (what === 'link') { into('link', { text: one(words(e)), to: e.getAttribute('href') ?? '', ...(e.getAttribute('aria-current') === 'page' ? { here: true } : {}) }); return inner() }
      if (what === 'list' || what === 'feed') { into('list', names()); next.list = next.up; return apart() }
      if (what === 'table' || what === 'grid' || what === 'treegrid') { into('list', names()); next.list = next.up; next.table = { heads: [] }; return apart() }
      if (what === 'row' && at.table) {
        const cells = [...e.children].map((c) => ({ c, head: role(c) === 'columnheader' && c.getAttribute('scope') !== 'row' && role(c) !== 'rowheader' }))
        if (cells.length && cells.every((x) => x.head)) { let i = 0; for (const { c } of cells) { for (let n = c.colSpan ?? 1; n > 0; n--) at.table.heads[i++] = one(words(c)) } return }
        if (outer(e, 'thead, tfoot, table')?.matches('thead, tfoot')) return inner()
        into('row')
        let i = 0
        const was = title
        for (const { c } of cells) {
          const head = at.table.heads[i]
          i += c.colSpan ?? 1
          if (head) add({ k: 'text', up: next.up, text: head, heard: true }, [])
          go(c, next)
          flush()
        }
        title = was
        return
      }
      if (what === 'listitem' && at.list !== undefined && all[up].k === 'list') { into('row'); next.list = undefined; return apart() }
      if (what === 'article' && at.list === undefined && !at.row) {
        // Articles after one heading are the lines of one list, though nothing holds them together.
        flush()
        const holder = at.cards.find((c) => c.title === title?.at && c.up === up)
        const cards = holder ?? { title: title?.at, up, at: add({ k: 'list', up, names: title ? [title.text] : [], ...(title?.at === undefined ? {} : { by: title.at }) }, e) }
        if (!holder) at.cards.push(cards)
        next.up = add({ k: 'row', up: cards.at, names: [clean(named(e))] }, e)
        next.row = true
        return apart()
      }
      if (what === 'dialog' || what === 'alertdialog' || ((what === 'form' || what === 'search') && !at.opened && every(e, 'input:not([type=hidden]), select, textarea, [role=textbox], [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=spinbutton]').length) || together.has(e)) {
        const { names: called } = names()
        into('form', opened.has(e) ? { open: true } : together.has(e) && what !== 'form' ? { loose: true } : {})
        next.opened = opened.has(e) // a <form> in it is the same one
        const at_ = next.up
        const was = title
        title = undefined
        inner()
        // What opens is only told by a name of its own, and a heading in it isn't one.
        const first = opened.has(e) ? undefined : all.find((x, i) => i > at_ && x.k === 'heading' && x.up === at_)
        all[at_].names = [...new Set([...called, first?.text].filter((x) => x))]
        title = was
        return
      }
      if (what === 'banner' || what === 'main' || what === 'navigation') { into(what === 'banner' ? 'header' : what === 'main' ? 'main' : 'nav', { names: [named(e)] }); return inner() }
      if (['region', 'group', 'complementary', 'tabpanel'].includes(what) && named(e)) {
        into('part', { names: [clean(named(e))] })
        const was = title
        title = { text: clean(named(e)) }
        inner()
        title = was
        return
      }
      return inner()
    }
    go(document.body, { up: -1, heard: false, cards: [] })
    for (const e of opened) { flush(); title = undefined; go(e, { up: -1, heard: false, cards: [] }) }
    flush()
    return { all, elements }
  }

  // ---- where something is, in the words of the page
  const same = (a, b) => a.toLowerCase() === b.toLowerCase()
  /** A button is called this if that is what it says. "Remove Ada" is a good name for the "Remove" button of Ada's line. */
  const calls = (all, k, label, among) => {
    const some = all.map((x, i) => i).filter((i) => all[i].k === k && among(i))
    const exact = some.filter((i) => [all[i].text, ...(all[i].names ?? [])].some((n) => n && same(n, label)))
    return exact.length ? exact : some.filter((i) => (all[i].names ?? []).some((n) => n.toLowerCase().startsWith(`${label.toLowerCase()} `)))
  }
  const BOXES = ['tick', 'choose', 'type']
  const CLOSES = /^(cancel|close|back|discard|dismiss|×)$/i
  /** The button that saves what is open: called that, or the one that sends it, or the only one that doesn't just close it. */
  function saves(all, press, inIt) {
    const of = [...all.keys()].filter((at) => all[at].k === 'press' && inIt(at))
    const rest = of.filter((at) => !all[at].names.some((n) => CLOSES.test(n)))
    return calls(all, 'press', press, inIt)[0] ?? of.find((at) => all[at].sends) ?? (rest.length === 1 ? rest[0] : undefined)
  }
  function find({ list, form, line, press, box, link, to, own, opened, nth = 0 }) {
    const { all, elements } = read()
    const within = (i, k) => { for (let at = all[i].up; at >= 0; at = all[at].up) if (k.includes(all[at].k)) return at; return -1 }
    const boxes = (among) => BOXES.flatMap((k) => calls(all, k, box, among)).sort((a, b) => a - b)
    const called = (k, name) => all.map((x, i) => i).filter((i) => all[i].k === k && all[i].names.some((n) => same(n, name)))
    let i
    if (list !== undefined) {
      const of = called('list', list)[nth]
      const row = all.map((x, at) => at).filter((at) => all[at].k === 'row' && all[at].up === of)[line]
      const inRow = (at) => { for (let u = all[at].up; u >= 0; u = all[u].up) if (u === row) return true; return false }
      i = row === undefined ? undefined : (press !== undefined ? calls(all, 'press', press, inRow) : boxes(inRow))[0]
    } else if (opened) {
      const of = all.findLastIndex((x) => x.k === 'form' && x.open)
      const inIt = (at) => within(at, ['form']) === of
      i = of < 0 ? undefined : press === undefined ? boxes(inIt)[0] : saves(all, press, inIt)
      if (i < 0) i = undefined
    } else if (form !== undefined) {
      const buttons = (f) => all.map((x, at) => at).filter((at) => all[at].k === 'press' && within(at, ['form']) === f)
      const is = (f) => all[f].names.some((n) => same(n, form)) || buttons(f).some((b) => [all[b].text, ...all[b].names].some((n) => same(n, form)))
      const of = all.map((x, at) => at).filter((at) => all[at].k === 'form' && is(at))[nth]
      if (of !== undefined) i = press !== undefined ? calls(all, 'press', press, (at) => within(at, ['form']) === of)[0] ?? buttons(of).at(-1) : boxes((at) => within(at, ['form']) === of)[0]
    } else if (link !== undefined) i = calls(all, 'link', link, (at) => to === undefined || all[at].to === to)[nth]
    else {
      // What the page of something has for that is in no form, and may be kept together.
      const alone = (at) => { for (let u = all[at].up; u >= 0; u = all[u].up) if (all[u].k === 'row' || (all[u].k === 'form' && !(own && all[u].loose))) return false; return true }
      i = (box !== undefined ? boxes(alone) : calls(all, 'press', press, alone))[nth]
    }
    if (i === undefined) throw new Error(`I can't find ${press !== undefined ? `the button "${press}"` : link !== undefined ? `the link "${link}"` : `the box "${box}"`}${list !== undefined ? ` in line ${line + 1} of "${list}"` : form !== undefined ? ` in the form "${form}"` : opened ? ' in the form that opened' : ''}.`)
    return elements[i]
  }
  /** The same, if it can be pressed now. */
  function ready(place) {
    const e = hand(place)
    return e.matches(':disabled') || e.getAttribute('aria-disabled') === 'true' ? undefined : e
  }
  /** What to press for it, or for one of what can be chosen. */
  function hand(place, option, nth) {
    let e = find(place)
    if (Array.isArray(e)) e = e.filter((x) => option === undefined || one(clean(named(x) || words(x))) === clean(option))[nth ?? 0]
    return e && (pressed(e) ?? e)
  }
  function choice(place, option, nth) {
    const e = find(place)
    if (Array.isArray(e)) return -1
    const at = [...(e.options ?? [])].map((o, i) => i).filter((i) => one(e.options[i].label) === option)[nth]
    if (at === undefined) throw new Error(`"${option}" can't be chosen for "${place.box}".`)
    return at
  }

  const on = (place) => { const e = find(place); return e.tagName === 'INPUT' ? e.checked : e.getAttribute('aria-checked') === 'true' }

  // ---- once the page has done what it was asked to
  const known = new WeakSet() // one that is over may still have something to set off
  async function still() {
    for (let i = 0; i < 20; i++) {
      const moving = document.getAnimations().filter((a) => (a.playState === 'running' || !known.has(a)) && a.effect?.getComputedTiming().endTime !== Infinity && !(a instanceof CSSTransition && /color|shadow|outline|fill|stroke/.test(a.transitionProperty)))
      if (!moving.length) return
      for (const a of moving) known.add(a)
      for (const a of moving) try { a.finish() } catch { /* it has no end */ }
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)))
    }
  }
  /** What the page itself has to do. One that never answers is told so, or nobody would know what this waits for. */
  const later = window.setTimeout.bind(window)
  function asked(name, ...what) {
    let over
    const late = new Promise((_, no) => { over = later(() => no(new Error(`window.given.${name} did not answer in 10 seconds.`)), 10_000) })
    return Promise.race([Promise.resolve(window.given[name](...what)), late]).finally(() => clearTimeout(over))
  }
  const trouble = [] // what went wrong in the page's own code. Without an `error` it is a warning, or of another site
  addEventListener('error', (e) => { if (e.error) trouble.push(e.error.message ?? String(e.error)) })
  addEventListener('unhandledrejection', (e) => trouble.push(e.reason?.message ?? String(e.reason)))
  async function see(so) {
    const kept = JSON.stringify((await asked('now'))?.world ?? {}) // as it is now: it may be what the page goes on to change
    await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) })
    await new Promise((r) => later(r)) // a dialog says that it closed a moment after it did
    await still()
    return { page: read().all, path: location.pathname, title: one(document.title), ...(so ? { so: JSON.parse(kept) } : {}), ...(trouble.length ? { trouble: trouble[0].split('\n')[0] } : {}) }
  }
  /** Whether this is told to somebody who doesn't see the page. That may wait until nothing has changed for a moment. */
  async function told(text) {
    for (let i = 0; i < 40; i++) {
      if (read().all.some((x) => x.k === 'alert' && x.text === text)) return true
      await new Promise((r) => later(r, 50))
    }
    return false
  }
  const first = sessionStorage.givenLook ??= location.href // before anybody looked for anything
  /** Steps that need no mouse or keyboard, all at once, as asking a browser anything takes longer than doing it. Stops where the page has to be loaded again. */
  async function steps(all) {
    const saw = []
    for (const [i, [what, ...with_]] of all.entries()) {
      try {
        if (what === 'see') saw.push(await see(...with_))
        else if (what === 'held') saw.push(held())
        else if (what === 'said') saw.push(await told(...with_))
        else if (what === 'afresh') { history.replaceState(history.state, '', new URL(first).pathname === location.pathname ? first : location.pathname); if (window.given.again) await asked('again'); else return { saw, reload: i } }
        else if (what !== 'again') await asked(what, ...with_)
        else if (window.given.again) await asked('again')
        else return { saw, reload: i }
      } catch (e) { return { saw, failed: { at: i, why: trouble[0] ?? e?.message ?? String(e) } } }
    }
    return { saw }
  }

  // ---- where things are
  const boxOf = (e) => {
    const rects = (Array.isArray(e) ? e : [e]).flatMap((n) => {
      if (n.nodeType === 3) { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()] }
      const r = n.getBoundingClientRect()
      return r.width || r.height ? [r] : [...n.children].map((c) => c.getBoundingClientRect())
    }).filter((r) => r.width && r.height)
    if (!rects.length) return [0, 0, 0, 0]
    return [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top)) + scrollY, Math.max(...rects.map((r) => r.right)), Math.max(...rects.map((r) => r.bottom)) + scrollY].map(Math.round)
  }
  const top = (x, y) => { let hit = document.elementFromPoint(x, y); while (hit?.shadowRoot) { const in_ = hit.shadowRoot.elementFromPoint(x, y); if (!in_ || in_ === hit) break; hit = in_ } return hit }
  /** What is over all the rest, which can't be used until it is gone. */
  const over = () => every(document.body, 'dialog, [aria-modal=true]').findLast((e) => shown(e) && (e.matches(':modal') || e.getAttribute('aria-modal') === 'true'))
  /** What has opened, also when the rest can still be used. */
  const front = () => every(document.body, 'dialog, [role=dialog], [role=alertdialog]').findLast(shown)
  const inside = () => { const e = active(); return { closed: !front(), held: !!e && !!(e.matches('dialog, [role=dialog], [role=alertdialog]') || outer(e, 'dialog, [role=dialog], [role=alertdialog]')) } }
  /** The button that closes what is open without saving, if it has one. */
  function out() {
    const { all, elements } = read()
    const of = all.findLastIndex((x) => x.k === 'form' && x.open)
    return elements[all.findIndex((x) => x.k === 'press' && x.up >= of && of >= 0 && !x.sends && x.names.some((n) => CLOSES.test(n)))]
  }
  const paints = (e) => { const { backgroundColor: c, backgroundImage } = getComputedStyle(e); return backgroundImage !== 'none' || !/^rgba|\//.test(c) || +/([\d.]+)\)$/.exec(c)[1] > 0.4 }
  const holds = (e, x) => { for (let at = x; at; at = parent(at)) if (at === e) return true; return false }
  const says = (e) => (one(e.matches('input, select, textarea') ? named(e) : words(e)) || named(e) || e.tagName.toLowerCase()).slice(0, 40)
  /** Where each thing is, as [left, top, right, bottom], and the first that is cut off or has something else on top of it. */
  function measure(opened) {
    if (opened && !front()) return { closed: true }
    const { innerHeight: high } = window
    const wide = document.documentElement.clientWidth
    scrollTo(0, 0)
    const { all, elements } = read()
    // A list or a form is as big as what is drawn around it and its heading, and nothing else.
    const around = (x, e) => {
      const head = x.by === undefined ? undefined : elements[x.by]
      const element = (n) => (n.nodeType === 3 ? n.parentElement : n)
      const mine = (p) => elements.every((o) => [o].flat().map(element).every((n) => !holds(p, n) || holds(e, n) || holds(n, e) || (head && holds(head, n))))
      let at = e
      while (parent(at) && !parent(at).matches('main, [role=main], body') && mine(parent(at))) at = parent(at)
      return head && !holds(at, head) && parent(head) === parent(at) ? [head, at] : [at]
    }
    all.forEach((x, i) => { x.box = boxOf(x.k === 'list' || x.k === 'form' ? around(x, elements[i]) : elements[i]) })

    // What can be read or used has to be whole, and has to be what is there at its spot.
    let cut, covered
    const across = document.documentElement.scrollWidth
    for (const e of every((opened ? front() : over()) ?? document.body, '*')) {
      const control = e.matches(CONTROL)
      const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim())
      if ((!control && !texts.length) || SKIPPED.has(e.tagName) || !seen(e)) continue
      const rects = () => (control ? [...e.getClientRects()] : texts.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()] })).filter((r) => r.width && r.height)
      e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      const parts = rects()
      if (!parts.length || parts.some((r) => r.left < -1 || r.right > wide + 1)) cut ??= says(e)
      for (let up = control ? parent(e) : e; up && up !== document.body; up = parent(up)) {
        const how = getComputedStyle(up)
        if (how.overflow === 'visible' || how.display.startsWith('inline') && how.display === 'inline') continue
        const edge = up.getBoundingClientRect()
        // What can be scrolled to is not cut off, as long as it fits once it is there.
        const along = /auto|scroll/.test(how.overflowX) && up.scrollWidth > up.clientWidth
        const down = /auto|scroll/.test(how.overflowY) && up.scrollHeight > up.clientHeight
        if (parts.some((r) => (along ? r.width > edge.width + 1 : r.left < edge.left - 1 || r.right > edge.right + 1) || (!down && (r.top < edge.top - 1 || r.bottom > edge.bottom + 1)))) cut ??= says(e)
      }
      const line = outer(e, 'li, tr, article, [role=listitem], [role=row], label')
      for (const r of parts) for (const [x, y] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]]) {
        const at = [r.left + r.width * x, r.top + r.height * y]
        if (at[0] < 0 || at[0] > wide || at[1] < 0 || at[1] > high) continue
        const hit = top(...at)
        // Its own words can have something in front of them that is a part of it.
        if (hit === e || (holds(e, hit) && (control || !paints(hit)))) continue
        if (getComputedStyle(e).pointerEvents === 'none' && holds(hit, e)) continue // it lets what holds it be pressed
        const over = hit?.closest('a[href], button, label, input')
        if (!control && line && over && holds(line, over)) continue // the whole line can be pressed
        covered ??= says(e)
      }
    }
    scrollTo(0, 0)

    // At the end of a page that is long enough to scroll.
    let end
    const headers = elements.filter((e, i) => all[i].k === 'header')
    const mains = elements.filter((e, i) => all[i].k === 'main')
    if (headers[0] && mains[0]) {
      const more = document.createElement('div')
      more.style.cssText = 'height: 300vh; grid-column: 1 / -1; flex: none'
      mains[0].append(more)
      scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
      const r = headers[0].getBoundingClientRect()
      const paint = document.createElement('canvas').getContext('2d')
      paint.fillStyle = getComputedStyle(headers[0]).backgroundColor
      paint.fillRect(0, 0, 1, 1)
      const hit = top(wide / 2, r.top + r.height / 2)
      end = { top: Math.round(r.top), seen: !!hit && holds(headers[0], hit), solid: paint.getImageData(0, 0, 1, 1).data[3] === 255 }
      more.remove()
      scrollTo({ top: 0, behavior: 'instant' })
    }
    return { page: all, wide, high, across, headers: headers.length, mains: mains.length, ...(end ? { end } : {}), ...(cut ? { cut } : {}), ...(covered ? { covered } : {}) }
  }

  // ---- colours
  const brush = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const mixed = new Map()
  /** Any colour a stylesheet can say, as red, green and blue up to 255, and how much of it there is up to 1. */
  function rgba(colour) {
    if (!mixed.has(colour)) {
      brush.clearRect(0, 0, 1, 1)
      brush.fillStyle = '#0000'
      brush.fillStyle = colour
      brush.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
      mixed.set(colour, [r, g, b, a / 255])
    }
    return mixed.get(colour)
  }
  const faint = (e, within) => { let out; for (let at = e; at && at !== within; at = parent(at)) if (+getComputedStyle(at).opacity < 1) out = at; return out }
  /** What is seen of these, the lowest first, each {e, c}: whose colour it is, and the colour. What holds them may be see-through as a whole. */
  function blend(layers, within) {
    let out = [0, 0, 0, 0] // each part times how much there is of it
    for (let i = 0; i < layers.length;) {
      const whole = faint(layers[i].e, within)
      let to = i + 1
      let c
      if (whole) {
        while (to < layers.length && layers[to].e && holds(whole, layers[to].e)) to++
        c = blend(layers.slice(i, to), whole).map((v) => v * getComputedStyle(whole).opacity)
      } else { const [r, g, b, a] = layers[i].c; c = [r * a, g * a, b * a, a] }
      out = out.map((v, k) => c[k] + v * (1 - c[3]))
      i = to
    }
    return out
  }
  /** What the browser itself has behind a page, which is dark for one that says it can be. */
  function canvas() {
    const probe = document.createElement('i')
    probe.style.cssText = 'position: fixed; width: 0; height: 0; background: Canvas'
    document.documentElement.append(probe)
    const c = rgba(getComputedStyle(probe).backgroundColor)
    probe.remove()
    return c
  }
  const PICTURES = 'img, svg, video, canvas, picture, iframe, object'
  /** What is behind something at this spot, the lowest first. `own`: with its own colour. `unsure`: a picture or a gradient is there, and those have no one colour. */
  function under(e, x, y, own) {
    const stack = e.getRootNode() === document ? document.elementsFromPoint(x, y) : []
    let below = stack.includes(e) ? stack.slice(stack.indexOf(e)) : []
    if (!below.length) for (let at = e; at; at = parent(at)) below.push(at)
    if (!own) below = below.slice(1)
    const layers = []
    let unsure = false
    let solid = false
    for (const at of below) {
      const how = getComputedStyle(at)
      if ((at.matches(PICTURES) && !holds(at, e)) || (how.backgroundImage !== 'none' && !at.matches('select, input')) || how.mixBlendMode !== 'normal' || how.filter !== 'none' || how.backgroundClip === 'text') unsure = true
      for (const part of ['::before', '::after']) { const p = getComputedStyle(at, part); if (p.content !== 'none' && /absolute|fixed/.test(p.position) && (p.backgroundImage !== 'none' || rgba(p.backgroundColor)[3] > 0)) unsure = true }
      const c = rgba(how.backgroundColor)
      layers.unshift({ e: at, c })
      if (c[3] === 1 && !faint(at)) { solid = true; break }
    }
    if (!solid) {
      // The colour of the whole screen is that of <html> or else of <body>, wherever those end.
      const root = getComputedStyle(document.documentElement)
      const from = rgba(root.backgroundColor)[3] || root.backgroundImage !== 'none' ? root : getComputedStyle(document.body)
      if (from.backgroundImage !== 'none') unsure = true
      layers.unshift({ c: canvas() }, { c: rgba(from.backgroundColor) })
    }
    return { layers, unsure }
  }
  const flat = (c) => c.slice(0, 3).map((v) => Math.min(255, Math.round(v)))
  /** Each of these colours as it is seen over what is below, and that. */
  const against = ({ layers, unsure }, e, some) => ({ on: flat(blend(layers)), inks: some.map((c) => flat(blend([...layers, { e, c }]))), ...(unsure ? { unsure: true } : {}) })
  const shadows = (how) => (how.boxShadow === 'none' ? [] : how.boxShadow.match(/[a-z-]+\([^)]*\)/g) ?? []).map(rgba)
  const SIDES = ['Top', 'Right', 'Bottom', 'Left']
  const borders = (how) => SIDES.filter((s) => parseFloat(how[`border${s}Width`]) > 0 && how[`border${s}Style`] !== 'none').map((s) => rgba(how[`border${s}Color`]))
  /** Nothing is on its way to another colour any more. */
  function settled() { for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) try { a.finish() } catch { /* it has no end */ } }
  const TYPED = 'input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=image], [type=button], [type=submit], [type=reset], [type=file]), textarea'
  /** The colours of everything that has to be read or found, and what is behind it. What is the same twice is said once. */
  function colours(opened) {
    settled()
    const through = document.createElement('style') // what lets a finger through is there for the eye
    through.textContent = '* { pointer-events: auto !important }'
    document.head.append(through)
    const out = new Map()
    const add = (kind, e, large, found) => { const key = JSON.stringify([kind, large, found]); if (!out.has(key)) out.set(key, { kind, says: says(e), ...(large ? { large } : {}), ...found }) }
    // What can't be used now may be hard to read.
    const off = (e) => { const x = e.closest('button, input, select, textarea, label, [aria-disabled]'); return [x, x?.control].some((c) => c?.disabled || c?.getAttribute?.('aria-disabled') === 'true') }
    for (const e of every((opened ? front() : over()) ?? document.body, '*')) {
      if (SKIPPED.has(e.tagName) || !seen(e) || off(e)) continue
      const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim())
      const typed = e.matches(`${TYPED}, select`)
      const bare = e.matches('button, a[href], [role=button]') && !one(words(e, true))
      const how = getComputedStyle(e)
      const drawn = e.matches('input[type=checkbox], input[type=radio]') && how.appearance === 'none'
      if (!texts.length && !typed && !bare && !drawn && !e.matches('input[type=button], input[type=submit], input[type=reset]')) continue
      const place = () => { if (!texts.length) return e.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(texts[0]); return [...r.getClientRects()].find((x) => x.width && x.height) }
      let r = place()
      if (r && (r.top < 0 || r.bottom > innerHeight)) { e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); r = place() }
      if (!r) continue
      const y = r.top + r.height / 2
      const from = r.left + Math.min(2, r.width / 2)
      const size = parseFloat(how.fontSize)
      const large = size >= 24 || (size >= 18.66 && +how.fontWeight >= 700)
      // Words can begin on one colour and end on another.
      if (!bare && !drawn && (texts.length || e.value || e.tagName === 'SELECT')) for (const x of [from, r.right - Math.min(2, r.width / 2)]) add('words', e, large, against(under(e, x, y, true), e, [rgba(how.webkitTextFillColor)]))
      if (typed || drawn) add('edge', e, false, against(under(e, from, y, false), e, [...borders(how), ...shadows(how), rgba(how.backgroundColor)]))
      if (bare) {
        const shapes = every(e, 'path, circle, rect, line, polyline, polygon, ellipse, text, use').filter((s) => { const b = s.getBoundingClientRect(); return b.width || b.height })
        const all = shapes.flatMap((s) => { const { fill, stroke } = getComputedStyle(s); return [fill, stroke] }).filter((c) => c !== 'none' && !c.startsWith('url')).map(rgba)
        if (all.length) add('picture', e, false, against(under(e, from, y, true), e, all))
      }
    }
    through.remove()
    scrollTo({ top: 0, behavior: 'instant' })
    return [...out.values()]
  }

  // ---- the keyboard
  /** Everything the Tab key has to reach, in the order it is read. One of what belongs together is enough: the arrow keys do the rest. */
  function stops() {
    const known = new Set()
    return every(over() ?? document.body, `${CONTROL}, summary`).filter((e) => { // nobody gets to what is behind something open
      if (e.id === 'look-edge' || e.disabled || e.getAttribute('aria-disabled') === 'true' || !e.checkVisibility({ visibilityProperty: true }) || outer(e, '[inert], [aria-hidden=true]')) return false
      if (e.matches('input[type=radio], [role=radio]')) { const group = e.name ? `${e.name} ${every(document.body, 'form').indexOf(e.form)}` : outer(e, '[role=radiogroup]'); if (known.has(group)) return false; known.add(group) }
      return true
    })
  }
  const group = (e) => (e.matches('input[type=radio]') && e.name ? stops().find((x) => x.name === e.name && x.form === e.form) : e.matches('[role=radio]') ? stops().find((x) => outer(x, '[role=radiogroup]') === outer(e, '[role=radiogroup]')) : e)
  const active = () => { let e = document.activeElement; while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement; return e }
  // What could show where the keyboard is. Of these the browser says a colour, and of the rest that something is different is enough.
  const RINGS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'backgroundColor', ...SIDES.map((s) => `border${s}Color`)]
  const OTHERS = ['backgroundImage', 'color', 'textDecorationLine', 'textDecorationThickness', 'opacity', 'transform', 'filter', 'fontWeight', ...SIDES.map((s) => `border${s}Width`)]
  /** How it looks, and its label, what holds it and what is beside it, as each of those may show it. */
  function looks(e) {
    const of = (x, keys, part) => { const how = getComputedStyle(x, part); return part && how.content === 'none' ? '' : keys.map((k) => how[k]).join('|') }
    const near = [e, ...[...(e.labels ?? [])].flatMap((l) => [l, ...every(l, '*')]), ...(parent(e) ? [parent(e), ...parent(e).children] : [])]
    return new Map([...new Set(near)].map((x) => [x, { ring: RINGS.map((k) => getComputedStyle(x)[k]), other: `${of(x, OTHERS)} ${['::before', '::after'].map((p) => of(x, [...RINGS, ...OTHERS], p))} ${seen(x)}` }]))
  }
  let before = new Map()
  /** What shows that the keyboard is here, when that is only a colour: each as `against` says it. None at all if nothing does. */
  function ring(e) {
    settled()
    const was = before.get(e)
    // Where something is typed there is a caret, and the browser marks the part of a date that it is in.
    if (!was || e.matches(TYPED)) return undefined
    const all = []
    for (const [x, { ring: now, other }] of looks(e)) {
      const old = was.get(x)
      if (!old || (old.ring.join() === now.join() && old.other === other)) continue
      const how = getComputedStyle(x)
      const lined = how.outlineStyle !== 'none' && parseFloat(how.outlineWidth) > 0
      if (old.other !== other || (lined && how.outlineStyle === 'auto')) return undefined
      const differs = (k) => old.ring[RINGS.indexOf(k)] !== now[RINGS.indexOf(k)]
      const r = x.getBoundingClientRect()
      const at = [r.left + Math.min(4, r.width / 2), r.top + r.height / 2]
      const inside = lined && parseFloat(how.outlineOffset) < 0
      if (inside) all.push(against(under(x, ...at, true), x, [rgba(how.outlineColor)]))
      const colour = [...(lined && !inside ? [rgba(how.outlineColor)] : []), ...(differs('boxShadow') ? shadows(how) : []), ...(SIDES.some((s) => differs(`border${s}Color`)) ? borders(how) : []), ...(differs('backgroundColor') ? [rgba(how.backgroundColor)] : [])]
      if (colour.length) all.push(against(under(x, ...at, false), x, colour))
    }
    return all
  }
  /** Puts whoever uses the keyboard just before everything, or just after it. Gives how many stops there are. */
  let held_ // where the keyboard was in what is open, and is again after this
  function edge(back) {
    held_ = front() ? active() : undefined
    document.getElementById('look-edge')?.remove()
    const e = Object.assign(document.createElement('button'), { id: 'look-edge' })
    e.style.cssText = 'position: fixed; opacity: 0; width: 1px; height: 1px; min-height: 0; padding: 0; border: 0; pointer-events: none'
    const all = over() ?? document.body
    if (back) all.append(e)
    else all.prepend(e)
    scrollTo({ top: back ? document.documentElement.scrollHeight : 0, behavior: 'instant' })
    e.focus({ preventScroll: true })
    settled()
    before = new Map(every(document.body, `${CONTROL}, summary`).filter((x) => x !== e).map((x) => [x, looks(x)]))
    return stops().length
  }
  /** Which of all that can be used the keyboard is on, and whether that can be seen. */
  function onto() {
    const e = active()
    if (!e || e === document.body || e.id === 'look-edge') return undefined
    const at = stops().indexOf(group(e))
    const it = e.matches('input') ? pressed(e) ?? e : e
    const r = it.getBoundingClientRect()
    // Of a box that is only drawn, the browser brings the real one into view, which is a corner of what there is to see.
    const clear = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7], ...(it === e ? [] : [[0.1, 0.1]])][it === e ? 'every' : 'some'](([x, y]) => { const hit = top(r.left + r.width * x, r.top + r.height * y); return !!hit && (holds(it, hit) || holds(hit.closest('label') ?? it, it)) })
    const shown_ = ring(e)
    return { at, says: says(e), seen: clear, ...(shown_ ? { ring: shown_ } : {}) }
  }
  const leave = () => { document.getElementById('look-edge')?.remove(); scrollTo({ top: 0, behavior: 'instant' }); held_?.focus?.({ preventScroll: true }) }

  /** Once a link has been followed: where that went, and whether it can be seen. */
  async function landed(title) {
    for (let last = -1, same_ = 0; same_ < 3;) { same_ = scrollY === last ? same_ + 1 : 0; last = scrollY; await new Promise((r) => requestAnimationFrame(r)) } // it may go there bit by bit
    const { all, elements } = read()
    const heads = all.map((x, i) => i).filter((i) => all[i].k === 'heading')
    let id = ''
    try { id = decodeURIComponent(location.hash.slice(1)) } catch { /* not a name of anything */ }
    const to = document.querySelector(':target') ?? (id && document.getElementById(id))
    // To the heading itself, to what it is the heading of, or to an empty mark before it.
    const at = !to ? undefined : heads.find((i) => holds(elements[i], to) || holds(to, elements[i]) || (to.compareDocumentPosition(elements[i]) & 4 && !one(words(to))))
    const wanted = at === undefined ? undefined : elements[at]
    if (!wanted) return { to: to ? one(words(to)).slice(0, 40) : '' }
    const r = wanted.getBoundingClientRect()
    return { to: all[at].text, seen: r.top >= 0 && r.bottom <= innerHeight && holds(wanted, top(r.left + 2, r.top + r.height / 2)) }
  }
  let was = 0
  /** Someone is about to follow a link: from how far down. */
  const leaving = () => { was = scrollY }
  const drawn = () => new Promise((r) => requestAnimationFrame(() => later(r)))
  /** Where a link led: how far from the top of the page, and whether the keyboard goes on from its heading. */
  async function arrived() { await drawn(); const e = active(); const h = every(document.body, 'h1, [role=heading][aria-level="1"]').find(shown); return { top: Math.round(scrollY), on: !!e && !!h && e !== document.body && (holds(h, e) || holds(e, h)) } }
  /** Back: how far from where they were, and where the link goes that the keyboard is on. */
  async function returned() { await drawn(); return { off: Math.round(Math.abs(scrollY - was)), on: active()?.closest?.('a[href]')?.getAttribute('href') ?? '' } }
  /** What the keyboard is on, or nothing when it has to start again from the top. */
  const held = () => { const e = active(); return e && e !== document.body ? says(e) : '' }
  return { read, says, steps, ready, hand, choice, on, see, measure, colours, inside, out, edge, onto, leave, landed, held, leaving, arrived, returned }
}

// ---- starting a page

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' }
const HERE = 'http://page.test/'
/** The files of a folder, as they are. */
function handed(dir) {
  return (url) => {
    let path = normalize(join(dir, decodeURIComponent(new URL(url).pathname)))
    if (!path.startsWith(normalize(dir))) return undefined
    if (!existsSync(path) && !extname(path)) path = dir // an address that the page itself knows
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html')
    return existsSync(path) ? { contentType: `${TYPES[extname(path)] ?? 'application/octet-stream'}; charset=utf-8`, body: readFileSync(path) } : undefined
  }
}
const free = () => new Promise((done, not) => { const s = createServer(); s.on('error', not); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })
/** Starts what serves the page, and waits until it answers. Gives where it is, and how to stop it. Its input ends when this does. */
async function started(dir, command, address) {
  const port = String(await free())
  const at = address.replaceAll('«port»', port)
  const [program, ...words] = command.map((w) => w.replaceAll('«port»', port))
  const child = spawn(program === 'node' ? process.execPath : program, words, { cwd: dir, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] })
  let said = ''
  let ended
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (x) => { said = (said + x).slice(-4000) })
  child.on('error', (e) => { ended = e.message })
  child.on('exit', (code) => { ended ??= `it ended with ${code}` })
  const stop = () => { try { if (process.platform === 'win32') child.kill(); else process.kill(-child.pid) } catch { /* it has gone already */ } }
  process.on('exit', stop)
  for (let i = 0; i < 3000 && ended === undefined; i++) {
    try { await fetch(at, { redirect: 'manual' }); return { at, stop } } catch { await new Promise((r) => setTimeout(r, 10)) }
  }
  stop()
  // Of a program that stopped with an error, that is what to say, and not where it was.
  const why = /^\w*Error: (.*)$/m.exec(said)?.[1] ?? said.trim()
  return { why: `The page could not be started with "${command.join(' ')}": ${why || ended || 'it doesn\'t answer'}`, stop }
}

// ---- what is done to it

/** Goes through the whole page with Tab, or back with Shift and Tab. What went wrong first, or nothing. */
async function tabs(tab, back) {
  const rings = []
  const why = (text) => ({ why: text, rings })
  const count = await tab.evaluate((b) => look.edge(b), back)
  let next = back ? count - 1 : 0
  let last = -1
  try {
    for (let i = 0; i < count * 4 + 12; i++) { // a date is several stops
      await tab.keyboard.press(back ? 'Shift+Tab' : 'Tab')
      const now = await tab.evaluate(() => look.onto())
      if (!now) break
      if (now.at < 0 || now.at === last) continue // something that scrolls is a stop as well, and that is fine
      if (now.at !== next) return why(`goes to "${now.says}" out of turn`)
      if (!now.seen) return why(`goes to "${now.says}", which can't be seen then`)
      if (now.ring) rings.push({ says: now.says, all: now.ring })
      last = now.at
      next += back ? -1 : 1
    }
    return why(next === (back ? -1 : count) ? '' : `reaches ${back ? count - 1 - next : next} of the ${count} things that can be used`)
  } finally { await tab.evaluate(() => look.leave()) }
}

const OFFERS = 'The page has no window.given, so there is no way to put it in a situation. It has to have be, now and change.'
async function offered(tab) {
  const has = () => typeof window.given?.be === 'function' && typeof window.given.now === 'function' && typeof window.given.change === 'function'
  if (!(await tab.evaluate(has))) await tab.waitForFunction(has, undefined, { timeout: 5000 }).catch(() => { throw new Error(OFFERS) })
}

const marked = (url) => { url.searchParams.set('given-look', ''); return url.href }
/** The same address again. Whoever followed a link to it doesn't have the mark that Given puts after an address. */
async function reopened(tab) {
  const url = new URL(tab.url())
  if (url.searchParams.has('given-look')) await tab.reload(); else await tab.goto(marked(url))
  await offered(tab)
}

/** A page that is busy forever answers nothing, not even that it is. */
function soon(answer, many = 1) {
  let over
  return Promise.race([answer, new Promise((_, no) => { over = setTimeout(() => no(new Error('The page is busy with something that never ends, and does not answer any more.')), 60_000 + 200 * many) })]).finally(() => clearTimeout(over))
}

/** Each step is a list: what to do, and with what. Says what was seen by each step that looks at something as soon as it is, and stops when one can't be done. */
async function walk(tab, steps, trouble, say) {
  const saw = { push: (...all) => all.forEach((x) => say({ saw: x ?? null })) }
  const hand = async (...what) => {
    const e = (await tab.evaluateHandle((x) => look.hand(...x), what)).asElement()
    if (!e) throw new Error(`I can't find "${what[1] ?? what[0].box ?? what[0].press}".`)
    return e
  }
  const press = async (e, keys, key = 'Enter') => {
    if (keys) { await e.focus(); return tab.keyboard.press(key) }
    try { await e.click() } catch (why) { throw /intercepts pointer events/.test(why.message) ? new Error(`Something is on top of "${await tab.evaluate((x) => look.says(x), e)}".`) : why }
  }
  const ready = async (place) => (await tab.evaluateHandle((p) => look.ready(p), place)).asElement()
  const does = {
    press: async ([place, keys]) => { const e = await ready(place); if (!e) throw new Error(`"${place.press}" can't be pressed.`); await press(e, keys) },
    // A button that can't be pressed is one way to not send something.
    try: async ([place]) => { const e = await ready(place); if (e) await press(e) },
    tick: async ([place, on, keys]) => { const e = await hand(place); if ((await tab.evaluate((p) => look.on(p), place)) !== on) await press(e, keys, 'Space') },
    type: async ([place, text]) => { const e = await hand(place); await e.focus(); await e.fill(text) },
    choose: async ([place, option, nth]) => {
      const at = await tab.evaluate((x) => look.choice(...x), [place, option, nth])
      if (at < 0) return press(await hand(place, option, nth))
      const e = await hand(place)
      await e.focus()
      await e.selectOption({ index: at })
    },
    back: () => tab.goBack(),
    key: ([key]) => tab.keyboard.press(key),
    size: ([width, height]) => tab.setViewportSize({ width, height }),
    measure: async ([opened]) => { await tab.evaluate(() => look.see()); return tab.evaluate((o) => look.measure(o), opened) },
    inside: () => tab.evaluate(() => look.inside()),
    cancel: async ([keys]) => { const e = keys ? undefined : (await tab.evaluateHandle(() => look.out())).asElement(); await (e ? press(e) : tab.keyboard.press('Escape')) },
    scheme: ([colorScheme]) => tab.emulateMedia({ colorScheme }),
    colours: ([opened]) => tab.evaluate((o) => look.colours(o), opened),
    tabs: ([back]) => tabs(tab, back),
    // Another address of the same app, as if someone typed it.
    go: async ([path]) => { await tab.goto(marked(new URL(path, tab.url()))); await offered(tab) },
    reload: () => reopened(tab),
    rest: () => tab.waitForTimeout(500),
    visit: async ([place, keys]) => { const e = await hand(place); await e.scrollIntoViewIfNeeded(); await tab.evaluate(() => look.leaving()); await press(e, keys); await offered(tab); return tab.evaluate(() => look.arrived()) },
    home: async () => { await tab.goBack(); await offered(tab); return tab.evaluate(() => look.returned()) },
    follow: async ([place]) => { await (await hand(place)).click(); return tab.evaluate(() => look.landed()) },
  }
  const looks = ['measure', 'colours', 'tabs', 'follow', 'inside', 'visit', 'home']
  const inside = ['be', 'change', 'again', 'afresh', 'see', 'said', 'held']
  const plain = (why) => why.split('\n')[0].replace(/^[\w.]+: (Error: )?/, '')
  for (let i = 0; i < steps.length; i++) {
    const [what, ...with_] = steps[i]
    try {
      if (!inside.includes(what)) { const said = await soon(does[what](with_)); if (looks.includes(what)) saw.push(said); continue }
      let to = i
      while (to < steps.length && inside.includes(steps[to][0])) to++
      const done = await soon(tab.evaluate((all) => look.steps(all), steps.slice(i, to)), to - i)
      saw.push(...done.saw)
      if (done.failed) return { stopped: { at: i + done.failed.at, why: done.failed.why.split('\n')[0] } }
      if (done.reload !== undefined) { i += done.reload; await reopened(tab) } else i = to - 1
    } catch (e) { return { stopped: { at: i, why: trouble[0] ?? plain(e.message) } } }
  }
  return { done: true }
}

/** One message in, on a line: {dir, start, address, steps}, or {texts} to have these put in the order a browser gives them. What is seen comes out a line
 * at a time, so that whoever reads it can end this at the first thing that is wrong: it ends with its input. */
export async function main() {
  let ends = () => {}
  const text = await new Promise((done) => {
    let all = ''
    process.stdin.setEncoding('utf8').on('data', (part) => { all += part; if (part.includes('\n')) done(all) }).on('end', () => { done(all); ends() })
  })
  const { dir, start, address, steps, texts } = JSON.parse(text)
  const say = (answer) => process.stdout.write(`${JSON.stringify(answer)}\n`)
  if (texts) {
    const { compare } = new Intl.Collator('en-US')
    const all = [...texts].sort(compare)
    return say(texts.map((x) => all.findIndex((y) => compare(x, y) === 0)))
  }
  const playwright = installed('playwright', dir)
  if (!playwright) return say({ needs: NEEDS })
  ends = () => process.exit() // the browser goes with it, and so does what serves the page
  const starting = start.length ? started(dir, start, address) : { at: HERE, stop: () => {} }
  let browser
  try { browser = await module.createRequire(join(dir, 'page.js'))(playwright).chromium.launch() } catch (e) { (await starting).stop(); return say({ needs: `${NEEDS}\n${e.message.split('\n')[0]}` }) }
  const { at, stop, why } = await starting
  try {
    if (why) return say({ needs: why })
    const tab = await (await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' })).newPage()
    const trouble = []
    const broken = [] // the first file that can't be made says more than all that goes wrong without it
    const home = new URL(at).origin
    tab.on('pageerror', (e) => trouble.push(e.message.split('\n')[0]))
    tab.setDefaultTimeout(3000)
    await tab.addInitScript(`window.look = (${looking})()`)
    if (!start.length) {
      const give = handed(dir)
      await tab.route(`${home}/**`, async (r) => { const given = give(r.request().url()); await r.fulfill(given ?? { status: 404 }) })
    }
    const answered = async (r) => {
      const { pathname, origin } = new URL(r.url())
      if (r.status() < 400 || origin !== home || pathname === '/favicon.ico' || !['document', 'script', 'stylesheet'].includes(r.request().resourceType())) return
      broken.push(r.status() < 500 ? `${pathname} is not there` : undefined)
      if (r.status() >= 500) broken[broken.length - 1] = (await r.text().catch(() => '')).split('\n')[0] || `${pathname} can't be given`
    }
    tab.on('response', answered)
    await tab.goto(`${at}${at.includes('?') ? '&' : '?'}given-look`, { waitUntil: 'load', timeout: 30000 })
    let not
    if (!broken.length && !trouble.length) await offered(tab).catch((e) => { not = e.message })
    not = broken.find((x) => x) ?? trouble[0] ?? not
    tab.off('response', answered) // nothing is made anew after this, and there are very many of them
    say(not ? { stopped: { at: 0, why: not } } : await walk(tab, steps, trouble, say))
  } finally {
    await browser.close()
    stop()
    process.stdin.destroy()
  }
}

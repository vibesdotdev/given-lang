// The page that a link opens, and where someone signs up. It has a button, as programs that look at links would use it up otherwise, and it belongs to no app: whatever the
// page is written with, this is the same.

export const PAGE = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in</title>
<style>
  :root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif }
  body { display: grid; place-content: center; min-height: 90vh; margin: 0; padding: 1rem }
  main { width: min(22rem, 100%) }
  h1 { font-size: 1.4rem; overflow-wrap: anywhere }
  form, label { display: grid; gap: .3rem }
  form { gap: 1rem }
  label:has([type=checkbox]) { grid-template-columns: auto 1fr; align-items: center }
  form p { margin: 0 }
  button[type=button] { border: 0; background: none; color: LinkText; font-weight: 400 }
  input, select, button { font: inherit; padding: .5rem .7rem; border: 1px solid GrayText; border-radius: .4rem }
  button { cursor: pointer; font-weight: 600 }
</style>
<main><h1 id="what">Sign in</h1><form id="form" hidden></form><p id="why" role="alert"></p><noscript>This page needs JavaScript.</noscript></main>
<script src="/given/enter.js"></script>
</html>
`
export const LOOKS = `const at = (id) => document.getElementById(id)
const why = at('why'), form = at('form')
const up = location.hash === '#up' // to sign up, which isn't a link that anyone was given
const link = up ? '' : location.hash.slice(1)
history.replaceState(null, '', location.pathname) // so that nobody finds it later in the address bar, or in where the browser has been
addEventListener('hashchange', () => location.reload()) // another link, opened where this one was
const send = async (to, what) => {
  try { return await (await fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) })).json() }
  catch { return { cannot: 'The server can\\u2019t be reached. Try again.' } }
}
const ask = (more) => send('/given/enter', { link, ...more })
const made = (kind, is) => Object.assign(document.createElement(kind), is)
const capital = (x) => x[0].toUpperCase() + x.slice(1)
/** Boxes for these, and how to read what is in them. */
function boxes(fields, must = true) {
  const all = fields.map((f) => {
    const box = f.options ? made('select', {}) : made('input', { type: { flag: 'checkbox', number: 'number', date: 'date', password: 'password' }[f.type] ?? 'text' })
    if (f.fills) box.autocomplete = f.fills
    if (f.type === 'password') box.required = must
    for (const o of f.options ?? []) box.append(made('option', { value: o, textContent: o }))
    const label = made('label', {}), says = f.label ?? capital(f.name)
    f.type === 'flag' ? label.append(box, says) : label.append(says, box)
    form.append(label)
    if (f.type === 'password') {
      const eye = made('input', { type: 'checkbox' }), shows = made('label', {})
      eye.onchange = () => { box.type = eye.checked ? 'text' : 'password' }
      shows.append(eye, 'Show it')
      form.append(shows)
    }
    return [f, box]
  })
  return () => Object.fromEntries(all.map(([f, box]) => [f.name, f.type === 'flag' ? box.checked : f.type === 'number' ? Number(box.value) : box.value]))
}
/** The same for the ways there are to say who you are. Where there are several, one is picked. */
function ways(all, must = true) {
  if (!all?.length) return () => undefined
  let way = all[0], read
  if (all.length > 1) {
    const pick = made('select', {}), label = made('label', {})
    for (const w of all) pick.append(made('option', { value: w.way, textContent: capital(w.way) }))
    label.append('With', pick)
    form.append(label)
    const from = form.childNodes.length
    pick.onchange = () => { way = all[pick.selectedIndex]; while (form.childNodes.length > from) form.lastChild.remove(); read = boxes(way.asks, must) }
  }
  read = boxes(way.asks, must)
  return () => { const said = read(); return must || Object.values(said).some((x) => x) ? { way: way.way, ...said } : undefined }
}
/** Shows a form. What it sends is read when it is sent. */
function shows(title, button, build, go) {
  at('what').textContent = title
  why.textContent = ''
  form.replaceChildren()
  const read = build()
  const b = made('button', { textContent: button })
  form.append(b)
  form.onsubmit = async (e) => {
    e.preventDefault()
    why.textContent = ''
    b.disabled = true
    const is = await go(read())
    if (is.done) return location.replace('/') // which also takes the link out of where the browser has been
    why.textContent = is.refused ?? is.cannot ?? is.failed ?? 'That did not work.'
    b.disabled = false
  }
  form.hidden = false
  form.querySelector('input, select, button').focus()
}
const says = (text) => form.append(made('p', { textContent: text }))
const other = (text, go) => { const b = made('button', { type: 'button', textContent: text }); b.onclick = go; form.append(b) }
ask({ look: true }).then((is) => {
  if (is.cannot) { why.textContent = link ? is.cannot : 'Open the link that you were given once more. It isn\\u2019t kept in the address.'; return }
  if (is.another) return shows(is.old ? 'Choose another way in, ' + is.name : 'Choose how you come back, ' + is.name, 'Save', () => {
    const old = ways(is.old), now = ways(is.another)
    says('You are signed out everywhere else.')
    return () => ({ old: old(), proof: now() })
  }, (what) => send('/given/another', what))
  const joins = (title, button) => shows(title, button, () => {
    const read = boxes(is.up ?? is.first ?? [])
    if (is.chooses && !is.must && !is.up) says('To choose another, type it here. Otherwise leave this empty.')
    const proof = ways(is.chooses, is.must || !!is.up)
    return () => ({ ...((is.up || is.first) && { with: read() }), proof: proof() })
  }, ask)
  const signs = () => { shows('Sign in', 'Sign in', () => { const who = boxes([is.in]), proof = ways(is.asks); return () => ({ who: String(who()[is.in.name]), proof: proof() }) }, ask); if (is.up) other('Sign up instead', ups) }
  const ups = () => { joins('Sign up', 'Sign up'); is.in ? other('Sign in instead', signs) : says('Were you given a link? Then open that instead, as you are here already.') }
  if (is.in && !(up && is.up)) return signs()
  if (is.up) return ups()
  is.first ? joins('You are the first one here', 'Start') : joins('You were invited as ' + is.name, 'Come in as ' + is.name)
})
`

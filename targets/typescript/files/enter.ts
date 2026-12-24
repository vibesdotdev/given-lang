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
  input, select, button { font: inherit; padding: .5rem .7rem; border: 1px solid GrayText; border-radius: .4rem }
  button { cursor: pointer; font-weight: 600 }
</style>
<main><h1 id="what">Sign in</h1><form id="form" hidden></form><p id="why" role="alert"></p><noscript>This page needs JavaScript.</noscript></main>
<script src="/given/enter.js"></script>
</html>
`
export const LOOKS = `const at = (id) => document.getElementById(id)
const why = at('why'), form = at('form')
const link = location.hash.slice(1)
history.replaceState(null, '', location.pathname) // so that nobody finds it later in the address bar, or in where the browser has been
addEventListener('hashchange', () => location.reload()) // another link, opened where this one was
const ask = async (more) => {
  try { return await (await fetch('/given/enter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link, ...more }) })).json() }
  catch { return { cannot: 'The server can\\u2019t be reached. Try again.' } }
}
const made = (kind, is) => Object.assign(document.createElement(kind), is)
const capital = (x) => x[0].toUpperCase() + x.slice(1)
let fields = []
ask({ look: true }).then((is) => {
  if (is.cannot) { why.textContent = link ? is.cannot : 'Open the link that you were given once more. It isn\\u2019t kept in the address.'; return }
  at('what').textContent = is.up ? 'Sign up' : is.first ? 'You are the first one here' : 'You were invited as ' + is.name
  fields = is.up ?? is.first ?? []
  for (const f of fields) {
    const box = f.options ? made('select', {}) : made('input', { type: f.type === 'flag' ? 'checkbox' : f.type === 'number' || f.type === 'date' ? f.type : 'text' })
    box.name = f.name
    for (const o of f.options ?? []) box.append(made('option', { value: o, textContent: o }))
    const label = made('label', {})
    f.type === 'flag' ? label.append(box, capital(f.name)) : label.append(capital(f.name), box)
    form.append(label)
  }
  form.append(made('button', { textContent: is.up ? 'Sign up' : is.first ? 'Start' : 'Come in as ' + is.name }))
  if (is.up) form.append(made('p', { textContent: 'Were you given a link? Then open that instead, as you are here already.' }))
  form.hidden = false
  form.querySelector('input, select, button').focus()
})
form.onsubmit = async (e) => {
  e.preventDefault()
  why.textContent = ''
  const button = form.querySelector('button')
  button.disabled = true
  const said = Object.fromEntries(fields.map((f) => { const box = form.elements.namedItem(f.name); return [f.name, f.type === 'flag' ? box.checked : f.type === 'number' ? Number(box.value) : box.value] }))
  const is = await ask(fields.length ? { with: said } : {})
  if (is.done) return location.replace('/') // which also takes the link out of where the browser has been
  why.textContent = is.refused ?? is.cannot ?? is.failed ?? 'That did not work.'
  button.disabled = false
}
`

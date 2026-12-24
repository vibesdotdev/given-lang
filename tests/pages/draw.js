// Draws part of a page anew, and keeps whoever uses the keyboard where they were: on the same thing, or else on the next, or on the heading.
export function draw(place, html, heading) {
  const on = document.activeElement
  const inside = place.contains(on) && on !== place
  const { key } = on?.dataset ?? {}
  const was = inside ? [...place.querySelectorAll('[data-key]')].indexOf(on) : -1
  place.innerHTML = html
  if (!inside) return
  const all = [...place.querySelectorAll('[data-key]:not(:disabled)')]
  const next = all.find((e) => e.dataset.key === key) ?? all[Math.min(was, all.length - 1)] ?? heading
  if (next === heading && heading.tabIndex < 0) heading.tabIndex = -1
  next.focus()
}
export const safe = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt()};`)

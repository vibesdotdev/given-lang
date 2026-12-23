// These pages are long, so what is in them is beside them, and shows where somebody is.
{
const box = document.querySelector('.contents'), heads = [...document.querySelectorAll('.text h2')]
if (box && heads.length > 3) {
  const list = document.createElement('ul'), links = new Map()
  for (const h of heads) {
    h.id ||= h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const item = document.createElement('li'), link = document.createElement('a')
    link.href = '#' + h.id; link.textContent = h.textContent; item.append(link); list.append(item); links.set(h, link)
  }
  const inner = document.createElement('div'), title = document.createElement('p')
  title.textContent = 'On this page'; inner.append(title, list); box.append(inner)
  const mark = () => { const now = heads.findLast((h) => h.getBoundingClientRect().top < innerHeight / 3) ?? heads[0]; links.forEach((a, h) => a.classList.toggle('here', h === now)) }
  addEventListener('scroll', mark, { passive: true }); mark()
}
}

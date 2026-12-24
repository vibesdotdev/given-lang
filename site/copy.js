// A button on every program that is worth taking along.
for (const pre of document.querySelectorAll('pre:has(code)')) {
  const box = pre.closest('.window') ?? pre, bar = box === pre ? null : box.querySelector('.bar')
  if (box !== pre && !bar) continue
  if (!/^\s*(#|curl|given|bun|cd|cat)/m.test(pre.textContent) || !navigator.clipboard) continue
  if (/^\$/.test(pre.textContent)) continue // what a terminal answered
  const button = document.createElement('button')
  button.type = 'button'; button.className = 'copy'; button.textContent = 'Copy'
  button.addEventListener('click', async () => { await navigator.clipboard.writeText(pre.textContent.trim() + '\n'); button.textContent = 'Copied'; setTimeout(() => { button.textContent = 'Copy' }, 1600) })
  if (box === pre) { const around = document.createElement('div'); around.className = 'copies'; pre.before(around); around.append(pre, button) } else bar.append(button)
}

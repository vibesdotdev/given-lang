// Pages that somebody wrote by hand, in shapes that have nothing to do with what Given writes: tests/pages has one app in five ways, and a page with a form that opens. Each does what
// the sentences say, so each has to pass. Then they are broken, and every time that has to be noticed, in words that say what is wrong.
import { describe, expect, test } from 'bun:test'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { compile } from 'svelte/compiler'
import { givenToo } from './given'
import { dir } from './helpers'

const PAGES = resolve(import.meta.dir, 'pages')
const NODE = (process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p)
const here = NODE.some((p) => existsSync(join(p, 'playwright'))) || existsSync(resolve('node_modules/playwright'))
if (!here && process.env.CI) throw new Error('Looking at a page needs Playwright and a browser: npm install playwright && npx playwright install chromium')

type Change = [string, string | RegExp, string]
/** The page in this folder, ready to be looked at, with some of its files changed. */
async function page(name: string, ...changes: Change[]): Promise<string> {
  const at = dir()
  cpSync(join(PAGES, name), at, { recursive: true })
  for (const f of ['store.js', 'draw.js']) copyFileSync(join(PAGES, f), join(at, f))
  for (const [file, from, to] of changes) {
    const was = readFileSync(join(at, file), 'utf8')
    const now = was.replace(from, to)
    if (now === was) throw new Error(`there is nothing in ${file} to change: ${from}`)
    writeFileSync(join(at, file), now)
  }
  if (name !== 'svelte') return at
  const operations = resolve('node_modules/svelte/src/internal/client/dom/operations.js')
  const built = await Bun.build({ entrypoints: [join(at, 'main.js')], target: 'browser', conditions: ['browser', 'svelte'], plugins: [{ name: 'svelte', setup(b) {
    b.onResolve({ filter: /^svelte($|\/)/ }, (a) => ({ path: Bun.resolveSync(a.path, import.meta.dir).replace('index-server.js', 'index-client.js') }))
    b.onLoad({ filter: /\.svelte$/ }, async (a) => ({ loader: 'js', contents: compile(await Bun.file(a.path).text(), { filename: a.path, generate: 'client', css: 'injected' }).js.code }))
    b.onLoad({ filter: /main\.js$/ }, async (a) => ({ loader: 'js', contents: `import { init_operations } from '${operations}'\ninit_operations()\n${await Bun.file(a.path).text()}` }))
  } }] })
  const out = dir()
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Club</title><body></body><script type="module">${(await built.outputs[0]!.text()).replaceAll('</script', '<\\/script')}</script></html>`)
  return out
}
/** Looks at as many pages at a time as there is room for. The tests go one after the other, so that none has its time taken by waiting for another. */
let room = Math.min(3, Math.max(2, availableParallelism()))
const waiting: (() => void)[] = []
async function look(at: string, app = 'club') {
  if (room > 0) room--; else await new Promise<void>((go) => waiting.push(go))
  try { return await givenToo(['look', join(PAGES, `${app}.given`), at], PAGES) } finally { const next = waiting.shift(); if (next) next(); else room++ }
}

describe.skipIf(!here)('a page written by hand', () => {
  test('each shows and does what the sentences say', async () => {
    const all = await Promise.all(['cards', 'table', 'aria', 'svelte', 'served'].map(async (name) => ({ name, ...(await look(await page(name))) })))
    expect(all.filter((r) => r.code || r.err || !(Number(/, (\d+) of them by hand/.exec(r.out)?.[1]) > 50))).toEqual([])
  }, 900_000)

  // None of these is a mistake, so none may be taken for one.
  const harmless: Record<string, Change[]> = {
    cards: [
      ['index.html', '<h3>${safe(p.name)}</h3>\n    <p>Joined', '<h3><a class="all" href="#player-${p.id}">${safe(p.name)}</a></h3>\n    <p>Joined'], // the name is a link, which the whole card can be pressed for
      ['index.html', '  form > *', '  article { position: relative } .all::after { content: ""; position: absolute; inset: 0 } article button, article label { position: relative; z-index: 1 }\n  form > *'],
      ['index.html', "${p.playing ? `<button data-key=\"rest ${p.id}\">Rest</button>` : ''}", '<button data-key="rest ${p.id}" ${p.playing ? \'\' : \'disabled\'}>Rest</button>'], // it is there, and can't be pressed
      ['index.html', "<b>${p.score.toLocaleString('en-US')}</b>", '<data value="${p.score}">${p.score.toLocaleString(\'de-DE\')}</data>'],
      ['index.html', 'name="team" required', 'name="team"'], // then it is sent, refused, and said why
      ['index.html', '<strong id="many">0</strong>', '<strong><big-number id="many">0</big-number></strong>'], // a component of the web's own kind
      ['index.html', "  const $ =", "  customElements.define('big-number', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<span><slot></slot></span>' } })\n  const $ ="],
      ['index.html', '<h2 id="players">', '<details><summary>What is this?</summary><p>A club of 12 since 1899</p></details>\n  <p>Step 2 of 3</p>\n  <h2 id="players">'],
    ],
    table: [
      ['index.html', '<div class="wide">\n    <table>\n      <caption>Players</caption>', '<article class="wide">\n    <h2>Players</h2><table>'],
      ['index.html', '</table>\n  </div>', '</table>\n  </article>'],
      ['index.html', '<tbody id="active"></tbody>', '<tbody id="active"></tbody><tfoot><tr><td colspan="4">Resting is fine too</td></tr></tfoot>'],
      ['index.html', '<th>Joined<th>Score', '<th><a href="#joined">Joined</a><th><abbr title="points">Score</abbr>'],
      ['index.html', '<option>guest<option>member', '<option>member<option>guest'],
      ['index.html', "$('role').selectedIndex = 0", "$('role').value = 'guest'"],
      ['index.html', "  listen(() => {", "  $('role').value = 'guest'\n  listen(() => {"],
      ['index.html', "<td>${p.role}</td>", '<td><svg role="img" aria-label="${p.role}" width="20" height="20"><circle cx="10" cy="10" r="9" /></svg></td>'], // only a picture, with a name
    ],
  }
  test('cards and a table may also be another way', async () => {
    const all = await Promise.all(Object.entries(harmless).map(async ([name, changes]) => ({ name, ...(await look(await page(name, ...changes))) })))
    expect(all.filter((r) => r.code || r.err)).toEqual([])
  }, 900_000)

  // Colours: each is a style for one page, and what has to be said, or nothing when it can be read.
  const styled = (css: string): Change => ['index.html', '</style>', `${css}\n</style>`]
  const colours: [string, string, RegExp?][] = [
    ['just enough, in many ways', `p { color: #767676 } .badge { background: #fff } h1 { color: #949494; font: 400 24px system-ui } [name=name] { border: 0; border-bottom: 1px solid #666; background: #fff }
      #again:focus { outline: none; box-shadow: 0 0 0 3px #06c } article button:focus { outline: none; text-decoration: underline } button:disabled { color: #ccc }`],
    ['made for the dark as well', ':root { color-scheme: light dark } .badge { color: #000 }'],
    ['white on white', 'article h3 { color: #fff; background: #fff }', /^on a phone, in the light: ".*" can't be read: its contrast with what is behind it is 1\.0 to 1 \(#ffffff on #ffffff\), and large words need 3/m],
    ['a little too pale', '.intro { color: #777 }', /4\.4 to 1 \(#777777 on #ffffff\)/],
    ['large, and still too pale', 'h1 { color: #999; font: 400 24px system-ui }', /"Club" can't be read.* 2\.8 to 1 .*large words need 3/],
    ['see-through', '.intro { opacity: .4 }', /"Everybody plays on Sunday\." can't be read/],
    ['see-through on something see-through', 'main { background: rgb(0 0 0 / .5) } .intro { color: rgb(0 0 0 / .6); font-size: 15px }', /can't be read/],
    ['only bad in the dark', ':root { color-scheme: light dark } .intro { color: #222 } .badge { color: #000 }', /in the dark: "Everybody plays on Sunday\."/],
    ['the dark forgotten for the words', '@media (prefers-color-scheme: dark) { body { background: #111 } .badge { color: #000 } }', /in the dark: ".*" can't be read.*#000000 on #111111/],
    ['new kinds of colours', '.intro { color: oklch(0.9 0.02 100); background: color-mix(in srgb, white 90%, red) }', /can't be read/],
    ['on its way to another colour', '.intro { transition: color 5s; color: #222 } @media (prefers-color-scheme: dark) { .intro { color: #fff } }', /in the dark: .*#ffffff on #ffffff/],
    ['a box without an edge', '[name=name] { border: 0; background: #fff }', /nobody can see where the box "Name" is: .* 1\.0 to 1/],
    ['a box with only a colour', 'body { background: #707070; color: #fff } [name=name] { border: 0; background: #fff } button, select, input, .badge { color: #000 }'],
    ['pale on a wide screen only', '@media (min-width: 800px) { .intro { color: #ddd } }', /^on a desktop.*"Everybody plays on Sunday\." can't be read/m],
    ['only the reason for a refusal is pale', '[role=alert] { color: #ccc; background: #fff }', /, with the (mouse|keyboard), in the light: ".*" can't be read/],
    ['the keyboard hidden', '#again:focus { outline: none }', /nothing shows that the keyboard is on "Start again"/],
    ['the keyboard hardly to be seen', '#again:focus { outline: 2px solid #ddd }', /can't be seen that the keyboard is on "Start again": .* 1\.3 to 1 \(#dddddd on #ffffff\)/],
  ]
  test('words, boxes and the keyboard can be seen, in the light and in the dark', async () => {
    const missed: string[] = []
    await Promise.all(colours.map(async ([what, css, says]) => {
      const r = await look(await page('cards', styled(css)))
      if (says ? r.code === 0 || !says.test(r.err) : r.code !== 0) missed.push(`${what}: ${r.out}${r.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${(r.err || r.out).trim().split('\n').at(-1)}`)
    }))
    expect(missed).toEqual([])
  }, 900_000)
  test('a button that is only a picture can be seen', async () => {
    const drawn = (ink: string): Change => ['index.html', /(<button[^>]*id="again"[^>]*)>[^<]*</, `$1 aria-label="Start again"><svg width="20" height="20"><circle cx="10" cy="10" r="9" fill="${ink}" /></svg><`]
    const [good, pale] = await Promise.all(['#666', '#ddd'].map(async (ink) => look(await page('cards', drawn(ink)))))
    expect(good).toMatchObject({ code: 0, err: '' })
    expect(pale!.err).toMatch(/the picture on "Start again" can't be seen: its contrast is .* a picture that can be pressed needs 3/)
  }, 900_000)
  test('nobody but a person can tell whether words on a picture can be read', async () => {
    const r = await look(await page('cards', styled('.intro { background: linear-gradient(#fff, #000) }')))
    expect(r).toMatchObject({ code: 0, err: '' })
    expect(r.out).toContain('careful There is a picture or a gradient behind "Everybody plays on Sunday.". I can\'t tell')
  }, 900_000)

  // A form that opens over the page to change one of a list, and is no <dialog>.
  test('a form may open in any way that says so', async () => {
    const all = await Promise.all(([[], [
      ['index.html', ' aria-modal="true"', ''],
      ['index.html', '>Save note<', '>Update<'],
      ['index.html', '<h2 id="what">Edit note</h2>', '<p id="what">What should it be?</p>'],
      ['index.html', '<button type="button" id="x" aria-label="Close">×</button>', '<i id="x"></i>'],
      ['index.html', '<button type="button" id="cancel">Cancel</button>', '<i id="cancel"></i>'], // only Escape closes it
    ]] as Change[][]).map(async (changes) => look(await page('opens', ...changes), 'notes')))
    expect(all.filter((r) => r.code || r.err)).toEqual([])
  }, 900_000)
  const opening: [string, string, string, RegExp][] = [
    ['leaves the keyboard behind', "    $('title').focus()\n", '', /the keyboard isn't in it/],
    ['doesn\'t say that it has opened', 'role="dialog" aria-modal="true"', '', /no form is open/],
    ['has no name', ' aria-labelledby="what"', '', /the form that opens has no name/],
    ['saves on Cancel', "$('cancel').onclick = $('x').onclick = close", "$('x').onclick = close; $('cancel').onclick = () => { save(); if (on) close() }", /leaves it without saving, with the mouse: /],
    ['saves with its cross', "$('cancel').onclick = $('x').onclick = close", "$('cancel').onclick = close; $('x').onclick = save", /leaves it without saving, with the other button for that: /],
    ['saves on Escape', "if (e.key === 'Escape') close()", "if (e.key === 'Escape') { save(); if (on) close() }", /leaves it without saving, with Escape: /],
    ['closes though it was refused', 'if (!no) close()', 'close()', /no form is open|nobody is told why/],
    ['is too wide for a phone', 'width: min(100%, 24rem)', 'width: 30rem', /with the form "Change" open: ".*" is cut off/],
    ['always opens the first', 'on = notes.find((n) => n.id === +target.dataset.id)', 'on = target.dataset.id && notes[0]', /the box ".*" should/],
    ['forgets which was chosen', '    document.querySelector(`[value=${on.kind}]`).checked = true\n', '', /the box "Kind" should/],
    ['drops whoever used the keyboard', "; document.querySelector(`[data-id=\"${id}\"]`)?.focus()", '', /keyboard has to start again/],
    ['says why behind it', "$('why').textContent = on ? no : ''; $('told').textContent = on ? '' : no", "$('told').textContent = no", /nobody is told why/],
  ]
  test('a form that opens is caught when it is wrong', async () => {
    const missed: string[] = []
    await Promise.all(opening.map(async ([what, from, to, says]) => {
      const r = await look(await page('opens', ['index.html', from, to]), 'notes')
      if (r.code === 0 || !says.test(r.err)) missed.push(`${what}: ${r.out}${r.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${r.err.trim().split('\n').at(-1)!.slice(-260)}`)
    }))
    expect(missed).toEqual([])
  }, 900_000)

  // What is wrong, in which page, where, and what has to be said about it.
  const mistakes: [string, string, Change, RegExp][] = [
    ['shows another field', 'cards', ['index.html', '"badge">${p.role}', '"badge">${p.score}'], /Role: /],
    ['has the wrong day', 'cards', ['index.html', "day: 'numeric', ", ''], /Joined: \d{4}-/],
    ['shows every date as the same', 'cards', ['index.html', 'datetime="${d}">${new Date(d)', 'datetime="${d}">${new Date(0)'], /Joined: \d{4}-/],
    ['has a total that is another', 'cards', ['index.html', "$('many').textContent = playing().length", "$('many').textContent = world.players.length"], /Playing now: \d/],
    ['shows a number that no sentence has', 'cards', ['index.html', "$('why').replaceChildren(refused)", "$('why').replaceChildren(refused); document.querySelector('.intro').textContent = `Everybody plays on Sunday. ${world.players.length} are coming.`"], /says ".*are coming\.", and no sentence/],
    ['is one off', 'cards', ['index.html', '${p.score.toLocaleString(', '${(p.score + 1).toLocaleString('], /Score: /],
    ['has a card too many', 'cards', ['index.html', "|| '<p>Nobody has joined yet.</p>'", "+ '<article><h3>Somebody</h3></article>'"], /Players should have/],
    ['has a list without a heading', 'cards', ['index.html', '<h2 id="active">Active players</h2>', '<p id="active">Active players</p>'], /no list called "Active players"/],
    ['has a picture and no label', 'cards', ['index.html', '<span class="hidden">Team</span>', ''], /"Team: /],
    ['leaves out one to choose', 'cards', ['index.html', /<label><input type="radio" name="role" value="captain">.*\n/, ''], /"Role" should let someone choose/],
    ['calls a choice something else', 'cards', ['index.html', '> member</label>', '> regular</label>'], /"Role" should let someone choose/],
    ['doesn\'t say why not', 'cards', ['index.html', 'role="alert"', ''], /nobody is told/],
    ['removes the first', 'cards', ['index.html', "'remove') remove(+id)", "'remove') remove(byName(world.players)[0].id)"], /[Pp]layers/],
    ['takes a team nobody chose', 'cards', ['index.html', '<option value="">Pick a team…', '<option value="${world.teams[0]?.id ?? \'\'}">Pick a team…'], /"Team"|no team chosen/],
    ['is too wide for a phone', 'cards', ['index.html', '  form > * { min-width: 0 }\n', ''], /cut off|wider/],
    ['keeps a refused tick', 'cards', ['index.html', '    listen(() => {'.trim(), 'listen(() => { if (refused) return $(\'why\').replaceChildren(refused)'], /should (not )?be ticked/],

    ['has the wrong heads', 'table', ['index.html', '<th>Joined<th>Score', '<th>Score<th>Joined'], /line 1 of Players.*(Joined|Score): /],
    ['sorts by something else', 'table', ['index.html', 'byName(world.players)', 'world.players'], /line \d of Players, it should say/],
    ['shows everybody in both', 'table', ['index.html', "$('active'), playing()", "$('active'), world.players"], /Active players/],
    ['has no label at a box', 'table', ['index.html', '<label for="joined">Joined:</label>', 'Joined:'], /without a label, and none called "Joined"/],
    ['has a label at another box', 'table', ['index.html', /for="name"([^]*?)for="joined"/, 'for="joined"$1for="name"'], /"(Name|Joined)"|name is not empty/],
    ['only hints at what a box is', 'table', ['index.html', '<label for="name">Name:</label> <input id="name">', '<input id="name" placeholder="Name">'], /without a label, and none called "Name"/],
    ['lets everybody rest', 'table', ['index.html', '${p.playing ? `<button data-key="rest ${p.id}">Rest</button>` : \'\'}', '<button data-key="rest ${p.id}">Rest</button>'], /no button "Rest"/],
    ['never lets anyone be added', 'table', ['index.html', "$('add').disabled = !whole", "$('add').disabled = whole"], /Add player/],
    ['takes what isn\'t a number', 'table', ['index.html', "target.setAttribute('aria-invalid', !fine); if (fine) ", ''], /[Ss]core/],
    ['takes away what was typed', 'table', ['index.html', /if \((add\(.*\))\) \{ blank\(\); /, '{ $1; blank(); '], /should have ".*", and has/],
    ['loses a field', 'table', ['index.html', "joined: $('joined').value, ", "joined: '', "], /[Jj]oined/],

    ['can only be used with a mouse', 'aria', ['index.html', "(e.key === 'Enter' && on.role === 'button')", 'false'], /with the keyboard/],
    ['has a button nobody can get to', 'aria', ['index.html', '<div role="button" tabindex="0" id="again">', '<div role="button" id="again">'], /Tab key/],
    ['has a box that never looks ticked', 'aria', ['index.html', 'aria-checked="${p.playing}"', 'aria-checked="false"'], /"Playing" should be ticked/],
    ['is only made to look like a list', 'aria', ['index.html', '<div role="list" id="players">', '<div id="players">'], /no list, table or cards/],
    ['has a heading that only looks like one', 'aria', ['index.html', '<div role="heading" aria-level="1">Club</div>', '<div style="font-size: 2em">Club</div>'], /"Club" as its first heading/],
    ['has no main part', 'aria', ['index.html', '<div role="main">', '<div>'], /one main part/],
    ['adds to the first team', 'aria', ['index.html', "team: +chosen('team').dataset.team", 'team: world.teams[0].id'], /[Tt]eam/],

    ['is drawn over by its own switch', 'svelte', ['Switch.svelte', '.track { width: 2rem;', '.track { position: absolute; inset: 0; width: 6rem;'], /on top of|cut off/],
    ['has a switch that does nothing', 'svelte', ['Switch.svelte', 'await change(to)', ''], /"Playing" should|refused/],
    ['throws', 'svelte', ['Player.svelte', '{#if full}', '{#if full && p.nobody.here}'], /undefined|nobody/],
    ['has them one place off', 'svelte', ['Club.svelte', '{#each now.players as p (p.id)}', '{#each now.players.slice(1) as p (p.id)}'], /Players should have|line 1 of Players/],
    ['hides why behind a fold', 'svelte', ['Club.svelte', 'class="snack"', 'style="height: 0; overflow: hidden"'], /nobody is told/],
    ['drops whoever used the keyboard', 'svelte', ['Player.svelte', /if \(!place.*heading\.focus\(\)/, ''], /keyboard has to start again/],

    ['doesn\'t wait for the answer', 'served', ['club.html', 'if (!refused) form.reset()', 'form.reset()'], /should have ".*", and has/],
    ['shows something else than was sent', 'served', ['serve.mjs', 'add: (x) => add(x)', 'add: (x) => add({ ...x, score: x.score + 1 })'], /[Ss]core/],
    ['can\'t be started', 'served', ['serve.mjs', 'const page =', 'const page = nothing.at.all +'], /could not be started.*nothing is not defined/],
    ['never says that it is done', 'served', ['club.html', '</script>', 'window.given.now = () => new Promise(() => {})\n</script>'], /window\.given\.now did not answer/],
    ['offers no way in', 'served', ['club.html', 'window.given =', 'const mine ='], /window\.given/],
  ]
  for (const name of ['cards', 'table', 'aria', 'svelte', 'served']) test(`${name} is caught when it is wrong`, async () => {
    const missed: string[] = []
    await Promise.all(mistakes.filter((m) => m[1] === name).map(async ([what, , change, says]) => {
      const r = await look(await page(name, change))
      if (r.code === 0 || !says.test(r.err)) missed.push(`${what}: ${r.out}${r.err}`)
      else if (process.env.SHOW) console.log(`${what}: ${r.err.trim().split('\n').at(-1)!.slice(-260)}`)
    }))
    expect(missed).toEqual([])
  }, 900_000) // a busy machine takes its time
})

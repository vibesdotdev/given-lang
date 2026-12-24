// Pages that somebody wrote by hand, in shapes that have nothing to do with what Given writes: tests/pages has one app in five ways. Each does what
// the sentences say, so each has to pass. Then they are broken, and every time that has to be noticed, in words that say what is wrong.
import { describe, expect, test } from 'bun:test'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
const look = async (at: string, text = 'club.given') => givenToo(['look', join(PAGES, text), at], PAGES)

describe.skipIf(!here)('a page written by hand', () => {
  for (const name of ['cards', 'table', 'aria', 'svelte', 'served'])
    test(`${name} shows and does what the sentences say`, async () => {
      const r = await look(await page(name))
      expect(r).toMatchObject({ code: 0, err: '' })
      expect(Number(/, (\d+) of them by hand/.exec(r.out)![1])).toBeGreaterThan(50)
    }, 90_000)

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
  for (const [name, changes] of Object.entries(harmless)) test(`${name} may also be another way`, async () => {
    expect(await look(await page(name, ...changes))).toMatchObject({ code: 0, err: '' })
  }, 90_000)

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
    const left = mistakes.filter((m) => m[1] === name)
    const next = async () => {
      for (let m = left.shift(); m; m = left.shift()) {
        const [what, , change, says] = m
        const r = await look(await page(name, change))
        if (r.code === 0 || !says.test(r.err)) missed.push(`${what}: ${r.out}${r.err}`)
        else if (process.env.SHOW) console.log(`${what}: ${r.err.trim().split('\n').at(-1)!.slice(-260)}`)
      }
    }
    await Promise.all([next(), next(), next()])
    expect(missed).toEqual([])
  }, 900_000) // a busy machine takes its time
})

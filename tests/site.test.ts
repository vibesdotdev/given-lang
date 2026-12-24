// The pages of given.vibes.dev show what `given` answers. Making them asks it, and stops when an answer can't be shown; these
// hold what the pages say about it, so that they can't say what isn't so.
import { beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ink, names } from '../site/ink'
import { make, RULES } from '../site/make'
import { paint } from '../site/paint'
import { piece } from '../site/screen'
import { SCENES } from '../site/way/scenes'
import { STEPS } from '../site/way/steps'
import { copied, given } from './given'

let pages: Record<string, string> = {}
beforeAll(async () => { pages = await make() }, 240_000)

test('the pages, and an app for each program on them', () => {
  expect(Object.keys(pages).filter((x) => !x.includes('/')).sort()).toEqual(['examples.html', 'how.html', 'index.html', 'inside.html', 'screen.html', 'tour.html'])
  const apps = [...`${pages['index.html']}${pages['tour.html']}${pages['examples.html']}${pages['screen.html']}`.matchAll(/<iframe[^>]* src="([^"]+)"/g)].map((x) => x[1]!)
  expect(apps.length).toBe(20) // six of them small, on the front page, and six of the repair shop
  for (const app of apps) expect(Object.keys(pages)).toContain(app)
})

describe('the sheet on the front page', () => {
  const verdicts = () => JSON.parse(/const verdicts = (.*)/.exec(pages['index.html']!)![1]!) as Record<string, string>
  const title = (html: string) => /<h2[^>]*>([^<]*)/.exec(html)![1]
  test('has a hole when somebody arrives: a place that is taken away after someone took it', () => {
    expect(title(verdicts()['110']!)).toBe('Someone signs up, then loses their place')
    expect(verdicts()['110']).toContain('The workshop is cut to 0 places.')
    expect(pages['index.html']).toContain(verdicts()['110']!)
  })
  test('breaks without what each rule is there for, and holds with all three', () => {
    expect(RULES.length).toBe(3)
    expect(title(verdicts()['111']!)).toBe('Nobody loses their place')
    expect(title(verdicts()['101']!)).toBe('Someone is signed up for nothing')
    expect(title(verdicts()['010']!)).toMatch(/^(A full workshop takes one more|Someone signs up, then loses their place)$/)
  })
  test('marks the sentence that stopped being true', () => {
    expect(verdicts()['110']).toContain('data-line="never"')
    expect(verdicts()['101']).toContain('data-line="belongs"')
  })
  test('what is suggested is a rule that somebody can add there', () => {
    for (const [rules, html] of Object.entries(verdicts())) for (const [, add] of html.matchAll(/data-add="(\d)"/g)) expect(rules[Number(add)]).toBe('0')
  })
})

// What is coloured is decided by what the program says, so a name is coloured as what it is, and nothing is lost on the way.
test('colouring a program keeps every word of it, and knows what its names are', () => {
  const text = 'A repair has a stage of waiting, started or ready, and belongs to a customer.', html = ink(text, names(text))
  expect(html.replace(/<[^>]+>/g, '')).toBe(text)
  expect(html).toContain('<span class="prp">stage</span>')
  expect(html).toContain('<span class="num">ready</span>')
  expect(html).toContain('<span class="typ">customer</span>')
})
test('in the documents, sentences become a program, and what is said about code is left whole', () => {
  const html = paint('One:\n\n```\nA tool has a name.\n```\n\n```sh\necho "{{ x }}" # <y>\n```\n')
  expect(html).toContain('<ol class="given">')
  expect(html.replace(/<[^>]+>/g, '')).toContain('echo "{{ x }}" # &#x3C;y>')
  expect(html).toContain('{% raw %}')
})

test('the tour: the promise breaks before there are rules, and everything holds after', () => {
  const [before, after] = [...pages['tour.html']!.matchAll(/<pre[^>]*>([^]*?)<\/pre>/g)].map((x) => x[1]!.replace(/<[^>]+>/g, '')).filter((x) => x.includes('$ given check'))
  expect(before).toContain('BREAKS')
  expect(after).toContain('holds')
  expect(after).not.toContain('BREAKS')
})

describe('from sentence to screen', () => {
  const plain = (html: string) => html.replace(/<[^>]+>/g, '').replaceAll('&#x3C;', '<').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#x26;', '&').replaceAll('&amp;', '&')
  test('all the code there is, line for line, in what given writes now', () => {
    const at = mkdtempSync(join(tmpdir(), 'given-screen-'))
    try {
      copied(resolve(import.meta.dir, '../samples/repairs.given'), join(at, 'repairs.given'))
      expect(given(['build', 'repairs.given', '--to', 'svelte', '--out', '.'], at).code).toBe(0)
      const shown = [...pages['screen.html']!.matchAll(/<b>([^<]*)<\/b><span>lines? (\d+)(?: to (\d+))?<\/span><\/div><pre[^>]*><code>([^]*?)<\/code>/g)]
      expect(shown.length).toBe(10)
      for (const [, file, from, to = from, code] of shown) {
        const lines = readFileSync(join(at, file!), 'utf8').split('\n').slice(Number(from) - 1, Number(to))
        expect(plain(code!).split('\n').map((x) => x.trim())).toEqual(lines.map((x) => x.trim()))
      }
    } finally { rmSync(at, { recursive: true, force: true }) }
  })
  test('code that is not there stops the page from being made', () => {
    expect(() => piece('App.svelte', '<main>\n</main>', '<header', '</header>')).toThrow('App.svelte was expected')
  })
  test('what was changed by hand is left alone when it is built again', () => {
    expect(pages['screen.html']).toContain('left alone page.css')
    expect(pages['screen.html']).toContain('left alone WaitingRepairs.svelte')
  })
  test('the three looks keep their repairs in one place, and all hold the rules', () => {
    for (const look of ['plain', 'css', 'board']) {
      expect(pages[`site/apps/shop-${look}.html`]).toContain("localStorage.getItem('given:shop:db')")
      expect(pages[`site/apps/shop-${look}.html`]).toContain("There can't be more than 2 repairs in progress.")
    }
  })
})

describe('the walk through the bike shop', () => {
  const page = () => pages['inside.html']!
  type Shown = { files: Record<string, string>; runs: Record<string, { out: string; sketch?: true; marks: Record<string, string>; lines: Record<string, unknown>; files: Record<string, string> }> }
  const shown = () => JSON.parse(pages['site/inside.json']!) as Shown
  test('can be read before any script has run', () => {
    expect(page()).toContain('This is your project')
    expect(page()).toContain('Never allow')
  })
  test('everything that a step opens is there', () => {
    const { files, runs } = shown(), lines = JSON.parse(/id="way-says">([^]*?)<\/script>/.exec(page())![1]!).lines
    for (const v of STEPS.flatMap((x) => x.views)) {
      if (v.app) { expect(Object.keys(pages)).toContain(`site/apps/bike-${v.app}.html`); continue }
      if (v.run) expect(Object.keys(runs)).toContain(v.run)
      const run = v.run ? runs[v.run]! : undefined, there = { ...lines, ...run?.lines }
      if (v.line) expect(there[v.file].find((l: { n: number }) => l.n === v.line)?.kind).toBeTruthy()
      else expect(Boolean(there[v.file] ?? run?.files[v.file] ?? files[v.file])).toBe(true)
    }
  })
  test('what it says about changing things is what happened', () => {
    const { runs } = shown()
    const many = JSON.parse(/id="way-says">([^]*?)<\/script>/.exec(page())![1]!).count
    expect(JSON.stringify([STEPS, SCENES])).not.toMatch(/\d+ (small )?files/) // {count} gets the number that it is
    expect(runs.again!.out).toContain(`0 written, ${many} unchanged`)
    expect(runs.reworded!.out).toContain(`0 written, ${many} unchanged`)
    expect(runs.three!.out).toContain(`1 written, ${many - 1} unchanged`)
    expect(runs.three!.marks).toEqual({ 'shop.given': 'changed', 'out/desk/typescript/rules/shop-s007.ts': 'changed' })
    expect(runs.edited!.marks).toEqual({ 'out/desk/svelte/RepairsToCollect.svelte': 'yours' })
    expect(runs.edited!.out).toContain('it was edited by hand')
    expect(runs.broken!.out).toContain("don't do what the sentences say")
    for (const x of ['no-limit', 'no-follow']) expect(runs[x]!.out).toContain('BREAKS')
  })
  test('what can\'t be done yet says so', () => {
    const { runs } = shown()
    expect(Object.keys(runs).filter((x) => runs[x]!.sketch).sort()).toEqual(['ai', 'asked', 'back', 'how', 'mine', 'online', 'refer'])
  })
})

describe('the film about how it works', () => {
  test('says one thing at a time, and compares with something else once', () => {
    for (const x of SCENES) {
      expect(x.say.length).toBeLessThan(65); expect(Boolean(x.more)).toBe(!x.show.length); expect(x.show.length).toBeLessThan(4)
      for (const y of x.show) { expect(y.says.length).toBeLessThan(70); expect(y.at).toBeLessThan(x.lasts - 6) }
      // Long enough for somebody who reads a hundred words a minute, before it goes on by itself.
      expect([x.say, x.more, x.soon, ...x.show.map((y) => y.says)].join(' ').split(' ').length * 0.6).toBeLessThan(x.lasts)
      expect(Math.max(0, ...x.beats)).toBeLessThan(x.lasts - 3)
    }
    expect(JSON.stringify(SCENES).match(/Cucumber/g)).toHaveLength(1)
  })
  test('has the code that was made of the sentences, and is there without a script too', () => {
    const { told } = JSON.parse(/id="film-says">([^]*?)<\/script>/.exec(pages['how.html']!)![1]!)
    expect(told.lines).toHaveLength(4) // the whole app is on the screen
    expect(told.code).toContain('atMost'); expect(told.refusal).toBe('There can’t be more than 4 guests.')
    expect(told.forgot).toBe(true)
    expect(told.instead).toContain('statement')
    expect(told.mine).toContain('Who’s coming')
    expect(pages['how.html']!).toContain(`Only ${told.changed} of the app’s ${told.count} files changed`); expect(told.changed).toBeLessThan(4)
    for (const x of SCENES) expect(pages['how.html']!).toContain(x.say)
  })
})

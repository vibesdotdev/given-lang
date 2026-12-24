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
import { BOARD, how } from '../site/way/say'
import { copied, given } from './given'

let pages: Record<string, string> = {}
beforeAll(async () => { pages = await make() }, 120_000)

test('the pages, and an app for each program on them', () => {
  expect(Object.keys(pages).filter((x) => !x.includes('/')).sort()).toEqual(['examples.html', 'how.html', 'index.html', 'screen.html', 'tour.html'])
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

describe('from your words to an app', () => {
  const page = () => pages['how.html']!
  test('can be read before any script has run', () => {
    for (const p of how().parts) expect(page()).toContain(p.words.en.replace('#', '3'))
    expect(page()).toContain('A model of where Given is going.')
  })
  test('shows what is answered about its rules, and these hold', () => {
    expect(page()).toContain('There are never more than 3 tasks with stage equals "doing" per person.')
    expect(page()).not.toMatch(/BREAKS|GAVE UP/)
  })
  test('what it says a part means is a sentence of those rules', () => {
    const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace('#', '3')
    for (const p of how().parts.filter((x) => x.means && x.id !== 'keep')) expect(BOARD).toContain(plain(p.means))
  })
})

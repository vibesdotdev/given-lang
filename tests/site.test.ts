// The pages of given.vibes.dev show what `given` answers. Making them asks it, and stops when an answer can't be shown; these
// hold what the pages say about it, so that they can't say what isn't so.
import { beforeAll, describe, expect, test } from 'bun:test'
import { ink, names } from '../site/ink'
import { make, RULES } from '../site/make'
import { paint } from '../site/paint'

let pages: Record<string, string> = {}
beforeAll(async () => { pages = await make() }, 120_000)

test('the pages, and an app for each program on them', () => {
  expect(Object.keys(pages).filter((x) => !x.includes('/')).sort()).toEqual(['examples.html', 'index.html', 'tour.html'])
  const apps = [...`${pages['index.html']}${pages['tour.html']}${pages['examples.html']}`.matchAll(/<iframe[^>]* src="([^"]+)"/g)].map((x) => x[1]!)
  expect(apps.length).toBe(14) // six of them small, on the front page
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

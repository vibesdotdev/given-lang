// The pages of given.vibes.dev show what `given` answers. Making them asks it, and stops when an answer can't be shown; these
// hold what the pages say about it, so that they can't say what isn't so.
import { beforeAll, describe, expect, test } from 'bun:test'
import { make, RULES } from '../site/make'

let pages: Record<string, string> = {}
beforeAll(async () => { pages = await make() }, 120_000)

test('the pages, and an app for each program on them', () => {
  expect(Object.keys(pages).filter((x) => !x.includes('/')).sort()).toEqual(['examples.html', 'index.html', 'tour.html'])
  const apps = [...`${pages['index.html']}${pages['tour.html']}${pages['examples.html']}`.matchAll(/<iframe[^>]* src="([^"]+)"/g)].map((x) => x[1]!)
  expect(apps.length).toBe(8)
  for (const app of apps) expect(Object.keys(pages)).toContain(app)
})

describe('the sheet on the front page', () => {
  const verdicts = () => JSON.parse(/const verdicts = (.*)/.exec(pages['index.html']!)![1]!) as Record<string, string>
  const title = (html: string) => /<h2[^>]*>([^<]*)/.exec(html)![1]
  test('has a hole when somebody arrives: a place that is taken away after someone took it', () => {
    expect(title(verdicts()['110']!)).toBe('Someone signed up, and then their place was gone')
    expect(verdicts()['110']).toContain('The workshop is cut to 0 places.')
    expect(pages['index.html']).toContain(verdicts()['110']!)
  })
  test('breaks without what each rule is there for, and holds with all three', () => {
    expect(RULES.length).toBe(3)
    expect(title(verdicts()['111']!)).toBe('No way around the rules')
    expect(title(verdicts()['101']!)).toBe('Someone is signed up for a workshop that’s gone')
    expect(title(verdicts()['010']!)).toMatch(/^(A full workshop takes one more|Someone signed up, and then their place was gone)$/)
  })
  test('what is suggested is a rule that somebody can add there', () => {
    for (const [rules, html] of Object.entries(verdicts())) for (const [, add] of html.matchAll(/data-add="(\d)"/g)) expect(rules[Number(add)]).toBe('0')
  })
})

test('the tour: the promise breaks before there are rules, and everything holds after', () => {
  const [before, after] = [...pages['tour.html']!.matchAll(/\$ given check[^]*?<\/pre>/g)].map((x) => x[0])
  expect(before).toContain('BREAKS')
  expect(after).toContain('holds')
  expect(after).not.toContain('BREAKS')
})

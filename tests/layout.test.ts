// Where things go on a page: what the sentences are, what they come to, and what is refused. tests/look.test.ts looks at it.
import { describe, expect, test } from 'bun:test'
import { compile } from 'svelte/compiler'
import { lift, now, own, read, ReadError, units } from './given'
import { KINDS, LAID } from './texts'

const BASE = `A member has a name.
A loan has a book and belongs to a member.
Get the number of loans as books out.
The page is called "Shelf".
Show books out.
Show loans as a list with book.
Show a form to add a loan with book.
Show members as a list with name.
Show "Hello".
Show a "Help" link to "/help".
Show a "Clear" button to remove loans.
`
const app = (text: string) => units(read(text), 'svelte').find((u) => u.path === 'App.svelte')!.text
/** What is on the page, and in what, without how that is written. */
const order = (text: string) => {
  const page = app(`${BASE}${text}`)
  return [...page.slice(page.search(/<(header|main)/)).matchAll(/<\/?(?:header|section|div|h1|nav)\b|<h2[^>]*>([^<]*)|<([A-Z]\w+) \/>|<output>|<p[^>]*>Hello|<a [^#]*?>Help|<button/g)]
    .map(([all, title, part]) => title ?? part ?? ({ '<header': '(', '</header': ')', '<section': '[', '</section': ']', '<div': '{', '</div': '}', '<h1': 'title', '<output>': 'number', '<button': 'button' } as Record<string, string>)[all] ?? (all.startsWith('<a') ? 'link' : all.endsWith('Hello') ? 'text' : '')).filter((x) => x).join(' ')
}
const refused = (text: string) => { try { read(`${BASE}${text}`) } catch (e) { const { n, message, hint } = e as ReadError; return `${n}: ${message}. ${hint}` } throw new Error(`${text} was read`) }

describe('where things go', () => {
  test('is the order of the file, until a sentence says otherwise', () => {
    expect(order('')).toBe('title number Loans AddLoan Members text link button')
    expect(order('Show a header at the top.')).toBe('( title ) number Loans AddLoan Members text link button')
    expect(order('Show a header at the top.\nPut the "Help" link and books out in the header.')).toBe('( title link number ) Loans AddLoan Members text button')
    expect(order('Put members and loans in a section called "Who".')).toBe('title number [ Who Members Loans ] AddLoan text link button')
    expect(order('Put loans and members beside each other.')).toBe('title number { Loans Members } AddLoan text link button')
    expect(order('Put loans below members.')).toBe('title number AddLoan Members Loans text link button')
    expect(order('Put books out and "Hello" below the "Clear" button.')).toBe('title Loans AddLoan Members link button number text')
  })
  test('two sentences about one section are about the same one', () => {
    expect(order('Put loans in a section called "All".\nPut members in a section called "All".')).toBe('title number [ All Loans Members ] AddLoan text link button')
  })
  test('does not depend on which of these sentences comes first', () => {
    const all = ['Put loans and the form to add a loan in a section called "Loans".', 'Put the form to add a loan and loans beside each other.', 'Put members in a section called "Members".', 'Put "Hello" below books out.', 'Put the section "Loans" below the section "Members".']
    const is = order(all.join('\n'))
    expect(is).toBe('title number text [ Members Members ] [ Loans { AddLoan Loans } ] link button')
    for (let i = 1; i < all.length; i++) expect(order([...all.slice(i), ...all.slice(0, i)].join('\n'))).toBe(is)
  })
  test('everything stays on the page, once, wherever it is put', () => {
    const things = ['books out', 'loans', 'the form to add a loan', 'members', '"Hello"', 'the "Help" link', 'the "Clear" button']
    let seed = 7, laid = 0
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const some = () => things.filter(() => pick(3) === 0)
    for (let i = 0; i < 600; i++) {
      const said = ['Show a header at the top.']
      for (let k = pick(4); k >= 0; k--) {
        const [a, b] = [some(), some()]
        if (a.length) said.push(`Put ${a.join(' and ')} ${['in the header', 'in a section called "One"', 'in a section called "Two"', 'beside each other', `below ${b[0] ?? 'loans'}`][pick(5)]}.`)
      }
      try { read(`${BASE}${said.join('\n')}`) } catch (e) { if (!(e instanceof ReadError)) throw e; continue }
      laid++
      const is = order(said.join('\n')).split(' ')
      expect([said, is.filter((x) => /^(number|Loans|AddLoan|Members|text|link|button)$/.test(x)).sort()]).toEqual([said, ['AddLoan', 'Loans', 'Members', 'button', 'link', 'number', 'text']])
    }
    expect(laid).toBeGreaterThan(100)
  }, 180_000)
  test('is said back the same, and comes back from the page that was made', () => {
    const says = read(LAID).statements.flatMap((s) => s.says)
    expect(read(says.join('\n')).statements.flatMap((s) => s.says)).toEqual(says)
    expect(app(now(read(LAID)))).toBe(app(LAID))
    const l = lift(own(LAID, 'svelte'))
    expect(l.sentences.filter((x) => /^(Show|Put|The page)/.test(x)).sort()).toEqual(says.filter((x) => /^(Show|Put|The page)/.test(x)).sort())
    expect(app(l.sentences.join('\n')).replace(/<!--[^]*?-->/, '')).toBe(app(LAID).replace(/<!--[^]*?-->/, ''))
  })
  test('compiles without a warning', () => {
    for (const u of units(read(LAID), 'svelte').filter((u) => u.path.endsWith('.svelte'))) for (const generate of ['client', 'server'] as const) expect([u.path, compile(u.text, { filename: u.path, generate }).warnings]).toEqual([u.path, []])
  })
  test('can be changed, as everything can', () => {
    expect(order('Show a header at the top.\nInstead of statement 12, show a header that stays at the top.')).toBe(order('Show a header at the top.'))
    expect(order('Put loans below members.\nForget statement 12.')).toBe(order(''))
    expect(refused('Put loans below members.\nForget statement 8.')).toMatch(/^12: the page doesn't show members/)
  })
})

describe('what can\'t be so is refused', () => {
  const cases: [string, RegExp][] = [
    ['Put loans in the header.', /^12: the page has no header/],
    ['Show a header at the top.\nPut loans in the header.', /^13: a header has no room for loans/],
    ['Show a header at the top.\nShow a header that stays at the top.', /^13: statement 12 already says that there is a header/],
    ['Put "Bye" in a section called "A".', /^12: the page doesn't show "Bye"/],
    ['Show loans as a list with member.\nPut loans below members.', /loans are on the page twice/],
    ['Put loans in a section called "A".\nPut loans in a section called "B".', /^13: statement 12 already says where loans go/],
    ['Put loans below members.\nPut members below loans.', /^12: other sentences say that members are below loans/],
    ['Put loans below loans.', /nothing can be below itself/],
    ['Put loans and members beside each other.\nPut loans below members.', /beside each other, so neither is below the other/],
    ['Put loans and members beside each other.\nPut loans and "Hello" beside each other.', /loans are beside something already/],
    ['Put loans, members, "Hello", books out and the form to add a loan beside each other.', /no room for 5 things beside each other/],
    ['Put loans in a section called "A".\nPut loans and members beside each other.', /not in the same section/],
    ['Put loans below the section "A".', /there is no section called "A"/],
    ['Show links to the sections.', /no sections to link to/],
    ['Show a "Site" link to "example.com".', /not an address/],
    ['Show a "Site" link to "//example.com".', /not an address/],
    ['Show a "Site" link to "javascript:alert(1)".', /not an address/],
    ['Put loans somewhere nice.', /I can't put things there/],
    ['Put loans and members in a section called "A".\nPut loans and members beside each other.\nPut the section "A" and "Hello" beside each other.', /no room for something beside it/],
  ]
  for (const [text, why] of cases) test(text.split('\n').at(-1)!, () => expect(refused(text)).toMatch(why))
  test('and a header with nothing in it is not built', () => {
    expect(() => app('Show "Hello".\nShow a header at the top.')).toThrow(/nothing says what is in it/)
  })
  test('but a thing may be called a header, or a section', () => {
    expect(read('A header has a name.\nShow headers as a list.').program.page).toMatchObject([{ kind: 'show' }])
    expect(read('A section has a name.\nShow sections as a list.').program.page).toMatchObject([{ kind: 'show' }])
  })
})

test('code that others wrote says where things are too', () => {
  const l = lift([{ path: 'App.svelte', text: `<script lang="ts">
  import { writable } from 'svelte/store'
</script>
<header class="bar"><h1>Shelf</h1><nav><a href="https://example.com/help">Help</a> <a href="/about">About</a></nav></header>
<main><section><h2>Welcome</h2><p>Hello</p><p>Come in</p></section></main>` }])
  expect(l.sentences).toEqual(['Show a header at the top.', 'Show a "Help" link to "https://example.com/help".', 'Show an "About" link to "/about".', 'Show "Hello".', 'Show "Come in".', 'Put the "Help" link and the "About" link in the header.', 'Put "Hello" and "Come in" in a section called "Welcome".'])
})
test('a list that shows the number of each comes back with it', () => {
  const says = 'Show admins as a list with id and last-name.'
  expect(lift(own(KINDS.replace('Show admins as a list.', says), 'svelte')).sentences).toContain(says)
  expect(lift(own(KINDS, 'svelte')).sentences).toContain('Show admins as a list.')
})

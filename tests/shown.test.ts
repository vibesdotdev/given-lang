// Ways to show a list: "Show repairs as cards." The sentence, what is refused, and what a page is then. tests/look.test.ts opens one in a browser.
import { describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compile } from 'svelte/compiler'
import { given, lift, own, read, readIn, says, units } from './given'
import { dir } from './helpers'

const THINGS = 'A customer has a name.\nA repair has a bike, a problem, a price number and an urgent flag, and belongs to a customer.\n'
const show = (s: string) => `${THINGS}${s}`
const last = (s: string) => says(readIn({ '/x/app.given': show(s) })).at(-1)
const page = (text: string, file: string) => units(read(text), 'svelte').find((f) => f.path === file)!.text
function place(files: Record<string, string>) {
  const at = dir()
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) }
  return { at, build: (...more: string[]) => given(['build', 'app.given', '--to', 'svelte', '--out', 'out', '--upto', '1', '--even-if-unsure', ...more], at), out: (f: string) => readFileSync(join(at, 'out', f), 'utf8') }
}

describe('the sentence', () => {
  const same = ['Show repairs as cards.', 'Show repairs as a table with bike and price, highest price first.', 'Show repairs as cards with bike, problem as the title and customer.', 'Show customers as tiles with name and the number of repairs, sorted by name.', 'Show repairs as a price list with problem and price.', 'Show repairs as a list.']
  for (const s of same) test(s, () => expect(last(s)).toBe(s))
  test('one card or many are the same way', () => expect(last('Show repairs as a card with bike.')).toBe('Show repairs as cards with bike.'))

  const loose: [string, string][] = [
    ['Show the repairs in a table with bike and price.', 'Show repairs as a table with bike and price.'],
    ['I want to see a table of repairs with their bikes.', 'Show repairs as a table with bike.'],
    ['Show repairs as a card each, newest first.', 'Show repairs as cards with bike, problem, price and urgent, newest first.'],
    ['Display repairs in a grid of cards.', 'Show repairs as cards with bike, problem, price and urgent.'],
    ['Show repairs with problem as the title and bike, as cards.', 'Show repairs as cards with problem as the title and bike.'],
    ['Show the urgent repairs on cards with their bikes.', 'Show urgent repairs as cards with bike.'],
  ]
  for (const [said, is] of loose) test(said, () => expect(last(said)).toBe(is))

  const wrong: [string, RegExp][] = [
    ['Show repairs as.', /I expected how to show these/],
    ['Show repairs as a list of bikes.', /"list of bikes" is not a way to show something/],
    ['Show repairs as cards with price as the title.', /price can't be the title, as it doesn't say which repair it is/],
    ['Show repairs as cards with urgent as the title.', /urgent can't be the title/],
    ['Show repairs as cards with bike as the title and problem as the title.', /bike is the title already/],
  ]
  for (const [said, why] of wrong) test(`${said} is refused`, () => expect(() => read(show(said))).toThrow(why))

  test('what somebody else is given says so, and a list is what it was', () => {
    expect(read(show('Show repairs as cards with bike as the title.')).program.page).toMatchObject([{ kind: 'show', set: 'repairs', way: 'cards', title: 'bike' }])
    expect(read(show('Show repairs as a list with bike.')).program.page).toEqual([{ kind: 'show', set: 'repairs', fields: ['bike'] } as never])
  })
})

describe('the page', () => {
  for (const way of ['cards', 'a table']) test(`as ${way}, it compiles without a warning, has what a list has, and can be read back`, () => {
    const text = `${show(`Show repairs as ${way} with problem, bike, price, urgent and customer.`)}\nGet repairs with urgent equals true as urgent repairs.\nEach repair in urgent repairs has a "Calm" button to mark that repair as not urgent.\nEach repair has an input for price.\n`
    const it = page(text, 'Repairs.svelte'), list = page(text.replace(`as ${way}`, 'as a list'), 'Repairs.svelte')
    expect(compile(it, { filename: 'Repairs.svelte' }).warnings).toEqual([])
    // The same buttons and boxes, for the same ones.
    for (const x of list.split('\n').filter((l) => /<button|<input/.test(l))) expect(it).toContain(x.trim())
    expect(lift(own(text, 'svelte')).sentences).toContain(`Show repairs as ${way} with problem, bike, price, urgent and customer.`)
  })
  test('a form to change one is there as cards and as a table, and so is a thing whose name means something to Svelte', () => {
    for (const way of ['cards', 'a table']) {
      const edit = page(show(`Show repairs as ${way}.\nShow a form to change a repair with bike and problem.`), 'Repairs.svelte')
      expect(compile(edit, { filename: 'Repairs.svelte' }).warnings).toEqual([])
      const [, used] = /<(\w+) id=\{repair\.id\}/.exec(edit)!
      expect(edit).toContain(`import ${used} from './${used}.svelte'`)
      const state = page(`A state has a name.\nShow states as ${way} with name.`, 'States.svelte')
      expect(compile(state, { filename: 'States.svelte' }).warnings).toEqual([])
      expect(page(`An if has a name.\nShow ifs as ${way} with name.`, 'Ifs.svelte')).toContain(' as if_ (if_.id)')
    }
  })
  test('the title comes first, wherever it was said', () => {
    expect(page(show('Show repairs as cards with bike and problem as the title.'), 'Repairs.svelte')).toMatch(/<strong[^>]*>\{repair\.problem\}<\/strong>[^]*<dt>Bike<\/dt>/)
    expect(page(show('Show repairs as a list with price, bike as the title and problem.'), 'Repairs.svelte')).toMatch(/<span[^>]*>\{repair\.bike\}<\/span>[^]*Price[^]*Problem/)
  })
  test('a table is lines only where its columns don\'t fit', () => {
    const room = (s: string) => Number(/max-width: calc\((\d+) /.exec(page(show(s), 'Repairs.svelte'))![1])
    expect(room('Show repairs as a table with bike and price.')).toBeLessThan(30)
    expect(room('Show repairs as a table with bike, problem, price, urgent and customer.')).toBeGreaterThan(50)
    expect(room('Show repairs as a table with bike.\nEach repair has a "Tell the customer" button to remove that repair.')).toBeGreaterThan(room('Show repairs as a table with bike.\nEach repair has an "OK" button to remove that repair.'))
  })
  test('amounts are under each other in a table', () => {
    expect(page(show('Show repairs as a table with bike and price.'), 'Repairs.svelte')).toContain('<td role="cell" class="amount">')
  })
})

describe('a way of your own', () => {
  const mine = '<section aria-labelledby="«id»"><h«level» id="«id»">«html label»</h«level»><ul class="tickets">{#each $«show list as list» as «camel thing» («camel thing».id)}<li>«show first as cell»</li>{/each}</ul></section>\n'
  const app = `${THINGS}Whenever a customer is removed from customers, remove repairs with customer equals that customer.\nShow repairs as tickets with bike.\n`
  test('nothing is written when nobody has it, and it says what there is', () => {
    const x = place({ 'app.given': app }), r = x.build()
    expect(r.code).toBe(1)
    expect(r.err).toBe('Statement 4 shows repairs as tickets, and nothing here can. What there is: a list, cards and a table. One of your own would be patterns/tickets.svelte, beside the app.\n  Your AI can draw it, or you can. For that, say: Show repairs drawn as tickets with bike.\n')
    expect(() => x.out('App.svelte')).toThrow()
  })
  for (const at of ['patterns/tickets.svelte', 'patterns/svelte/tickets.svelte', 'patterns/component.list.tickets.svelte']) test(`it is there with ${at}`, () => {
    const x = place({ 'app.given': app, [at]: `<script lang="ts">\n  «brought»\n</script>\n${mine}` })
    expect(x.build()).toMatchObject({ code: 0, err: '' })
    expect(x.out('Repairs.svelte')).toContain('<ul class="tickets">')
  })
  test('what is lifted from it says that it is another way, and not that it is a list', () => {
    const x = place({ 'app.given': app, 'patterns/tickets.svelte': `<script lang="ts">\n  «brought»\n</script>\n${mine}` })
    x.build()
    const r = given(['lift', 'out/Repairs.svelte', 'out/logic/things/repair.ts'], x.at)
    expect(r.out).toContain('Show repairs as a list')
    expect(r.out).toMatch(/# Not understood[^]*how a list with the style "tickets" is shown\. Below it is a plain list\. If that is a way of your own, say it/)
  })
  test('one that a target has too goes before it', () => {
    const x = place({ 'app.given': app.replace('tickets', 'cards'), 'patterns/cards.svelte': `<script lang="ts">\n  «brought»\n</script>\n${mine}` })
    expect(x.build().code).toBe(0)
    expect(x.out('Repairs.svelte')).toContain('<ul class="tickets">')
  })
  test('what only applies the rules has no page, so nothing to refuse', () => {
    expect(units(read(app), 'typescript').length).toBeGreaterThan(3)
  })
})

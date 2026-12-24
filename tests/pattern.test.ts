// How a target says what something looks like: blood/pattern.blood.
import { expect, test } from 'bun:test'
import { ask } from './given'

type Facts = { [name: string]: unknown }
const says = (text: string, facts: Facts, small = '') => ask<{ text: string }>({ ask: 'pattern', files: [{ path: 'it', text }], small, name: 'it', facts }).text

test('a gap is what is known by that name, in the form that is asked for', () => {
  expect(says('«a.b» «camel a.b» «pascal a.b» «file a.b» «heading a.b» «quoted a.b» «camel "x" pascal a.b»', { a: { b: 'late last-name' } })).toBe('late last-name lateLastName LateLastName late-last-name Late last name "late last-name" xLateLastName')
  expect(says('{«a»}', { a: 3 })).toBe('{3}')
})
test('a target has forms of its own, which never touch what they wrote themselves', () => {
  expect(says('«html a» "«attr a»" «html heading a»', { a: '<"&' }, 'form.html = {"&":"&#38;","<":"&#60;"}\nform.attr = {"&":"&#38;","<":"&#60;","\\"":"&#34;"}')).toBe('&#60;"&#38; "&#60;&#34;&#38;" &#60;"&#38;')
  expect(says('«swift a»', { a: 'say "\\(x)"' }, `form.swift = ${JSON.stringify({ '"': '\\"', '\\': '\\\\' })}`)).toBe('say \\"\\\\(x)\\"')
  expect(() => says('«html a»', { a: '' }, 'form.html = & &#38;')).toThrow('what is there')
  // With letters outside ASCII in the text, in what is changed, and in a gap's own words.
  expect(says('«html a» «html "é&→"»', { a: 'Café & 日本<👩‍👩‍👧>' }, 'form.html = {"&":"&#38;","<":"‹","日":"day"}')).toBe('Café &#38; day本‹👩‍👩‍👧> é&#38;→')
})
test('what is shown alone on a line is moved in with all of its lines, and is no line when it is nothing', () => {
  const part = { kind: 'row', of: [{ kind: 'words', text: 'a' }, { kind: 'gone' }, { kind: 'words', text: 'b' }] }
  const text = '«if kind is "row"»\n<div>\n  «each x in of»\n  «show x as part»\n  «end»\n</div>\n«else»\n«if kind is "words"»\n<p>\n\n  «text»</p>\n«end»\n«end»\n'
  const of = (small: string, start: string) => ask<{ text: string }>({ ask: 'pattern', files: [{ path: 'it', text: start }, { path: 'part', text }], small, name: 'it', facts: { part, all: [] } }).text
  expect(of('', '<main>\n  «show part as part»\n</main>\n')).toBe('<main>\n  <div>\n    <p>\n\n      a</p>\n    <p>\n\n      b</p>\n  </div>\n</main>\n')
  expect(of('bring = use «place»', 'x {\n  «brought»\n  «bring "a" from "b"»\n}\n')).toBe('x {\n  use b\n  a\n}\n')
  expect(of('', 'x {\n  «brought»\n}\n')).toBe('x {\n}\n')
})
test('a line that only steers is not there, and one with anything else is', () => {
  const list = 'one\n  «each x in all»\n  - «x»\n  «end»\ntwo\n'
  expect(says(list, { all: ['a', 'b'] })).toBe('one\n  - a\n  - b\ntwo\n')
  expect(says(list, { all: [] })).toBe('one\ntwo\n')
  expect(says('[«each x in all»«x»«between», «end»]', { all: ['a', 'b', 'c'] })).toBe('[a, b, c]')
})
test('if asks for something that is there, or that is this', () => {
  const which = '«if a»yes«else if kind is "flag"»flag«else if not b»none«else»b«end»'
  const is = (a: unknown, kind: string, b: unknown) => says(which, { a, kind, b })
  expect([is(true, '', ''), is([], 'flag', ''), is('', 'x', false), is(false, 'x', 'y'), is([1], '', '')]).toEqual(['yes', 'flag', 'none', 'b', 'yes'])
})
test('show takes the pattern for its kind, or the one for any kind', () => {
  const small = '# for people\ncell.count = how many «set»\ncell = just «set»\nbare = «who»!'
  expect(says('«each c in all»«show c as cell»;«end»«show bare»', { who: 'me', all: [{ kind: 'count', set: 'a' }, { kind: 'text', set: 'b' }] }, small)).toBe('how many a;just b;me!')
})
test('what a file needs is noted where it is used, and written where it says so', () => {
  const small = 'bring = import { «each n in names»«n»«between», «end» } from \'./«place»\';'
  expect(says('«brought»\n«bring camel a from "sets/" file a» «bring "view" from "given"» «bring "count" from "given"» «bring "view" from "given"»', { a: 'late ones' }, small))
    .toBe("import { count, view } from './given';\nimport { lateOnes } from './sets/late-ones';\nlateOnes view count view")
})
test('show picks by a text too, and what is shown can be shown on', () => {
  const small = 'sign.more = >\nsign = ?\npart.sum = («show this as expr»)\npart = «show this as expr»\nexpr.sum = «a»+1\nexpr = «a»'
  expect(says('«show how as sign»«show other as sign» «show a as part» «show b as part»', { how: 'more', other: 'less', a: { kind: 'sum', a: 'x' }, b: { kind: 'one', a: 'y' } }, small)).toBe('>? (x+1) y')
})
test('brackets go where the order of the target needs them, and nowhere else', () => {
  const small = 'binds = and | plus minus | times\nbrackets = («it»)\nexpr.one = «name»\nexpr.plus = «show a as expr before plus» + «show b as expr after plus»\nexpr.minus = «show a as expr before minus» - «show b as expr after minus»\nexpr.times = «show a as expr before times» * «show b as expr after times»'
  const one = (name: string) => ({ kind: 'one', name }), of = (kind: string, a: unknown, b: unknown) => ({ kind, a, b })
  const a = one('a'), b = one('b'), c = one('c')
  const sum = (it: unknown, order = small) => says('«show it as expr»', { it }, order)
  expect([sum(of('minus', of('minus', a, b), c)), sum(of('minus', a, of('plus', b, c))), sum(of('times', of('plus', a, b), c)), sum(of('plus', of('times', a, b), of('times', b, c)))]).toEqual(['a - b - c', 'a - (b + c)', '(a + b) * c', 'a * b + b * c'])
  expect(sum(of('times', a, of('plus', b, c)), small.replace('plus minus | times', 'plus minus times').replace('(«it»)', '[«it»]'))).toBe('a * [b + c]') // another language, another order
  expect(() => sum(of('plus', a, b), small.replace('plus minus', 'minus'))).toThrow('beside plus')
})
test('need notes what a file needs, and writes nothing', () => {
  expect(says('«need "startClock" from "given"»go()\n«brought»', {}, 'bring = «place»: «each n in names»«n»«end»')).toBe('go()\ngiven: startClock')
})
test('a mistake in a pattern is said, and never left out', () => {
  for (const [text, why] of [['«nobody»', 'nobody'], ['«a.c»', 'no c in it'], ['«each x in a»«x»', "doesn't end"], ['«end»', 'nothing began'], ['«a', 'without its »'], ['«show gone»', 'no such pattern'], ['«if a.b is all»«end»', 'not a text'], ['«a»', 'not a text'], ['«»', 'empty']] as const)
    expect(() => says(text, { a: { b: 'x' }, all: [] })).toThrow(why)
})
test('what is written is never read as a pattern', () => {
  expect(says('«a»«brought»', { a: '«b» \\u0000brought «' })).toBe('«b» \\u0000brought «')
})
test('a list in Svelte, from the sentences, reads as it did', () => {
  const list = `<section aria-labelledby="«id»">
  <h«level» id="«id»">«heading set»</h«level»>
  <ul role="list">
    {#each $«bring camel set from "logic/sets/" file set» as «camel thing» («camel thing».id)}
    <li>
      «each c in cells»
      <dd>«show c as cell»</dd>
      «end»
    </li>
    {/each}
  </ul>
</section>
`
  const small = 'cell.flag = {«camel thing».«camel name» ? \'yes\' : \'no\'}\ncell = {«camel thing».«camel name»}'
  expect(says(list, { id: 'waiting-repairs', level: 2, set: 'waiting repairs', thing: 'repair', cells: [{ kind: 'text', name: 'bike' }, { kind: 'flag', name: 'paid-for' }] }, small)).toBe(`<section aria-labelledby="waiting-repairs">
  <h2 id="waiting-repairs">Waiting repairs</h2>
  <ul role="list">
    {#each $waitingRepairs as repair (repair.id)}
    <li>
      <dd>{repair.bike}</dd>
      <dd>{repair.paidFor ? 'yes' : 'no'}</dd>
    </li>
    {/each}
  </ul>
</section>
`)
})
test('know gives something a name from there on, until the end of the pattern or of the each', () => {
  const row = 'col = «at»«name»'
  expect(says('«know at "OLD."»\n«show a as col» «know at "NEW."»«show a as col»', { a: { kind: 'x', name: 'title' } }, row)).toBe('OLD.title NEW.title')
  expect(says('«know at "-"»«each x in all»«at»«know at x»«at»«between» «end» «at»', { all: ['a', 'b'] })).toBe('-a -b -')
  expect(says('«know it a.b»«it.name»«name»', { name: 'outer', a: { b: { name: 'inner' } } })).toBe('innerouter')
  expect(() => says('«each x in all»«know at x»«end»«at»', { all: ['a'] })).toThrow('at')
})

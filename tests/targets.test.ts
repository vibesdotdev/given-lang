// What a target has to say to write the logic of a program, and what Given works out for all of them: blood/facts_logic.blood,
// blood/target_files.blood and targets/typescript. examples/targets/python-patterns is another language on the same facts.
import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ask, build, hold, own, read, ReadError, readIn, type Code, type Held, type Spec } from './given'

const made: string[] = []
afterAll(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const folder = () => { const at = mkdtempSync(join(tmpdir(), 'given-target-')); made.push(at); return at }
const trouble = (x: Held) => x.wrong ?? x.untried
const SUMS = `A customer has a name and a limit number.
An order has a price number and a fee number and a quantity number and belongs to a customer.
Whenever a customer is removed, remove orders with customer equals that customer.
Get orders whose price plus fee is divisible by 2 as even orders.
Get orders whose price minus fee minus quantity is more than 0 as big orders.
Get orders whose price is more than their customer's limit plus 1 as over orders.`
const file = (all: Code[], path: string) => all.find((f) => f.path === path)?.text.trimEnd().split('\n').at(-1)

test('brackets are where a sum needs them', () => {
  const code = own(SUMS, 'typescript')
  // This was `price + fee % 2` once, which is something else.
  expect(file(code, 'sets/even-orders.ts')).toBe('export const evenOrders = view(orders, (order) => (order.price + order.fee) % 2 === 0)')
  expect(file(code, 'sets/big-orders.ts')).toBe('export const bigOrders = view(orders, (order) => order.price - order.fee - order.quantity > 0)')
  expect(file(code, 'sets/over-orders.ts')).toBe("export const overOrders = view(orders, (order) => holds(order.price, '>', (customers.get(order.customer)?.limit ?? NaN) + 1))")
  expect(trouble(build(read(SUMS), 'typescript', folder(), undefined, 1))).toBeUndefined()
}, 60_000)
test('a thing can be called what a language keeps for itself', () => {
  const text = 'A class has a name and a full flag.\nGet classes with full equals true as full classes.\nEach class in classes has a "Close" button to mark that class as full.'
  expect(file(own(text, 'typescript'), 'sets/full-classes.ts')).toBe('export const fullClasses = view(classes, (class_) => class_.full === true)')
  expect(trouble(build(read(text), 'typescript', folder(), undefined, 1))).toBeUndefined()
}, 60_000)

const from = (s: Spec, name: string, files: Code[], on: string[] = []) => ask<{ files: Code[] }>({ ask: 'made', files: Object.entries(s.files).map(([path, text]) => ({ path, text })), path: s.path, name, folder: files, on }).files
const target = (files: unknown, more: { [path: string]: string } = {}, rest = {}) => [{ path: 'target.json', text: JSON.stringify({ files, ...rest }) }, ...Object.entries(more).map(([path, text]) => ({ path, text }))]
const NOTES = 'A note has a body.\nGet notes with body equals "x" as my own notes.'

test('a target says which files there are, where they go, and by which pattern', () => {
  const files = target([
    { write: 'lists/«snake name».txt', by: 'it', each: 's in logic.sets' }, { write: 'all.txt', by: 'it2' }, { write: 'none.txt', by: 'it2', if: 'logic.me' },
    { write: 'as-is.txt', copy: 'files/«a».txt' }], { 'patterns/it.txt': '«up»«name» «s.name» «this.name»\n', 'patterns/small.txt': 'it2 = «if up»no«else»«each t in logic.things»«t.name»«end»«end»', 'files/«a».txt': '«not a gap' })
  expect(from(read(NOTES), 'x', files)).toEqual([{ path: 'lists/my_own_notes.txt', text: '../my own notes my own notes my own notes\n' }, { path: 'all.txt', text: 'note' }, { path: 'as-is.txt', text: '«not a gap' }])
})
test('a target can be on another, whose files go where it says', () => {
  const files = target([{ write: 'page.txt', by: 'page' }], { 'patterns/page.txt': '«brought»\n«each s in logic.sets»\n«show s.of.from as list»\n«end»\n', 'patterns/bring.txt': 'use «place»\n' }, { on: { typescript: { at: 'code' } } })
  const all = from(read(`${NOTES}\nShow "Hello".`), 'x', files, ['typescript'])
  expect(all.map((f) => f.path)).toEqual(['code/given.ts', 'code/things/note.ts', 'code/sets/my-own-notes.ts', 'code/index.ts', 'page.txt']) // main.ts is for TypeScript alone
  expect(all.at(-1)!.text).toBe('use things/note\nnotes\n') // its own way to bring, and the other's name for a list
  expect(all[2]!.text).toStartWith("import { view } from '../given'")
})
test('what is wrong with a target is said', () => {
  const s = read(NOTES)
  expect(() => from(s, 'x', [])).toThrow("target.json isn't there")
  expect(() => from(s, 'x', target([{ write: 'a' }]))).toThrow('there is no "by"')
  expect(() => from(s, 'x', target([{ write: 'a', copy: 'files/b' }]))).toThrow("copies files/b, which isn't there")
  expect(() => from(s, 'x', target([{ write: 'a', by: 'a', each: 'x of y' }]))).toThrow('"x in list"')
  expect(() => from(s, 'x', target([{ write: 'a', by: 'a', each: 'x in logic.nothings' }]))).toThrow('no nothings in it')
})

// The same facts in a language that isn't like TypeScript: what they say has to be enough, and nothing in them its wording.
const PYTHON = 'examples/targets/python-patterns'
const python = (readdirSync(PYTHON, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => statSync(join(PYTHON, f)).isFile()).map((path) => ({ path, text: readFileSync(join(PYTHON, path), 'utf8') }))
const inPython = (s: Spec, files = python) => {
  const at = folder()
  for (const f of from(s, 'python-patterns', files)) { mkdirSync(dirname(join(at, f.path)), { recursive: true }); writeFileSync(join(at, f.path), f.text) }
  return hold(s, `${PYTHON}/try.py`, at, 1, 600)
}
const samples = Object.fromEntries((readdirSync('samples', { recursive: true }) as string[]).map((f) => `samples/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.given')).map((f) => [f, readFileSync(f, 'utf8')]))
test('Python from patterns does what the sentences say, for every sample', () => {
  const said = Object.keys(samples).flatMap((path) => { try { return [[path, readIn(samples, path)] as const] } catch (e) { if (e instanceof ReadError) return []; throw e } }) // some are there to be refused
  expect(said.length).toBeGreaterThan(20)
  for (const [path, s] of said) {
    if (s.program.sees) { expect(() => inPython(s)).toThrow("python-patterns can't keep anything from anyone yet"); continue } // and it doesn't show it either
    expect([path, trouble(inPython(s))]).toEqual([path, undefined])
  }
  expect(trouble(inPython(read(SUMS)))).toBeUndefined()
}, 120_000)
test('and a pattern that is wrong is found', () => {
  const spoiled = python.map((f) => ({ ...f, text: f.text.replace('sign.more = >', 'sign.more = >=') }))
  expect(inPython(read(SUMS), spoiled).wrong).toContain('big orders')
}, 60_000)

// Python as it was before there were days: a target that nobody changed since.
const before = python.filter((f) => f.path !== 'files/days.py').map((f) => ({ ...f, text: f.path === 'target.json' ? JSON.stringify({ ...JSON.parse(f.text), form: 3, files: JSON.parse(f.text).files.filter((x: { write: string }) => x.write !== 'days.py') }) : f.text.replace(/^(# What day it is.*|expr\.(today|later|first|days) = .*)\n/gm, '') }))
const DAYS = `A loan has a start date and an end date and a due date.
Today is the day in "Europe/Amsterdam".
Get loans whose due is before 2027-01-01 as early loans.
Get loans whose end is after today as open loans.
Get loans whose end is 1 month after their start as short loans.
Get loans where their start is in this week as new loans.
Get loans where the number of days from their start to their end is more than 30 as long loans.`
test('a target from before there were days goes on as it was, and says which statements it can not do', () => {
  expect(before.find((f) => f.path === 'patterns/small.txt')!.text).not.toContain('today')
  let without = 0
  for (const path of Object.keys(samples)) {
    let s: Spec
    try { s = readIn(samples, path) } catch (e) { if (e instanceof ReadError) continue; throw e }
    if (path === 'samples/tracker.given') { expect(() => from(s, 'python-patterns', before)).toThrow("can't count days yet"); continue }
    if (s.program.sees) { for (const t of [before, python]) expect(() => from(s, 'python-patterns', t)).toThrow("can't keep anything from anyone yet"); continue }
    const old = from(s, 'python-patterns', before)
    expect([path, old]).toEqual([path, from(s, 'python-patterns', python)])
    without++
  }
  expect(without).toBeGreaterThan(20)
  // A date that is written down was there all along.
  expect(trouble(inPython(read(DAYS.split('\n').filter((_, i) => i === 0 || i === 2).join('\n')), before))).toBeUndefined()
  expect(() => from(read(DAYS), 'old', before)).toThrow(`The target old can't count days yet, so nothing was written:
  Statement 2: Today is the day in "Europe/Amsterdam"
  Statement 4: Get loans whose end is after today as open loans
  Statement 5: Get loans whose end is 1 month after their start as short loans
  Statement 6: Get loans where their start is in this week as new loans
  Statement 7: Get loans where the number of days from their start to their end is more than 30 as long loans`)
  expect(trouble(inPython(read(DAYS)))).toBeUndefined()
}, 60_000)

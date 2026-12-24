// The program as it is now, and how each sentence came to be.
import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { canonical, check, FORMS as every, given, now, read, ReadError, readIn, sentences, type Spec } from './given'
import { dir, grow } from './helpers'
import { amended, each, inFiles, joined, program, scrambled, worked, type Files } from './random'

/** What a program does, without the numbers of its statements, or the order of what has no order: things, fields, sets and buttons. */
export const does = (spec: Spec): unknown => {
  const { things, sets, ones, numbers, guards, promises, buttons, outsides, page, sees, known, ...rest } = spec.program
  const plain = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x
    if (Array.isArray(x)) return x.map(plain)
    const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)])) as { op?: string; of?: unknown[] }
    if (o.op !== 'and') return o
    const of = [...new Map(o.of!.flatMap((y) => ((y as typeof o).op === 'and' ? (y as typeof o).of! : [y])).map((y) => [canonical(named(y)), y])).values()] // saying a condition twice adds nothing
    return of.length === 1 ? of[0] : { ...o, of }
  }
  // The names that are made up along the way depend on how many came before.
  const named = (x: unknown): unknown => { const seen: string[] = []; return JSON.parse(canonical(x).replace(/"x\d+"/g, (v: string) => { if (!seen.includes(v)) seen.push(v); return `"v${seen.indexOf(v)}"` })) }
  const bare = <T extends object>(xs: T[]) => xs.map((x) => canonical(named(plain({ ...x, n: 0 }))))
  // Which statement refuses is not the same number, and says the same.
  const told = (known ?? []).map((k: { what: string; statement?: string }) => (k.what === 'refusal' ? { ...k, says: '', statement: [...guards, ...rest.refuses].find((x) => x.n === k.statement)?.says } : k))
  const first = (kind: string) => ({ head: 0, header: 1, page: 1.5, 'page of': 1.5, put: 3 })[kind] ?? 2 // these say the same wherever they are among the rest
  // What is looked for in a list is part of that list, so it says the same wherever it is among the rest, and `now` puts it there. Among those
  // of one list the order stays, as they are named in that order above it. tests/find.test.ts builds both orders and compares.
  const isLooking = (p: { kind: string }) => ['search', 'filter', 'sort', 'at a time'].includes(p.kind)
  const looking = page.filter(isLooking) as unknown as { set: string }[]
  return {
    ...rest, sees: bare(sees ?? []).sort(), known: bare(told).sort(), rules: bare(rest.rules), everys: bare(rest.everys), refuses: bare(rest.refuses),
    things: things.map((t) => canonical({ ...t, fields: t.fields.map(canonical).sort() })).sort(),
    ...Object.fromEntries(Object.entries({ sets, ones, numbers, guards, promises, buttons, outsides }).map(([k, xs]) => [k, bare(xs as object[]).sort()])),
    looking: looking.toSorted((a, b) => (a.set < b.set ? -1 : a.set > b.set ? 1 : 0)).map(canonical),
    page: [...page].filter((p) => !isLooking(p)).sort((a, b) => first(a.kind) - first(b.kind)).map((p) => (p.kind === 'button' ? canonical({ ...buttons[p.button as number], n: 0 }) : canonical(p))),
  }
}
const attempt = (text: string, files: Files, path: string) => { try { return readIn({ ...files, [path]: text }, path, { clear: true }) } catch (e) { if (e instanceof ReadError) return; throw e } }
/** Reading the document gives the same program, and the same document. Is there a program in this text at all? */
function comesBack(text: string, files: Files = {}, path = '/x/main.given'): boolean {
  const spec = attempt(text, files, path)
  if (!spec) return false
  const doc = now(spec)
  let back
  try { back = readIn({ ...files, [path]: doc }, path, { clear: true }) } catch (e) { throw new Error(`${(e as Error).message}\n${(e as ReadError).line}\n${text}\n=====\n${doc}`) }
  try {
  expect(does(back)).toEqual(does(spec))
  const plain = (s: string) => s.replace(/ {2}# [\w, ]+$/gm, '')
  expect(plain(now(back))).toBe(plain(doc))
  } catch (e) { throw new Error(`${text}\n=====\n${doc}\n${(e as Error).message}`) }
  return true
}
const FORMS = every.slice(0, -1) // without the one that is not settled
const root = resolve(import.meta.dir, '..')
const samples = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /^(samples|examples)\/.*(?<!\.build)\.given$/.test(f)).sort().map((f) => `${root}/${f}`)
const texts = samples.map((f) => sentences(readFileSync(f, 'utf8'))).concat([FORMS.slice(0, -3)])
const all: Files = Object.fromEntries(samples.map((f) => [f, readFileSync(f, 'utf8')]))

describe('reading the program as it is now gives the same program', () => {
  test('for every sample and every kind of sentence', () => {
    const cannot = samples.filter((f) => !comesBack(all[f]!, all, f)).map((f) => f.slice(root.length + 1))
    expect(cannot).toEqual(['samples/fizzbuzz.given', 'samples/tictactoe.given'])
    expect(comesBack(FORMS.slice(0, -3).join('\n'))).toBe(true)
  })
  test('for programs made at random, and changed again and again', () => {
    for (let i = 0; i < 300; i++) for (const text of [program(i), worked(i)]) {
      expect(comesBack(text)).toBe(true)
      expect(comesBack(amended(text.split('\n'), i, 12, (t) => !!attempt(t, {}, '/x/main.given')).join('\n'))).toBe(true)
    }
  }, 200_000)
  test('for the samples, changed again and again', () => {
    samples.forEach((f, k) => {
      if (attempt(all[f]!, all, f)) for (let i = 0; i < 20; i++) expect(comesBack(amended(texts[k]!, i, 15, (t) => !!attempt(t, all, f)).join('\n'), all, f)).toBe(true)
    })
  }, 200_000)
  test('for programs in several files, wherever they say what they use', () => {
    const files = joined(inFiles)
    let count = 0
    for (const path of Object.keys(files)) {
      expect(comesBack(files[path]!, files, path)).toBe(true)
      for (let i = 0; i < 100; i++) expect(comesBack(amended(inFiles[path]!, i, 12, (t) => !!attempt(t, files, path)).join('\n'), files, path)).toBe(true)
      for (const lines of scrambled([inFiles[path]!], 11, 500)) if (comesBack(lines.join('\n'), files, path)) count++
    }
    expect(comesBack('A dog has a name.\nWhenever a dog is added, set name of that dog to empty.\nUse users and orders from ./lib/shop.\nA dog belongs to a user.', files)).toBe(true)
    expect(count).toBeGreaterThan(150)
  }, 200_000)
  test('for what a later sentence makes harder to say', () => {
    const doc = (text: string) => { expect(comesBack(text)).toBe(true); const spec = read(text); return now(spec) }
    // A second way of belonging, choices in the middle of a list, and a thing with an awkward name.
    const loans = doc(`A person has a name.
A loan belongs to a person.
Given the signed-in person as me.
Only remove a person when it has no loans.
Only add a loan when I have no loans.
Get people that have a loan as borrowers.
Show people as a list with name and the number of loans.
A loan also belongs to a person as guarantor and has a state of new or old, and has a note and a sum number.
Only add a person when I have no loans.
A show has a title.`)
    expect(loans).toContain('Only remove a person when there is no loan with person equals its id.  # 4')
    expect(loans).toContain('Show people as a list with name and the number of loans as person.  # 7')
    expect(loans).toContain('has a state of new or old and has a note and a sum number.  # 2, 8')
    // Names that look like something else.
    const names = doc(`A user has an active flag.
Get users with active equals true as instead of statement 1.
Get users with active equals false as Forget statement 2.
Given user with id equals 1 as statement 3.
There are never more than 1 instead of statement 1.
Refuse anything that would break statement 5.
Never remove statement 3.
Show "Forget statement 2.  # 9".
Show forget statement 2 as a list with active.
Each user in instead of statement 1 has a "Instead of statement 4, x." button to mark that user as not active.
Instead of statement 2, get forget statement 2 with active equals false as instead of statement 1.`)
    expect(names).toContain('Get forget statement 2 with active equals false as instead of statement 1.  # 11')
    expect(names).toContain('Show "Forget statement 2.  # 9".  # 8')
    // What a statement said a thing has stays, and so does what a file brought.
    expect(doc('A user has a name.\nForget statement 1.\nA user has an age number.')).toContain('A user has a name and an age number.  # 1, 3')
  })
  test('for what is first spoken of somewhere else when it is read again', () => {
    const things = (text: string) => { expect(comesBack(text)).toBe(true); return now(read(text)).split('\n').filter((l) => l.startsWith('A ')).map((l) => l.split(' ')[1]) }
    // The job says that it belongs to a mechanic before anything else speaks of one.
    expect(things('A job has a note.\nA part has a name.\nA mechanic has a name.\nA job belongs to a mechanic.')).toEqual(['job', 'mechanic', 'part'])
    expect(things('A job has a note.\nA part has a name.\nA shop has a name.\nA mechanic has a name.\nA mechanic belongs to a shop.\nA job belongs to a mechanic.')).toEqual(['job', 'mechanic', 'shop', 'part'])
    // This was found among the texts that are nearly right, with two words of statement 31 the other way round.
    const year = `${root}/examples/workshop.given`, swapped = all[year]!.replace('Show ready jobs as a list with note.', 'Show ready as jobs a list with note.')
    expect(swapped).not.toBe(all[year])
    expect(things(sentences(swapped).join('\n'))).not.toContain('ready') // as statement 83 took it back
  })
  test('without a thing that only a sentence out of force spoke of', () => {
    const things = (text: string) => { expect(comesBack(text)).toBe(true); return read(text).program.things.map((t) => t.name) }
    const odd = 'A job has a note.\nShow ready as jobs a list with note.'
    expect(things(odd)).toEqual(['job', 'ready'])
    expect(things(`${odd}\nInstead of statement 2, show jobs as a list with note.`)).toEqual(['job'])
    expect(things(`${odd}\nForget statement 2.`)).toEqual(['job'])
    // Not when a sentence said that there is one, when another still speaks of it, or when something belongs to it.
    expect(things('A job has a note.\nA part has a name.\nForget statement 2.')).toEqual(['job', 'part'])
    for (const still of ['Show a form to add a ready with note.', 'Get readies with note equals "x" as good ones.', 'Whenever a job is added, add a ready with note equals "x".', 'Only remove a ready when its note is "x".', 'A job belongs to a ready.', 'Whenever a job is removed, remove readies with note equals "x".', 'Show the number of readies.'])
      expect([still, things(`${odd}\n${still}\nForget statement 2.`)]).toEqual([still, ['job', 'ready']])
    expect(things('A job has a note.\nWhenever a job is added, add a ready with note equals "x".\nGet readies with note equals "x" as good ones.\nForget statement 3.\nForget statement 2.')).toEqual(['job'])
  })
  test('and nothing is called by a word that a sentence needs for itself', () => {
    for (const x of ['An order has a status of open, paid or\na and a parcel.', 'An order has a status of open, paid or or lost.', 'An order has a width number An and a height number.', 'Show its as a list.'])
      expect(() => read(x)).toThrow('is a word that holds a sentence together')
    expect(comesBack('An order has a grade of grade-a or grade-b.\nGet orders with grade equals grade-a as best.')).toBe(true)
    // But "A" is said, where "a" is only on the way to what comes after it.
    const group = 'A user has a team number.\nGet users with team equals 1 as group A.\nGet the number of group A as size of plan A.\nShow group A as a list with team.\nShow the size of plan A.\nEach user in group A has a "Leave" button to remove that user.'
    expect(comesBack(group)).toBe(true)
    expect(now(read(group))).toContain('as group A.')
  })
  test('and "per" is only for what somebody said there is', () => {
    expect(() => read('Given links from @db.links.\nNever allow more than 1 link per slug.')).toThrow("I don't know what a slug is")
  })
  test('when whoever answered something is not asked any more', () => {
    const base = 'A user has a name.\nA charge belongs to a user and has an amount number.\nEach charge is answered by @bank.charge with paid or declined.\nNever show the amount of a charge.\n@bank.charge may know the amount of a charge.\n'
    expect(now(read(base))).toContain('may know') // for as long as they answer
    for (const x of ['Forget statement 3.', 'Instead of statement 3, a user has an email.', 'Instead of statement 3, each charge is answered by @other.charge with paid or declined.']) {
      expect(comesBack(base + x)).toBe(true)
      expect(now(read(base + x))).not.toContain('may know')
    }
  })
  test('for texts that are nearly right', () => {
    let count = 0
    for (const lines of each(texts, 7, 150)) if (comesBack(lines.join('\n'))) count++
    expect(count).toBeGreaterThan(500)
  }, 200_000)
})

describe('a file after a year of changes', () => {
  const text = all[`${root}/examples/workshop.given`]!, spec = read(text)
  const doc = now(spec)
  test('is long, and what is left of it is not', () => {
    const count = (s: string) => sentences(s).length
    expect(count(text)).toBeGreaterThan(100)
    expect(count(doc)).toBeLessThan(count(text) * 0.6)
    expect(doc).not.toMatch(/instead of statement|forget statement/i)
    // Everything still in force is in it, under its own number.
    const said = new Set([...doc.matchAll(/ {2}# ([\d, ]+)$/gm)].flatMap((m) => m[1]!.split(', ').map(Number)))
    for (const s of spec.statements) if (!s.forgottenBy && s.meanings.some((m) => m.kind !== 'forget')) expect(said).toContain(s.n)
  })
  test('holds', () => expect(check(spec, 1).filter((c) => c.status !== 'holds').map((c) => c.title)).toEqual([]), 200_000)
})

describe('how a statement came to be', () => {
  const at = dir()
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, 'app.given'), grow.join('\n'))
  const run = (...words: string[]) => given(words, at, { GIVEN_SOLVER: 'none' }).out
  const why = (n: number) => run('why', 'app.given', String(n), '--upto', '1')
  test('is said without checking anything', () => {
    const w = why(2)
    expect(existsSync(join(at, 'app.given.lock'))).toBe(false)
    expect(w).toContain('Statement 2 is no longer in force. Statement 4 is there instead, and says:\n  Whenever a user is removed from active users')
    expect(w).toMatch(/How it came to be:\n +2  Whenever user is removed .*\n +4  Instead of statement 2/)
    expect(w).toContain('not been checked')
  })
  test('with the promises that rest on it, once those are known', () => {
    run('check', 'app.given', '--upto', '1')
    expect(why(4)).toContain('These promises rest on it:\n  There are never sessions whose user is not in active users.')
    expect(why(6)).toContain('It holds, and rests on 4 and 10.')
    expect(why(5)).toStartWith('Nothing of statement 5 is in force. Statement 9 took it out')
  })
})

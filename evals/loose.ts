// How often does loose English become the right sentences? Scored on behaviour and not on wording: the
// draft has to do the same as a reference answer in every situation up to 2 of each thing.
// `given fmt --add` does the work, with a real model, so this is not part of the tests:   bun evals/loose.ts PROGRAM
// PROGRAM is what `blood build given.main -o=given` makes in blood/. GIVEN_COMMAND names the model, as it does for `given fmt`.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const USERS = `A user has a name, an active flag and an admin flag.
A session belongs to a user.
Given users from @db.users.
Given sessions from @db.sessions.
Get users with active equals true as active users.
Whenever a user is removed, remove that user's sessions.`
const TODO = `A todo has a title and a done flag.
Given todos from @db.todos.
Get todos with done equals false as left todos.
Only add a todo when its title is not empty.
Show todos as a list with title.`
const SHOP = `A product has a name and a stock number.
An order has a status of open, paid or cancelled and belongs to a product.
Given products from @db.products.
Given orders from @db.orders.
Whenever a product is removed, remove that product's orders.`

/** `want` holds every fair reading of the request, or nothing when it can't be said yet. */
const cases: { base: string; wish: string; like?: RegExp; want?: string | string[] }[] = [
  { base: USERS, wish: 'kick people out when we disable them', want: "Whenever a user is removed from active users, remove that user's sessions." },
  { base: USERS, wish: "you shouldn't be able to sign in if you're disabled", want: 'Only add a session when its user is in active users.' },
  { base: USERS, wish: 'one login at a time per person pls', want: 'Refuse anything that leaves more than 1 session per user.' },
  { base: USERS, wish: "don't let anyone delete an admin", want: 'Only remove a user when its admin equals false.' },
  { base: USERS, wish: 'if someone logs in they should count as active again', want: "Whenever a session is added, mark that session's user as active." },
  { base: USERS, wish: "actually drop the thing where deleting someone deletes their sessions, just don't allow deleting people who are signed in", want: 'Instead of statement 6, only remove a user when it has no sessions.' },
  { base: TODO, wish: 'never have more than two things on the go', want: 'Refuse anything that leaves more than 2 left todos.' },
  { base: TODO, wish: 'finished stuff should just disappear', want: ['Whenever a todo becomes done, remove that todo.', 'Instead of statement 5, show left todos as a list with title.'] },
  { base: TODO, wish: 'stop people from deleting something they haven\'t done yet', want: 'Only remove a todo when its done equals true.' },
  { base: SHOP, wish: 'take one off the stock when an order gets paid', want: "Whenever an order becomes paid, decrease stock of that order's product by 1." },
  { base: SHOP, wish: "we can't sell what we don't have, so stock can't go negative", want: 'Refuse anything that leaves products with stock less than 0.' },
  { base: SHOP, wish: 'only let people order stuff that is in stock', want: 'Get products with stock more than 0 as products in stock.\nOnly add an order when its product is in products in stock.' },
  { base: USERS, wish: 'email new users when they sign up', like: /answered by @\S+ .*Whenever a user is added, add an? [\w-]+ with user equals that user/, want: ['', '\nWhenever a user is removed, remove emails with user equals that user.'].flatMap((gone) => ['', ' after 10 seconds', ' after 30 seconds', ' after 60 seconds'].map((after) => `An email belongs to a user.\nEach email is answered by @email.send with sent or failed${after}.\nWhenever a user is added, add an email with user equals that user.${gone}`)) },
  { base: TODO, wish: 'sort my todos with the newest first', want: 'Instead of statement 5, show todos as a list with title, newest first.' },
  { base: SHOP, wish: 'let me search products by name' },
  { base: USERS, wish: 'only admins can delete other users', want: ['', ' or it is me', ' and it is not me'].flatMap((who) => { // whether you may delete yourself is left open, and guarding the flag is welcome
    const remove = `Given the signed-in user as me.\nOnly remove a user when I am an admin${who}.`
    const change = `${remove}\nOnly change admin of a user when I am an admin`
    return [remove, `${change}.`, `${change} or there are no admins.`]
  }) },
  { base: SHOP, wish: 'cancel orders that are older than 30 days' },
]

const program = resolve(process.argv[2] ?? 'given')
const run = async (words: string[], message?: unknown) => {
  const p = Bun.spawn([program, ...words], { stdout: 'pipe', stderr: 'pipe', stdin: message ? Buffer.from(JSON.stringify(message)) : 'ignore' })
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
  return { code: await p.exited, out, err }
}
/** Do these two do the same in every situation, and show the same? */
async function same(a: string, b: string): Promise<boolean> {
  const r = await run([], { ask: 'compare', files: [{ path: '/a.given', text: a }, { path: '/b.given', text: b }], path: '/a.given', other: '/b.given', upto: 2 })
  if (r.code) return false // it made up something that can't be read next to the reference
  const { apart, unsure } = JSON.parse(r.out)
  return !apart.length && !unsure
}

/** A question is answered with its first choice, until there are none. */
async function score({ base, wish, want, like }: (typeof cases)[number], at: string) {
  mkdirSync(at, { recursive: true })
  const path = `${at}/app.given`
  writeFileSync(path, `${base}\n`)
  const answers: string[] = []
  for (;;) {
    const r = await run(['fmt', path, '--add', wish, ...answers])
    const question = r.code === 2 && answers.length < 16 && /^(\d+)\. "/m.exec(r.out)
    if (question) { answers.push('--answer', `${question[1]}=a`); continue }
    const text = readFileSync(path, 'utf8')
    const added = text.split('\n').filter((l) => l.trim()).slice(base.split('\n').length).join('\n') // it may write the first ones another way too
    const open = !added || /Not settled:/.test(added)
    const said = `${added || (r.out + r.err).trim()}${answers.length ? `  (${answers.length / 2} asked)` : ''}`
    if (!want) return { right: open, said }
    if (open) return { right: false, said }
    if (like?.test(added.replace(/\s+/g, ' '))) return { right: true, said }
    for (const w of [want].flat()) if (await same(`${base}\n${w}`, text)) return { right: true, said }
    return { right: false, said }
  }
}

const results: { right: boolean; said: string }[] = []
let next = 0
await Promise.all(Array.from({ length: 4 }, async () => { for (let i = next++; i < cases.length; i = next++) results[i] = await score(cases[i]!, `${tmpdir()}/given-loose-eval/${process.pid}-${i}`) }))
results.forEach((r, i) => console.log(`${r.right ? 'right' : 'WRONG'}  ${cases[i]!.wish}\n       ${r.said.replace(/\n/g, '\n       ')}`))
console.log(`\n${results.filter((r) => r.right).length} of ${cases.length} right`)

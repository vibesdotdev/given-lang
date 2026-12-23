// How often does loose English become the right sentences? Scored on behaviour and not on wording: the
// draft has to do the same as a reference answer in every situation up to 2 of each thing.
// Asks a real model, so it is not part of the tests:  bun evals/loose.ts [model]

import { draft, differences } from '../src/draft'
import { canonical, type Spec } from '../src/ir'
import { read } from '../src/read'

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

const page = (s: Spec) => canonical(s.page.map(({ n: _n, ...m }) => m))
async function score({ base, wish, want, like }: (typeof cases)[number]) {
  const d = await draft(base, wish, '', 2)
  if (!want) return { right: !d.ok && d.cannot, d }
  if (!d.ok) return { right: false, d }
  if (like?.test(d.sentences.join(' ')) && !d.broken.length) return { right: true, d }
  const right = [want].flat().some((w) => {
    const ref = read(`${base}\n${w}`)
    try {
      return !differences(ref, d.spec).length && !differences(d.spec, ref).length && page(ref) === page(d.spec)
    } catch {
      return false // it made up something the reference does not have
    }
  })
  return { right, d }
}

if (import.meta.main) {
  if (process.argv[2]) process.env.GIVEN_MODEL = process.argv[2]
  const results: { right: boolean; text: string }[] = []
  let next = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < cases.length) {
      const i = next++
      const { right, d } = await score(cases[i]!)
      const said = d.ok ? d.sentences.join(' ') + (d.broken.length ? '  [warns: breaks something]' : '') : d.why.replace(/\n\s*/g, ' ')
      results[i] = { right, text: `${right ? 'right' : 'WRONG'}  ${cases[i]!.wish}\n       ${said}${d.rounds > 1 ? `  (${d.rounds} tries)` : ''}` }
    }
  }))
  results.forEach((r) => console.log(r.text))
  console.log(`\n${results.filter((r) => r.right).length} of ${cases.length} right, with ${process.env.GIVEN_MODEL ?? 'the default model'}`)
}

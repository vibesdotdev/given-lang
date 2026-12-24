// Lets you in as each person there is, to try an app on your own computer. Only "given run" starts this, and nothing that is built has it or asks
// for it: the server knows no other way in than a link, and this makes some, as whoever has the file with everything in it can.
//
//   node anyone.mjs app.sqlite http://127.0.0.1:5173/ people name email

import { createHash, randomBytes } from 'node:crypto'

const [file, address, table, ...names] = process.argv.slice(2)
const q = (x) => `"${x.replaceAll('"', '""')}"`
const MOST = 12, HOUR = 3_600_000
const warn = process.emitWarning
process.emitWarning = () => {}
const db = globalThis.Bun ? new (await import('bun:sqlite')).Database(file) : new (await import('node:sqlite')).DatabaseSync(file)
process.emitWarning = warn
db.exec('PRAGMA busy_timeout = 5000')
/** -1: whoever comes in by it needn't choose a password, as this is only to try an app. The one that somebody made in the app stays as it is, as they may be about to use it. */
function link(person) {
  const said = randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO given_links (hash, person, by_whom, made, until, known, maker) VALUES (?, ?, ?, ?, ?, 1, -1)').run(createHash('sha256').update(said).digest('base64url'), person, 'given run', Date.now(), Date.now() + HOUR)
  return `${address}given/enter#${said}`
}
const columns = names.map((n) => q(n.replaceAll('-', '_')))
const people = db.prepare(`SELECT id, ${columns.join(', ')} FROM ${q(table)} ORDER BY id LIMIT ${MOST + 1}`).all()
if (!people.length) console.log(`Nobody is in it yet. This lets the first one in, once, within an hour:\n  ${link(0)}`)
else {
  console.log('To try it as somebody, open their link. Each works once, within an hour:')
  for (const p of people.slice(0, MOST)) console.log(`  ${Object.values(p).slice(1).find((x) => x) ?? `number ${p.id}`}: ${link(p.id)}`)
  if (people.length > MOST) console.log('  and there are more.')
}

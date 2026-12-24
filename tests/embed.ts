// What tries a page and the databases, as part of the program: blood/files has them as they are, and blood/embedded.blood as texts. Of the
// targets it has only which there are and their hashes. bun tests/embed.ts makes that anew, and a test says when it is due.
import { readdirSync, readFileSync } from 'node:fs'

const file = (name: string) => readFileSync(new URL(`../blood/files/${name}`, import.meta.url), 'utf8')
const raw = (name: string, says: string, text: string) => { let end = '#'; while (text.includes(`"${end}`)) end += '#'; return `/// ${says}\npub const ${name}: str = r${end}"${text}"${end}\n` }
/** Which targets are released with this version of Given, and the hash of each: files_hash in blood/targets.blood makes the same one. The targets
 * themselves are not in the program. */
const targets = new URL('../targets/', import.meta.url)
const released = readdirSync(targets, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().map((name) => {
  const at = new URL(`${name}/`, targets)
  const files = readdirSync(at, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').split(`/targets/${name}/`).at(-1)!)
    .filter((f) => !f.split('/').some((x) => x.startsWith('.') || x === 'node_modules' || x === '__pycache__')).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  const hash = new Bun.CryptoHasher('sha256').update('given target 1\n')
  for (const f of files) { const text = readFileSync(new URL(f, at)); hash.update(`${Buffer.byteLength(f)} ${f}\n${text.length} `).update(text).update('\n') }
  const says = JSON.parse(readFileSync(new URL('target.json', at), 'utf8'))
  return `Released { name: "${name}", version: "${says.version}", can: "${says.can.join(' ')}", on: "${Object.keys(says.on ?? {}).join(' ')}", sha256: "${hash.digest('hex')}" }`
})
const given = `/// A target that is released with this version of Given. It isn't in the program: "given add" gets it, and holds it to this hash.\npub struct Released { name: str, version: str, can: str, on: str, sha256: str }\npub fn released() -> Vec<Released> {\n    [\n${released.map((r) => `        ${r}`).join(',\n')}\n    ]\n}\n`
export const EMBEDDED = `namespace given.english\n\n// Made by tests/embed.ts from blood/files, and from targets/ only the hashes, so change it there.\n\n${[
  raw('LOOK', 'What opens a page in a browser.', file('look.mjs')),
  raw('LOOK_PARTS', 'What tries a part that somebody drew, after that.', file('look-parts.mjs')),
  raw('LOOK_SHOW', 'What shows such a part to whoever says yes or no to it, after the first.', file('look-show.mjs')),
  raw('TRY_POSTGRES', 'What tries Postgres.', file('try.postgres.sql')), raw('TRY_MYSQL', 'What tries MySQL.', file('try.mysql.sql')), given].join('\n')}`
if (import.meta.main) await Bun.write(new URL('../blood/embedded.blood', import.meta.url), EMBEDDED)

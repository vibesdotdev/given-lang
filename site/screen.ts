// What the page "From sentence to screen" shows: samples/repairs.given, the files Given writes for it, and the same app in three looks.
// The code is cut out of those files as the site is made. When Given writes something else, so does the page, or it stops here.
import { compile } from 'svelte/compiler'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given } from '../tests/given'
import { pageOf } from '../tests/page'
import { sentencesOf } from './ink'

const root = resolve(import.meta.dir, '..')
export type Piece = { file: string; lang: string; from: number; to: number; text: string }
export type Part = { says: string; n: number; place: string; where: string; press?: string; pieces: Piece[] }

/** A sentence by how it starts, where its code is (a file, and from which line to which), and what of the page it is. */
const PARTS: { says: string; code: [file: string, from: string, to: string][]; place: string; where: string; press?: string }[] = [
  { says: 'Show waiting repairs as a list', code: [['WaitingRepairs.svelte', '<section', '</section>']], place: 'section:has(> #waiting-repairs)', where: 'A list with a heading, and a line for each repair' },
  { says: 'Each repair in waiting repairs has a "Start" button', code: [['logic/buttons/start-repair.ts', '// Each repair', '})'], ['WaitingRepairs.svelte', '      <button', '      <button']], place: 'section:has(> #waiting-repairs) li > button', where: 'A button on each of those lines' },
  { says: 'Refuse anything that leaves more than 2', code: [['logic/rules/s011.ts', '// Refuse', 'atMost'], ['App.svelte', '  <p role="alert"', '  <p role="alert"']], place: '[role=alert]', where: 'What somebody is told who starts a third one', press: 'section:has(> #waiting-repairs) li > button' },
  { says: 'Show a form to add a repair', code: [['AddRepair.svelte', '<form', '</form>']], place: 'form[aria-label="Add repair"]', where: 'A form that knows the customers' },
  { says: 'Show a header that stays', code: [['App.svelte', '<header', '</header>'], ['layout.css', '  .stays', '  .stays']], place: 'body > header', where: 'The bar at the top, which stays when you scroll' },
  { says: 'Put waiting repairs, repairs in progress and repairs to collect beside', code: [['App.svelte', '    <div class="beside">', '    </div>'], ['layout.css', '  .beside {', '  .beside {']], place: '.beside:has(#waiting-repairs)', where: 'Three lists side by side, if there’s room' },
]
export const SEED = {
  customers: [{ name: 'Noor', phone: '555 0142' }, { name: 'Pim', phone: '555 0117' }, { name: 'Aiko', phone: '555 0163' }],
  repairs: [{ bike: 'Red city bike', problem: 'Flat tyre', stage: 'waiting', customer: 1 }, { bike: 'Cargo bike', problem: 'Slipping chain', stage: 'started', customer: 2 }, { bike: 'Blue racer', problem: 'New brakes', stage: 'started', customer: 3 }, { bike: 'Folding bike', problem: 'Loose saddle', stage: 'ready', customer: 2 }],
}
const AGAIN = 'Instead of statement 22, each repair in waiting repairs has a "Begin" button to mark that repair as started.'

/** From the first line that starts with `from` to the next that starts with `to`, set as far left as it goes. */
export function piece(file: string, all: string, from: string, to: string): Piece {
  const lines = all.split('\n'), a = lines.findIndex((x) => x.startsWith(from)), b = lines.findIndex((x, i) => i >= a && x.startsWith(to))
  if (a < 0 || b < 0) throw new Error(`${file} was expected to have lines from "${from}" to "${to}"`)
  const cut = lines.slice(a, b + 1), left = Math.min(...cut.filter((x) => x).map((x) => x.search(/\S/)))
  return { file, lang: file.split('.').pop()!, from: a + 1, to: b + 1, text: cut.map((x) => x.slice(left)).join('\n') }
}

export async function screen(at: string) {
  const dir = join(at, 'screen'), out = join(dir, 'app')
  mkdirSync(dir)
  const text = readFileSync(join(root, 'samples/repairs.given'), 'utf8'), program = join(dir, 'repairs.given')
  const build = () => { const r = given(['build', 'repairs.given', '--to', 'svelte', '--out', 'app'], dir); if (r.code) throw new Error(r.out + r.err); return r.out }
  writeFileSync(program, text)
  build()
  const read = (file: string) => readFileSync(join(out, file), 'utf8')
  const sentences = sentencesOf(text)
  const parts: Part[] = PARTS.map(({ says, code, ...rest }) => {
    const i = sentences.findIndex((x) => x.startsWith(says))
    if (i < 0) throw new Error(`samples/repairs.given doesn't say: ${says}`)
    return { ...rest, says: sentences[i]!, n: i + 1, pieces: code.map(([file, from, to]) => piece(file, read(file), from, to)) }
  })

  const mine = { css: readFileSync(join(import.meta.dir, 'looks/page.css'), 'utf8'), svelte: readFileSync(join(import.meta.dir, 'looks/Board.svelte'), 'utf8') }
  const plain = await pageOf(out)
  // Somebody's own component, in a folder where Given wrote the rest. What it says about its own looks goes in the head.
  const own = join(dir, 'own')
  cpSync(out, own, { recursive: true })
  writeFileSync(join(own, 'App.svelte'), mine.svelte)
  const { css } = compile(mine.svelte, { filename: join(own, 'App.svelte'), generate: 'client' })
  const board = (await pageOf(own)).replace('<title>own</title>', '<title>Spoke &amp; Wheel</title>').replace('</style>', () => `${css!.code}</style>`)

  // Now page.css and a component are changed by hand, a sentence is added, and it is all built again.
  writeFileSync(join(out, 'page.css'), read('page.css') + mine.css)
  const styled = await pageOf(out)
  writeFileSync(join(out, 'WaitingRepairs.svelte'), read('WaitingRepairs.svelte') + '<!-- changed by hand -->\n')
  const before = { css: read('page.css'), svelte: read('WaitingRepairs.svelte') }
  writeFileSync(program, `${text}${AGAIN}\n`)
  const answer = build().split('\n').filter((x) => /^ {2}(wrote|removed|left alone|behaves)/.test(x)).join('\n')
  if (read('page.css') !== before.css || read('WaitingRepairs.svelte') !== before.svelte) throw new Error('what was changed by hand was written over')
  // The page says that this app doesn't compile until somebody mends it.
  if (await pageOf(out).then(() => true, () => false)) throw new Error('a component that was left behind was expected not to compile')
  return { parts, puts: sentences.flatMap((x, i) => (x.startsWith('Put ') ? [{ says: x, n: i + 1 }] : [])), count: sentences.length, mine, again: AGAIN, answer, apps: { plain, css: styled, board } }
}

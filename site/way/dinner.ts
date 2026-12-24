// What the film on how.html shows: an app of four sentences, site/programs/dinner. Its code, its numbers and what Given says about it are what `given` made of it while the site was made.
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { givenToo } from '../../tests/given'
import { ink, names } from '../ink'
import { beside, coloured } from './shop'

const root = resolve(import.meta.dir, '../programs/dinner')
const under = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).filter((x) => !x.name.startsWith('.')).flatMap((x) => (x.isDirectory() ? under(join(dir, x.name)) : [join(dir, x.name)]))
const found = (what: string, how: RegExp, text: string) => { const m = how.exec(text); if (!m) throw new Error(`the film needs ${what}, and didn't find it in: ${text}`); return m[1]! }

/** `lines`: the whole program. `instead`: the line added for a bigger table, and `bigger` what the last line then says. `forgot`: whether Given found that a dish is left when its guest is not. */
export type Told = {
  lines: string[]; instead: string; bigger: string; seats: string; button: string; dish: string; follows: string
  code: string; mine: string; form: string; long: number; count: number; changed: number; tried: number; refusal: string; forgot: boolean
}
export async function dinner(at: string): Promise<Told> {
  const dir = join(at, 'dinner'), other = join(at, 'dishes'), file = join(dir, 'dinner.given')
  cpSync(root, dir, { recursive: true }); cpSync(root, other, { recursive: true })
  const text = readFileSync(file, 'utf8'), dishes = readFileSync(join(other, 'dishes.given'), 'utf8'), lines = text.trim().split('\n'), known = names(`${text}\n${dishes}`), of = (x: string) => ink(x, known)
  const build = async () => { const r = await givenToo(['build', 'dinner.given'], dir); if (r.code) throw new Error(`the dinner ended with ${r.code}: ${r.out}${r.err}`); return r.out }
  const follows = dishes.trim().split('\n').at(-1)!, dish = dishes.split('\n').find((x) => x.startsWith('A dish'))!
  writeFileSync(join(other, 'dishes.given'), dishes.replace(`${follows}\n`, ''))
  const [first, without] = await Promise.all([build(), givenToo(['check', 'dishes.given'], other)])
  const files = under(join(dir, 'out')), rule = readFileSync(join(dir, 'out/dinner/typescript/rules/s004.ts'), 'utf8'), list = join(dir, 'out/dinner/svelte/Guests.svelte'), was = readFileSync(list, 'utf8'), form = readFileSync(join(dir, 'out/dinner/svelte/AddGuest.svelte'), 'utf8')
  const long = files.map((x) => readFileSync(x, 'utf8').trimEnd().split('\n').length).reduce((a, b) => a + b, 0)
  const instead = 'Instead of statement 4, never allow more than 6 guests.'
  writeFileSync(file, `${text}${instead}\n`)
  const second = await build(), now = was.replace('>Guests<', '>Who’s coming<')
  if (now === was) throw new Error('the list of guests was expected to have a heading')
  return {
    lines: lines.map(of), instead: of(instead), bigger: of(lines.at(-1)!.replace('4', '6')), seats: of('Show guests around a table, and let me drag them to a chair.'), button: of('The "Add guest" button is large and green.'), dish: of(dish), follows: of(follows),
    code: coloured('s004.ts', rule.trim().split('\n').at(-1)!), mine: found('the changed heading', /(<del>[^]*?<\/ins>)/, beside('Guests.svelte', now, was)), form: coloured('AddGuest.svelte', form.split('\n').slice(1).join('\n')), long, count: files.length,
    changed: Number(found('how much was written', /: (\d+) written/, second)), tried: Number(found('how much was tried', /in all (\d+) changes/, first)), refusal: found('what is refused', /"(There can.*?)"/, rule).replace("'", '’'),
    forgot: without.code === 1 && /BREAKS Every dish belongs to a guest/.test(without.out),
  }
}

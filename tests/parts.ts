// What the tests of parts share: apps with a part that a person wrote, in a folder of their own.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, delimiter, join } from 'node:path'
import { about, given, program } from './given'
import { dir } from './helpers'

/** Trying a part takes Playwright and a browser. Without it these tests are left out, but never where all of them have to run. */
export const NO_BROWSER = ![join(process.cwd(), 'node_modules/playwright'), ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p).flatMap((p) => (basename(p) === 'playwright' ? [p] : [join(p, 'playwright')]))].some((p) => existsSync(join(p, 'package.json')))
if (NO_BROWSER && process.env.CI) throw new Error('Trying a part needs Playwright and a browser: npm install playwright && npx playwright install chromium')

export const TABLE = `A guest has a name and a chair number.
Refuse anything that leaves guests with chair less than 0.
Refuse anything that leaves guests with chair more than 6.
Refuse anything that leaves guests where the number of guests with chair equals their chair is more than 1.
Show guests around a table, and let me drag them to a chair.
`
export const CALENDAR = `A workout has a day date and a kind of run, swim or rest.
Refuse anything that leaves workouts where the number of workouts with day equals their day is more than 1.
Show workouts on a calendar with their kind, and let me press a day to add one.
`
export const drawn = (name: string) => readFileSync(join(import.meta.dir, 'parts', `${name}.svelte`), 'utf8')
/** An app in a folder of its own, with this in place of what somebody drew. */
export function app(text: string, file: string, part?: string) {
  const at = dir()
  mkdirSync(join(at, 'parts/app'), { recursive: true })
  const says = (x: string) => writeFileSync(join(at, 'app.given'), x)
  const draws = (x: string) => writeFileSync(join(at, 'parts/app', file), x)
  says(text)
  if (part !== undefined) draws(part)
  return { at, says, draws, to: 'svelte', env: {} as Record<string, string>, run(verb: string, ...more: string[]) { return given([verb, 'app.given', '--to', this.to, ...more], at, this.env) } }
}
/** An app with something in the place of an AI: it gives these answers, one after another, and then the last again. No AI is asked, and none wrote them. */
export function asking(text: string, file: string, answers: string[], part?: string) {
  const x = app(text, file, part)
  const home = join(x.at, '..', `${basename(x.at)}-ai`)
  mkdirSync(home)
  answers.forEach((a, i) => writeFileSync(join(home, `answer.${i + 1}`), a))
  // It is a command by the name of claude, so that what goes with a picture is asked for as it is of the real one.
  writeFileSync(join(home, 'claude'), `#!/bin/sh
cd '${home}'
n=1; while [ -e "asked.$n" ]; do n=$((n + 1)); done
cat > "asked.$n"; printf '%s\\n' "$@" > "with.$n"
[ -e "answer.$n" ] || n=${answers.length}
cat "answer.$n"
`)
  chmodSync(join(home, 'claude'), 0o755)
  x.env = { PATH: `${home}${delimiter}${process.env.PATH}`, GIVEN_COMMAND: `'${home}/claude'` }
  const asked = () => { const all: string[] = []; for (let i = 1; existsSync(join(home, `asked.${i}`)); i++) all.push(readFileSync(join(home, `asked.${i}`), 'utf8')); return all }
  return Object.assign(x, { home, asked })
}
/** What someone in a terminal sees who types these, each after the words it answers. */
export function typing(x: ReturnType<typeof app>, words: string[], says: [string, string][]) {
  const run = `
import json, os, pty, sys
pid, fd = pty.fork()
if pid == 0: os.execvp(sys.argv[2], sys.argv[2:])
out = b''
def more():
    global out
    try: got = os.read(fd, 9999)
    except OSError: got = b''
    out += got
    return len(got) > 0
at = 0
for after, say in json.loads(sys.argv[1]):
    while after.encode() not in out[at:] and more(): pass
    at = len(out)
    try: os.write(fd, say.encode() + b'\\n')
    except OSError: break
while more(): pass
sys.stdout.buffer.write(out)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))`
  const p = Bun.spawnSync(['python3', '-c', run, JSON.stringify(says), program, ...words, '--to', x.to], { cwd: x.at, env: { ...about, ...x.env }, stdout: 'pipe', stderr: 'pipe' })
  return { code: p.exitCode, out: p.stdout.toString().replaceAll('\r\n', '\n').replace(/\x1b\[\d*m/g, '') }
}

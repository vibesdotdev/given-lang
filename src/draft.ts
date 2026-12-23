// Loose English to sentences. A model writes a draft, and that is all it does: the draft has to be
// readable by the same fixed grammar as everything else, it is said back in that grammar, and it is
// checked, before a person decides. Nothing a model writes is ever run or built directly.

import { writeFileSync } from 'node:fs'
import type { Spec } from './ir'
import { FORMS, ReadError, read } from './read'
import { sayerOf } from './say'
import { Teller, everything, machineFor, explore } from './check'
import { checkAll, type Checked } from './build'
import { Machine, encode } from './world'

/** Takes a question on its input and answers on its output. Anything that does that can be used. */
export type Model = (prompt: string) => Promise<string>

const SYSTEM = 'You turn requests into sentences of a small controlled language called Given. You answer only with sentences of that language, one per line.'

/** Claude Code by default. GIVEN_MODEL picks the model; GIVEN_COMMAND replaces the whole command. */
export const localModel: Model = async (prompt) => {
  const command = process.env.GIVEN_COMMAND
    ? ['sh', '-c', process.env.GIVEN_COMMAND]
    : ['claude', '-p', '--system-prompt', SYSTEM, '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', ...(process.env.GIVEN_MODEL ? ['--model', process.env.GIVEN_MODEL] : [])]
  if (!Bun.which(command[0]!)) throw new Error('There is no model here to ask. GIVEN_COMMAND can say what to ask instead: any command that reads a question and writes an answer.')
  const p = Bun.spawn(command, { stdin: new Blob([prompt]), stdout: 'pipe', stderr: 'pipe', cwd: process.env.TMPDIR ?? '/tmp' })
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited])
  if (code) throw new Error(`The model could not be asked: ${(err || out).trim().slice(0, 500)}`)
  return out
}

const rules = `These are examples of every kind of sentence there is:
${FORMS.map((f) => `  ${f}`).join('\n')}

How it works:
- Sentences are numbered in order. The file only grows. To change what sentence 4 says, write "Instead of statement 4, …" with the whole new sentence. To drop it, write "Forget statement 4."
- A named set is always up to date. "Whenever a user is removed from active users" covers both deleting a user and making them not active, so prefer it over naming one cause.
- To follow up on every single one, name the thing itself: "Whenever a comment is added, …". A set such as "posts that have no comments" only changes at the first and last one, and a post also leaves it by being removed.
- "Whenever" makes something happen. "Only … when …" and "Refuse anything that leaves …" stop something from happening. "There are never …" is a promise that gets checked and does nothing by itself.
- "Refuse anything that leaves …" can limit how many there are, or a field: "Refuse anything that leaves guests with age less than 18."
- One word for each thing and field, in the singular: "belongs to a user" makes a field called user. Things have an id already.
- Reuse the names the file already has. Add nothing that was not asked for.
- "Given the signed-in user as me." comes before any sentence with "I", "my" or "me", unless the file has it already. Then "Only add …", "Only change …" and "Only remove … when …" can say who may: "when I am an admin", "when its owner is me", "when I am an admin or it is me".
- Use "me" only when the request is about who is asking. A limit that holds for everyone doesn't need it.
- When you write "when I am an admin", or any other right that is a field, add "Only change admin of a user when …" too, or anyone could give it to themselves.
- Dates are days, written 2026-12-23. There is no way to say today, times of day, or searching.
- "Its" is what the sentence is about, and "their" is each of the ones being looked through: "Whenever a room is removed, remove bookings with room equals that room", "Get bookings whose cost is more than their room's size times 2 as dear bookings".
- Another service, such as payments, email or a report, is a thing with an answer: "A charge belongs to an order and has an amount number.", "Each charge is answered by @bank.charge with paid, declined or failed after 30 seconds.", "Whenever a charge becomes paid, …". To ask, add one.

Answer with the sentences to add, one per line, and nothing else. No numbers, no quotes around them, no explanation.
If the request cannot be said with these kinds of sentence, answer with one line: CANNOT: and what is missing.`

export type Draft =
  | { ok: false; why: string; cannot: boolean; rounds: number }
  | { ok: true; spec: Spec; from: number; sentences: string[]; broken: { title: string; story: string[] }[]; notes: string[]; rounds: number }

const clean = (answer: string): string[] =>
  answer.replace(/^```\w*$/gm, '').split('\n').map((l) => l.trim().replace(/^(\d+[.)]|[-*])\s+/, '')).filter((l) => l && !l.startsWith('#')).map((l) => (/\.$/.test(l) ? l : `${l}.`))

const append = (source: string, sentences: string[]) => `${source.trimEnd()}\n\n${sentences.join('\n')}\n`

export async function draft(source: string, wish: string, key: string, scope: number, model: Model = localModel, tries = 4): Promise<Draft> {
  const before = read(source, key)
  const sayer = sayerOf(before)
  const from = before.statements.length + 1
  const now = before.statements.length
    ? before.statements.map((s) => `${s.n}. ${s.words}.${s.forgottenBy ? ` (replaced by ${s.forgottenBy})` : ''}`).join('\n')
    : '(empty)'
  const borrowed = before.modules.map((m) => `Used from ${m.name}.given:\n${m.spec.statements.filter((s) => !s.forgottenBy).flatMap((s) => s.meanings).map((m2) => sayer.say(m2)).join('\n')}`).join('\n\n')
  const task = `${rules}\n\nThe file now:\n${now}\n${borrowed ? `\n${borrowed}\n` : ''}\nThe request:\n${wish}\n`
  const old = new Set(problems(checkAll(before, { statements: [], checks: {}, built: {} }, scope)).map((c) => c.title))
  let talk = task
  let why = ''
  for (let round = 1; round <= tries; round++) {
    const answer = await model(talk)
    const cannot = /^\W*CANNOT:\s*(.*)/im.exec(answer)
    if (cannot) return { ok: false, cannot: true, rounds: round, why: `There is no sentence for this yet: ${cannot[1]!.trim()}` }
    const sentences = clean(answer)
    let spec: Spec
    try {
      spec = read(append(source, sentences), key)
      if (spec.statements.length < from) throw new ReadError(from, 0, 'there was no sentence in the answer')
    } catch (e) {
      if (!(e instanceof ReadError)) throw e
      why = `The closest I got was:\n${sentences.map((s) => `  ${s}`).join('\n')}\nbut statement ${e.n} can't be read: ${e.message}. ${e.hint.split('\n')[0]}`
      talk = `${task}\nYou answered:\n${sentences.join('\n')}\n\nThat can't be read. Sentence ${e.n - from + 1} of your answer: ${e.message}. ${e.hint}\nAnswer again with all the sentences to add.`
      continue
    }
    const broken = problems(checkAll(spec, { statements: [], checks: {}, built: {} }, scope)).filter((c) => !old.has(c.title)).map(({ title, result }) => ({ title, story: result.status === 'broken' ? result.story : [], suggest: result.status === 'broken' ? result.suggest : [] }))
    if (broken.length && round < tries) {
      talk = `${task}\nYou answered:\n${sentences.join('\n')}\n\nThat can be read, but it breaks something:\n${broken.map((b) => `${b.title}.\n${b.story.join('\n')}${b.suggest.length ? `\nThis would make it hold: ${b.suggest.join(' ')}` : ''}`).join('\n')}\nIf the request asks for exactly this, answer the same again. Otherwise answer with all the sentences to add, corrected.`
      const again = clean(await model(talk))
      try {
        const next = read(append(source, again), key)
        const left = problems(checkAll(next, { statements: [], checks: {}, built: {} }, scope)).filter((c) => !old.has(c.title))
        if (left.length < broken.length) return { ok: true, spec: next, from, sentences: again, rounds: round + 1, broken: left.map((c) => ({ title: c.title, story: c.result.status === 'broken' ? c.result.story : [] })), notes: differences(before, next) }
      } catch (e) { if (!(e instanceof ReadError)) throw e }
    }
    return { ok: true, spec, from, sentences, broken, rounds: round, notes: differences(before, spec) }
  }
  return { ok: false, cannot: false, why, rounds: tries }
}

const problems = (cs: Checked[]) => cs.filter((c) => c.result.status === 'broken')

/** The shortest situations in which the new sentences make something else happen, told as a story. */
export function differences(before: Spec, after: Spec, most = 2): string[] {
  const out: string[] = []
  const slice = everything(after)
  const now = machineFor(after, slice, 2)
  // The same shapes as now, but reacting the way it did before.
  const was = new Machine({ ...before, things: after.things, ones: after.ones, me: after.me, sources: after.sources }, now.ids, now.fields, { rules: before.rules, guards: before.guards, refuses: before.refuses }, now.most)
  const tell = new Teller(after)
  const seen = new Set<string>()
  let looked = 0
  explore(now, () => {}, (v, a, o) => {
    if (looked++ > 40_000) return true
    if (a.do !== 'add' && a.do !== 'remove' && a.do !== 'change') return
    const b = was.step(v.world, a)
    if (o.end === 'full' || b.end === 'full' || (o.end === b.end && (o.end !== 'ok' || b.end !== 'ok' || encode(o.world) === encode(b.world)))) return
    const reason = o.end === 'ok' ? [...o.fired].join() : o.end === 'refused' ? `no ${o.by}` : 'loop'
    if (seen.has(reason)) return
    seen.add(reason)
    const end = (x: typeof o) => (x.end === 'ok' ? tell.world(x.world) : x.end === 'refused' ? 'that is refused' : 'that never finishes')
    out.push([`${out.length ? 'Another' : 'A'} difference this makes:`, ...[...tell.path(v), tell.action(a)].map((l, i) => `  ${i + 1}. ${l}`), `  Before: ${end(b)}.`, `  Now:    ${end(o)}.`].join('\n'))
    return out.length >= most
  })
  return out
}

/** Add accepted sentences to a file, with what was asked for beside them. */
export function addTo(file: string, source: string, wish: string, sentences: string[]) {
  writeFileSync(file, `${source.trimEnd()}${source.trim() ? '\n\n' : ''}# Asked for: ${wish.replace(/\s+/g, ' ')}\n\n${sentences.join('\n')}\n`)
}

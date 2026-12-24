// Things that are kept elsewhere, reached through a program of anyone's own: see "Sources" in DESIGN.md. It is sent one JSON
// message and answers it. What it says is not trusted: all of it is looked at before any of it is taken.

import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { arrive, broken, connect, Live, type Named, Refused, type Row, Stale, type Store, type Table, tell, type Write } from './given'

type Field = { name: string; as: string; type: 'flag' | 'text' | 'number' | 'date' | 'choice' | 'ref'; options?: string[]; to?: string }
/** One table of a source. `name` is what it is called there, and `as` what a field is called in the code here. */
export type Shape = { source: string; name: string; set: string; table: Table<any>; single?: true; fields: Field[] }
type Settings = { run: string | string[]; with?: unknown; every?: number; seconds?: number; acts?: boolean }
type Any = Record<string, any>

/** Something that isn't as it should be: a source that is behind and since when, or a sentence that something already breaks. */
export type Trouble = { source: string; since?: Date; why: string }

const places: Place[] = []
class Troubles extends Live<Trouble[]> {
  protected now(): Trouble[] {
    return [
      ...places.filter((p) => p.why).map((p) => ({ source: `@${p.name}`, since: p.good, why: p.why })),
      ...(places.length ? broken() : []).map((b) => ({ source: '', why: `${b.n} of what is here already break${b.n === 1 ? 's' : ''} statement ${b.statement}: ${b.why}` })),
    ]
  }
  get value(): Trouble[] { return this.now() }
}
/** What to show whoever runs this program. It is empty when all is well. */
export const troubles = new Troubles()

// ---- ids. Elsewhere they can be words. Here they are numbers, made from the word, so that they are the same after a restart
// and on every machine without keeping a list. They start where no id that is a number gets.

const WORDS = 2 ** 52
const words = new Map<number, string>()
function numbered(id: number | string): number {
  if (typeof id === 'number') return id
  const n = WORDS + Number(createHash('sha256').update(id).digest().readBigUInt64BE() >> 12n)
  const was = words.get(n)
  if (was !== undefined && was !== id) throw new Error(`the ids ${JSON.stringify(was)} and ${JSON.stringify(id)} can't be told apart here`)
  words.set(n, id)
  return n
}
const worded = (n: number): number | string => words.get(n) ?? n
const is_id = (x: unknown) => (typeof x === 'number' ? Number.isInteger(x) && x >= 1 && x < WORDS : typeof x === 'string' && x !== '')
const is_day = (x: unknown) => typeof x === 'string' && (x === '' || (/^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x)))
const fits = (f: Field, x: unknown) =>
  f.type === 'flag' ? typeof x === 'boolean' : f.type === 'number' ? Number.isSafeInteger(x) : f.type === 'date' ? is_day(x) : f.type === 'choice' ? f.options!.includes(x as string) : f.type === 'ref' ? x === 0 || is_id(x) : typeof x === 'string'
const wanted = (f: Field) =>
  f.type === 'flag' ? 'true or false' : f.type === 'number' ? 'a whole number' : f.type === 'date' ? 'a day such as 2026-12-23, or ""' : f.type === 'choice' ? `one of ${f.options!.join(', ')}` : f.type === 'ref' ? 'an id, or 0' : 'a text'
const short = (x: unknown) => { const s = JSON.stringify(x) ?? 'nothing'; return s.length > 60 ? `${s.slice(0, 60)}…` : s }

// ---- running it

type Message = { ask: 'about' | 'read' | 'write'; [key: string]: unknown }
const MOST = 1 << 28 // as much as one answer can be
type Ended = { code: number | null; out: string; err: string; wrong?: string }

/** The names of the variables that settings point to, as {"env": "CRM_KEY"}. */
function secrets(x: unknown): string[] {
  if (!x || typeof x !== 'object') return []
  if (!Array.isArray(x) && typeof (x as Any).env === 'string' && Object.keys(x).length === 1) return [(x as Any).env]
  return Object.values(x).flatMap(secrets)
}
/** Where a secret seems to be written in the settings themselves. */
function written(x: unknown, at = 'with'): string | undefined {
  if (typeof x === 'string') return /(key|token|secret|password|passphrase)$/i.test(at) && x ? at : /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(x) ? at : undefined
  if (x && typeof x === 'object' && !Array.isArray(x) && secrets(x).length === 1 && 'env' in x) return
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { const found = written(v, Array.isArray(x) ? at : `${at}.${k}`); if (found) return found }
}

type Reading = { version?: string; there: Map<string, Map<number, Row>> }
type Different = { shape: Shape; id: number; row?: Row }

/** One source, as it was last read. */
class Place implements Store {
  /** When what is here was last all there is there. */
  good = new Date()
  why = ''
  private there: Reading['there'] = new Map()
  private version?: string
  private writes?: 'one' | 'together'
  private repeats = false
  private must = false // look again before anything is changed
  private turn = 0
  private busy = false
  private emptied = new Set<string>()
  private left = new Map<string, string>()
  readonly name: string
  private readonly how: Settings
  private readonly dir: string
  private readonly shapes: Shape[]

  constructor(name: string, how: Settings, dir: string, shapes: Shape[]) {
    this.name = name
    this.how = how
    this.dir = dir
    this.shapes = shapes
    const about = this.ask({ ask: 'about' })
    if (about.source !== 1) throw new Error(`@${name} was asked in version 1 of the messages, and answers in ${short(about.source)}`)
    if (about.writes !== undefined && about.writes !== 'one' && about.writes !== 'together') throw new Error(`@${name} says it writes ${short(about.writes)}, which is not "one" or "together"`)
    const lacks = (about.lacks ?? []) as { table: string; field?: string; why: string }[]
    if (lacks.length) throw new Error(`@${name} can't be used: ${lacks.map((l) => `${l.table}${l.field ? `, ${l.field}` : ''}: ${l.why}`).join('; ')}`)
    this.writes = about.writes
    this.repeats = about.repeats === true
    const first = this.reading(this.ask({ ask: 'read' }))
    this.there = first.there
    this.version = first.version
  }

  // -- asking

  private get seconds() { return this.how.seconds ?? 10 }
  private message(m: Message) {
    const tables = this.shapes.map((s) => ({ table: s.name, set: s.set, fields: s.fields.map(({ as, ...f }) => f) }))
    return JSON.stringify({ source: 1, with: this.how.with ?? {}, tables, ...m })
  }
  private get program(): [string, string[]] {
    const [run, ...rest] = [this.how.run].flat()
    return [run!.includes('/') ? resolve(this.dir, run!) : run!, rest]
  }
  /** Without what is secret, whatever the program let slip. */
  private clean(text: string) {
    for (const name of secrets(this.how.with)) { const x = process.env[name]; if (x) text = text.replaceAll(x, `(${name})`).replaceAll(JSON.stringify(x).slice(1, -1), `(${name})`).replaceAll(encodeURIComponent(x), `(${name})`) }
    return text
  }
  private answered(r: Ended): Any {
    if (r.wrong) throw new Error(r.wrong)
    if (r.code !== 0) throw new Error(this.clean((r.err.trim() || r.out.trim() || 'it stopped without saying why')).slice(-500))
    try { const said = JSON.parse(r.out); if (said && typeof said === 'object') return said } catch {}
    throw new Error(`what it answered is not JSON: ${short(this.clean(r.out))}`)
  }
  private ask(m: Message): Any {
    const [run, args] = this.program
    const r = spawnSync(run, args, { cwd: this.dir, input: this.message(m), encoding: 'utf8', timeout: this.seconds * 1000, killSignal: 'SIGKILL', maxBuffer: MOST, windowsHide: true })
    const code = (r.error as Any | undefined)?.code
    return this.answered({ code: r.status, out: r.stdout ?? '', err: r.stderr ?? '', wrong: code && code !== 'EPIPE' ? this.stopped(code) : undefined })
  }
  private stopped(code: string) {
    return code === 'ETIMEDOUT' ? `it did not answer within ${this.seconds} second${this.seconds === 1 ? '' : 's'}` : code === 'ENOBUFS' ? 'it answered more than fits in memory here' : `${[this.how.run].flat()[0]} can't be run (${code})`
  }
  /** The same, while other things go on. */
  private asking(m: Message): Promise<Any> {
    const [run, args] = this.program
    return new Promise<Ended>((done) => {
      const p = spawn(run, args, { cwd: this.dir, stdio: 'pipe', windowsHide: true })
      const [out, err] = [[] as Buffer[], [] as Buffer[]]
      let size = 0
      const stop = (code: string) => { p.kill('SIGKILL'); done({ code: null, out: '', err: '', wrong: this.stopped(code) }) }
      const late = setTimeout(() => stop('ETIMEDOUT'), this.seconds * 1000)
      p.stdout.on('data', (x: Buffer) => { out.push(x); if ((size += x.length) > MOST) stop('ENOBUFS') })
      p.stderr.on('data', (x: Buffer) => err.push(x))
      p.on('error', (e: Any) => { clearTimeout(late); done({ code: null, out: '', err: '', wrong: this.stopped(e.code) }) })
      p.on('close', (code) => { clearTimeout(late); done({ code, out: Buffer.concat(out).toString(), err: Buffer.concat(err).toString() }) })
      p.stdin.on('error', () => {}) // it may well stop without reading everything
      p.stdin.end(this.message(m))
    }).then((r) => this.answered(r))
  }

  // -- reading

  /** What it says is there. If anything has the wrong shape nothing of it counts, as leaving that out would look as if it is gone. */
  private reading(said: Any): Reading {
    if (said.same === true && this.version !== undefined) return { version: this.version, there: this.there }
    if (!said.rows || typeof said.rows !== 'object') throw new Error('it answered without rows')
    const there: Reading['there'] = new Map()
    for (const s of this.shapes) {
      const rows = new Map<number, Row>()
      if (!Array.isArray(said.rows[s.name])) throw new Error(`it answered without ${s.name}`)
      for (const r of said.rows[s.name] as Any[]) {
        if (!r || typeof r !== 'object' || !is_id(r.id)) throw new Error(`${s.name}: ${short(r?.id)} is no id, which is a text or a whole number from 1 up to ${WORDS - 1}`)
        const row: Any = { id: numbered(r.id) }
        for (const f of s.fields) {
          if (!(f.name in r)) throw new Error(`${s.name} ${short(r.id)} has no ${f.name}`)
          if (!fits(f, r[f.name])) throw new Error(`${s.name} ${short(r.id)}: ${f.name} is ${short(r[f.name])}, and not ${wanted(f)}`)
          row[f.as] = f.type === 'ref' ? numbered(r[f.name]) : r[f.name]
        }
        if (rows.has(row.id)) throw new Error(`${s.name} ${short(r.id)} is there twice`)
        rows.set(row.id, row as Row)
      }
      there.set(s.name, rows)
    }
    if (this.writes === 'together' && typeof said.version !== 'string') throw new Error('it answered without a version, which it needs to write a change together')
    return { version: typeof said.version === 'string' ? said.version : undefined, there }
  }
  /** Have what is different arrive here. `later`: some time has passed since the last reading. */
  private take(now: Reading, later: boolean) {
    const at = new Date()
    this.must = false
    const gone = this.shapes.filter((s) => s.table.rows.length && !now.there.get(s.name)!.size && !(later && this.emptied.has(s.name)))
    if (gone.length) {
      for (const s of gone) this.emptied.add(s.name)
      this.version = undefined
      return this.behind(`it says that there are no ${gone.map((s) => s.name).join(' and no ')} left. That is taken if it still says so next time.`)
    }
    this.emptied.clear()
    this.there = now.there
    this.version = now.version
    this.left.clear()
    const all: Different[] = this.shapes.flatMap((shape) => {
      const [here, there] = [new Map(shape.table.rows.map((r: Row) => [r.id, r])), now.there.get(shape.name)!]
      return [...[...there.values()].filter((row) => !same(here.get(row.id), row)).map((row) => ({ shape, id: row.id, row })), ...[...here.keys()].filter((id) => !there.has(id)).map((id) => ({ shape, id }))]
    })
    let tries = 200 // looking for what is wrong takes a while, and the program waits for it
    const fit = (some: Different[]): (Different & { why: string })[] => {
      if (!some.length) return []
      const why = tries-- > 0 ? arrive(() => put(some), this.how.acts !== false) : 'too much of what came with it is wrong'
      if (!why) return []
      if (some.length === 1 || tries <= 0) return some.map((d) => ({ ...d, why }))
      return [...fit(some.slice(0, some.length >> 1)), ...fit(some.slice(some.length >> 1))]
    }
    let left = fit(all)
    for (let n = Infinity; left.length && left.length < n && tries > 0; ) { n = left.length; left = fit(left) } // one can need another
    for (const d of left) this.left.set(`${d.shape.name} ${d.id}`, d.why)
    if (!left.length) { this.good = at; return this.behind('') }
    const told = left.slice(0, 3).map((d) => `${d.shape.name} ${short(worded(d.id))} ${d.row ? 'as it is there' : 'being gone'} (${d.why})`)
    this.behind(`not everything can be taken: ${told.join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}`)
  }
  private behind(why: string) {
    if (why === this.why) return
    this.why = why
    if (why) console.error(`@${this.name}: ${why}`)
    tell()
  }
  private get since() { return this.version === undefined ? {} : { since: this.version } }
  /** Look again every so often. */
  async look(): Promise<void> {
    if (this.busy) return
    this.busy = true
    const turn = this.turn
    try {
      const said = await this.asking({ ask: 'read', ...this.since })
      if (turn === this.turn && places.includes(this)) this.take(this.reading(said), true) // or something was written since it was asked
    } catch (e) { if (turn === this.turn) this.behind(`it can't be read: ${(e as Error).message}`) }
    finally { this.busy = false }
  }

  // -- as a store

  load(table: string) { return { rows: [...this.there.get(table)!.values()], last: 0 } }
  stale() { return this.must || (this.writes === 'together' && this.version === undefined && !this.emptied.size) }
  again() {
    this.turn++
    let now: Reading
    try { now = this.reading(this.ask({ ask: 'read', ...this.since })) } catch (e) {
      this.behind(`it can't be read: ${(e as Error).message}`)
      throw new Refused(`Nothing was changed, because @${this.name} can't be read: ${(e as Error).message}`)
    }
    this.take(now, false)
  }
  save(all: Write[]): Named {
    if (!this.writes) throw new Refused(`What is in @${this.name} can only be read.`)
    if (this.writes === 'one' && all.length > 1) throw new Refused(`This changes ${all.length} things in @${this.name}, which can only keep one at a time.`)
    if (this.must || (this.writes === 'together' && this.version === undefined)) throw new Refused(`Nothing was changed in @${this.name}, because ${this.why || 'it has to be read again first'}`)
    for (const w of all) { const why = this.left.get(`${w.table} ${'put' in w ? w.put.id : w.drop}`); if (why) throw new Refused(`This is not the same any more in @${this.name}, and that can't be taken: ${why}`) }
    const fresh = all.flatMap((w) => ('put' in w && w.put.id < 0 ? [w.put.id] : []))
    const shape = (name: string) => this.shapes.find((s) => s.name === name)!
    const mine = new Set(this.shapes.map((s) => s.set))
    const out = (s: Shape, r: Any) => Object.fromEntries(s.fields.map((f) => [f.name, f.type !== 'ref' ? r[f.as] : r[f.as] < 0 && mine.has(f.to!) ? { new: fresh.indexOf(r[f.as]) + 1 } : worded(r[f.as])]))
    const writes = all.map((w) => {
      const s = shape(w.table)
      const was = w.was && { id: worded(w.was.id), ...out(s, w.was) }
      if ('drop' in w) return { table: w.table, drop: worded(w.drop), was }
      return w.put.id < 0 ? { table: w.table, new: fresh.indexOf(w.put.id) + 1, put: out(s, w.put) } : { table: w.table, put: { id: worded(w.put.id), ...out(s, w.put) }, was }
    })
    const message: Message = { ask: 'write', ...this.since, key: randomUUID(), writes }
    this.turn++
    const names: Named = new Map()
    let said: Any
    try {
      try { said = this.kept(message, fresh, names) } catch (e) {
        if (!this.repeats || !fresh.length) throw e // what isn't new can be looked up
        said = this.kept(message, fresh, names) // which does nothing again that was done
      }
    } catch (e) {
      if (fresh.length || !this.found(all)) this.doubt((e as Error).message)
      said = {} // it was kept, and only the answer got lost
    }
    if (said.stale === true) { this.must = true; throw new Stale(`@${this.name} says every time that something was changed there by someone else`) }
    if (said.cannot !== undefined) throw new Refused(this.clean(String(said.cannot)))
    for (const w of all) {
      const rows = this.there.get(w.table)!
      if ('drop' in w) { rows.delete(w.drop); continue }
      const row: Any = { ...w.put, id: names.get(w.put.id) ?? w.put.id }
      for (const f of shape(w.table).fields) if (f.type === 'ref' && mine.has(f.to!)) row[f.as] = names.get(row[f.as]) ?? row[f.as]
      rows.set(row.id, row as Row)
    }
    this.version = this.writes === 'together' && typeof said.version === 'string' ? said.version : undefined
    return names
  }
  /** Send this, and see to it that every new row got an id. */
  private kept(message: Message, fresh: number[], names: Named): Any {
    const said = this.ask(message)
    if (said.stale === true || said.cannot !== undefined) return said
    if (said.kept !== true) throw new Error('it did not say whether it kept this')
    fresh.forEach((n, i) => {
      const id = said.ids?.[i + 1]
      if (!is_id(id)) throw new Error(`it kept something new, and gave ${short(id)} as its id`)
      names.set(n, numbered(id))
    })
    return said
  }
  /** After an answer that never came: is this what is there now? */
  private found(all: Write[]): boolean {
    let now: Reading
    try { now = this.reading(this.ask({ ask: 'read' })) } catch { return false }
    return all.every((w) => ('drop' in w ? !now.there.get(w.table)!.has(w.drop) : same(now.there.get(w.table)!.get(w.put.id), w.put)))
  }
  private doubt(why: string): never {
    this.must = true
    this.version = undefined
    setTimeout(() => this.look(), 0).unref()
    throw new Refused(`@${this.name} did not say whether it kept this, so it is undone here, and may still be kept there. Look before you do it again. What went wrong: ${why}`)
  }
}
const same = (a: Any | undefined, b: Any) => !!a && Object.keys(b).every((k) => a[k] === b[k])
function put(all: Different[]) {
  for (const { table } of new Set(all.map((d) => d.shape))) {
    const mine = all.filter((d) => d.shape.table === table)
    const ids = new Set(mine.map((d) => d.id))
    table.rows = [...table.rows.filter((r: Row) => !ids.has(r.id)), ...mine.flatMap((d) => d.row ?? [])].sort((a: Row, b: Row) => a.id - b.id)
  }
}

/** Connect every source that this file says how to reach, and follow what happens there. Returns what stops that. */
export function follow(path: string, shapes: Shape[], promises: () => void): () => void {
  const file = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Settings>
  const all = Object.entries(file).map(([name, how]) => {
    const wrong = (why: string) => new Error(`${path}, "${name}": ${why}`)
    const mine = shapes.filter((s) => s.source === name)
    if (!mine.length) throw wrong(`nothing comes from @${name}`)
    for (const s of mine) if (s.single) throw wrong(`there is always one of ${s.set}, so they can't come from a source`)
    if (!how || typeof how !== 'object' || ![how.run].flat().every((x) => typeof x === 'string' && x) || ![how.run].flat().length) throw wrong('"run" has to say which program to run')
    for (const k of Object.keys(how)) if (!['run', 'with', 'every', 'seconds', 'acts'].includes(k)) throw wrong(`there is no setting "${k}"`)
    for (const k of ['every', 'seconds'] as const) if (how[k] !== undefined && !((how[k] as number) > 0 && (how[k] as number) <= 86400)) throw wrong(`"${k}" is a number of seconds, up to a day`)
    const at = written(how.with)
    if (at) throw wrong(`"${at}" looks like a secret. Put it in the environment, and only its name here: {"env": "NAME"}`)
    for (const s of secrets(how.with)) if (!process.env[s]) throw wrong(`${s} is not set in the environment`)
    try { return [new Place(name, how, dirname(resolve(path)), mine), how] as const } catch (e) { throw wrong((e as Error).message) }
  })
  if (!places.length) promises()
  for (const [place] of all) { places.push(place); connect(place.name, place) }
  for (const t of troubles.value) console.error(`${t.source || 'Sources'}: ${t.why}`)
  const timers = all.map(([place, how]) => setInterval(() => place.look(), (how.every ?? 60) * 1000))
  for (const t of timers) t.unref()
  return () => { timers.forEach((t) => clearInterval(t)); for (const [place] of all) places.splice(places.indexOf(place), 1) }
}

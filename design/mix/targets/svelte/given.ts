// The page's side of the seam. What the page shows is what the server last said, and a change is asked for there: nothing is decided here.
// It has what the page's own logic has when everything is kept in the browser, so the page is the same either way.

type Row = { id: number }
export type View = { things: Record<string, Row[]>; sets: Record<string, number[]>; numbers: Record<string, number>; me?: number }
export type Answer = { done?: true; refused?: string; statement?: string; gone?: string; cannot?: string; failed?: string; look?: true }

/** Something a page can follow. This is the Svelte store contract, so a component can write `$activeUsers`. */
class Live<V> {
  constructor(private now: () => V) {}
  subscribe(run: (value: V) => void): () => void {
    const listener = () => run(this.now())
    listeners.add(listener)
    listener()
    return () => listeners.delete(listener)
  }
  get value(): V { return this.now() }
}
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

let view: View = { things: {}, sets: {}, numbers: {} }
let at = { run: '', turn: 0 }
/** What the server says there is. An answer and news of others' changes can overtake each other, and the later one counts. */
export function take(said: { run?: string; turn?: number; view?: View }) {
  if (!said.view || !said.run || (said.run === at.run && said.turn! <= at.turn)) return
  at = { run: said.run, turn: said.turn! }
  view = said.view
  tell()
}
export const seen = new Live(() => view)

class Why extends Live<string> {
  said = ''
  statement = ''
  constructor() { super(() => this.said) }
}
/** What to tell whoever made the last change, if it wasn't made. */
export const refusal = new Why()

/** Asks the server for a change. When there is no answer it is asked again with the same `once`, so that it can't be done twice. */
export async function ask(what: Record<string, unknown>, where = '', tries = 3, headers: Record<string, string> = {}): Promise<Answer> {
  const body = JSON.stringify({ ask: what, once: crypto.randomUUID() })
  let answer: Answer = { failed: "The server can't be reached, so nothing is known to have changed." }
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 300 * i))
    try {
      const r = await fetch(`${where}/given/ask`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body, signal: AbortSignal.timeout(10000) })
      answer = await r.json()
      break
    } catch { /* it may have been done all the same, and then asking again says so */ }
  }
  take(answer.look ? await fetch(`${where}/given/view`).then((r) => r.json(), () => ({})) : answer) // too much to send along by way of another language
  refusal.said = answer.refused ?? answer.gone ?? answer.failed ?? answer.cannot ?? ''
  refusal.statement = answer.statement ?? ''
  tell()
  return answer
}
/** All that is asked for during this is one question, or as many as there are. Whoever has a form waits for the answer before emptying it. */
let asking: Promise<Answer>[] | undefined
export async function change(work: () => void): Promise<boolean> {
  asking = []
  work()
  const all = asking
  asking = undefined
  return (await Promise.all(all)).every((a) => a.done)
}
const send = (what: Record<string, unknown>) => { const a = ask(what); asking?.push(a) }

class List<T extends Row> extends Live<T[]> {
  constructor(private set_: string, get: () => T[]) { super(get) }
  get(id: number): T | undefined { return this.value.find((r) => r.id === id) }
  add(values: Partial<T>) { send({ do: 'add', set: this.set_, with: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && !Number.isNaN(v))) }) }
  set(which: (row: T) => boolean, values: Partial<T>) { for (const r of this.value.filter(which)) send({ do: 'set', set: this.set_, id: r.id, with: values }) }
}
const rows = (set: string) => view.things[set] ?? []
export const things = <T extends Row>(set: string) => new List<T>(set, () => rows(set) as T[])
export const among = <T extends Row>(name: string, set: string) => new List<T>(set, () => { const ids = new Set(view.sets[name]); return rows(set).filter((r) => ids.has(r.id)) as T[] })
export const number = (name: string) => new Live(() => view.numbers[name] ?? 0)
export const button = (at: number) => async (id?: number): Promise<boolean> => !!(await ask({ do: 'press', button: at, ...(id === undefined ? {} : { id }) })).done

/** Follows what the server says, for as long as the page is open. A browser connects again by itself. */
export function connect(_name?: string, _store?: unknown): void {
  if (at.run || !globalThis.EventSource) return
  at.run = '-'
  const news = new EventSource('/given/changes')
  news.onmessage = (e) => take(JSON.parse(e.data))
}

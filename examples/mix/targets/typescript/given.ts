// What generated TypeScript stands on when it does a part of a server that is written in something else. The code that Given writes is the same
// as ever, but here it decides nothing: what it adds, removes and changes is written down, and asked for all at once from the server. That
// has the last word, so nothing that is wrong here, or was changed here, can get around a sentence.

export type Row = { id: number }
type Asked = { do: 'add' | 'remove' | 'set'; set: string; id?: number; with?: Record<string, unknown> }
const tables: Table<any>[] = []
let asked: Asked[] = []

abstract class Rows<T extends Row> {
  abstract get rows(): T[]
  has(id: number, field = 'id'): boolean { return this.rows.some((r) => (r as Record<string, unknown>)[field] === id) }
  get(id: number): T | undefined { return this.rows.find((r) => r.id === id) }
}
export class Table<T extends Row> extends Rows<T> {
  rows: T[] = []
  constructor(readonly name: string, readonly blank: Omit<T, 'id'>) { super(); tables.push(this) }
  add(...all: Partial<T>[]) { for (const v of all) { const { id: _, ...row } = v; asked.push({ do: 'add', set: this.name, with: row }) } }
  remove(which: (row: T) => boolean) { for (const r of this.rows.filter(which)) { asked.push({ do: 'remove', set: this.name, id: r.id }); this.rows = this.rows.filter((x) => x !== r) } }
  set(which: (row: T) => boolean, values: Partial<T> | ((row: T) => Partial<T>)) {
    for (const r of this.rows.filter(which)) {
      const v = typeof values === 'function' ? values(r) : values
      asked.push({ do: 'set', set: this.name, id: r.id, with: v as Record<string, unknown> })
      this.rows = this.rows.map((x) => (x === r ? { ...r, ...v } : x))
    }
  }
}
class View<T extends Row> extends Rows<T> {
  constructor(private of: Rows<T>, private where: (row: T) => boolean) { super() }
  get rows(): T[] { return this.of.rows.filter(this.where) }
}
export const table = <T extends Row>(name: string, blank: Omit<T, 'id'>) => new Table<T>(name, blank)
export const single = table
export const view = <T extends Row>(of: Rows<T>, where: (row: T) => boolean): Rows<T> => new View(of, where)
export const button = <T extends Row>(label: string, set: Rows<T>, run: (it: T) => void) => Object.assign((id: number) => { const it = set.get(id); if (it) run(it) }, { label })
export const alone = (label: string, run: () => void) => Object.assign((_id?: number) => run(), { label })

/** What this button asks for, as things are now. */
export function asks(press: (id: number) => void, id: number, things: Record<string, Row[]>): Asked[] {
  for (const t of tables) t.rows = things[t.name] ?? []
  asked = []
  press(id)
  return asked
}

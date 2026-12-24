// The Blood half of the model: site/way/way.blood, as WebAssembly. It keeps the parts and the memory, and says where everything is.
const DOING = ['going', 'writing', 'checking', 'back', 'asking', 'refused', 'done'] as const
export type Doing = (typeof DOING)[number]
export type Place = { x: number; y: number; doing: Doing; known: boolean; key: string }
export type Asks = { tries: number; asks: boolean; stops: boolean }
type Way = { memory: WebAssembly.Memory; __wasm_call_ctors?(): void; blood_alloc(size: number, align: number): number; blood_free(at: number, size: number): void; way_size(): number
  way_start(parts: number, n: number, memory: number, m: number, i: number, text: number, length: number): void
  way_change(parts: number, n: number, memory: number, m: number, i: number, text: number, length: number, tries: number, asks: number, stops: number): number
  way_again(parts: number, n: number, i: number, after: number, tries: number, asks: number, stops: number): void
  way_approve(parts: number, n: number, memory: number, m: number, i: number): void
  way_step(parts: number, n: number, memory: number, m: number, seconds: number): number }

const KEYS = 64
export async function open(url: string | URL, meanings: string[]) {
  const got = await fetch(url)
  if (!got.ok) throw new Error(`way.wasm: ${got.status}`)
  const { instance } = await WebAssembly.instantiate(await got.arrayBuffer())
  const way = instance.exports as unknown as Way
  way.__wasm_call_ctors?.()
  const n = meanings.length, size = way.way_size(), room = (bytes: number) => { const at = way.blood_alloc(bytes, 16) >>> 0; if (!at) throw new Error('no memory'); new Uint8Array(way.memory.buffer, at, bytes).fill(0); return at }
  const parts = room(size * n), keys = room(8 * KEYS)
  const text = <T>(said: string, use: (at: number, length: number) => T) => { const b = new TextEncoder().encode(said), at = room(b.length); new Uint8Array(way.memory.buffer, at, b.length).set(b); const r = use(at, b.length); way.blood_free(at, b.length); return r }
  meanings.forEach((m, i) => text(m, (at, length) => way.way_start(parts, n, keys, KEYS, i, at, length)))
  return {
    /** Whether something has to be written for it. */
    change: (i: number, meaning: string, a: Asks) => text(meaning, (at, length) => way.way_change(parts, n, keys, KEYS, i, at, length, a.tries, +a.asks, +a.stops)) === 1,
    again: (i: number, after: number, a: Asks) => way.way_again(parts, n, i, after, a.tries, +a.asks, +a.stops),
    approve: (i: number) => way.way_approve(parts, n, keys, KEYS, i),
    /** Whether anything still moves. */
    step: (seconds: number) => way.way_step(parts, n, keys, KEYS, seconds) === 1,
    places: (): Place[] => meanings.map((_, i) => {
      const v = new DataView(way.memory.buffer, parts + i * size, size) // key, x, vx, to, y, rest, doing, tries, asks, stops, known
      return { key: v.getBigUint64(0, true).toString(16).padStart(16, '0').slice(0, 6), x: v.getFloat32(8, true), y: v.getFloat32(20, true), doing: DOING[v.getUint32(28, true)]!, known: v.getUint32(44, true) === 1 }
    }),
  }
}

/** Things that move by themselves to where they should be: the other thing way.blood does. */
export async function mover(url: string, n: number) {
  const { instance } = await WebAssembly.instantiate(await (await fetch(url)).arrayBuffer())
  const way = instance.exports as unknown as Way & { way_move(all: number, n: number, seconds: number): number }
  way.__wasm_call_ctors?.()
  const at = way.blood_alloc(12 * n, 16) >>> 0
  if (!at) throw new Error('no memory')
  const all = () => new Float32Array(way.memory.buffer, at, 3 * n) // x, v, to
  all().fill(0)
  return {
    from: (i: number, x: number, to: number) => { all().set([x, 0, to], 3 * i) },
    at: (i: number) => all()[3 * i]!,
    step: (seconds: number) => way.way_move(at, n, seconds) === 1,
  }
}

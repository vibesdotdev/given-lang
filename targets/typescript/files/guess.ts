// Guessing is slowed down: a few tries, and then a wait that doubles. It is counted for whom someone says they are, and for where they are, so that
// neither trying one person nor going through all of them gets far. How a stranger is kept from locking somebody out is in sign.ts.

import { createHmac, randomBytes } from 'node:crypto'

const HOUR = 3_600_000, LONGEST = 15 * 60_000
type Count = { wrong: number; last: number }

/** Counts by a hash with a key that is new at each start, so this says nothing to whoever finds it. When there are too many the oldest goes. */
export class Guesses {
  private key = randomBytes(32)
  private counts = new Map<string, Count>()
  private most: number
  constructor(most = 100_000) { this.most = most }
  private at(what: string) { return createHmac('sha256', this.key).update(what).digest('base64url').slice(0, 22) }
  /** How many milliseconds until this may be tried again. `free`: how many tries nobody waits for. */
  wait(what: string, free: number, now = Date.now()): number {
    const c = this.counts.get(this.at(what))
    return !c || c.wrong < free || now - c.last > HOUR ? 0 : Math.max(0, c.last + Math.min(LONGEST, 1000 * 2 ** (c.wrong - free)) - now)
  }
  /** One more. This is said before it is known to be wrong, as many could be on their way at once. */
  tries(what: string, now = Date.now()): void {
    const at = this.at(what), c = this.counts.get(at)
    this.counts.delete(at) // so that those of a while ago are in front
    this.counts.set(at, { wrong: c && now - c.last <= HOUR ? c.wrong + 1 : 1, last: now })
    if (this.counts.size > this.most) this.counts.delete(this.counts.keys().next().value!)
  }
  /** It was right after all. `all`: so what was wrong before doesn't count any more. */
  right(what: string, all: boolean): void {
    const at = this.at(what), c = this.counts.get(at)
    if (c && !all && c.wrong > 1) c.wrong--
    else this.counts.delete(at)
  }
  get size(): number { return this.counts.size }
}

/** Where somebody is, by what the connection says. One person has all addresses that begin with the same 64 bits. */
export function place(address = ''): string {
  if (!address.includes(':')) return address
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (v4) return v4[1]!
  const [front = '', back] = address.split('%')[0]!.toLowerCase().split('::')
  const one = front ? front.split(':') : [], two = back ? back.split(':') : []
  const all = back === undefined ? one : [...one, ...Array(Math.max(0, 8 - one.length - two.length)).fill('0'), ...two]
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')
}

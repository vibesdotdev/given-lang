// What the program answers is what it answered before: see kept.ts. If a difference is meant, `bun tests/kept.ts` keeps the new answers.
import { describe, expect, test } from 'bun:test'
import { kept, kinds, now } from './kept'

describe('answers to the same questions as before', () => {
  for (const kind of Object.keys(kinds)) test(kind, () => {
    const [was, is] = [kept(kind), now(kind)]
    // The first few that differ say more than all of them.
    expect(is.flatMap((x, i) => (x === was[i] ? [] : [{ is: x, was: was[i] }])).slice(0, 5)).toEqual([])
    expect(is.length).toBe(was.length)
  }, 600_000) // up to 45 s of processor time, and room for a machine that is busy
})

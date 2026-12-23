// What every target provides. One that is kept here is given the middle form, so that its code can follow the
// wording. One from anywhere else is a program given the published form: see external.ts.

import type { CoreChange } from '../core'
import type { Lit, Spec } from '../ir'
import type { Row } from '../world'

/** One generated file. */
export type Unit = { path: string; text: () => string }

/** A situation, who is asking (0 is nobody), and what changes. New things get the lowest id that is free. */
export type Try = { world: Record<string, Row[]>; me: number; change: CoreChange }
/** How everything is afterwards, and the sentence that refused it if one did. */
export type Tried = { refused?: string; world: Record<string, Record<string, Lit>[]>; sets: Record<string, number[]>; numbers: Record<string, number> }
export type Reply = { results: Tried[]; says?: string } // says: what running the program prints

/** Thrown when what would run the generated code is not here. The files are fine to have, and the build says so. */
export class Untried extends Error {}

export type Target = {
  name: string
  units: (spec: Spec) => Unit[]
  /** Run the generated code in `dir` on each of these. One that has to be compiled first compares by itself, with what is expected, and says what is wrong. */
  tries: (spec: Spec, dir: string, cases: Try[], expected: { cases: import('../check').Case[]; fields: Record<string, Set<string>> }) => Promise<Reply | { wrong?: string }>
  most?: number // changes to try, when each takes long
  one?: true // it can only be asked to change one field at a time, and not at all to change what is settled
}

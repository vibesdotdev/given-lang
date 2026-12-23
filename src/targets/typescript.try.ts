import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { camel, type Spec } from '../ir'
import { tryAll } from './run.mjs'
import type { Target } from './target'
import { answerName, buttonName } from './typescript'

/** What the generated code calls everything. */
export const namesOf = (spec: Spec) => ({
  things: Object.fromEntries([...spec.things.values()].map((t) => [t.plural, { as: camel(t.plural), fields: Object.fromEntries(t.fields.map((f) => [f.name, camel(f.name)])), answer: answerName(t) }])),
  sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, camel(s)])),
  numbers: Object.fromEntries([...spec.numbers.keys()].map((n) => [n, camel(n)])),
  buttons: spec.buttons.map((b) => buttonName(spec, b)),
})

export const tryTypescript: Target['tries'] = async (spec, dir, cases) => {
  // A fresh copy each time: an import that is already loaded would be compared instead of the new code.
  const fresh = mkdtempSync(join(tmpdir(), 'given-conform-'))
  cpSync(dir, fresh, { recursive: true })
  try {
    return await tryAll(fresh, { names: namesOf(spec), me: !!spec.me, cases })
  } finally {
    rmSync(fresh, { recursive: true, force: true })
  }
}

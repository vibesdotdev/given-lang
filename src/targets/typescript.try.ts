import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { camel, thingOf } from '../ir'
import type { Target, Tried } from './target'
import { answerName, buttonName } from './typescript'

export const tryTypescript: Target['tries'] = async (spec, dir, cases) => {
  // A fresh copy each time: an import that is already loaded would be compared instead of the new code.
  const fresh = mkdtempSync(join(tmpdir(), 'given-conform-'))
  cpSync(dir, fresh, { recursive: true })
  try {
    const code = await import(join(fresh, 'index.ts'))
    code.ids.next = (rows: { id: number }[]) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }
    const tables = Object.fromEntries([...spec.things.values()].map((t) => [t.plural, code[camel(t.plural)]]))
    const results = cases.map(({ world, me, change: a }): Tried => {
      for (const [set, table] of Object.entries(tables)) table.rows = world[set]!.map((r) => ({ ...r }))
      if (spec.me) code.me.signIn(me)
      const one = (r: { id: number }) => 'id' in a && r.id === a.id
      const ok =
        a.do === 'add' ? code.change(() => tables[a.set].add(a.row))
        : a.do === 'remove' ? code.change(() => tables[a.set].remove(one))
        : a.do === 'set' ? code.change(() => tables[a.set].set(one, { [a.field]: a.value }))
        : a.do === 'answer' ? code[answerName(thingOf(spec, a.set))](a.id, a.with)
        : a.do === 'tick' ? code.clock[a.every].run()
        : code[buttonName(spec, spec.buttons[a.button]!)](a.id)
      return {
        ...(ok ? {} : { refused: code.refusal.value }),
        world: Object.fromEntries(Object.entries(tables).map(([set, t]) => [set, t.rows])),
        sets: Object.fromEntries([...spec.views.keys()].map((s) => [s, code[camel(s)].rows.map((r: { id: number }) => r.id)])),
        numbers: Object.fromEntries([...spec.numbers.keys()].map((n) => [n, code[camel(n)].value])),
      }
    })
    const main = join(fresh, 'main.ts')
    return { results, ...(existsSync(main) ? { says: Bun.spawnSync([process.execPath, main]).stdout.toString() } : {}) }
  } finally {
    rmSync(fresh, { recursive: true, force: true })
  }
}

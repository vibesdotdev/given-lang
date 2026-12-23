// A target from anywhere: any program that reads one JSON message from its input and writes one back.
//
//   {"ask":"generate","program":…}            {"files":[{"path":"…","text":"…"}]}, or {"cannot":[{"n":"5","why":"…"}]}
//   {"ask":"try","program":…,"dir":"…","cases":[…]}   {"results":[…]}, one for each case, and "says" if running it prints something
//
// The program is in the published form of core.ts, and cases and results are Try and Tried of target.ts.

import { existsSync } from 'node:fs'
import { basename, isAbsolute, normalize, resolve } from 'node:path'
import { lower } from '../core'
import type { Spec } from '../ir'
import type { Reply, Target } from './target'

export function external(path: string): Target {
  const program = resolve(path)
  if (!existsSync(program)) throw new Error(`There is no target ${path}.`)
  const name = basename(path)
  const ask = (message: { ask: string; [key: string]: unknown }): Record<string, unknown> => {
    let p
    try { p = Bun.spawnSync([program], { stdin: Buffer.from(JSON.stringify(message)), stdout: 'pipe', stderr: 'pipe', timeout: 300_000 }) } catch (e) { throw new Error(`${name} can't be run: ${(e as Error).message}`) }
    const said = p.stdout.toString()
    if (p.exitCode !== 0) throw new Error(`${name} stopped when asked to ${message.ask}:\n${(p.stderr.toString().trim() || said).slice(-2000)}`)
    try { return JSON.parse(said) } catch { throw new Error(`${name} was asked to ${message.ask}, and what it answered is not JSON: ${JSON.stringify(said.slice(0, 200))}`) }
  }
  return {
    name,
    version: 0,
    units: (spec) => {
      const said = ask({ ask: 'generate', program: lower(spec) }) as { files?: { path: string; text: string }[]; cannot?: { n: string; why: string }[] }
      if (said.cannot?.length) throw new Error(`${name} can't do this:\n${said.cannot.map((c) => `  Statement ${c.n}: ${c.why}`).join('\n')}`)
      if (!Array.isArray(said.files)) throw new Error(`${name} answered without any files`)
      return said.files.map((f) => {
        const to = normalize(f.path)
        if (isAbsolute(to) || to.startsWith('..')) throw new Error(`${name} wants to write outside its folder: ${f.path}`)
        return { path: to, from: f.text, text: () => f.text }
      })
    },
    tries: async (spec, dir, cases) => {
      const said = ask({ ask: 'try', program: lower(spec), dir: resolve(dir), cases }) as Reply | { error: string }
      return 'results' in said ? said : { wrong: `${name} answered without results: ${JSON.stringify(said).slice(0, 500)}` }
    },
  }
}

// How big and how fast it is: bun examples/mix/measure.ts, after bun examples/mix/start.ts --only-build
// Only one thing at a time is measured, on this machine, with whoever asks on the same machine.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { start } from './start'

const out = join(import.meta.dir, 'built')
const dir = mkdtempSync(join(tmpdir(), 'given-measure-'))
const { url, stop, server } = await start(out, 4390, ['--pretend', `--db=${join(dir, 'app.db')}`])
const json = { 'content-type': 'application/json' }
const post = (path: string, body: unknown) => fetch(url + path, { method: 'POST', headers: json, body: JSON.stringify(body) })
const ask = async (what: object) => { const r = await post('/given/ask', { ask: what }); const a = (await r.json()) as any; if (!a.done) throw new Error(JSON.stringify(a).slice(0, 200)) }
const add = { do: 'add', set: 'customers', with: { name: 'Ann', phone: '1' } }
const at = (all: number[], part: number) => all.sort((a, b) => a - b)[Math.floor(all.length * part)]!.toFixed(2)
const took = async (times: number, work: (i: number) => Promise<unknown>) => { const all: number[] = []; for (let i = 0; i < times; i++) { const t = performance.now(); await work(i); all.push(performance.now() - t) } return `middle ${at(all, 0.5)} ms, 95 of 100 within ${at(all, 0.95)} ms` }
const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`

try {
  for (const f of ['site/page.js', 'site/part.wasm', 'desk']) { const b = readFileSync(join(out, f)); console.log(`${f}: ${kb(b.length)}, ${kb(gzipSync(b).length)} zipped`) }
  for (const many of [10, 1000, 10000]) {
    const repairs = Array.from({ length: many }, (_, i) => ({ id: i + 1, bike: `Bike ${i}`, problem: 'Flat tyre', stage: i % 50 === 0 ? 'ready' : 'waiting', customer: (i % 10) + 1 }))
    const put = await post('/given/situation', { customers: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Customer ${i}`, phone: String(i) })), repairs })
    if (!put.ok) throw new Error(await put.text())
    const size = (await (await fetch(`${url}/given/view`)).arrayBuffer()).byteLength
    const few = many > 1000 ? 20 : 200
    console.log(`\n${many} repairs: what a page is sent is ${kb(size)}`)
    console.log(`  a change, one after the other: ${await took(few, () => ask(add))}`)
    if (many > 10) console.log(`  "Collected", by way of TypeScript: ${await took(few / 20 > 1 ? 10 : 3, (i) => ask({ do: 'press', button: 2, id: i * 50 + 1 }))}`)
    for (const people of [10, 50]) {
      const began = performance.now()
      const each = many > 1000 ? 1 : 10
      await Promise.all(Array.from({ length: people }, async () => { for (let i = 0; i < each; i++) await ask(add) }))
      console.log(`  ${people} people at once: ${((people * each * 1000) / (performance.now() - began)).toFixed(0)} changes a second`)
    }
    // How long until somebody else sees it.
    const news = await fetch(`${url}/given/changes`)
    const reader = news.body!.getReader()
    const next = async () => { let last = 0; for (;;) { const { value } = await reader.read(); last = value!.length; if (value![last - 1] === 10 && value![last - 2] === 10) return } }
    await next()
    console.log(`  until another page has it: ${await took(many > 1000 ? 10 : 50, async () => { const heard = next(); void ask(add); await heard })}`)
    await reader.cancel()
  }
  console.log(`\nthe server now has ${readFileSync(`/proc/${server.pid}/status`, 'utf8').match(/VmRSS:\s+(.*)/)?.[1]} of memory`)

  const { chromium } = createRequire(`${Bun.spawnSync(['npm', 'root', '-g']).stdout.toString().trim()}/x.js`)('playwright')
  const browser = await chromium.launch()
  try {
    await post('/given/situation', { customers: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Customer ${i}`, phone: String(i) })), repairs: [] })
    const page = await browser.newPage()
    const opened: number[] = []
    for (let i = 0; i < 10; i++) { const t = performance.now(); await page.goto(url); await page.getByRole('region', { name: 'Customers' }).waitFor(); opened.push(performance.now() - t) }
    console.log(`\nin Chromium: from opening the page until the part in Blood is there: ${at(opened, 0.5)} ms`)
    const start_: number[] = await page.evaluate(async () => {
      const all = []
      for (let i = 0; i < 20; i++) { const bytes = await (await fetch('/part.wasm')).arrayBuffer(); const t = performance.now(); await WebAssembly.instantiate(bytes, { env: { given_compare: () => 0 } }); all.push(performance.now() - t) }
      return all
    })
    console.log(`  making the module ready: ${at(start_, 0.5)} ms`)
    for (const many of [10, 1000]) {
      const [call, bytes] = await page.evaluate(async (many: number) => {
        const collator = new Intl.Collator()
        let m: any
        const read = (a: number, n: number) => new TextDecoder().decode(new Uint8Array(m.memory.buffer, a, n))
        m = (await WebAssembly.instantiate(await (await fetch('/part.wasm')).arrayBuffer(), { env: { given_compare: (a: number, al: number, b: number, bl: number) => collator.compare(read(a, al), read(b, bl)) } })).instance.exports
        m.__wasm_call_ctors?.()
        const view = new TextEncoder().encode(JSON.stringify({ things: { customers: Array.from({ length: many }, (_, i) => ({ id: i + 1, name: `Customer ${(i * 7919) % many}`, phone: String(i) })), repairs: [] }, sets: {}, numbers: {} }))
        const all = []
        let length = 0
        for (let i = 0; i < 100; i++) {
          const t = performance.now()
          const from = m.blood_alloc(view.length, 16) >>> 0
          new Uint8Array(m.memory.buffer, from, view.length).set(view)
          const out = m.blood_alloc(1 << 20, 16) >>> 0
          length = m.part(0, from, view.length, out, 1 << 20)
          read(out, length)
          m.blood_free(out, 1 << 20)
          m.blood_free(from, view.length)
          all.push(performance.now() - t)
        }
        return [all.sort((a, b) => a - b)[50]!, length]
      }, many)
      console.log(`  one call that makes a list of ${many} customers: ${call.toFixed(2)} ms, ${kb(bytes)} of HTML`)
    }
  } finally { await browser.close() }
} finally { await stop(); rmSync(dir, { recursive: true }) }

// A clock for a server that is being tried: it is as late as the file GIVEN_CLOCK says, and goes on from there. What waits
// for some time to pass goes by it too. Beside that file it says which time it has seen. node --import ./clock.mjs server.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const real = Date.now.bind(Date)
const at = () => { try { return Date.parse(readFileSync(process.env.GIVEN_CLOCK, 'utf8')) } catch { return NaN } }
let from = real(), now = at()
Date.now = () => now + real() - from
let seen = now
setInterval(() => { const to = at(); if (to > Date.now()) { now = to; from = real() }; if (to > seen) { seen = to; writeFileSync(`${process.env.GIVEN_CLOCK}.seen`, String(to)) } }, 20).unref()
const wait = globalThis.setTimeout
globalThis.setTimeout = (does, ms, ...with_) => {
  if (!(ms > 1000)) return wait(does, ms, ...with_)
  const due = Date.now() + ms
  const t = setInterval(() => { if (Date.now() >= due) { clearInterval(t); does(...with_) } }, 20)
  return t
}

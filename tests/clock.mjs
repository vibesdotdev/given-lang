// A clock for a server that is being tried: it is as late as the file GIVEN_CLOCK says, and goes on from there. What waits
// for some time to pass goes by it too. node --import ./clock.mjs server.mjs
import { readFileSync } from 'node:fs'

const real = Date.now.bind(Date)
const at = () => { try { return Date.parse(readFileSync(process.env.GIVEN_CLOCK, 'utf8')) } catch { return NaN } }
let from = real(), now = at()
Date.now = () => now + real() - from
setInterval(() => { const to = at(); if (to > Date.now()) { now = to; from = real() } }, 20).unref()
const wait = globalThis.setTimeout
globalThis.setTimeout = (does, ms, ...with_) => {
  if (!(ms > 1000)) return wait(does, ms, ...with_)
  const due = Date.now() + ms
  const t = setInterval(() => { if (Date.now() >= due) { clearInterval(t); does(...with_) } }, 20)
  return t
}

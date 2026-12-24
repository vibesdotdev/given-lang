// Runs generated TypeScript on each change that was tried. It is plain JavaScript for whatever is there to run it: Bun, Node or
// Deno. It answers "try", as build.blood says it.

import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import * as module from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Why this isn't for whoever asks, where only people who are signed in may ask for anything. In a server that is asked of what comes in from
 * outside, and here something is done straight away, also what no page asks for. The clock and what answers aren't anybody. */
function shutOut({ only }, things, who, a) {
  if (!only || a.do === 'tick' || a.do === 'answer' || a.set === 'today') return
  const people = things.find((t) => t.set === only.set).table.rows
  if (people.some((r) => r.id === who)) return
  if (a.do === 'add' && a.set === only.set && !people.length && Object.entries(only.first).every(([f, v]) => a.row[f] === v)) return
  return only.why
}
/** Does this to the code itself. Says whether it was done. */
function done(code, names, things, a) {
  const t = things.find((x) => x.set === a.set)
  const one = (r) => r.id === a.id
  return a.do === 'add' ? code.change(() => t.table.add(renamed(a.row, t.fields)))
    : a.do === 'remove' ? code.change(() => t.table.remove(one))
    : a.do === 'set' ? code.change(() => t.table.set(one, renamed(a.with, t.fields)))
    : a.do === 'answer' ? code[t.answer](a.id, renamed(a.with, t.fields))
    : a.do === 'tick' ? code.clock[a.every].run()
    : code[names.buttons[a.button]](a.id)
}
/** New things get the lowest id that nobody has, or had since the change began. `next` is the id of what is added now, if someone said that. */
function numbered(code, things) {
  let had = new Map(), next
  code.ids.next = (rows) => {
    const all = had.get(things.find((t) => t.table.rows === rows))
    let id = next
    next = undefined
    if (id === undefined) for (id = 1; all.has(id) || rows.some((r) => r.id === id); ) id++
    all.add(id)
    return id
  }
  return (world, first) => { had = new Map(things.map((t) => [t, new Set(world[t.set].map((r) => r.id))])); next = first }
}
/** A clock that is moved by hand, for as long as `during` takes, with timers that can wait no longer than real ones. */
function clockwork(during) {
  const real = { setTimeout, setInterval, clearTimeout, clearInterval }, today = Date.now
  const due = new Map()
  let now = 0
  const sets = (again) => (does, ms, ...with_) => {
    const wait = ms >= 1 && ms < 2 ** 31 ? Math.trunc(ms) : 1
    const timer = { ref: () => timer, unref: () => timer, hasRef: () => true }
    due.set(timer, { at: now + wait, again: again && wait, does: () => does(...with_) })
    return timer
  }
  const clear = (timer) => void due.delete(timer)
  Object.assign(globalThis, { setTimeout: sets(false), setInterval: sets(true), clearTimeout: clear, clearInterval: clear })
  Date.now = () => now
  /** Goes on until then, or until there is `enough`. Says when that was. */
  const until = (end, enough) => {
    while (!enough()) {
      let next
      for (const x of due) if (x[1].at <= end && !(next && next[1].at <= x[1].at)) next = x
      if (!next) { now = end; break }
      const [timer, x] = next
      now = x.at
      if (x.again) x.at += x.again
      else due.delete(timer)
      x.does()
    }
    return now
  }
  try { return during(until) } finally { Object.assign(globalThis, real); Date.now = today }
}
/** Whether what goes by time goes at the right time: twice each "every", and once what waits for an answer. The cases do what an "every" does
 * without waiting for it. Says what is wrong, or nothing. */
async function mistimed(dir, code, things, { everys, outsides }, cases) {
  const given = await import(pathToFileURL(join(dir, 'given.ts')).href)
  const all = given.clock.splice(0), midnights = given.keepsUp.splice(0) // midnights are tried as changes
  try {
    for (const [i, { seconds }] of everys.entries()) {
      const at = clockwork((until) => {
        const went = []
        given.clock.push({ ...all[i], run: () => { went.push(Date.now()); return true } })
        const stop = given.startClock()
        until(seconds * 2000, () => went.length > 2)
        stop()
        given.clock.pop()
        return went
      })
      if (at.length !== 2 || at.some((x, n) => x !== (n + 1) * seconds * 1000)) return `what is done every ${seconds} seconds was done ${at.length ? `after ${at.slice(0, 2).map((x) => x / 1000).join(' and ')} seconds` : 'never'}`
    }
  } finally { given.clock.push(...all); given.keepsUp.push(...midnights) }
  for (const { set, by, after } of outsides) {
    const from = after && cases.find(({ world }) => world[set].some((r) => r.answer === 'waiting'))
    if (!from) continue
    for (const t of things) t.table.rows = from.world[t.set].map((r) => renamed(r, t.fields))
    const { table } = things.find((t) => t.set === set), { id } = table.rows.find((r) => r.answer === 'waiting')
    given.refusal.value = ''
    const gone = () => table.get(id)?.answer !== 'waiting' || given.refusal.value !== ''
    const at = clockwork((until) => { given.answers(by, () => new Promise(() => {})); return until(after * 1000, gone) })
    if (at !== after * 1000 || !gone()) return `${by} has ${after} seconds to answer, and ${gone() ? `had ${at / 1000}` : 'was waited for longer'}`
  }
}
const renamed = (row, to) => Object.fromEntries(Object.entries(row).map(([k, v]) => [to[k] ?? k, v]))
/** What whoever is signed in may see, for a program that says so. */
const mine = (code, things) => { const { world, sets, numbers } = code.shown(); return { world: Object.fromEntries(things.map((x) => [x.set, world[x.set].map((r) => renamed(r, x.back)).sort((a, b) => a.id - b.id)])), sets, numbers } }
const back = (names) => Object.fromEntries(Object.entries(names).map(([k, v]) => [v, k]))

/**
 * `names` is what the code calls everything: { things: { users: { as, fields: { "last-name": "lastName" }, answer? } },
 * sets: { "active users": "activeUsers" }, numbers: {…}, buttons: […] }, which the pattern try-names writes. Cases and results are as in build.blood.
 */
export async function tryAll(dir, { names, me, cases, timed }) {
  const code = await import(pathToFileURL(join(dir, 'index.ts')).href)
  if (code.time) code.time.now = () => -6e13 // no midnight passes here but the ones that are tried
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: code[t.as], back: back(t.fields) }))
  const begins = numbered(code, things)
  const results = cases.map(({ world, me: who, change: a }) => {
    for (const t of things) t.table.rows = world[t.set].map((r) => renamed(r, t.fields))
    begins(world, a.do === 'add' ? a.row.id : undefined)
    if (me) code.me.signIn(who)
    const shut = shutOut(names, things, who, a)
    const ok = !shut && done(code, names, things, a)
    return {
      ...(ok ? {} : { refused: shut ?? code.refusal.value }),
      world: Object.fromEntries(things.map((x) => [x.set, x.table.rows.map((r) => renamed(r, x.back))])),
      sets: Object.fromEntries(Object.entries(names.sets).map(([s, c]) => [s, code[c].rows.map((r) => r.id)])),
      numbers: Object.fromEntries(Object.entries(names.numbers).map(([n, c]) => [n, code[c].value])),
      ...(names.hides && { seen: mine(code, things) }),
    }
  })
  const wrong = timed && (await mistimed(dir, code, things, timed, cases))
  const main = join(dir, 'main.ts')
  if (wrong || !existsSync(main)) return { results, ...(wrong && { wrong }) }
  return { results, says: spawnSync(process.execPath, [...(globalThis.Deno ? ['run'] : []), main], { encoding: 'utf8' }).stdout }
}

// ---- a page and a server, held to the sentences together. How they talk is in design/targets/server.md.

/** Starts the server that was written in `dir` to be tried: a situation can be put in it, and it says all there is, as SQLite has it. */
async function serveAll(dir, port, told) {
  hooked()
  const names = JSON.parse(readFileSync(told, 'utf8'))
  const code = await import(pathToFileURL(join(dir, 'index.ts')).href)
  const { serve, body } = await import(pathToFileURL(join(dir, 'serve.ts')).href)
  let started
  const things = Object.entries(names.things).map(([set, t]) => ({ ...t, set, table: code[t.as], back: back(t.fields) }))
  const begins = numbered(code, things) // a case says the id of what it adds, which nobody can say to a server that people use
  const kept = (t) => started.store.load(t.set, t.table.blank).rows
  const answers = {
    '/given/situation': ({ world, next }) => {
      begins(world, next)
      started.store.save(things.flatMap((t) => { const now = world[t.set].map((r) => renamed(r, t.fields)); return [...kept(t).filter((r) => !now.some((x) => x.id === r.id)).map((was) => ({ table: t.set, drop: was.id, was })), ...now.map((put) => ({ table: t.set, put }))] }))
      for (const t of things) t.table.rows = kept(t)
      return {}
    },
    '/given/do': ({ change: a, me: who }) => {
      const shut = shutOut(names, things, who, a)
      if (shut) return { refused: shut }
      if (code.me) code.me.signIn(who)
      const ok = done(code, names, things, a)
      if (code.me) code.me.signIn(0)
      return ok ? {} : { refused: code.refusal.value }
    },
    '/given/all': ({ me: who }) => ({
      world: Object.fromEntries(things.map((t) => [t.set, kept(t).sort((a, b) => a.id - b.id).map((r) => renamed(r, t.back))])),
      sets: Object.fromEntries(Object.entries(names.sets).map(([s, c]) => [s, code[c].rows.map((r) => r.id)])),
      numbers: Object.fromEntries(Object.entries(names.numbers).map(([n, c]) => [n, code[c].value])),
      ...(names.hides && { seen: code.me ? code.me.as(who, () => mine(code, things)) : mine(code, things) }),
    }),
  }
  const more = async (request, to, path) => { const say = answers[path]; if (!say || request.method !== 'POST') return false; to.end(JSON.stringify(say(await body(request)))); return true }
  // Where people sign in, they have a cookie here too, and so everything is tried with those: what one of each kind is worth is what this says.
  let db
  if (existsSync(join(dir, 'sign.ts'))) {
    const { signs } = await import(pathToFileURL(join(dir, 'sign.ts')).href)
    const signing = (around) => { db = around.db; return signs('trying')(around) }
    answers['/given/cookies'] = ({ me: who }) => {
      const name = db.prepare("SELECT value FROM given_app WHERE name = 'cookie'").all()[0].value
      const session = (until) => {
        const said = randomBytes(32).toString('base64url')
        db.prepare('INSERT INTO given_sessions VALUES (?, ?, ?, ?)').run(createHash('sha256').update(said).digest('base64url'), who, Date.now(), until)
        return `given-trying-${name}=${said}`
      }
      return { mine: who ? session(Date.now() + 1e8) : '', ended: session(1), 'made up': `given-trying-${name}=${randomBytes(32).toString('base64url')}` }
    }
    started = await serve({ port: Number(port), file: ':memory:', signs: signing, more }, false)
  } else started = await serve({ port: Number(port), file: ':memory:', who: (request) => Number(new URL(request.url, 'http://x').searchParams.get('as')), more }, false)
  process.stdin.on('end', () => process.exit()).resume()
}

/** Whether the server gives away that something hidden is there. As each person, everything that a page can ask with an id is asked about one that is hidden
 * from them, and about one that never was there. Only the two ids differ, so the answers have to be the same to the letter, and so has all there is after it.
 * Each way to ask is tried in up to `MOST_OFTEN` situations, taken from all over. Says what went wrong first, or nothing. */
const MOST_OFTEN = 40
const NEVER = 987654321
async function givesAway(server, ask, as, { names, cases }) {
  const { there } = names
  const post = async (me, what, dry) => { await as(me); const r = await fetch(`${server}/given/ask?as=${me}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: what, dry }) }); return { code: r.status, text: await r.text() } }
  const plain = ({ code, text }) => `${code} ${text.replace(/"turn":\d+/, '"turn":0')}` // which time something is sent goes by what came before
  // Something else than what is there, as sending the same again would change nothing even where it is let through.
  const values = {}
  for (const { world } of cases) for (const [set, rows] of Object.entries(world)) for (const r of rows) for (const [f, x] of Object.entries(r)) (values[`${set} ${f}`] ??= new Set()).add(x)
  const other = (set, f, x) => [...values[`${set} ${f}`]].find((y) => y !== x) ?? (typeof x === 'boolean' ? !x : typeof x === 'number' ? x + 1 : `${x}x`)
  const often = {}
  const seen = new Set()
  let tried = 0
  let idle = 0
  /** What a part of a long list shows: how many there are, which come first, and what is found. Something else that is hidden, or nothing hidden at all, may make no difference to that. */
  const tellsOf = async ({ world, me }) => {
    await ask('situation', { world })
    const all = await ask('all', { me })
    if (!all.seen) return
    const shown = (set) => all.seen.world[set] ?? []
    if (!there.parts.some((p) => shown(p.all).length)) return // then no list has anything to tell
    const same = JSON.stringify([all.seen.world, all.seen.sets])
    const views = async (looks) => { await as(me); const out = []; for (const l of looks) { const r = await fetch(`${server}/given/view?as=${me}&look=${encodeURIComponent(JSON.stringify(l))}`); const { view } = await r.json(); out.push(JSON.stringify([r.status, view?.parts, view?.world, view?.sets])) } return out }
    for (const [set, rows] of Object.entries(world)) for (const r of rows) {
      const its = all.seen.world[set]?.find((x) => x.id === r.id)
      const put = (row) => ({ ...world, [set]: rows.flatMap((x) => (x !== r ? x : row ?? [])) })
      const others = Object.keys(r).filter((f) => f !== 'id' && !(its && f in its)).map((f) => ({ key: `${set} ${f}`, texts: [r[f], other(set, f, r[f])], f, world: put({ ...r, [f]: other(set, f, r[f]) }) }))
      if (!its) others.push({ key: set, texts: Object.values(r), world: put() })
      for (const { key, f, texts, world: another } of others) {
        if ((often[`part ${key}`] ?? 0) >= MOST_OFTEN) continue
        await ask('situation', { world: another })
        const now = await ask('all', { me })
        if (JSON.stringify([now.seen.world, now.seen.sets]) !== same) continue // that something is hidden can also hide or show something else
        often[`part ${key}`] = (often[`part ${key}`] ?? 0) + 1
        const looks = there.parts.flatMap((p) => {
          const base = { search: '', by: {}, sort: '', shown: p.shows, ...(p.of && { of: shown(p.all)[0]?.[p.of] ?? 0 }) }
          const typed = p.asks ? texts.filter((x) => typeof x === 'string' && x).map((search) => ({ search, shown: 100 })) : []
          const chosen = p.all === set ? p.filters.filter((x) => x === f).flatMap((x) => texts.filter((y) => y).map((y) => ({ by: { [x]: typeof y === 'boolean' ? 'yes' : String(y) }, shown: 100 }))) : []
          return [{}, ...p.sorts.map((sort) => ({ sort, shown: 100 })), ...typed, ...chosen].map((q) => ({ parts: { [p.name]: { ...base, ...q } } }))
        })
        const two = await views(looks)
        await ask('situation', { world })
        const one = await views(looks)
        tried += looks.length
        const at = one.findIndex((x, i) => x !== two[i])
        if (at >= 0) return `The server gives away that something hidden is there.\n${JSON.stringify(world)}, for ${me ? `person ${me}` : 'somebody who isn\'t signed in'}, looking for ${JSON.stringify(looks[at])}, shows\n  ${one[at].slice(0, 400)}\nand with ${f ? `another ${f} of` : 'nothing instead of'} ${r.id} of ${set}, which is hidden from them,\n  ${two[at].slice(0, 400)}`
      }
    }
  }
  if (there.parts.length) {
    // The more there is the more there is to tell, so those with the most come first.
    const size = ({ world }) => Object.values(world).reduce((n, rows) => n + rows.length, 0)
    const all = [...new Map(cases.map((c) => [JSON.stringify([c.world, c.me]), c])).values()].sort((a, b) => size(b) - size(a))
    const most = all.filter((c) => size(c) * 2 >= size(all[0]))
    for (let i = 0; i < most.length && i < 200; i++) { const wrong = await tellsOf(most[(i * 7919) % most.length]); if (wrong) return { tried, wrong } }
  }
  const step = cases.length % 7919 ? 7919 : 1 // a prime, so that each has its turn, and those that are alike don't come together
  for (let i = 0; i < cases.length && idle < 400; i++) {
    const { world, me } = cases[(i * step) % cases.length]
    const key = JSON.stringify([world, me])
    if (seen.has(key)) continue
    seen.add(key)
    idle++
    const put = () => ask('situation', { world })
    await put()
    const all = await ask('all', { me })
    if (!all.seen) return { tried }
    const shown = (set) => all.seen.world[set] ?? []
    const hidden = (set) => (all.world[set] ?? []).find((r) => !shown(set).some((x) => x.id === r.id))
    const links = (t) => Object.entries(t.links ?? {}).filter(([f, to]) => f && hidden(to))
    /** What is asked, for this id. `about`: it is about that one itself, so nothing at all may come of it. */
    const ways = []
    for (const [button, set] of Object.entries(there.pressed)) { const h = button && hidden(set); if (h) ways.push({ way: `the button "${button}"`, set, id: h.id, about: true, what: (id) => ({ do: 'press', button, id }) }) }
    for (const [set, t] of Object.entries(there.things)) {
      const can = Object.keys(t.changes).filter((f) => t.changes[f].some((only) => only !== null))
      const h = hidden(set)
      if (h) for (const f of can) { const value = other(set, f, h[f]); ways.push({ way: `changing "${f}" of ${set}`, set, id: h.id, about: true, what: (id) => ({ do: 'set', set, id, with: { [f]: value } }) }) }
      for (const [f, to] of links(t)) {
        if (can.includes(f) && shown(set)[0]) ways.push({ way: `linking ${set} by "${f}"`, set: to, id: hidden(to).id, what: (id) => ({ do: 'set', set, id: shown(set)[0].id, with: { [f]: id } }) })
        t.adds.forEach((form, n) => {
          if (!form?.includes(f)) return
          const rest = Object.fromEntries(form.map((k) => [k, t.links[k] ? shown(t.links[k])[0]?.id ?? 0 : names.things[set].blank[k]]))
          ways.push({ way: `adding to ${set} with "${f}", form ${n + 1}`, set: to, id: hidden(to).id, what: (id) => ({ do: 'add', set, with: { ...rest, [f]: id } }) })
        })
      }
    }
    for (const { way, set, id, about, what } of ways) {
      if ((often[way] ?? 0) >= MOST_OFTEN) continue
      often[way] = (often[way] ?? 0) + 1
      idle = 0
      for (const dry of [true, false]) {
        const came = []
        for (const one of [id, NEVER]) {
          await put()
          const said = plain(await post(me, what(one), dry))
          came.push({ said, now: JSON.stringify(await ask('all', { me })) })
        }
        tried++
        const by = me ? `person ${me}` : 'somebody who isn\'t signed in'
        const where = `${JSON.stringify(world)}, for ${by}: ${way}${dry ? ', only to find out what would come of it,' : ''} with ${id} of ${set}, which is hidden from them`
        if (came[0].said !== came[1].said) return { tried, wrong: `The server gives away that something hidden is there.\n${where}, is answered\n  ${came[0].said.slice(0, 400)}\nand with one that never was there\n  ${came[1].said.slice(0, 400)}` }
        if (came[0].now !== came[1].now || ((about || dry) && came[0].now !== JSON.stringify(all))) return { tried, wrong: `The server changes something that is hidden from whoever asks.\n${where}, leaves\n  ${JSON.stringify(JSON.parse(came[0].now).world).slice(0, 400)}` }
      }
    }
  }
  return { tried }
}

/** Tries each change with the page's own code, where it has a form, a box or a button for it, and otherwise at the server. The page has to show what comes of it either way. */
async function tryWith(server, dir, { names, cases }) {
  const page = await import(pathToFileURL(join(dir, 'index.ts')).href)
  await page.start({ away: 'The server did not answer.', late: 'The server did not answer.' }, server)
  const { there } = names
  // Where people sign in, a page is only believed by its cookie. One that ended, or that somebody made up, has to be worth what none is worth.
  const cookies = new Map()
  let mine, without
  let links = [] // that were made since the last situation
  if (there.signing) {
    const send = globalThis.fetch
    const bare = async (what, cookie) => { const { run, turn, ...said } = await (await send(`${server}/given/ask`, { ...what, headers: { ...what.headers, ...(cookie && { cookie }) }, signal: undefined })).json(); return JSON.stringify(said) }
    globalThis.fetch = async (to, what = {}) => {
      const r = await send(to, mine?.mine ? { ...what, headers: { ...what.headers, cookie: mine.mine } } : what)
      if (!String(to).includes('/given/ask') || !mine) return r
      links.push(...((await r.clone().json()).links ?? []))
      const dry = { ...what, body: JSON.stringify({ ...JSON.parse(what.body), dry: true }) } // after it, as the first one gets the id that the case says
      const none = await bare(dry)
      for (const kind of ['ended', 'made up']) if ((await bare(dry, mine[kind])) !== none) without ??= `The server believes a cookie that ${kind === 'ended' ? 'ended' : 'it never gave to anyone'}.`
      return r
    }
  }
  // Of a list that is shown some at a time the page has only what is on the screen, so here that is all of it, and the page is that of the one that is about to change.
  const parts = there.parts.map((p) => ({ ...p, on: page.partOf(p.name, page[p.as]) }))
  const ones = Object.entries(there.ones).map(([set, by]) => ({ set, by, on: page.pageOf(page[there.things[set].as]) }))
  /** Looks at everything a page can have on its screen: of each part, and for one that is about something else, what is about the one that is changed. */
  const opens = (world, a) => {
    for (const p of parts) p.on.look({ search: '', by: {}, sort: '', shown: 1e6, ...(p.of && { of: world[p.all].find((r) => r.id === a.id)?.[p.of] ?? a.row?.[p.of] ?? world[p.all][0]?.[p.of] ?? 0 }) })
    for (const o of ones) o.on.look(String(world[o.set].find((r) => r.id === a.id)?.[o.by] ?? ''))
  }
  const ask = async (what, message = {}) => { const r = await fetch(`${server}/given/${what}`, { method: 'POST', body: JSON.stringify(message) }); if (!r.ok) throw new Error(`${what}: ${await r.text()}`); return r.json() }
  const as = async (me) => { if (there.signing) { if (!cookies.has(me)) cookies.set(me, await ask('cookies', { me })); mine = cookies.get(me) } }
  const in_ = (set, id) => !set || page[set].rows.some((r) => r.id === id)
  /** A link to what this person may not see is one that the page doesn't offer. */
  const offers = (t, said) => Object.entries(t.links ?? {}).every(([f, to]) => !said[f] || !there.things[to] || in_(there.things[to].as, said[f]))
  /** The page's own way to do this, if it has one. What it can't say has to be what it is until somebody does. */
  const byPage = (a, world) => {
    const t = there.things[a.set], one = (r) => r.id === a.id
    if (a.do === 'press') { const as = names.buttons[a.button]; return as in there.presses && in_(there.presses[as], a.id) && (() => page[as](a.id)) }
    if (a.do === 'add') { if (a.set === there.signing && !world[a.set].length) return // the first one comes in by a link
      const form = t?.adds.find((f) => f && Object.entries(a.row).every(([k, v]) => k === 'id' || f.includes(k) || v === names.things[a.set].blank[k])); return form && offers(t, a.row) && (() => page[t.as].add(renamed(Object.fromEntries(form.map((k) => [k, a.row[k]])), t.fields))) }
    if (a.do === 'set') return t && in_(t.as, a.id) && offers(t, a.with) && Object.keys(a.with).every((k) => t.changes[k]?.some((only) => only === true || (only && in_(only, a.id)))) && (() => page[t.as].set(one, renamed(a.with, t.fields)))
  }
  const results = []
  let asked = 0
  for (const { world, me, change } of cases) {
    await ask('situation', { world, next: change.do === 'add' ? change.row.id : undefined })
    await as(me)
    page.me?.signIn(me)
    opens(world, change)
    await page.look()
    if (page.refusal.value === 'The server did not answer.') throw new Error(page.refusal.value)
    links = []
    const its = byPage(change, world)
    let refused
    if (its) { asked++; if (!(await page.change(its))) refused = page.refusal.value } else { refused = (await ask('do', { change, me })).refused; await page.look() }
    const all = await ask('all', { me })
    // Who a link was made for has the flag that asked for it no more, as that was seen to. Up to there it has to be as the sentences say.
    if (there.asked) for (const w of [all.world, all.seen?.world]) for (const { id } of links) { const r = w?.[there.signing].find((x) => x.id === id); if (r?.[there.asked]) without ??= 'A link was made, and the server still keeps that somebody asked for it.'; if (r) r[there.asked] = true }
    const now = all.seen ?? all // where somebody may not see everything, the page shows what they may
    // What the page shows has to be so as well, so it takes the place of what the server says about that. What it leaves out of what it reads is left out,
    // and of what is on the screen whole nothing may be missing.
    for (const [set, t] of Object.entries(there.things)) {
      const shown = new Map(page[t.as].rows.map((r) => [r.id, renamed(r, back(t.fields))])), has = new Set(now.world[set].map((r) => r.id))
      const without = (r) => Object.fromEntries(Object.entries(r).filter(([f]) => !t.reads.includes(f)))
      now.world[set] = [...now.world[set].filter((r) => shown.has(r.id) || !there.whole.includes(set)).map((r) => (shown.has(r.id) ? { ...without(r), ...shown.get(r.id) } : r)), ...[...shown.values()].filter((r) => !has.has(r.id))]
    }
    for (const [set, as] of Object.entries(there.sets)) {
      const has = page[as].rows.map((r) => r.id), its = page[there.things[there.of[set]].as]
      now.sets[set] = [...now.sets[set].filter((id) => has.includes(id) || !(its.get(id) || there.whole.includes(set))), ...has.filter((id) => !now.sets[set].includes(id))]
    }
    // Everything there is of a part is on the screen, so that is what the server has to have counted.
    for (const p of parts) p.on.subscribe(({ rows, found }) => {
      const of = p.on.asked.of, those = now.world[p.all].filter((r) => (p.name === p.all || now.sets[p.name].includes(r.id)) && (!p.of || r[p.of] === of))
      if (found !== those.length || rows.length !== found) throw new Error(`the server found ${found} ${p.name} and sent ${rows.length}, and there are ${those.length}`)
    })()
    for (const [n, as] of Object.entries(there.numbers)) now.numbers[n] = page[as].value
    results.push({ ...(refused === undefined ? {} : { refused }), ...all })
  }
  if (without) return { results, asked, wrong: without }
  const { wrong, tried } = await givesAway(server, ask, as, { names, cases })
  return { results, asked, hidden: tried, ...(wrong && { wrong }) }
}

/** Node wants to be told which file './given' is. */
function hooked() {
  if (globalThis.Bun || globalThis.Deno) return
  if (!module.registerHooks || !process.features.typescript) throw new Error(`Node ${process.versions.node} is too old to run TypeScript: it has to be 22.18 or later.`)
  module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(`${path}.ts`, from) } } })
}
/** One message in, one answer out. */
export async function main() {
  hooked()
  let text = ''
  for await (const part of process.stdin.setEncoding('utf8')) text += part
  const { dir, told, program, server, ...message } = JSON.parse(text)
  if (server) return void process.stdout.write(JSON.stringify(await tryWith(server, dir, { ...message, names: JSON.parse(told) })))
  process.stdout.write(JSON.stringify(await tryAll(dir, told ? { ...message, names: JSON.parse(told), me: 'me' in program, timed: { everys: program.everys ?? [], outsides: program.outsides ?? [] } } : message)))
}
if (process.argv[2] === 'now') await main()
if (process.argv[2] === 'serve') await serveAll(...process.argv.slice(3))

// What the club keeps, and its rules, written by hand. `listen` is told after every change.
export const world = { teams: [], players: [] }
export let refused = ''
const listeners = new Set()
export const listen = (run) => { listeners.add(run); run() }
const tell = () => { for (const run of listeners) run() }

export const playing = () => world.players.filter((p) => p.playing)
export const byName = (rows) => [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en-US'))
export const team = (p) => world.teams.find((t) => t.id === p.team)?.name ?? ''
const free = (rows) => { for (let i = 1; ; i++) if (!rows.some((r) => r.id === i)) return i }

/** Does all of it or nothing, and says whether it did. */
function change(run) {
  const was = structuredClone(world)
  try {
    refused = ''
    run()
    if (playing().length > 2 && playing().length > was.players.filter((p) => p.playing).length) throw "There can't be more than 2 active players."
    return true
  } catch (why) {
    if (typeof why !== 'string') throw why
    Object.assign(world, was)
    refused = why
    return false
  } finally { tell() }
}
export const add = (row) => change(() => {
  if (!row.name) throw 'A player can only be added when their name is not empty.'
  if (!world.teams.some((t) => t.id === row.team)) throw "There can't be a player without their team."
  world.players.push({ id: free(world.players), ...row })
})
export const set = (id, more) => change(() => {
  const p = world.players.find((x) => x.id === id)
  if (!p) return
  if ('playing' in more && more.playing !== p.playing && p.role === 'guest') throw 'Whether a player is playing can only be changed when their role is not guest.'
  if ('team' in more && more.team !== p.team) throw "A player's team is settled when it is made."
  Object.assign(p, more)
})
export const remove = (id) => change(() => { world.players = world.players.filter((p) => p.id !== id) })
export const again = () => change(() => { for (const p of world.players) p.score = 0 })

/** So that the page can be looked at. */
export const given = {
  be(now) { Object.assign(world, structuredClone(now)); refused = ''; tell() },
  now: () => ({ world }),
  change(a) {
    if (a.do === 'press') return [again, () => set(a.id, { playing: false }), () => remove(a.id)][a.button]()
    if (a.set === 'players') return a.do === 'add' ? add(a.row) : a.do === 'remove' ? remove(a.id) : set(a.id, a.with)
    change(() => {
      if (a.do === 'add') world.teams.push({ ...a.row, id: free(world.teams) })
      if (a.do === 'set') Object.assign(world.teams.find((t) => t.id === a.id) ?? {}, a.with)
      if (a.do === 'remove') { world.teams = world.teams.filter((t) => t.id !== a.id); world.players = world.players.filter((p) => p.team !== a.id) }
    })
  },
}

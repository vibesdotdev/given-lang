// Keeps the club on a server, and gives the page that asks for it. Everything takes a while, as it does over a network.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { add, again, byName, given, playing, refused, remove, set, team, world } from './store.js'

const page = readFileSync(new URL('./club.html', import.meta.url))
const does = { add: (x) => add(x), set: ({ id, ...more }) => set(id, more), remove: ({ id }) => remove(id), again, be: ({ world: w }) => given.be(w), change: (x) => given.change(x), all: () => {} }
createServer(async (asked, answer) => {
  let text = ''
  for await (const part of asked) text += part
  if (asked.url.startsWith('/club')) { answer.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return answer.end(page) }
  const run = does[asked.url.slice(1)]
  if (!run) { answer.writeHead(404); return answer.end() }
  run(JSON.parse(text || '{}'))
  await new Promise((r) => setTimeout(r, 4))
  answer.writeHead(200, { 'content-type': 'application/json' })
  answer.end(JSON.stringify({ world, refused, teams: world.teams, players: byName(world.players).map((p) => ({ ...p, in: team(p) })), playing: playing() }))
}).listen(+process.argv[2], '127.0.0.1')
process.stdin.on('end', () => process.exit()).resume() // whoever started this is gone

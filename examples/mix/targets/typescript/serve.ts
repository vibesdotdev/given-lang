// The parts of the server that are done in TypeScript. The server asks them, and they ask it back: a page never talks to them.

import { asks } from './given'
«each b in errands»
import { «b.export» } from './buttons/«b.file»'
«end»

const buttons: Record<number, (id: number) => void> = { «each b in errands»«b.at»: «b.export»«between», «end» }
const back = process.argv[2]!

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.argv[3] ?? 0),
  async fetch(request) {
    const { ticket, button, id, view } = (await request.json()) as any
    const of = asks(buttons[button]!, id, view.things)
    // The page is told what the server says about this, and not what is said here.
    await fetch(`${back}/given/errand`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket, of }) })
    return new Response('{}')
  },
})
console.log(`Ready on ${server.url}`)

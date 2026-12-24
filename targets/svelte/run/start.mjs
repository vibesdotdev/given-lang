// Shows the app while it is being made, at the port that "given run" gives it: node start.mjs 5173
// With a server, its address comes after that, and what the page asks it goes there: node start.mjs 5173 http://127.0.0.1:8080
// Vite is started from here and not by its own command, because this has to end when "given run" does, however that ended.

import { createServer } from 'vite'

process.stdin.on('end', () => process.exit()).resume()
const [port = '5173', asked] = process.argv.slice(2)
const server = await createServer({ logLevel: 'warn', server: { host: '127.0.0.1', port: Number(port), strictPort: true, proxy: asked ? { '/given/': asked } : undefined } })
await server.listen()

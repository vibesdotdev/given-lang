// Shows the app while it is being made, at the port that "given run" gives it: node start.mjs 5173
// Vite is started from here and not by its own command, because this has to end when "given run" does, however that ended.

import { createServer } from 'vite'

process.stdin.on('end', () => process.exit()).resume()
const server = await createServer({ logLevel: 'warn', server: { host: '127.0.0.1', port: Number(process.argv[2] ?? 5173), strictPort: true } })
await server.listen()

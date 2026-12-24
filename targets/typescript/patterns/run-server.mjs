// Starts the server: node server.mjs 8080 --page dist
// The page is only handed out from here when "--page" says where it was built. This file is yours: once you change it, "given run" leaves it alone.

import * as module from 'node:module'
import { fileURLToPath } from 'node:url'

const [port = '8080', ...more] = process.argv.slice(2)
if (!globalThis.Bun) module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(`${path}.ts`, from) } } }) // Node wants to be told which file './given' is
const making = more.includes('making') // "given run" says so
if (making) process.stdin.on('end', () => process.exit()).resume() // and this ends when that does
«if logic.questions»
await import('./answers.ts')
«end»
const { serve } = await import('./«built»/serve.ts')
await serve({ port: Number(port), file: fileURLToPath(new URL('./«app».sqlite', import.meta.url)), page: more.includes('--page') ? more[more.indexOf('--page') + 1] : undefined, pretend: making })
if (!making) console.log(`The server is at http://127.0.0.1:${port}/`)

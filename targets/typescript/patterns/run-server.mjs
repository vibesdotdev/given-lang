// Starts the server: node server.mjs 8080 --data ../../«app».data --page dist
// "--data" is the folder where everything is kept. The page is only handed out from here when "--page" says where it was built. This file is yours: once you change it, "given run" leaves it alone.

import * as module from 'node:module'
import { copyFileSync, existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [port = '8080', ...more] = process.argv.slice(2)
if (!globalThis.Bun) module.registerHooks({ resolve: (path, from, next) => { try { return next(path, from) } catch (e) { if (!path.startsWith('.')) throw e; return next(`${path}.ts`, from) } } }) // Node wants to be told which file './given' is
const making = more.includes('making') // "given run" says so
if (making) process.stdin.on('end', () => process.exit()).resume() // and this ends when that does
«if logic.questions»
await import('./answers.ts')
«end»
const after = (word) => (more.includes(word) ? more[more.indexOf(word) + 1] : undefined)
const data = after('--data') ?? fileURLToPath(new URL('../../«app».data', import.meta.url))
if (!existsSync(data)) throw new Error(`There is no folder ${data}. Say where everything is kept, or is to be: --data FOLDER`)
const file = join(data, '«app».sqlite')
const before = fileURLToPath(new URL('./«app».sqlite', import.meta.url)) // it was here once, where it went away with everything that is built
if (!existsSync(file) && existsSync(before)) {
  if (existsSync(`${before}-wal`)) copyFileSync(`${before}-wal`, `${file}-wal`)
  copyFileSync(before, `${file}.new`)
  renameSync(`${file}.new`, file)
  console.log(`What was kept in ${before} is in ${file} now.`)
}
const { serve } = await import('./«built»/serve.ts')
await serve({ port: Number(port), file, page: after('--page'), pretend: making })
if (!making) console.log(`The server is at http://127.0.0.1:${port}/`)

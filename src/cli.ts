#!/usr/bin/env bun
import { Database } from 'bun:sqlite'
import { existsSync, readFileSync } from 'node:fs'
import { basename, relative, resolve } from 'node:path'
import { numbers, type Spec } from './ir'
import { FORMS, ReadError, read } from './read'
import { sayerOf } from './say'
import { lower } from './core'
import { covered } from './check'
import { accept, build, changedHistory, checkAll, loadLock, remembered, saveLock, type Lock } from './build'
import { now, why, written } from './now'
import { targetOf, TARGETS } from './targets/all'
import { version } from '../package.json'

const USAGE = `given read FILE.given                    say back what each sentence means
given now FILE.given                     the program as it is now, without what was replaced
given why FILE.given 12                  how statement 12 came to be, and what rests on it
given check FILE.given                   find sentences that break, fight or loop
given build FILE.given --to TARGET       check, then generate: ${Object.keys(TARGETS).join(', ')},
                                         or anything else with a program of your own: --to ./my-target
given core FILE.given                    the published form, which such a program is given
given draft FILE.given "what you want"   write sentences for it, check them, and show them
given data FILE.given --db FILE.db       what a SQLite database needs, and what in it breaks a promise
given lift FILE...                       turn code or a database into sentences, as a draft: FILE.ts, FILE.svelte or FILE.db
given forms                              list the kinds of sentence
given --version                          which one this is

build    --out DIR    where generated files go (default: out/NAME/TARGET)
         --look       for svelte: also try the page itself in a real browser, which needs Playwright
         --even-if-unsure   also when a check gave up, but never when something breaks
check    --upto N     how many of each thing to try (default 2), and for "why", how many were tried
draft    --accept     add the sentences to the file, if nothing breaks
data     --apply      make the changes; without it, they are only shown
         --rules      have the database apply the sentences itself, whatever program uses it`

const color = (code: number) => (s: string) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s)
const [red, green, dim, bold] = [color(31), color(32), color(2), color(1)]
const args = process.argv.slice(2)
const option = (name: string) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1] }
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 && !!args.splice(i, 1) }
const [to, outDir, dbPath, upto] = [option('--to'), option('--out'), option('--db'), Number(option('--upto') ?? 2)]
const [applying, withRules, accepting, looking, guessing] = [flag('--apply'), flag('--rules'), flag('--accept'), flag('--look'), flag('--even-if-unsure')]
const [verb, file, ...more] = args

function stop(message: string): never {
  console.error(message)
  process.exit(1)
}

const reason = (e: Error & { path?: string }) => (e.path ? `${e.path} can't be written.` : e.message)
const keep = (path: string, lock: Lock) => { try { saveLock(path, lock) } catch (e) { stop(reason(e as Error)) } }

const trouble = (path: string, e: ReadError) => `${red(`${e.file ? relative('.', e.file) : path}:${e.line}`)} statement ${e.n}: ${e.message}.${e.hint ? `\n${e.hint}` : ''}`

function load(path: string): Spec {
  try {
    return read(readFileSync(path, 'utf8'), resolve(path))
  } catch (e) {
    if (e instanceof ReadError) stop(trouble(path, e))
    throw e
  }
}

function readBack(spec: Spec, from = 1) {
  const sayer = sayerOf(spec)
  for (const s of spec.statements.slice(from - 1))
    s.meanings.forEach((m, i) => {
      const line = `${String(i ? '' : s.n).padStart(3)}  ${sayer.say(m)}`
      console.log(s.forgottenBy ? dim(`${line}  [replaced by ${s.forgottenBy}]`) : line)
    })
  if (from > 1) return
  const guessed = [...spec.things.values()].filter((t) => t.inferred && t.fields.length)
  for (const t of guessed) console.log(dim(`     I worked out from the above: ${sayer.say({ kind: 'thing', name: t.name, fields: t.fields })}`))
  for (const m of spec.modules) console.log(dim(`     Also true here: everything in ${relative('.', m.key)} (${m.spec.statements.length} statements)`))
}

const locksOf = (spec: Spec) => Object.fromEntries(spec.modules.map((m) => [m.name, loadLock(m.key)]))

function check(path: string, spec: Spec, quiet = false): { ok: boolean; unsure: boolean; lock: Lock } {
  const lock = loadLock(path)
  const locks = locksOf(spec)
  const history = [
    ...changedHistory(spec, lock).map((h) => h.problem),
    ...spec.modules.flatMap((m) => changedHistory(m.spec, locks[m.name]!).map((h) => `${m.name}.given: ${h.problem}`)),
  ]
  if (history.length) stop(red('These files only grow.') + '\n' + history.map((h) => `  ${h}`).join('\n'))
  const results = checkAll(spec, lock, upto, locks)
  for (const { title, result: r, kept, from } of results) {
    if (r.status === 'holds') {
      if (quiet) continue
      const rests = r.needs.length ? `, rests on ${numbers(r.needs)}` : ''
      const how = title.startsWith('Example') ? '' : `${r.situations} situations${rests}${r.upto ? `: ${covered(r.upto)}` : ''}`
      const old = from ? `settled in ${from}.given` : kept ? 'unchanged' : ''
      console.log(`${green('holds')}  ${title}. ${dim([how, old].filter((x) => x).join(', '))}`)
      for (const n of r.idle ?? []) console.log(dim(`       Nothing I tried made statement ${n} do anything.`))
      for (const c of r.careful ?? []) console.log(`${bold('careful')} ${c.replaceAll('\n', '\n       ')}`)
    } else if (r.status === 'gave up') {
      console.log(`${red('GAVE UP')} ${title}. ${dim('It may hold or not.')}`)
      for (const w of r.why) console.log(`       ${w}`)
      if (r.upto) console.log(dim(`       What I tried: ${covered(r.upto)}.`))
    } else {
      console.log(`${red('BREAKS')} ${title}.`)
      r.story.forEach((line, i) => console.log(`       ${i + 1}. ${line}`))
      if (r.suggest.length) console.log(`       Appending this makes it hold:\n${r.suggest.map((s) => `         ${bold(s)}`).join('\n')}`)
    }
  }
  const known = results.every((r) => r.result.status === 'holds')
  const unsure = !known && results.every((r) => r.result.status !== 'broken')
  return { ok: known || (unsure && guessing), unsure, lock }
}

async function data(spec: Spec) {
  if (!dbPath) stop('Say which database with --db, such as --db app.db.')
  const { apply, plan } = await import('./data')
  const fresh = !existsSync(dbPath)
  if (fresh && !applying) console.log(dim(`${dbPath} does not exist yet, so this is for an empty one.`))
  const db = new Database(fresh ? ':memory:' : dbPath)
  const p = plan(spec, db, withRules)
  for (const x of p.problems) console.log(`${red('DISAGREES')} ${x}`)
  for (const x of p.wrong) console.log(`${red('BREAKS')} ${x}`)
  for (const { why, run } of p.sql) console.log(`${green('needs')}  ${why}:\n${dim(run.split('\n').length > 12 ? `${run.split('\n').slice(0, 10).join('\n')}\n… ${run.split('\n').length - 10} more lines` : run).replace(/^/gm, '       ')}`)
  if (!p.sql.length && !p.problems.length) console.log(`${green('ready')}  ${dbPath} has everything these sentences need.`)
  if (!p.wrong.length && !p.problems.length && !fresh) console.log(`${green('holds')}  Everything already in it keeps every promise.`)
  if (p.problems.length) process.exit(1)
  if (applying && p.sql.length) { const now = fresh ? new Database(dbPath) : db; if (fresh) now.exec('PRAGMA journal_mode = WAL'); apply(now, p); console.log(`${green('done')}   ${dbPath}`) } else if (p.sql.length) console.log('Nothing was changed. Say --apply to do this.')
  if (p.wrong.length) process.exit(1)
}

if (['--help', '-h', 'help'].includes(verb!)) console.log(USAGE)
else if (verb === '--version') console.log(`given ${version}`)
else if (verb === 'forms') console.log(FORMS.join('\n'))
else if (!verb || !file || !['read', 'now', 'why', 'check', 'build', 'lift', 'data', 'draft', 'core'].includes(verb)) stop(USAGE)
else if (!existsSync(file) && verb !== 'draft') stop(`There is no file ${file}.`)
else if (verb === 'lift') {
  if (/\.(db|sqlite3?)$/.test(file)) console.log(await import('./data').then((d) => d.liftDatabase(new Database(file, { readonly: true })).text).catch((e: Error) => stop(e.message)))
  else {
    const sources = [file, ...more]
    for (const f of sources) if (!existsSync(f)) stop(`There is no file ${f}.`)
    try { console.log((await import('./lift')).liftAll(sources.map((path) => ({ path, text: readFileSync(path, 'utf8') }))).text) } catch (e) { stop((e as Error).message) }
  }
} else if (verb === 'draft') {
  const { draft, addTo } = await import('./draft')
  const wish = more.join(' ').trim()
  if (!wish) stop('Say what you want in quotes: given draft app.given "kick people out when we disable them"')
  const source = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const d = await draft(source, wish, resolve(file), upto).catch((e: Error) => stop(e instanceof ReadError ? trouble(file, e) : e.message))
  if (!d.ok) stop(`${red('I could not put that into sentences.')}\n${d.why}`)
  console.log(`You said:    ${wish}\nI would add:\n`)
  readBack(d.spec, d.from)
  for (const n of d.notes) console.log(`\n${n}`)
  for (const b of d.broken) console.log(`\n${red('BREAKS')} ${b.title}.\n${b.story.map((l, i) => `       ${i + 1}. ${l}`).join('\n')}`)
  if (accepting && !d.broken.length) { addTo(file, source, wish, d.sentences); console.log(`\n${green('Added')} to ${file}.`) }
  else if (accepting) stop('\nNot added, because something breaks.')
  else console.log('\nNothing was changed. Say --accept to add this.')
} else {
  const spec = load(file)
  if (verb === 'read') readBack(spec)
  else if (verb === 'now') {
    const all = spec.statements.length, gone = spec.statements.filter((s) => s.forgottenBy || s.meanings.every((m) => m.kind === 'forget')).length
    console.log(dim(`# ${basename(file)} as it is now: ${all - gone} of its ${all} statements. A number after a sentence is where it is from.`))
    console.log(`\n${written(spec, now(spec), { title: bold, note: dim })}`)
  } else if (verb === 'why') {
    const n = /^\d+$/.test(more[0] ?? '') ? Number(more[0]) : 0
    if (!spec.statements.some((s) => s.n === n)) stop(more[0] ? `There is no statement ${more[0]} in ${file}, which has ${spec.statements.length}.` : `Say which statement: given why ${file} 12`)
    console.log(why(spec, n, remembered(spec, loadLock(file), upto, locksOf(spec)), { title: bold, note: dim }))
  }
  else if (verb === 'core') console.log(JSON.stringify(lower(spec), null, 1))
  else if (verb === 'data') await data(spec).catch((e: Error) => stop(e.message))
  else {
    const { ok, unsure, lock } = check(file, spec)
    if (unsure && !ok && verb === 'build') console.log('\nNothing was built, because a check gave up. To build it all the same, say --even-if-unsure.')
    if (ok) accept(spec, lock)
    keep(file, lock)
    if (verb === 'check' || !ok) process.exit(ok ? 0 : 1)
    const known = () => { try { return targetOf(to ?? '') } catch (e) { stop((e as Error).message) } }
    const target = known()
    if (!target) stop(`Say what to build with --to: ${Object.keys(TARGETS).join(', ')}, or the path of a program, such as ./my-target.`)
    if (looking && target.name !== 'svelte') stop('Only a page can be looked at: --to svelte --look')
    const dir = resolve(outDir ?? `out/${basename(file, '.given')}/${target.name}`)
    const b = await build(spec, target, dir, lock, upto).catch((e: Error) => stop(reason(e)))
    keep(file, lock)
    console.log(`\n${target.name}: ${b.written.length} written, ${b.kept} unchanged${b.removed.length ? `, ${b.removed.length} removed` : ''}  ${dim(dir)}`)
    for (const f of b.written) console.log(`  wrote ${f}`)
    for (const f of b.removed) console.log(`  removed ${f}`)
    for (const f of b.edited) console.log(`  ${red('left alone')} ${f}: it was edited by hand.${f.endsWith('.css') ? '' : ' "given lift" can turn the edit into a sentence.'}`)
    if (b.agrees?.wrong) stop(`${red('The generated code does not do what the sentences say:')}\n${b.agrees.wrong}`)
    if (b.untried) { console.error(`${bold('Written, but not tried.')} ${b.untried} With that in place, build again.`); process.exit(2) }
    console.log(`  behaves as the sentences say in all ${b.agrees!.cases} changes tried${b.agrees!.kept ? dim(' (unchanged)') : ''}`)
    if (looking) {
      const r = await (await import('./look')).look(spec, dir, upto).catch((e: Error) => stop(e.message))
      if (r.wrong) stop(`${red('The page does not show or do what the sentences say:')}\n${r.wrong}`)
      console.log(`  shows what the sentences say in a browser, after all ${r.cases} changes tried, ${r.byHand} of them by hand`)
    }
  }
}

#!/usr/bin/env node
// Stands in for given: it speaks the lines of SPEC.md, "For programs that use Given", and has a real small app behind it
// (app.mjs), which says what main.given says. What a comment has in it decides how this goes:
//   unclear    it asks something that only the person can say
//   wrong      a check fails, and the next build is right
//   dies       it is gone in the middle of the building
//   asks       it asks something before it builds, and takes the answer in words
//   vague      the files have to be clearer before it can build
//   commands   it asks whether commands may run
//   slowly     it builds until there is a file "go"
import { appendFileSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import net from 'node:net'

const words = process.argv.slice(2)
if (words[0] !== 'ai') appendFileSync('asked.log', `${JSON.stringify(words)}\n`)
const line = (o) => process.stdout.write(`${JSON.stringify(o)}\n`)
const say = (s) => line({ say: s })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const end = (why) => { line(why === undefined ? { end: 'done' } : { end: 'stopped', why }); process.exit(why === undefined ? 0 : 1) }
const answers = createInterface({ input: process.stdin })[Symbol.asyncIterator]()
const agreed = async (question, about) => { line({ question, about }); return (await answers.next()).value === 'y' }

if (!words.includes('--json')) { console.log('Only with --json.'); process.exit(2) }
const at = words.indexOf('--pointing-at')
if (at > 0) words.splice(at, 2)
const [what, ...rest] = words.filter((w) => w !== '--json')
const comment = rest.join(' ')
let is = existsSync('mood') ? readFileSync('mood', 'utf8') : comment

if (what === 'ai') {
  if (rest.includes('--acp') || rest.includes('--command')) {
    const isAcp = rest.includes('--acp')
    const cmd = rest[rest.indexOf(isAcp ? '--acp' : '--command') + 1] ?? ''
    const model = rest.includes('--model') ? (rest[rest.indexOf('--model') + 1] ?? '') : ''
    rmSync('no-ai', { force: true })
    writeFileSync('ai.json', JSON.stringify({ configured: true, default: 'main', config: '/tmp/config.toml', ais: [{ name: 'main', command: cmd, acp: isAcp, model, theirs: false }] }))
    say(`From now on, Given asks: ${cmd}`)
    end()
  }
  if (existsSync('ai.json')) {
    const ai = JSON.parse(readFileSync('ai.json', 'utf8'))
    line({ ai, say: `default: ${ai.default}` })
    end()
  }
  if (existsSync('no-ai')) {
    line({ ai: { configured: false, default: '', config: '/tmp/config.toml', ais: [] }, say: 'Given needs an AI.' })
    end()
  }
  line({ ai: { configured: true, default: 'main', config: '/tmp/config.toml', ais: [{ name: 'main', command: 'mock-ai', acp: false, model: '', theirs: false }] }, say: 'default: main' })
  end()
}
if (what === 'init') {
  say('Thinking through design questions for your app.')
  await wait(80)
  line({ question: 'Who will use this app?', about: 'answer', at: '', suggest: ['Just me', 'Friends'] })
  const who = (await answers.next()).value || 'Just me'
  appendFileSync('answers.log', `${who}\n`)
  say('Drafting your Given files.')
  await wait(80)
  const text = `# New App\n\n${comment}\nIt is for ${who}.\n`
  line({ change: { rewrite: [], new: [{ file: 'main.given', text }] }, say: 'main.given, a new file' })
  if (!(await agreed('Write these files?', 'change'))) { say('Nothing was written.'); end('') }
  writeFileSync('main.given', text)
  say('Wrote 1 file: main.given.')
  end()
}
if (what === 'change') {
  say('Asking the AI.')
  await wait(150)
  if (/unclear/.test(comment) && !/The answer is/.test(comment)) {
    line({ asks: [{ at: '', what: 'Which colour should the button have?' }], say: 'Only you can say this:\n  Which colour should the button have?' })
    end('Which colour should the button have?')
  }
  const lines = readFileSync('main.given', 'utf8').split('\n')
  const n = lines.findIndex((l) => l.startsWith('The button says'))
  const now = `The button says "${/“([^”]*)”/.exec(comment)?.[1] ?? 'Join us'}".`
  line({ change: { rewrite: [{ file: 'main.given', line: n + 1, was: lines[n], now, why: 'other words on the button' }, { file: 'main.given', line: 3, was: lines[2], now: `${lines[2]}\nWhen the list is empty, it says "Nobody yet."`, why: 'what an empty list says' }], new: [{ file: 'colours.given', text: '# Colours\n\nFor example, the button is green.' }] }, say: `main.given, line ${n + 1}: other words on the button` })
  if (!(await agreed('Is that what you mean?', 'change'))) { say('Nothing was changed.'); end('') }
  lines[n] = now
  writeFileSync('main.given', lines.join('\n'))
}
if (what === 'change' || what === 'build') {
  if (/asks/.test(is)) {
    line({ question: 'Who can see the list?', about: 'answer', at: 'main.given:3', suggest: ['everyone', 'only people on it'] })
    appendFileSync('answers.log', `${(await answers.next()).value}\n`)
    line({ question: 'How many can be on it?', about: 'answer', at: '', suggest: [] })
    appendFileSync('answers.log', `${(await answers.next()).value}\n`)
  }
  if (/vague/.test(is)) {
    line({ change: { rewrite: [{ file: 'main.given', line: 3, was: 'A page.', now: 'A page with a list.', why: 'say what is on it' }], new: [] }, say: 'main.given, line 3: say what is on it' })
    if (!(await agreed('Shall I change that in your files?', 'change'))) end('Nothing was changed. You can say it your own way in the files, and build again.')
  }
  if (/commands/.test(is)) {
    say('To start and try the app, these run on your computer:\n  node server.js\n  node try.js')
    if (!(await agreed('Is that all right?', 'commands'))) end('Nothing was started. Say in your Given how it should be started.')
  }
  say('Building 2 pieces.')
  await wait(300)
  if (/slowly/.test(is)) while (!existsSync('go')) await wait(50)
  if (/dies/.test(is)) { process.stderr.write('Killed'); writeFileSync('mood', ''); process.kill(process.pid, 'SIGKILL'); await wait(1e6) }
  say('Trying 16 checks.')
  await wait(300)
  if (/wrong/.test(is)) {
    writeFileSync('mood', '')
    line({ checks: { right: 15, wrong: [{ says: 'A name that is on the list already is refused.', why: 'It was added a second time.', from: ['main.given:4'], shot: '.given/shot.png' }] }, say: '15 are right, 1 is not.' })
    end('I tried three times, and this one doesn’t get right.')
  }
  rmSync('mood', { force: true })
  line({ checks: { right: 16, wrong: [] }, say: 'Done. The app does what all 16 checks say.' })
  say('Only you can say if this is right:\n  - It looks calm.')
  end()
}
if (what === 'run') {
  if (existsSync('no-page')) { line({ running: [{ name: 'split', at: 'out/split settle' }], say: '  split: out/split settle' }); end() }
  if (existsSync('pid')) try { process.kill(Number(readFileSync('pid', 'utf8'))) } catch { /* it is gone already */ }
  const port = Number(readFileSync('port', 'utf8'))
  const log = openSync('app.log', 'a')
  const app = spawn(process.execPath, [new URL('app.mjs', import.meta.url).pathname, String(port)], { detached: true, stdio: ['ignore', log, log] })
  writeFileSync('pid', String(app.pid))
  app.unref()
  for (;;) { if (await new Promise((r) => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })) break; await wait(30) }
  line({ running: [{ name: 'web', at: `http://127.0.0.1:${port}/` }], say: `  web: http://127.0.0.1:${port}/` })
  end()
}
end(`I don't know "${what}".`)

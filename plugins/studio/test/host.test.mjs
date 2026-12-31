// Fast host-level tests for Given Studio's AI setup, project picker, file opening, and init flows (no browser required).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { here } from './help.mjs'

async function startStudio(args, cwd) {
  const stateDir = mkdtempSync(join(tmpdir(), 'given-studio-state-'))
  const child = spawn(process.execPath, [here('../dist/given-studio.js'), ...args, '--browser'], {
    cwd,
    env: { ...process.env, GIVEN_PROGRAM: here('given.mjs'), XDG_STATE_HOME: stateDir },
  })
  let said = ''
  child.stderr.on('data', (d) => (said += d))
  const address = await new Promise((ok, no) => {
    child.stdout.on('data', (d) => { said += d; const m = /http:\S+/.exec(said); if (m) ok(m[0]) })
    child.on('close', () => no(new Error(said)))
  })
  const [origin, secret] = address.split('/#')
  const headers = { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }
  const post = async (path, body = {}) => {
    const r = await fetch(`${origin}/api/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
    return { status: r.status, body: await r.json() }
  }
  const latest = async (predicate, timeoutMs = 4000) => {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), timeoutMs)
    try {
      const r = await fetch(`${origin}/api/events`, { headers: { authorization: `Bearer ${secret}` }, signal: ac.signal })
      let buf = ''
      for await (const chunk of r.body.pipeThrough(new TextDecoderStream())) {
        buf += chunk
        const lines = buf.split('\n')
        buf = lines.pop()
        for (const l of lines) {
          if (!l.trim()) continue
          const st = JSON.parse(l)
          if (predicate(st)) { ac.abort(); return st }
        }
      }
    } catch { /* aborted */ } finally { clearTimeout(timer) }
    assert.fail('timed out waiting for studio state')
  }
  const stop = async () => {
    await new Promise((r) => { if (child.exitCode !== null) return r(); child.on('close', r); child.kill('SIGINT') })
    rmSync(stateDir, { recursive: true, force: true })
  }
  return { origin, post, latest, stop }
}

test('studio starts without folder in picker mode, sets up AI first, creates a project, and runs init flow', async (t) => {
  const workdir = mkdtempSync(join(tmpdir(), 'given-picker-'))
  writeFileSync(join(workdir, 'no-ai'), '')
  t.after(() => rmSync(workdir, { recursive: true, force: true }))

  const s = await startStudio([], workdir)
  t.after(() => s.stop())

  // 1. No folder & AI unconfigured
  const initial = await s.latest((st) => st.ai.checked)
  assert.equal(initial.folderPath, '')
  assert.equal(initial.hasProject, false)
  assert.equal(initial.ai.configured, false)

  // 2. Save ACP AI through /api/ai
  const saved = await s.post('ai', { mode: 'acp', command: 'my-agent --acp', model: 'fast' })
  assert.equal(saved.status, 200)
  const afterAi = await s.latest((st) => st.ai.configured)
  assert.equal(afterAi.ai.ais[0].acp, true)
  assert.equal(afterAi.ai.ais[0].model, 'fast')

  // 3. Browse and create a new empty project directory
  const browsed = await s.post('browse', { dir: workdir })
  assert.equal(browsed.status, 200)
  assert.equal(browsed.body.dir, workdir)

  const newDir = join(workdir, 'my-notes')
  const opened = await s.post('project', { path: newDir, create: true })
  assert.equal(opened.status, 200)
  const inNew = await s.latest((st) => st.folderPath === newDir)
  assert.equal(inNew.hasProject, false)

  // 4. Run interactive init flow via /api/init
  const startedInit = await s.post('init', { description: 'A tiny notes app' })
  assert.equal(startedInit.status, 200)
  const asked = await s.latest((st) => st.work?.question?.about === 'answer')
  assert.equal(asked.work.question.text, 'Who will use this app?')
  assert.deepEqual(asked.work.question.suggest, ['Just me', 'Friends'])

  await s.post('answer', { id: asked.work.question.id, words: 'Friends' })
  const confirm = await s.latest((st) => st.work?.question?.about === 'change')
  assert.equal(confirm.work.change.new[0].file, 'main.given')

  await s.post('answer', { id: confirm.work.question.id, yes: true })
  const finished = await s.latest((st) => st.hasProject && !st.work)
  assert.equal(finished.selectedFile, 'main.given')
  assert.ok(existsSync(join(newDir, 'main.given')))
  assert.match(readFileSync(join(newDir, 'main.given'), 'utf8'), /Friends/)
})

test('studio launched with a specific .given file opens its folder and selects that file', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'given-file-'))
  writeFileSync(join(dir, 'main.given'), '# App\nSee ./extra.given.\n')
  writeFileSync(join(dir, 'extra.given'), '# Extra\nHello.\n')
  writeFileSync(join(dir, 'no-page'), '')
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const s = await startStudio([join(dir, 'extra.given')], dir)
  t.after(() => s.stop())

  const st = await s.latest((x) => x.ai.checked && x.files.length === 2)
  assert.equal(st.folderPath, dir)
  assert.equal(st.selectedFile, 'extra.given')
  assert.equal(st.hasProject, true)
})

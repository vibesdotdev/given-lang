// Asks Given to do things, one at a time, and keeps what it says. The lines are in SPEC.md, "For programs that use Given".
import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import type { Ask, Change, Checks, Comment, Place, State, Work } from './state.ts'

const text = (x: unknown) => (typeof x === 'string' ? x : '')
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [])
/** Words that are only words: a comment "--yes" must never become Given's own --yes. */
const asWords = (s: string) => (s.startsWith('-') ? ` ${s}` : s)

export class Given {
  state: State
  private child: ChildProcess | null = null
  private last = 0
  private stopped = false
  private quitting = false

  constructor(
    private folder: string,
    private program: string,
    private tell: () => void,
    /** Finds out which places are pages, and shows the first. */
    private started: (places: { name: string; at: string; opens: boolean }[]) => Promise<{ places: Place[]; look: string; url: string }>,
    /** Where the comments are kept that still wait, for when the studio is closed and opened again. */
    private kept: string,
  ) {
    this.state = { folder: basename(folder), app: { places: [], look: '', url: '', started: 0 }, work: null, waiting: [], done: [] }
    try { this.state.waiting = list(JSON.parse(readFileSync(kept, 'utf8'))).map((c) => ({ id: ++this.last, words: text(c.words), about: text(c.about) })).filter((c) => c.words) } catch { /* nothing was waiting */ }
  }
  private changed() { this.keep(); this.tell() }
  private keeps = '[]'
  /** Also the one that Given works on, as long as it isn't in the files. */
  private keep() {
    const { work: w, waiting } = this.state
    const all = JSON.stringify([...(w?.kind === 'change' && !w.agreed && w.comment ? [w.comment] : []), ...waiting].map(({ words, about }) => ({ words, about })))
    if (all === this.keeps) return
    try { mkdirSync(dirname(this.kept), { recursive: true, mode: 0o700 }); writeFileSync(this.kept, all, { mode: 0o600 }); this.keeps = all } catch (e) { console.error(`Your comments can't be kept: ${(e as Error).message}`); this.keeps = all }
  }

  start() { return this.alone('run') }
  build() { return this.alone('build') }
  private async alone(kind: 'run' | 'build') {
    if (this.state.work) return
    this.begin(kind)
    await this.go()
  }

  comment(words: string, about: string) {
    this.state.waiting.push({ id: ++this.last, words, about })
    this.changed()
    void this.next()
  }
  forget(id: number) {
    this.state.waiting = this.state.waiting.filter((c) => c.id !== id)
    this.changed()
  }
  /** Only the question that is open now can be answered, and only once: with two tabs, the second yes would be read as the answer to whatever comes next. */
  answer(id: number, yes: boolean, words = ''): boolean {
    const w = this.state.work
    if (!w?.question || w.question.id !== id) return false
    const inWords = w.question.about === 'answer'
    if (w.question.about === 'change') { if (yes) { w.agreed = true; w.doing = 'build' } else this.refused = !w.agreed } // the second is about making files clearer, while building
    delete w.question
    // An answer in words is one line, and an empty one is "you choose".
    this.child?.stdin?.write(inWords ? `${words.replace(/\s+/g, ' ').trim()}\n` : yes ? 'y\n' : 'n\n')
    this.changed()
    return true
  }
  private refused = false
  private afterChecks: string[] = []

  /** What only the person could say. It becomes a change like any other, and says what it is an answer to. */
  async reply(answers: string[]) {
    const w = this.state.work
    if (!w?.trouble || !w.asks) return
    const said = w.asks.map((a, i) => answers[i]?.trim() ? `${a.at ? `About ${a.at}: ` : ''}"${a.what}" The answer is: ${answers[i].trim()}` : '').filter(Boolean)
    if (!said.length) return
    const before = w.kind === 'change' && !w.agreed && w.comment ? `${w.comment.words}\n` : ''
    this.begin('change', { id: ++this.last, words: before + said.join('\n'), about: w.comment?.about ?? '' })
    await this.go()
  }
  /** Does what went wrong once more. When the files have the change already, only the building. */
  async again() {
    const w = this.state.work
    if (!w?.trouble) return
    if (w.kind === 'change' && !w.agreed && w.comment) this.begin('change', w.comment)
    else if (w.doing === 'run') this.begin('run', w.comment)
    else this.begin('build', w.comment)
    await this.go()
  }
  leave() {
    if (!this.state.work?.trouble) return
    this.state.work = null
    this.changed()
    void this.next()
  }
  /** Like Ctrl-C in a terminal. Given cleans up behind itself. */
  stop() {
    if (!this.child) return
    this.stopped = true
    this.child.kill('SIGINT')
  }
  quit() { this.quitting = true; this.child?.kill('SIGINT') }

  private begin(kind: Work['kind'], comment?: Comment) {
    this.state.work = { kind, comment, doing: kind, since: Date.now(), said: [], agreed: kind !== 'change' }
    this.changed()
  }
  private async next() {
    if (this.state.work || !this.state.waiting.length) return
    this.begin('change', this.state.waiting.shift())
    await this.go()
  }
  private async go() {
    const w = this.state.work!
    const c = w.comment
    let ok = true
    if (w.kind === 'change' && c) ok = await this.given(['change', '--json', ...(c.about ? ['--pointing-at', asWords(c.about)] : []), asWords(c.words)])
    if (w.kind === 'build') ok = await this.given(['build', '--json'])
    const after = w.checks ? this.afterChecks.join('\n').trim() : ''
    if (ok) { w.doing = 'run'; this.changed(); ok = await this.given(['run', '--json']) }
    if (this.quitting) return
    const refused = this.refused
    this.refused = false
    if (!ok && !refused) return this.changed() // the trouble stays, and so does the list
    if (c) this.state.done.unshift({ id: c.id, words: c.words, how: refused ? 'refused' : 'done', checks: w.checks, after })
    this.state.done.length = Math.min(this.state.done.length, 20)
    this.state.work = null
    this.changed()
    void this.next()
  }

  /** Runs Given once. True when it ended with "done"; otherwise the trouble is in the state. */
  private given(words: string[]): Promise<boolean> {
    const w = this.state.work!
    this.stopped = false
    const child = spawn(this.program, words, { cwd: this.folder, stdio: ['pipe', 'pipe', 'pipe'] })
    this.child = child
    child.stdin.on('error', () => {}) // it was gone before the answer came
    let end = '', why = '', errors = '', cannot = '', open = ''
    let starting: Promise<void> = Promise.resolve()
    child.stderr.on('data', (d) => { errors = (errors + d).slice(-2000) })
    child.on('error', (e: NodeJS.ErrnoException) => { cannot = e.code === 'ENOENT' ? `I can't find the program "${this.program}". Is Given installed?` : e.message })

    const say = (s: string) => {
      if (!s.trim()) return
      w.said.push(s)
      if (w.said.length > 400) w.said.shift()
      open += `${s}\n`
      this.afterChecks.push(s)
    }
    createInterface({ input: child.stdout }).on('line', (raw) => {
      let o: Record<string, unknown>
      try { o = Object(JSON.parse(raw)) } catch { o = { say: raw } }
      if ('end' in o) { end = text(o.end); why = text(o.why); return }
      if ('question' in o) {
        w.question = { id: ++this.last, text: text(o.question), about: text(o.about), at: text(o.at), suggest: Array.isArray(o.suggest) ? o.suggest.map(String) : [], said: open.trim() }
        open = ''
      }
      if (o.change) {
        const c = Object(o.change)
        w.change = {
          rewrite: list(c.rewrite).map((r) => ({ file: text(r.file), line: Number(r.line) || 0, was: text(r.was), now: text(r.now), why: text(r.why) })),
          new: list(c.new).map((n) => ({ file: text(n.file), text: text(n.text) })),
        } satisfies Change
      }
      if (o.asks) w.asks = list(o.asks).map((a) => ({ at: text(a.at), what: text(a.what) }) satisfies Ask)
      if (o.checks) {
        const c = Object(o.checks)
        w.checks = { right: Number(c.right) || 0, wrong: list(c.wrong).map((x) => ({ says: text(x.says), why: text(x.why), from: Array.isArray(x.from) ? x.from.map(String) : [], ...(x.shot ? { shot: text(x.shot) } : {}) })) } satisfies Checks
      }
      if (Array.isArray(o.running)) {
        const places = list(o.running).map((p) => ({ name: text(p.name), at: text(p.at), opens: p.opens === true }))
        starting = this.started(places).then((app) => { this.state.app = { ...app, started: this.state.app.started + 1 } })
      }
      // What has a place of its own in the panel isn't said a second time there.
      if (o.checks) { this.afterChecks = []; w.said.push(text(o.say)) }
      else if (!o.change && !o.asks && !o.running) say(text(o.say))
      else w.said.push(text(o.say))
      this.changed()
    })
    return new Promise((done) => {
      child.on('close', async () => {
        this.child = null
        delete w.question
        await starting
        if (end === 'done') return done(true)
        if (this.stopped) w.trouble = { how: 'by you', why: '' }
        else if (end) w.trouble = { how: 'stopped', why: why || 'Given stopped, and didn’t say why.' }
        else w.trouble = { how: 'gone', why: cannot || errors.trim() || 'It didn’t say why.' }
        if (this.refused) delete w.trouble
        done(false)
      })
    })
  }
}

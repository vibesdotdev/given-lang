// Asks Given to do things, one at a time, and keeps what it says. The lines are in SPEC.md, "For programs that use Given".
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, delimiter, dirname, join, relative, sep } from 'node:path'
import type { AiEntry, AiPreset, Ask, Change, Checks, Comment, GivenFile, Place, ProjectEntry, State, Work } from './state.ts'

const text = (x: unknown) => (typeof x === 'string' ? x : '')
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [])
/** Words that are only words: a comment "--yes" must never become Given's own --yes. */
const asWords = (s: string) => (s.startsWith('-') ? ` ${s}` : s)

const KNOWN_PRESETS: { bin: string; label: string; command: string; acp: boolean; model?: string }[] = [
  { bin: 'agy', label: 'Antigravity (ACP)', command: 'agy acp', acp: true },
  { bin: 'claude', label: 'Claude Code', command: 'claude -p --tools ""', acp: false },
  { bin: 'codex', label: 'Codex CLI', command: 'codex exec -', acp: false },
  { bin: 'grok', label: 'Grok CLI', command: 'grok -p --tools ""', acp: false },
  { bin: 'opencode', label: 'OpenCode (ACP)', command: 'opencode acp', acp: true },
  { bin: 'gemini', label: 'Gemini CLI', command: 'gemini', acp: false },
]

function hasOnPath(bin: string): boolean {
  const pathEnv = process.env.PATH ?? ''
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']
  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      if (existsSync(join(dir, bin + ext))) return true
    }
  }
  return false
}

export function detectPresets(): AiPreset[] {
  return KNOWN_PRESETS.filter((p) => hasOnPath(p.bin)).map(({ label, command, acp, model }) => ({ label, command, acp, ...(model ? { model } : {}) }))
}

const SKIP_DIRS = new Set(['.git', '.given', 'out', 'checks', 'node_modules', 'dist', 'target'])

function scanGivenFiles(root: string): GivenFile[] {
  if (!root || !existsSync(root)) return []
  const found: GivenFile[] = []
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || found.length >= 60) return
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) walk(join(dir, e.name), depth + 1)
      } else if (e.isFile() && e.name.endsWith('.given')) {
        const full = join(dir, e.name)
        const rel = relative(root, full).split(sep).join('/')
        try { found.push({ path: rel, text: readFileSync(full, 'utf8') }) } catch { /* unreadable */ }
      }
    }
  }
  walk(root, 0)
  found.sort((a, b) => (a.path === 'main.given' ? -1 : b.path === 'main.given' ? 1 : a.path.localeCompare(b.path)))
  return found
}

export class Given {
  state: State
  private folder = ''
  private kept = ''
  private child: ChildProcess | null = null
  private last = 0
  private stopped = false
  private quitting = false
  private keeps = '[]'
  private refused = false
  private afterChecks: string[] = []

  constructor(
    initialFolder: string,
    private startDir: string,
    private program: string,
    private tell: () => void,
    /** Finds out which places are pages, and shows the first. */
    private started: (places: { name: string; at: string; opens: boolean }[]) => Promise<{ places: Place[]; look: string; url: string }>,
    private stateDir: string,
    initialFile = '',
  ) {
    this.state = {
      folder: initialFolder ? basename(initialFolder) : '',
      folderPath: initialFolder,
      hasProject: !!(initialFolder && existsSync(join(initialFolder, 'main.given'))),
      selectedFile: initialFile,
      files: initialFolder ? scanGivenFiles(initialFolder) : [],
      startDir,
      recent: this.loadRecent(),
      ai: { checked: false, configured: true, default: '', config: '', ais: [], presets: detectPresets() },
      app: { places: [], look: '', url: '', started: 0 },
      work: null,
      waiting: [],
      done: [],
    }
    if (initialFolder) {
      this.setFolderState(initialFolder, initialFile)
      this.rememberRecent(initialFolder)
    }
  }

  currentFolder(): string { return this.folder }

  private recentFile(): string { return join(this.stateDir, 'recent.json') }

  private loadRecent(): ProjectEntry[] {
    const seen = new Set<string>()
    const out: ProjectEntry[] = []
    const push = (p: string) => {
      if (!p || !existsSync(p)) return
      let real = p
      try { real = realpathSync(p) } catch { /* keep as-is */ }
      if (seen.has(real)) return
      seen.add(real)
      out.push({ path: real, name: basename(real) || real, hasProject: existsSync(join(real, 'main.given')) })
    }
    try {
      for (const item of list(JSON.parse(readFileSync(this.recentFile(), 'utf8')))) push(text(item.path))
    } catch { /* no recent yet */ }
    // Also surface nearby Given projects in startDir.
    if (this.startDir && existsSync(this.startDir)) {
      if (existsSync(join(this.startDir, 'main.given'))) push(this.startDir)
      try {
        for (const e of readdirSync(this.startDir, { withFileTypes: true })) {
          if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) {
            const sub = join(this.startDir, e.name)
            if (existsSync(join(sub, 'main.given'))) push(sub)
          }
        }
      } catch { /* ignore */ }
    }
    return out.slice(0, 12)
  }

  private rememberRecent(folderPath: string) {
    if (!folderPath || !existsSync(folderPath)) return
    let real = folderPath
    try { real = realpathSync(folderPath) } catch { /* keep as-is */ }
    const existing = this.loadRecent().filter((r) => r.path !== real)
    const next = [{ path: real, name: basename(real) || real, hasProject: existsSync(join(real, 'main.given')) }, ...existing].slice(0, 12)
    this.state.recent = next
    try {
      mkdirSync(this.stateDir, { recursive: true, mode: 0o700 })
      writeFileSync(this.recentFile(), JSON.stringify(next.map((r) => ({ path: r.path }))), { mode: 0o600 })
    } catch { /* non-fatal */ }
  }

  private setFolderState(folderPath: string, selectedFile = '') {
    this.folder = folderPath
    const hashed = createHash('sha256').update(folderPath).digest('hex').slice(0, 16)
    this.kept = join(this.stateDir, `${hashed}.json`)
    this.keeps = '[]'
    this.state.folder = folderPath ? basename(folderPath) || folderPath : ''
    this.state.folderPath = folderPath
    this.state.hasProject = !!(folderPath && existsSync(join(folderPath, 'main.given')))
    this.state.files = folderPath ? scanGivenFiles(folderPath) : []
    this.state.selectedFile = selectedFile && this.state.files.some((f) => f.path === selectedFile) ? selectedFile : (selectedFile || '')
    this.state.app = { places: [], look: '', url: '', started: 0 }
    this.state.work = null
    this.state.done = []
    this.state.waiting = []
    if (folderPath) {
      try {
        this.state.waiting = list(JSON.parse(readFileSync(this.kept, 'utf8')))
          .map((c) => ({ id: ++this.last, words: text(c.words), about: text(c.about) }))
          .filter((c) => c.words)
      } catch { /* nothing was waiting */ }
    }
  }

  async openFolder(folderPath: string, create = false, selectedFile = ''): Promise<string> {
    if (!folderPath) return 'Choose a folder.'
    if (create && !existsSync(folderPath)) {
      try { mkdirSync(folderPath, { recursive: true }) } catch (e) { return `I can't create ${folderPath}: ${(e as Error).message}` }
    }
    if (!existsSync(folderPath)) return `There is no folder ${folderPath}.`
    let real = folderPath
    try { real = realpathSync(folderPath) } catch { /* keep */ }
    if (this.child) { this.stopped = true; this.child.kill('SIGINT') }
    this.setFolderState(real, selectedFile)
    this.rememberRecent(real)
    await this.checkAi()
    this.changed()
    if (this.state.ai.configured && this.state.hasProject) void this.start()
    return ''
  }

  selectFile(file: string) {
    this.state.selectedFile = file
    this.changed()
  }

  refreshFiles() {
    this.state.hasProject = !!(this.folder && existsSync(join(this.folder, 'main.given')))
    this.state.files = this.folder ? scanGivenFiles(this.folder) : []
    if (this.folder) this.rememberRecent(this.folder)
    this.changed()
  }

  /** Queries `given ai --json` to know whether a global or project AI is configured. */
  async checkAi(): Promise<void> {
    const cwd = (this.folder && existsSync(this.folder)) ? this.folder : this.startDir
    const presets = detectPresets()
    const result = await this.runOnce(['ai', '--json'], cwd)
    if (result.ai) {
      const a = result.ai
      const ais: AiEntry[] = list(a.ais).map((x) => ({
        name: text(x.name),
        command: text(x.command),
        acp: x.acp === true,
        model: text(x.model),
        theirs: x.theirs === true,
      }))
      this.state.ai = {
        checked: true,
        configured: a.configured === true,
        default: text(a.default),
        config: text(a.config),
        ais,
        presets,
      }
    } else {
      // Backwards-compatible fallback for older `given` binaries or minimal test doubles.
      const fallbackConfigured = result.unknownCommand ? true : Boolean(
        process.env.GIVEN_AI?.trim()
        || existsSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'given', 'ai'))
        || existsSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'given', 'config.toml'))
        || (this.folder && existsSync(join(this.folder, 'given.config.toml'))),
      )
      this.state.ai = { checked: true, configured: fallbackConfigured, default: '', config: '', ais: [], presets }
    }
    this.changed()
  }

  /** Saves an ACP agent or command AI through `given ai`. */
  async saveAi(mode: 'acp' | 'command', command: string, model = ''): Promise<string> {
    const cmd = command.trim()
    if (!cmd) return 'Enter the command for your AI.'
    const args = mode === 'acp'
      ? ['ai', '--json', '--acp', cmd, ...(model.trim() ? ['--model', model.trim()] : [])]
      : ['ai', '--json', '--command', cmd]
    const cwd = (this.folder && existsSync(this.folder)) ? this.folder : this.startDir
    const res = await this.runOnce(args, cwd)
    if (!res.ok) return res.why || 'I could not save the AI settings.'
    await this.checkAi()
    if (this.state.ai.configured && this.state.hasProject && !this.state.app.started && !this.state.work) void this.start()
    return ''
  }

  private runOnce(args: string[], cwd: string): Promise<{ ok: boolean; why: string; ai?: Record<string, unknown>; unknownCommand: boolean }> {
    return new Promise((done) => {
      let ai: Record<string, unknown> | undefined
      let end = '', why = '', errors = '', cannot = ''
      const child = spawn(this.program, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
      child.stderr.on('data', (d) => { errors = (errors + d).slice(-2000) })
      child.on('error', (e: NodeJS.ErrnoException) => { cannot = e.code === 'ENOENT' ? `I can't find the program "${this.program}". Is Given installed?` : e.message })
      createInterface({ input: child.stdout }).on('line', (raw) => {
        try {
          const o = Object(JSON.parse(raw))
          if (o.ai && typeof o.ai === 'object') ai = o.ai as Record<string, unknown>
          if ('end' in o) { end = text(o.end); why = text(o.why) }
        } catch { /* ignore non-json */ }
      })
      child.on('close', (code) => {
        const unknownCommand = /I don't know "ai"/.test(why)
        done({ ok: end === 'done' || (!end && code === 0), why: why || cannot || errors.trim(), ai, unknownCommand })
      })
    })
  }

  private changed() { this.keep(); this.tell() }

  /** Also the one that Given works on, as long as it isn't in the files. */
  private keep() {
    if (!this.kept || !this.folder) return
    const { work: w, waiting } = this.state
    const all = JSON.stringify([...(w?.kind === 'change' && !w.agreed && w.comment ? [w.comment] : []), ...waiting].map(({ words, about }) => ({ words, about })))
    if (all === this.keeps) return
    try { mkdirSync(dirname(this.kept), { recursive: true, mode: 0o700 }); writeFileSync(this.kept, all, { mode: 0o600 }); this.keeps = all } catch (e) { console.error(`Your comments can't be kept: ${(e as Error).message}`); this.keeps = all }
  }

  async boot() {
    await this.checkAi()
    if (this.state.ai.configured && this.state.hasProject) void this.start()
  }

  start() { if (!this.folder || !this.state.hasProject) return Promise.resolve(); return this.alone('run') }
  build() { if (!this.folder || !this.state.hasProject) return Promise.resolve(); return this.alone('build') }
  private async alone(kind: 'run' | 'build') {
    if (this.state.work) return
    this.begin(kind)
    await this.go()
  }

  async init(description: string) {
    if (!this.folder || this.state.hasProject || this.state.work) return
    if (!existsSync(this.folder)) mkdirSync(this.folder, { recursive: true })
    this.begin('init', { id: ++this.last, words: description, about: '' })
    await this.go()
  }

  comment(words: string, about: string) {
    if (!this.folder || !this.state.hasProject) return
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
    if (w.question.about === 'change') {
      if (yes) { w.agreed = true; if (w.kind !== 'init') w.doing = 'build' }
      else this.refused = !w.agreed
    } // the second is about making files clearer, while building
    delete w.question
    // An answer in words is one line, and an empty one is "you choose".
    this.child?.stdin?.write(inWords ? `${words.replace(/\s+/g, ' ').trim()}\n` : yes ? 'y\n' : 'n\n')
    this.changed()
    return true
  }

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
    if (w.kind === 'init' && w.comment) this.begin('init', w.comment)
    else if (w.kind === 'change' && !w.agreed && w.comment) this.begin('change', w.comment)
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
    this.state.work = { kind, comment, doing: kind, since: Date.now(), said: [], agreed: kind !== 'change' && kind !== 'init' }
    this.changed()
  }
  private async next() {
    if (this.state.work || !this.state.waiting.length || !this.state.hasProject) return
    this.begin('change', this.state.waiting.shift())
    await this.go()
  }
  private async go() {
    const w = this.state.work!
    const c = w.comment
    let ok = true
    if (w.kind === 'init' && c) ok = await this.given(['init', '--json', asWords(c.words)])
    if (w.kind === 'change' && c) ok = await this.given(['change', '--json', ...(c.about ? ['--pointing-at', asWords(c.about)] : []), asWords(c.words)])
    if (w.kind === 'build') ok = await this.given(['build', '--json'])
    const after = w.checks ? this.afterChecks.join('\n').trim() : ''
    if (ok && w.kind === 'init') {
      this.state.hasProject = existsSync(join(this.folder, 'main.given'))
      this.state.files = scanGivenFiles(this.folder)
      if (this.state.hasProject && !this.state.selectedFile) this.state.selectedFile = 'main.given'
      this.rememberRecent(this.folder)
      this.state.work = null
      this.changed()
      return
    }
    if (ok) { w.doing = 'run'; this.changed(); ok = await this.given(['run', '--json']) }
    if (this.quitting) return
    const refused = this.refused
    this.refused = false
    if (!ok && !refused) return this.changed() // the trouble stays, and so does the list
    if (c) this.state.done.unshift({ id: c.id, words: c.words, how: refused ? 'refused' : 'done', checks: w.checks, after })
    this.state.done.length = Math.min(this.state.done.length, 20)
    if (this.folder) this.state.files = scanGivenFiles(this.folder)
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

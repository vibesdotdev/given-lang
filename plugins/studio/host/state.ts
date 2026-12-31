// What the studio knows, as the panel gets it. All tabs see the same.

export interface Rewrite { file: string; line: number; was: string; now: string; why: string }
export interface Change { rewrite: Rewrite[]; new: { file: string; text: string }[] }
export interface Wrong { says: string; why: string; from: string[]; shot?: string }
export interface Checks { right: number; wrong: Wrong[] }
export interface Ask { at: string; what: string }
export interface Question { id: number; text: string; /** "answer" is one that takes words. */ about: string; at: string; suggest: string[]; /** What Given said just before it asked. */ said: string }

export interface Comment { id: number; words: string; /** What in the app it is about, in plain words. */ about: string }

export interface Work {
  /** What it began with: initializing a new app, a comment, building again, or starting the app. */
  kind: 'init' | 'change' | 'build' | 'run'
  comment?: Comment
  /** What Given does now. A change is built, and then the app is started again. */
  doing: 'init' | 'change' | 'build' | 'run'
  since: number
  said: string[]
  question?: Question
  change?: Change
  /** The person said yes, so the Given files have the change. */
  agreed: boolean
  asks?: Ask[]
  checks?: Checks
  /** It ended, and not well. It stays until the person says how to go on. */
  trouble?: { why: string; how: 'stopped' | 'gone' | 'by you' }
}

export interface Place { name: string; at: string; opens?: boolean; page: boolean }

export interface AiEntry { name: string; command: string; acp: boolean; model: string; theirs: boolean }
export interface AiPreset { label: string; command: string; acp: boolean; model?: string }
export interface AiStatus {
  checked: boolean
  configured: boolean
  default: string
  config: string
  ais: AiEntry[]
  presets: AiPreset[]
}

export interface ProjectEntry { path: string; name: string; hasProject: boolean }
export interface GivenFile { path: string; text: string }

export interface State {
  folder: string
  folderPath: string
  hasProject: boolean
  selectedFile: string
  files: GivenFile[]
  startDir: string
  recent: ProjectEntry[]
  ai: AiStatus
  /** Where the panel can show the app, if it has a page. */
  app: { places: Place[]; look: string; url: string; /** One more every time the app was started. */ started: number }
  work: Work | null
  waiting: Comment[]
  done: { id: number; words: string; how: 'done' | 'refused'; checks?: Checks; /** What Given said after the checks: what it couldn't try, and what only a person can judge. */ after: string }[]
}

import { blood } from './blood'
import { sqlite } from './sqlite'
import { svelte } from './svelte'
import { typescript } from './typescript'
import type { Target } from './target'

export const TARGETS: Record<string, Target> = { typescript, svelte, sqlite, blood }

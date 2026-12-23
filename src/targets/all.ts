import { blood } from './blood'
import { external } from './external'
import { sqlite } from './sqlite'
import { svelte } from './svelte'
import { typescript } from './typescript'
import type { Target } from './target'

export const TARGETS: Record<string, Target> = { typescript, svelte, sqlite, blood }

/** One of those by name, or a program anywhere by its path. */
export const targetOf = (to: string): Target | undefined => (Object.hasOwn(TARGETS, to) ? TARGETS[to] : /[/\\]/.test(to) ? external(to) : undefined)

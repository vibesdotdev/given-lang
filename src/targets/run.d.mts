import type { Reply, Try } from './target'
export type Names = { things: Record<string, { as: string; fields: Record<string, string>; answer: string }>; sets: Record<string, string>; numbers: Record<string, string>; buttons: string[] }
export function tryAll(dir: string, message: { names: Names; me: boolean; cases: Try[] }): Promise<Reply>

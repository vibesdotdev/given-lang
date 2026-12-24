// What a server and what signs people in need of each other. sign.ts is only there when the sentences say that people sign in.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Field } from './seam'

export type Database = { exec(sql: string): unknown; prepare(sql: string): { all(...values: any[]): unknown[]; run(...values: any[]): unknown } }
/** What this needs of the server around it. */
export type Around = {
  db: Database
  say: (to: ServerResponse, code: number, text: string, more?: Record<string, string>) => void
  body: (request: IncomingMessage) => Promise<any>
  /** What was said of these fields, or what is wrong with it. */
  values: (said: unknown, fields: Field[]) => Record<string, unknown> | string
  /** Something is different for somebody, though no list is. */
  changed: () => void
}
type Notice = { id: number; by: string; made: string; used: boolean }
/** Somebody came in by a link that this one made. */
type Came = { id: number; name: string; at: string }
/** What a page is told of this, besides what the sentences show. `anyone`: is there anybody at all? `open`: may anyone sign up? */
export type News = { in: boolean; name: string; anyone: boolean; open: boolean; notices: Notice[]; came: Came[] }
export type Link = { id: number; name: string; link: string }
export type Signs = {
  who: (request: IncomingMessage) => number
  answers: (request: IncomingMessage, to: ServerResponse, path: string) => Promise<boolean>
  news: (id: number) => News
  /** Is this somebody who is told nothing at all, and may not ask for this? */
  shut: (id: number, ask?: unknown) => { why: string; statement: string } | undefined
  /** The links that a change asked for, for whoever asked for it. */
  made: (by: number) => Link[]
  /** Is this something that only the first link can do? */
  early: (ask: unknown) => string
  tidy: (set: string, values: Record<string, unknown>) => void
  first: () => string
}

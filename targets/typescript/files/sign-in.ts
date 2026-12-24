// What a server and what signs people in need of each other. sign.ts is only there when the sentences say that people sign in.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Field } from './seam'

export type Database = { exec(sql: string): unknown; prepare(sql: string): { all(...values: any[]): unknown[]; run(...values: any[]): unknown } }
/** What this needs of the server around it. */
export type Around = {
  db: Database
  say: (to: ServerResponse, code: number, text: string, more?: Record<string, string | string[]>) => void
  body: (request: IncomingMessage) => Promise<any>
  /** What was said of these fields, or what is wrong with it. */
  values: (said: unknown, fields: Field[]) => Record<string, unknown> | string
  /** Something is different for somebody, though no list is. */
  changed: () => void
}
type Notice = { id: number; by: string; made: string; used: boolean }
/** Somebody came in by a link that this one made. */
type Came = { id: number; name: string; at: string }
/** What a page is told of this, besides what the sentences show. `anyone`: is there anybody at all? `open`: may anyone sign up? `proves`: is there a way to
 * come in without a link, and has this one what it takes? */
export type News = { in: boolean; name: string; anyone: boolean; open: boolean; proves: boolean; has: boolean; notices: Notice[]; came: Came[] }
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

/** Something to type. `fills`: what a browser may fill in there, by the words of HTML's "autocomplete". */
export type Asked = { name: string; label: string; type: 'text' | 'password'; fills: string }
type Given = Record<string, string>
/** One way for people to say who they are, which is a plugin's. It never sees a cookie, a session, or who else there is. */
export type Proof = {
  name: string
  /** What to ask of someone who comes back, and of someone who chooses it. */
  asks: Asked[]
  chooses: Asked[]
  /** Why this won't do, or nothing. `about`: what they said of themselves, which others know. */
  wrong(said: Given, about: string[]): string
  /** What to keep of it, which has to be of no use to a thief. */
  keep(said: Given): Promise<string>
  /** Does what is said now go with what was kept? Then `true`, or what to keep from now on. Nothing was kept for someone who isn't known, and that has to take as long. */
  goes(said: Given, kept: string | undefined): Promise<boolean | string>
  /** Two that are fine and nearly the same. The plugin is held to what is above with these before anything is written. */
  tries: [Given, Given]
}
/** Too much is asked at once. The text is for whoever asked. */
export class Busy extends Error {}

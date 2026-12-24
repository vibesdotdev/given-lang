// What the page may read and ask for, which is what it shows and has forms, boxes and buttons for. Nothing else leaves the server, or is done by it.

import type { Rows, Table } from './given'
«brought»

import type { Field, Part } from './match'

export type { Field }
/** `shown`: whoever may see it sees those in any of these, and `whole` are the ones they are sent all of, wherever they are on the page. */
export type List = { name: string; table: Table<any>; shown: Rows<any>[]; whole: Rows<any>[]; reads: Field[] }

/** Does something as this person, or as nobody. */
«if logic.me»
export const as = <R>(id: number, work: () => R): R => «bring "me" from "me"».as(id, work)
export const asking = (): number => «bring "me" from "me"».id
«else»
export const as = <R>(_id: number, work: () => R): R => work()
export const asking = (): number => 0
«end»

/** The same list or number, with only what whoever is asking may see. */
«if logic.sees»
export { seen, seenNumber } from './seen'
«else»
export const seen = (all: Rows<any>): Rows<any> => all
export const seenNumber = (all: { value: number }): { value: number } => all
«end»

/** Everything there is, all of which is kept. */
export const kept: { name: string; table: Table<any>; single?: true; fields: Field[] }[] = [
  «each t in logic.things»
  { name: «quoted t.list.name», table: «show t.list as list»«if t.single», single: true«end», fields: [«each f in t.fields»«show f as source-field»«between», «end»] },
  «end»
]

export const lists: List[] = [
  «each l in seam.lists»
  «if l.shown»
  { name: «quoted l.list.name», table: «show l.list as list», shown: [«each s in l.shown»«show s as list»«between», «end»], whole: [«each s in l.whole»«show s as list»«between», «end»], reads: [«each f in l.fields»«if f.read»«show f as source-field», «end»«end»] },
  «end»
  «end»
]
export const sets: [name: string, set: Rows<any>][] = [«each s in seam.sets»[«quoted s.name», «show s as list»]«between», «end»]
export const numbers: [name: string, number: any][] = [«each n in seam.numbers»[«quoted n.name», «show n as number»]«between», «end»]

/** How many there are for each thing that they belong to, where everyone may know that. */
export const counts: { name: string; set: Rows<any>; by: Field }[] = [«each c in seam.counts»{ name: «quoted c.set.name», set: «show c.set as list», by: «show c.by as source-field» }«between», «end»]

// Nothing that a sentence names is called "the …", so these names are free.
/** Lists that are shown some at a time. Someone looks for something in them here, and is only sent what is on the screen. */
export const theParts: ({ name: string; list: string; set: Rows<any> } & Part)[] = [
  «each p in seam.parts»
  {
    name: «quoted p.at», list: «quoted p.all.name», set: «show p.list as list»,«if p.of» of: «quoted camel p.of.by»,«end»
    search: [«if p.search»«each f in p.search.fields»«show f as source-field»«between», «end»«end»], filters: [«each f in p.filters»«show f as source-field»«between», «end»],
    names: { «each n in p.names»«quoted n.name»: «quoted camel n.shown», «end»},
    sorts: [«each s in p.sorts»«show s as seam-order»«between», «end»], own: «show p.own as seam-order»,
  },
  «end»
]
/** Each of these has a page of its own, by what is in this field. */
export const theOnes: { list: string; by: string }[] = [«each o in seam.ones»{ list: «quoted o.list.name», by: «quoted camel o.by» }«between», «end»]
/** Of these, only what belongs to something that is sent goes with it. `own`: only what belongs to the one whose page is open. */
export const theNear: { list: string; set: Rows<any>; by: string; to: string; own: boolean }[] = [
  «each n in seam.near»
  { list: «quoted n.all.name», set: «show n.list as list», by: «quoted camel n.by», to: «quoted n.to.name», own: «if n.own»true«else»false«end» },
  «end»
]
/** Forms: only these fields can be said of something new. */
export const adds: { name: string; table: Table<any>; fields: Field[] }[] = [
  «each a in seam.adds»
  { name: «quoted a.set.name», table: «show a.set as list», fields: [«each f in a.fields»«show f as source-field»«between», «end»] },
  «end»
]
/** Boxes beside each of a list. `only`: the ones that have it, when that isn't all of them, and `over` what to say of one that hasn't any more. */
export const changes: { name: string; table: Table<any>; field: Field; only?: Rows<any>; over?: string }[] = [
  «each c in seam.changes»
  { name: «quoted c.set.name», table: «show c.set as list», field: «show c.field as source-field»«if c.only», only: «show c.only as list», over: «quoted c.over»«end» },
  «end»
]
/** Buttons. `set`: the ones that have it, and `list` all of their kind. */
export const presses: { name: string; press: (id: number) => boolean; list: string; set?: Rows<any>; over?: string }[] = [
  «each p in seam.presses»
  { name: «quoted p.button.name», press: «show p.button as button», list: «if p.set»«quoted p.set.of.name», set: «show p.set as list»«if p.over», over: «quoted p.over»«end»«else»''«end» },
  «end»
]
«if logic.signing»
/** Who signs in, by what, and what is so for the first of them. `asked`: the flag that says that somebody asked for a link for them.
 * `only`: nobody else is told anything, or may ask for anything. `open`: but to add themselves. */
export const signing: { name: string; table: Table<any>; by: Field; called: Field; asked: string; first: Record<string, unknown>; fields: Field[]; days: number; only?: { why: string; statement: string }; open: boolean; twice: string; statement: string } = {
  name: «quoted logic.signing.set.name», table: «show logic.signing.set as list», by: «show logic.signing.by as source-field», called: «show logic.signing.called as source-field», asked: «if logic.signing.asked»«quoted camel logic.signing.asked»«else»''«end»,
  first: «show logic.signing.first as row», fields: [«each f in logic.signing.fields»«show f as source-field»«between», «end»], days: «logic.signing.days», «if logic.signing.only»only: { why: «quoted logic.signing.only.tells», statement: «quoted logic.signing.only.n» }, «end» open: «if logic.signing.open»true«else»false«end», twice: «quoted logic.signing.twice», statement: «quoted logic.signing.n»,
}
«end»
/** What a server has to say besides the sentences. */
export const words = { gone: «quoted seam.words.gone», failed: «quoted seam.words.failed» }

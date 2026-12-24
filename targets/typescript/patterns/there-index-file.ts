import { start«if logic.me», signedIn«end» } from './given'

export { change, look, «if seam.finds»pageOf, partOf, «end»refusal«if logic.signing», signing«end», start } from './given'
«each l in seam.lists»
export * from './things/«file l.name»'
«if not safe camel l.list.name is camel l.list.name»
export { «camel l.list.name» as «safe camel l.list.name» } from './things/«file l.name»' // which could be one of ours here
«end»
«end»
«each s in seam.sets»
export * from './sets/«file s.name»'
«if not safe camel s.name is camel s.name»
export { «camel s.name» as «safe camel s.name» } from './sets/«file s.name»' // which could be one of ours here
«end»
«end»
«each n in seam.numbers»
export * from './numbers/«file n.name»'
«if not safe camel n.name is camel n.name»
export { «camel n.name» as «safe camel n.name» } from './numbers/«file n.name»' // which could be one of ours here
«end»
«end»
«each p in seam.presses»
export * from './buttons/«file p.button.name»'
«if not safe camel p.button.name is camel p.button.name»
export { «camel p.button.name» as «safe camel p.button.name» } from './buttons/«file p.button.name»' // which could be one of ours here
«end»
«end»
«if logic.me»
export const me = signedIn()
«end»

await start({ away: «quoted seam.words.away», late: «quoted seam.words.late» })

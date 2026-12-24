import { start«if logic.me», signedIn«end» } from './given'

export { change, look, «if seam.finds»pageOf, partOf, «end»refusal, start } from './given'
«each l in seam.lists»
export * from './things/«file l.name»'
«end»
«each s in seam.sets»
export * from './sets/«file s.name»'
«end»
«each n in seam.numbers»
export * from './numbers/«file n.name»'
«end»
«each p in seam.presses»
export * from './buttons/«file p.button.name»'
«end»
«if logic.me»
export const me = signedIn()
«end»

await start({ away: «quoted seam.words.away», late: «quoted seam.words.late» })

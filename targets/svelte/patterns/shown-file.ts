// What a page shows. Everything here has only what whoever is asking may see, except what is called all_…, which is for what has to go by all there is.

import './who-sees'
import { seen«if logic.numbers», seenNumber«end» } from './seen'
«each t in logic.things»
import { «camel t.list.name» as all_«camel t.list.name» } from './things/«file t.name»'
«end»
«each s in logic.sets»
import { «camel s.name» as all_«camel s.name» } from './sets/«file s.name»'
«end»
«each n in logic.numbers»
import { «camel n.name» as all_«camel n.name» } from './numbers/«file n.name»'
«end»

export { «each t in logic.things»all_«camel t.list.name»«between», «end»«each s in logic.sets», all_«camel s.name»«end» }
«each t in logic.things»
export const «camel t.list.name» = seen(all_«camel t.list.name»)
«end»
«each s in logic.sets»
export const «camel s.name» = seen(all_«camel s.name»)
«end»
«each n in logic.numbers»
export const «camel n.name» = seenNumber(all_«camel n.name»)
«end»
